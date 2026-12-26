import type { Socket } from 'socket.io-client';
import { create } from 'zustand';
import type { ClientEvents, GameSnapshot, HelloReply, PlayerStats, RoomSettings, RoomSnapshot, ServerEvents } from '@tarneeba/protocol';
import { errorText, tNow, type Key } from '../lib/i18n';
import { load, save } from '../lib/storage';
import { stopLocal } from './local';
import { go, toast, useNav } from './nav';
import { useSettings } from './settings';
import { floatReaction, useTable } from './table';

interface Online {
  status: 'off' | 'connecting' | 'on' | 'lost';
  room: RoomSnapshot | null;
  waiting: number;
}
export const useOnline = create<Online>()(() => ({ status: 'off', room: null, waiting: 0 }));

type Reply<T = object> = ({ ok: true } & T) | { ok: false; error: string };
type GameClient = Socket<ServerEvents, ClientEvents>;
let socket: GameClient | null = null;
let signedIn: Promise<boolean> | null = null;
let lastGame: GameSnapshot | null = null;
let inQueue = false;

/** Sends a message and waits for the server's answer. Never throws. */
async function send<T = object>(event: keyof ClientEvents, ...args: unknown[]): Promise<Reply<T>> {
  if (!socket) return { ok: false, error: 'OFFLINE' };
  try {
    const s = socket.timeout(8000) as unknown as { emitWithAck(e: string, ...a: unknown[]): Promise<Reply<T>> };
    return await s.emitWithAck(event, ...args);
  } catch {
    return { ok: false, error: 'OFFLINE' };
  }
}

/** Opens the connection if needed and signs in as a guest. */
export async function connect(): Promise<boolean> {
  if (!__ONLINE__) return false;
  if (socket?.connected && signedIn) return signedIn;
  if (!socket) {
    useOnline.setState({ status: 'connecting' });
    if (import.meta.env.VITE_TRANSPORT === 'ws') {
      const { WsClient } = await import('../lib/wsClient');
      socket = new WsClient(`${location.origin.replace(/^http/, 'ws')}/ws`) as unknown as GameClient;
    } else {
      const { io } = await import('socket.io-client');
      socket = io(import.meta.env.VITE_SERVER_URL || undefined, { transports: ['websocket', 'polling'], reconnectionDelayMax: 4000, autoConnect: false }) as GameClient;
    }
    listen(socket);
  }
  const s = socket;
  if (!s.connected) {
    const opened = new Promise<boolean>((resolve) => {
      const done = (ok: boolean) => {
        clearTimeout(timer);
        s.off('connect', yes);
        s.off('connect_error', no);
        resolve(ok);
      };
      const yes = () => done(true);
      const no = () => done(false);
      const timer = setTimeout(no, 8000);
      s.once('connect', yes);
      s.once('connect_error', no);
    });
    s.connect();
    if (!(await opened)) {
      toast(tNow('err_OFFLINE'));
      if (!useOnline.getState().room) disconnect();
      return false;
    }
  }
  return signedIn ?? false;
}

export function disconnect() {
  socket?.disconnect();
  socket = null;
  signedIn = null;
  useOnline.setState({ status: 'off', room: null, waiting: 0 });
}

async function signIn(): Promise<boolean> {
  const { profile } = useSettings.getState();
  const reply = await send<HelloReply>('hello', { token: load<string | undefined>('token', undefined), nickname: profile?.nickname ?? 'Guest', avatar: profile?.avatar ?? 0 });
  if (!reply.ok) return false;
  save('token', reply.token);
  const had = useOnline.getState().room;
  useOnline.setState({ status: 'on' });
  if (had && !reply.room) {
    // The table did not survive the break.
    dropTable();
    toast(tNow('left_closed'));
    go('home');
  } else if (had) toast(tNow('backAtTable'));
  if (!reply.room) save('room', null);
  if (inQueue && !reply.room) void send('queue:join');
  return true;
}

