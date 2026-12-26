import { DurableObject } from 'cloudflare:workers';
import { createHub, type Connection } from './hub';
import { SqliteStore } from './sqliteStore';

interface Env {
  TABLES: DurableObjectNamespace<Tables>;
  ASSETS: Fetcher;
}

/**
 * The Cloudflare version. Static files are served by Cloudflare itself; `/ws` goes to one
 * Durable Object that holds every room, exactly as the Node.js server does.
 */
export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/ws' && pathname !== '/healthz') return env.ASSETS.fetch(request);
    return env.TABLES.get(env.TABLES.idFromName('main'), { locationHint: 'weur' }).fetch(request);
  },
} satisfies ExportedHandler<Env>;

/** The browser sends "ping" every 10 seconds; silence for this long means it has gone. */
const SILENCE = 25_000;

export class Tables extends DurableObject<Env> {
  private hub = createHub({ store: new SqliteStore(this.ctx.storage) });
  private lines = new Set<Line>();
  private watch: ReturnType<typeof setInterval> | null = null;

  fetch(request: Request): Response {
    if (new URL(request.url).pathname === '/healthz') return Response.json({ ok: true, ...this.hub.counts() });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    const line = new Line(server, () => {
      this.lines.delete(line);
      if (!this.lines.size && this.watch) {
        clearInterval(this.watch);
        this.watch = null;
      }
    });
    this.lines.add(line);
    this.watch ??= setInterval(() => {
      for (const l of [...this.lines]) if (Date.now() - l.heard > SILENCE) l.disconnect();
    }, 5000);
    this.hub.connect(line);
    return new Response(null, { status: 101, webSocket: client });
  }
}

/** Gives a plain WebSocket the few Socket.IO features the game uses. Messages are JSON arrays. */
class Line implements Connection {
  connected = true;
  heard = Date.now();
  private handlers = new Map<string, (...args: never[]) => void>();

  constructor(private readonly ws: WebSocket, private readonly onClose: () => void) {
    ws.addEventListener('message', (e) => this.receive(e.data));
    ws.addEventListener('close', () => this.end());
    ws.addEventListener('error', () => this.end());
  }

  on(event: string, handler: (...args: never[]) => void) {
    this.handlers.set(event, handler);
  }
  emit(event: string, ...args: unknown[]) {
    this.send([event, ...args]);
  }
  disconnect() {
    try {
      this.ws.close(1000);
    } catch {
      /* already closed */
    }
    this.end();
  }

  private send(message: unknown[]) {
    if (!this.connected) return;
    try {
      this.ws.send(JSON.stringify(message));
    } catch {
      this.end();
    }
  }

  private receive(data: unknown) {
    this.heard = Date.now();
    if (data === 'ping') return this.ws.send('pong');
    if (typeof data !== 'string' || data.length > 10_000) return;
    let message: unknown;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    // [id, event, ...arguments]; the reply goes back as [0, id, answer].
    if (!Array.isArray(message) || typeof message[0] !== 'number' || message[1] === 'disconnect') return;
    const [id, event, ...args] = message;
    const handler = this.handlers.get(String(event)) as ((...a: unknown[]) => void) | undefined;
    // Pad missing arguments, so the reply function always lands in the last position.
    if (handler) handler(...args.slice(0, Math.max(0, handler.length - 1)), ...Array(Math.max(0, handler.length - 1 - args.length)).fill(undefined), (answer: unknown) => this.send([0, id, answer]));
  }

  private end() {
    if (!this.connected) return;
    this.connected = false;
    (this.handlers.get('disconnect') as (() => void) | undefined)?.();
    this.onClose();
  }
}
