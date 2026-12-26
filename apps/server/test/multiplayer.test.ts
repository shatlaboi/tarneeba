import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { chooseAction, DEFAULT_CONFIG, type PlayerAction, type Seat } from '@tarneeba/engine';
import type { ClientEvents, GameSnapshot, HelloReply, PlayerStats, RoomSettings, RoomSnapshot, ServerEvents } from '@tarneeba/protocol';
import { createApp } from '../src/app';
import { MemoryStore } from '../src/store';

const FAST = { botMin: 0, botMax: 0, deal: 0, trick: 0, redeal: 0, hand: 20, turn: 5000, awayTurn: 0 };
const settings: RoomSettings = { config: { ...DEFAULT_CONFIG, target: 31 }, turnSeconds: 20, botLevel: 'medium', reactions: true };

let app: ReturnType<typeof createApp>;
let url: string;
let clients: Client[] = [];

type Reply = { ok: true; [k: string]: unknown } | { ok: false; error: string };

/** A real socket client that records everything the server ever sends it. */
class Client {
  socket: Socket<ServerEvents, ClientEvents>;
  room: RoomSnapshot | null = null;
  game: GameSnapshot | null = null;
  games: GameSnapshot[] = [];
  raw: string[] = [];
  left: string | null = null;
  reactions: { seat: Seat; id: string }[] = [];
  waiting = 0;
  constructor(readonly name: string, public token?: string) {
    this.socket = io(url, { transports: ['websocket'], reconnection: false, forceNew: true });
    this.socket.on('room', (r) => (this.room = r));
    this.socket.on('game', (g) => { this.game = g; this.games.push(g); });
    this.socket.on('left', (r) => (this.left = r));
    this.socket.on('reaction', (r) => this.reactions.push(r));
    this.socket.on('queue', (q) => (this.waiting = q.waiting));
    this.socket.onAny((...args) => this.raw.push(JSON.stringify(args)));
    clients.push(this);
  }
  call(event: keyof ClientEvents, ...args: unknown[]): Promise<Reply> {
    return (this.socket as unknown as { emitWithAck(e: string, ...a: unknown[]): Promise<Reply> }).emitWithAck(event, ...args);
  }
  async hello() {
    const r = (await this.call('hello', { token: this.token, nickname: this.name, avatar: 1 })) as unknown as HelloReply & { ok: true };
    expect(r.ok).toBe(true);
    this.token = r.token;
    return r;
  }
  /** Answers every turn the way a person would, from this client's own view only. */
  autoplay() {
    const move = () => {
      const g = this.game;
      if (!g || g.view.turn !== g.view.seat || !['bidding', 'trump', 'playing'].includes(g.view.phase)) return;
      void this.call('game:act', chooseAction(g.view, 'medium')).catch(() => {}); // the socket may close mid-move
    };
    this.socket.on('game', move);
    move();
  }
}

async function until(check: () => unknown, what: string, ms = 15_000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}
async function join(name: string, code?: string) {
  const c = new Client(name);
  await c.hello();
  if (code) expect(await c.call('room:join', code)).toMatchObject({ ok: true });
  return c;
}
async function fullTable() {
  const host = await join('Host');
  const { code } = (await host.call('room:create', settings)) as unknown as { code: string };
  const others = [await join('B', code), await join('C', code), await join('D', code)];
  await until(() => host.room?.seats.every((s) => s.name), 'full table');
  return { host, code, all: [host, ...others] };
}

async function boot(timing: object = FAST) {
  app = createApp({ store: new MemoryStore(), rate: 1000, pace: { timing, awayAfter: 40, lobbyHold: 150, emptyHold: 300 } });
  await new Promise<void>((r) => app.http.listen(0, r));
  url = `http://localhost:${(app.http.address() as AddressInfo).port}`;
}
beforeEach(async () => {
  clients = [];
  await boot();
});
afterEach(async () => {
  for (const c of clients) c.socket.disconnect();
  await app.close();
});