function listen(s: GameClient) {
  // Registered first, so `connect()` always finds the sign-in already under way.
  s.on('connect', () => {
    signedIn = signIn();
  });
  s.on('disconnect', (reason) => {
    signedIn = null;
    if (reason !== 'io client disconnect' && socket === s) useOnline.setState({ status: 'lost' });
  });
  s.on('room', (room) => {
    const before = useOnline.getState().room;
    useOnline.setState({ room });
    save('room', room.code);
    inQueue = false;
    if (room.stage === 'lobby') {
      if (useNav.getState().screen !== 'lobby') go('lobby');
      return;
    }
    if (before?.stage !== 'playing' && room.stage === 'playing') lastGame = null;
    if (lastGame) publish(lastGame);
  });
  s.on('game', (game) => {
    lastGame = game;
    publish(game);
    if (useNav.getState().screen !== 'table') {
      stopLocalIfAny();
      go('table');
    }
  });
  s.on('queue', ({ waiting }) => useOnline.setState({ waiting }));
  s.on('reaction', ({ seat, id }) => !useSettings.getState().muted && floatReaction(seat, id));
  s.on('left', (reason) => {
    dropTable();
    if (reason === 'replaced') disconnect();
    toast(tNow(`left_${reason}` as Key), 4500);
    go('home');
  });
}

function stopLocalIfAny() {
  if (useTable.getState().table?.kind === 'local') stopLocal();
}
function dropTable() {
  lastGame = null;
  save('room', null);
  useOnline.setState({ room: null });
  if (useTable.getState().table?.kind === 'online') useTable.setState({ table: null, floating: [] });
}

function publish(game: GameSnapshot) {
  const { room } = useOnline.getState();
  if (!room) return;
  const old = useTable.getState().table;
  // Room updates reuse the last game message, whose clock has already been running.
  const sameMoment = old?.kind === 'online' && old.view === game.view;
  useTable.setState({
    table: {
      kind: 'online',
      view: game.view,
      seats: room.seats,
      deadline: sameMoment ? old.deadline : game.msLeft === null ? null : Date.now() + game.msLeft,
      turnMs: game.turnMs,
      ready: game.ready,
      rematch: room.rematch,
      reactionsAllowed: room.settings.reactions,
      act: async (action) => {
        const r = await send('game:act', action);
        return r.ok ? null : r.error;
      },
      nextHand: () => void send('game:ready'),
      playAgain: () => void ask('rematch', true),
      react: (id) => void send('react', id),
      leave: () => void leaveRoom(),
    },
  });
}

/** Sends a request and shows the reason if it is refused. */
async function ask(event: keyof ClientEvents, ...args: unknown[]): Promise<boolean> {
  const r = await send(event, ...args);
  if (!r.ok) toast(errorText(r.error));
  return r.ok;
}

export async function createRoom(settings: RoomSettings) {
  if (await connect()) await ask('room:create', settings);
}
export async function joinRoom(code: string): Promise<boolean> {
  return (await connect()) && (await ask('room:join', code));
}
export async function leaveRoom() {
  void send('room:leave');
  dropTable();
  go('home');
}
export const roomAsk = {
  sit: (seat: number) => ask('room:seat', seat),
  partner: (seat: number) => ask('room:partner', seat),
  kick: (seat: number) => ask('room:kick', seat),
  bot: (seat: number, level: string | null) => ask('room:bot', seat, level),
  fill: () => ask('room:fill'),
  start: () => ask('room:start'),
  settings: (s: RoomSettings) => ask('room:settings', s),
};

export async function joinQueue() {
  go('queue');
  inQueue = true;
  if (!(await connect()) || (inQueue && !(await ask('queue:join')))) {
    inQueue = false;
    if (useNav.getState().screen === 'queue') go('home');
  }
}
export function leaveQueue() {
  inQueue = false;
  void send('queue:leave');
  go('home');
}
export const queueWithBots = () => ask('queue:bots');

export async function fetchStats(): Promise<PlayerStats | null> {
  if (!(await connect())) return null;
  const r = await send<{ stats: PlayerStats }>('stats');
  return r.ok ? r.stats : null;
}

/** After a reload, goes straight back to a table this player is still sitting at. */
export function returnToTable() {
  if (__ONLINE__ && load<string | null>('room', null)) void connect();
}

/** Sends a changed nickname or avatar to the server if we are connected. */
export function syncProfile() {
  if (socket?.connected) signedIn = signIn();
}

export const inviteLink = (code: string) => `${location.origin}${location.pathname}?room=${code}`;
