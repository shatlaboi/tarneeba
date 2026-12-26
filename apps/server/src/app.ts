import { createHash, randomBytes, randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import { z } from 'zod';
import { DEFAULT_CONFIG, RuleError, type PlayerAction, type Seat } from '@tarneeba/engine';
import {
  AVATAR_COUNT, NICKNAME_MAX, REACTION_COOLDOWN, isReaction,
  type Ack, type ClientEvents, type ErrorCode, type RoomSettings, type ServerEvents,
} from '@tarneeba/protocol';
import { DEFAULT_PACE, Room, RoomError, type RoomPace } from './room';
import type { Player, Store } from './store';

const seat = z.number().int().min(0).max(3).transform((n) => n as Seat);
const level = z.enum(['easy', 'medium', 'hard']);
const suit = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);
const settingsSchema: z.ZodType<RoomSettings> = z.object({
  config: z.object({
    mode: z.enum(['classic', 'egyptian']),
    target: z.union([z.literal(31), z.literal(41), z.literal(61)]),
    house: z.object({ reentry: z.boolean(), kabootBonus: z.boolean(), dealerKeepsOnRedeal: z.boolean() }),
  }),
  turnSeconds: z.union([z.literal(15), z.literal(20), z.literal(30), z.literal(60)]),
  botLevel: level,
  reactions: z.boolean(),
});
const actionSchema: z.ZodType<PlayerAction> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bid'), tricks: z.number().int(), suit: suit.optional() }),
  z.object({ type: z.literal('pass') }),
  z.object({ type: z.literal('trump'), suit }),
  z.object({ type: z.literal('play'), card: z.number().int().min(0).max(51) }),
]);
const helloSchema = z.object({
  token: z.string().max(100).optional(),
  // Control and text-direction characters could disguise a name or break the layout.
  nickname: z.string().max(200).transform((s) =>
    [...s.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NICKNAME_MAX).join('').trim()).pipe(z.string().min(1)),
  avatar: z.number().int().min(0).max(AVATAR_COUNT - 1),
});

const MATCHMAKING: RoomSettings = { config: DEFAULT_CONFIG, turnSeconds: 20, botLevel: 'medium', reactions: true };

type GameSocket = Socket<ClientEvents, ServerEvents>;
interface Session {
  player: Player;
  socket: GameSocket | null;
  room: Room | null;
  lastReaction: number;
}

export interface AppOptions {
  store: Store;
  origin?: string;
  webDir?: string;
  pace?: Partial<RoomPace>;
  /** Messages per second each connection may send, with short bursts of 30. */
  rate?: number;
}