describe('rooms', () => {
  it('have a six-digit code, and friends join opposite the host first', async () => {
    const host = await join('Host');
    const { code } = (await host.call('room:create', settings)) as unknown as { code: string };
    expect(code).toMatch(/^\d{6}$/);
    const friend = await join('Friend', code);
    await until(() => friend.room, 'room');
    expect(friend.room!.you).toBe((host.room!.you + 2) % 4);
    expect(await friend.call('room:join', '000000')).toEqual({ ok: false, error: 'ROOM_NOT_FOUND' });
  });
  it('let players change seat and let only the host configure, pair, remove and start', async () => {
    const { host, all, code } = await fullTable();
    const [, b, c, d] = all;
    expect(await b.call('room:settings', settings)).toEqual({ ok: false, error: 'HOST_ONLY' });
    expect(await b.call('room:seat', host.room!.you)).toEqual({ ok: false, error: 'SEAT_TAKEN' });
    const target = d.room!.you;
    await host.call('room:partner', target);
    await until(() => d.room!.you === (host.room!.you + 2) % 4, 'new partner');
    const fifth = await join('E');
    expect(await fifth.call('room:join', code)).toEqual({ ok: false, error: 'ROOM_FULL' });
    await host.call('room:kick', c.room!.you);
    await until(() => c.left, 'kick');
    expect(c.left).toBe('kicked');
    expect(await host.call('room:start')).toEqual({ ok: false, error: 'SEATS_EMPTY' });
    const empty = host.room!.seats.findIndex((s) => !s.name) as Seat;
    expect(await b.call('room:seat', empty)).toEqual({ ok: true });
    await host.call('room:fill');
    expect(await host.call('room:start')).toEqual({ ok: true });
  });
  it('pass the host role on and close when the last person leaves', async () => {
    const { host, all, code } = await fullTable();
    await host.call('room:leave');
    await until(() => all[1].room!.seats[all[1].room!.host].name !== 'Host', 'new host');
    for (const c of all.slice(1)) await c.call('room:leave');
    expect(await host.call('room:join', code)).toEqual({ ok: false, error: 'ROOM_NOT_FOUND' });
  });
  it('reject malformed messages without falling over', async () => {
    const c = await join('Tester');
    expect(await c.call('room:create', { config: { mode: 'poker' } })).toEqual({ ok: false, error: 'BAD_REQUEST' });
    expect(await c.call('game:act', { type: 'pass' })).toEqual({ ok: false, error: 'NOT_IN_ROOM' });
    const stranger = new Client('Nobody');
    expect(await stranger.call('room:join', '123456')).toEqual({ ok: false, error: 'NOT_SIGNED_IN' });
    expect(await stranger.call('hello', { nickname: '  \u202e ', avatar: 1 })).toEqual({ ok: false, error: 'BAD_REQUEST' });
  });
});

describe('a full online match', () => {
  it('stays in step for four people, never leaks a hidden card, and records everyone’s result', async () => {
    const { host, all } = await fullTable();
    all.forEach((c) => c.autoplay());
    await host.call('room:start');
    await until(() => all.every((c) => c.game?.view.phase === 'gameOver'), 'the match to end', 40_000);

    // Same public state for everyone at every version.
    const byVersion = new Map<number, string>();
    for (const c of all) {
      for (const { view } of c.games) {
        const { seat: _s, hand: _h, ...open } = view;
        const text = JSON.stringify(open);
        const key = view.version;
        if (byVersion.has(key)) expect(text).toBe(byVersion.get(key));
        else byVersion.set(key, text);
      }
    }
    // At each version a client holds its own cards only, and no message has a "hands" field.
    for (const c of all) {
      expect(c.raw.some((m) => m.includes('"hands"'))).toBe(false);
      for (const { view } of c.games) {
        expect(view.hand.length).toBe(view.handCounts[view.seat]);
        const shown = view.hand.length + view.trick.length + view.tricks.length * 4;
        const hidden = view.handCounts.reduce((a, b) => a + b, 0) - view.hand.length;
        expect(shown + hidden).toBe(52);
      }
    }
    const { winner, results } = host.game!.view;
    let bids = 0;
    for (const c of all) {
      const { stats } = (await c.call('stats')) as unknown as { stats: PlayerStats };
      const won = c.game!.view.seat % 2 === winner;
      expect(stats).toMatchObject({ games: 1, wins: won ? 1 : 0, losses: won ? 0 : 1, bestStreak: won ? 1 : 0 });
      expect(stats.history[0]).toMatchObject({ won, hands: results.length });
      bids += stats.bidsMade + stats.bidsFailed;
    }
    expect(bids).toBe(results.length);
  });

  it('rejects illegal and out-of-turn moves on the server', async () => {
    const { host, all } = await fullTable();
    await host.call('room:start');
    await until(() => all.every((c) => c.game), 'deal');
    const on = all.find((c) => c.game!.view.turn === c.game!.view.seat)!;
    const off = all.find((c) => c !== on)!;
    const act = (c: Client, a: PlayerAction) => c.call('game:act', a);
    expect(await act(off, { type: 'bid', tricks: 9 })).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
    expect(await act(on, { type: 'bid', tricks: 40 })).toEqual({ ok: false, error: 'BID_RANGE' });
    expect(await act(on, { type: 'bid', tricks: 13 })).toEqual({ ok: true });
    expect(await act(on, { type: 'trump', suit: 1 })).toEqual({ ok: true });
    const stolen = Array.from({ length: 52 }, (_, i) => i).find((x) => !on.game!.view.hand.includes(x))!;
    expect(await act(on, { type: 'play', card: stolen })).toEqual({ ok: false, error: 'CARD_NOT_HELD' });
  });
});

describe('dropped connections', () => {
  it('return to the same seat and hand with the saved token', async () => {
    await app.close();
    await boot({ ...FAST, turn: 60_000 });
    const { host, all, code } = await fullTable();
    await host.call('room:start');
    await until(() => all.every((c) => c.game), 'deal');
    const lost = all.find((c) => c.game!.view.turn !== c.game!.view.seat)!;
    const { seat, hand } = lost.game!.view;
    lost.socket.disconnect();
    const watcher = all.find((c) => c !== lost)!;
    await until(() => !watcher.room!.seats[seat].connected, 'drop to be noticed');
    const back = new Client(lost.name, lost.token);
    expect((await back.hello()).room).toBe(code);
    await until(() => back.game, 'state');
    expect(back.game!.view.seat).toBe(seat);
    expect(back.game!.view.hand).toEqual(hand);
    await until(() => watcher.room!.seats[seat].connected, 'return to be noticed');
  });
  it('have their turns played so the table never stalls', async () => {
    const { host, all } = await fullTable();
    all.slice(0, 3).forEach((c) => c.autoplay());
    await host.call('room:start');
    all[3].socket.disconnect();
    await until(() => host.game?.view.phase === 'gameOver', 'the match to end', 40_000);
  });
  it('move to the newest tab when the same player connects twice', async () => {
    const a = await join('Twin');
    const b = new Client('Twin', a.token);
    await b.hello();
    await until(() => a.left === 'replaced' && !a.socket.connected, 'old tab to close');
  });
  it('give leavers a loss and put a bot in their seat', async () => {
    const { host, all } = await fullTable();
    const quitter = all[1];
    await host.call('room:start');
    await until(() => quitter.game, 'deal');
    const { seat } = quitter.game!.view;
    await quitter.call('room:leave');
    await until(() => host.room!.seats[seat].bot, 'bot to sit down');
    all.filter((c) => c !== quitter).forEach((c) => c.autoplay());
    await until(() => host.game?.view.phase === 'gameOver', 'the match to end', 40_000);
    const { stats } = (await quitter.call('stats')) as unknown as { stats: PlayerStats };
    expect(stats).toMatchObject({ games: 1, wins: 0, losses: 1 });
  });
});

describe('matchmaking, rematch and reactions', () => {
  it('seats four strangers as soon as the fourth arrives', async () => {
    const four = [await join('A'), await join('B'), await join('C'), await join('D')];
    await four[0].call('queue:join');
    await four[1].call('queue:join');
    await until(() => four[0].waiting === 2, 'queue count');
    await four[2].call('queue:join');
    await four[3].call('queue:join');
    await until(() => four.every((c) => c.game), 'game');
    expect(new Set(four.map((c) => c.room!.code)).size).toBe(1);
    expect(new Set(four.map((c) => c.game!.view.seat)).size).toBe(4);
  });
  it('starts with bots when a waiting player asks for them', async () => {
    const a = await join('A');
    await a.call('queue:join');
    await a.call('queue:bots');
    await until(() => a.game, 'game');
    expect(a.room!.seats.filter((s) => s.bot)).toHaveLength(3);
  });
  it('needs every connected person to agree to a rematch', async () => {
    const host = await join('Host');
    const { code } = (await host.call('room:create', settings)) as unknown as { code: string };
    const pal = await join('Pal', code);
    await host.call('room:fill');
    host.autoplay();
    pal.autoplay();
    await host.call('room:start');
    await until(() => host.room?.stage === 'over', 'the match to end', 40_000);
    await host.call('rematch', true);
    expect(host.room!.stage).toBe('over');
    expect(host.room!.rematch.filter(Boolean)).toHaveLength(3);
    await pal.call('rematch', true);
    await until(() => host.room!.stage === 'playing', 'rematch');
    await until(() => host.game!.view.phase !== 'gameOver' && host.game!.view.scores[0] + host.game!.view.scores[1] < 31, 'fresh scores');
  });
  it('sends reactions to the table with a cooldown', async () => {
    const { all } = await fullTable();
    expect(await all[0].call('react', 'beast')).toEqual({ ok: true });
    expect(await all[0].call('react', 'beast')).toEqual({ ok: false, error: 'TOO_FAST' });
    expect(await all[1].call('react', '<b>hi</b>')).toEqual({ ok: false, error: 'BAD_REQUEST' });
    await until(() => all[3].reactions.length, 'reaction');
    expect(all[3].reactions).toEqual([{ seat: all[0].room!.you, id: 'beast' }]);
  });
});