export function createApp({ store, origin, webDir, pace, rate = 10 }: AppOptions) {
  const web = express();
  web.disable('x-powered-by');
  web.get('/healthz', (_req, res) => void res.json({ ok: true, rooms: rooms.size, players: online() }));
  if (webDir && existsSync(webDir)) {
    web.use(express.static(webDir, {
      setHeaders: (res, file) => {
        const hashed = file.includes(`${path.sep}assets${path.sep}`);
        res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    }));
    web.get(/^\/(?!socket\.io).*/, (_req, res) => res.sendFile(path.join(webDir, 'index.html')));
  }

  const http: HttpServer = createServer(web);
  const io = new Server<ClientEvents, ServerEvents>(http, {
    cors: origin ? { origin: origin.split(',').map((s) => s.trim()) } : undefined,
    maxHttpBufferSize: 10_000,
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });

  const sessions = new Map<string, Session>();
  const rooms = new Map<string, Room>();
  let queue: string[] = [];
  const online = () => [...sessions.values()].filter((s) => s.socket).length;
  const roomPace = { ...DEFAULT_PACE, ...pace };

  function openRoom(kind: Room['kind'], settings: RoomSettings): Room {
    let code: string;
    do code = String(randomInt(100_000, 1_000_000));
    while (rooms.has(code));
    const room = new Room(code, kind, settings, {
      room: (id, snap) => sessions.get(id)?.socket?.emit('room', snap),
      game: (id, snap) => sessions.get(id)?.socket?.emit('game', snap),
      finished: (match) => void store.recordMatch(match).catch((e) => console.error('match not saved:', e)),
      empty: (r) => {
        rooms.delete(r.code);
        for (const id of r.playerIds()) release(id, 'closed');
      },
    }, roomPace);
    rooms.set(code, room);
    return room;
  }

  function release(playerId: string, reason?: 'kicked' | 'closed') {
    const s = sessions.get(playerId);
    if (!s) return;
    s.room = null;
    if (reason) s.socket?.emit('left', reason);
    if (!s.socket) sessions.delete(playerId);
  }

  function enter(s: Session, room: Room) {
    if (s.room && s.room !== room) leaveRoom(s);
    leaveQueue(s.player.id);
    room.join(s.player);
    s.room = room;
  }

  function leaveRoom(s: Session) {
    const room = s.room;
    if (!room) return;
    s.room = null;
    room.leave(s.player.id);
  }

  function leaveQueue(id: string) {
    if (!queue.includes(id)) return;
    queue = queue.filter((q) => q !== id);
    announceQueue();
  }
  function announceQueue() {
    for (const id of queue) sessions.get(id)?.socket?.emit('queue', { waiting: queue.length });
  }
  function seatQueue(ids: string[]) {
    queue = queue.filter((q) => !ids.includes(q));
    const room = openRoom('public', MATCHMAKING);
    for (const id of ids) enter(sessions.get(id)!, room);
    room.startNow();
    announceQueue();
  }

  io.on('connection', (socket) => {
    let session: Session | null = null;
    let budget = 30;
    let refilled = Date.now();
    let badCodes = 0;

    /** Wraps every handler: rate limit, sign-in check, and rule errors turned into replies. */
    const handle = <T extends object>(ack: Ack<T> | undefined, signedIn: boolean, fn: () => T | void | Promise<T | void>) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const fail = (error: ErrorCode) => reply({ ok: false, error });
      const now = Date.now();
      budget = Math.min(30, budget + ((now - refilled) / 1000) * rate);
      refilled = now;
      if (budget < 1) return fail('TOO_FAST');
      budget--;
      if (signedIn && !session) return fail('NOT_SIGNED_IN');
      const run = async () => {
        try {
          reply({ ok: true, ...((await fn()) ?? {}) } as { ok: true } & T);
        } catch (e) {
          if (e instanceof RuleError || e instanceof RoomError) return fail(e.code);
          if (e instanceof z.ZodError) return fail('BAD_REQUEST');
          console.error(e);
          fail('SERVER_ERROR');
        }
      };
      void run();
    };
    const me = () => session!;
    const myRoom = () => {
      if (!me().room) throw new RoomError('NOT_IN_ROOM');
      return me().room!;
    };

    socket.on('hello', (req, ack) => handle(ack, false, async () => {
      const { token, nickname, avatar } = helloSchema.parse(req);
      const hash = (t: string) => createHash('sha256').update(t).digest('hex');
      let secret = token;
      let player = token ? await store.findPlayer(hash(token)) : null;
      if (!player) {
        secret = randomBytes(32).toString('hex');
        player = await store.createPlayer(hash(secret), nickname, avatar);
      } else if (player.nickname !== nickname || player.avatar !== avatar) {
        player = { ...player, nickname, avatar };
        await store.updatePlayer(player);
      }
      if (!socket.connected) return { token: secret!, playerId: player.id, room: null };
      const existing = sessions.get(player.id);
      if (existing?.socket && existing.socket !== socket) {
        existing.socket.emit('left', 'replaced');
        existing.socket.disconnect(true);
      }
      session = existing ?? { player, socket, room: null, lastReaction: 0 };
      session.player = player;
      session.socket = socket;
      sessions.set(player.id, session);
      session.room?.rename(player);
      session.room?.connection(player.id, true);
      return { token: secret!, playerId: player.id, room: session.room?.code ?? null };
    }));

    socket.on('room:create', (settings, ack) => handle(ack, true, () => {
      const room = openRoom('private', settingsSchema.parse(settings));
      enter(me(), room);
      return { code: room.code };
    }));
    socket.on('room:join', (code, ack) => handle(ack, true, () => {
      // Six digits could be guessed by trying them all, so wrong codes run out quickly.
      if (badCodes >= 15) throw new RoomError('TOO_FAST');
      const room = rooms.get(z.string().max(10).parse(code));
      if (!room || (room.kind === 'public' && me().room !== room)) {
        badCodes++;
        setTimeout(() => badCodes--, 60_000).unref();
        throw new RoomError('ROOM_NOT_FOUND');
      }
      enter(me(), room);
      return { code: room.code };
    }));
    socket.on('room:leave', (ack) => handle(ack, true, () => leaveRoom(me())));
    socket.on('room:seat', (to, ack) => handle(ack, true, () => myRoom().sit(me().player.id, seat.parse(to))));
    socket.on('room:partner', (s, ack) => handle(ack, true, () => myRoom().makePartner(me().player.id, seat.parse(s))));
    socket.on('room:kick', (s, ack) => handle(ack, true, () => release(myRoom().kick(me().player.id, seat.parse(s)), 'kicked')));
    socket.on('room:settings', (s, ack) => handle(ack, true, () => myRoom().configure(me().player.id, settingsSchema.parse(s))));
    socket.on('room:bot', (s, lv, ack) => handle(ack, true, () => myRoom().setBot(me().player.id, seat.parse(s), level.nullable().parse(lv))));
    socket.on('room:fill', (ack) => handle(ack, true, () => myRoom().fill(me().player.id)));
    socket.on('room:start', (ack) => handle(ack, true, () => myRoom().start(me().player.id)));

    socket.on('queue:join', (ack) => handle(ack, true, () => {
      const { id } = me().player;
      leaveRoom(me());
      if (!queue.includes(id)) queue.push(id);
      if (queue.length >= 4) seatQueue(queue.slice(0, 4));
      else announceQueue();
    }));
    socket.on('queue:leave', (ack) => handle(ack, true, () => leaveQueue(me().player.id)));
    socket.on('queue:bots', (ack) => handle(ack, true, () => {
      if (queue.includes(me().player.id)) seatQueue([me().player.id]);
    }));

    socket.on('game:act', (action, ack) => handle(ack, true, () => myRoom().act(me().player.id, actionSchema.parse(action))));
    socket.on('game:ready', (ack) => handle(ack, true, () => myRoom().ready(me().player.id)));
    socket.on('rematch', (yes, ack) => handle(ack, true, () => myRoom().voteRematch(me().player.id, z.boolean().parse(yes))));
    socket.on('react', (id, ack) => handle(ack, true, () => {
      const room = myRoom();
      if (!isReaction(id) || !room.allowsReactions) throw new RoomError('BAD_REQUEST');
      if (Date.now() - me().lastReaction < REACTION_COOLDOWN) throw new RoomError('TOO_FAST');
      me().lastReaction = Date.now();
      const from = room.seatOf(me().player.id)!;
      for (const p of room.playerIds()) sessions.get(p)?.socket?.emit('reaction', { seat: from, id });
    }));
    socket.on('stats', (ack) => handle(ack, true, async () => ({ stats: await store.stats(me().player.id) })));

    socket.on('disconnect', () => {
      // A newer connection may already have taken this session over.
      if (!session || session.socket !== socket) return;
      session.socket = null;
      leaveQueue(session.player.id);
      if (session.room) session.room.connection(session.player.id, false);
      else sessions.delete(session.player.id);
    });
  });

  return {
    http,
    io,
    async close() {
      for (const room of [...rooms.values()]) room.close();
      await io.close();
      await store.close();
    },
  };
}
