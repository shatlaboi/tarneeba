type Handler = (...args: never[]) => void;

/**
 * A small stand-in for the Socket.IO client, used by the Cloudflare build. It has the parts
 * online.ts needs: named events, answered messages, a heartbeat and automatic reconnection.
 */
export class WsClient {
  connected = false;
  private ws: WebSocket | null = null;
  private wanted = false;
  private tries = 0;
  private nextId = 1;
  private waiting = new Map<number, (answer: unknown) => void>();
  private handlers = new Map<string, Handler[]>();
  private beat: ReturnType<typeof setInterval> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private heard = 0;

  constructor(private readonly url: string) {
    // Phones suspend hidden pages: check the line at once when the player returns.
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && this.wake());
    addEventListener('online', () => this.wake());
    addEventListener('offline', () => this.drop());
  }

  on(event: string, fn: Handler) {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), fn]);
  }
  once(event: string, fn: Handler) {
    const run: Handler = (...args) => {
      this.off(event, run);
      fn(...args);
    };
    this.on(event, run);
  }
  off(event: string, fn: Handler) {
    this.handlers.set(event, (this.handlers.get(event) ?? []).filter((h) => h !== fn));
  }
  private fire(event: string, ...args: unknown[]) {
    for (const fn of this.handlers.get(event) ?? []) (fn as (...a: unknown[]) => void)(...args);
  }

  connect() {
    this.wanted = true;
    this.open();
  }
  disconnect() {
    this.wanted = false;
    this.drop('io client disconnect');
  }

  timeout(ms: number) {
    return {
      emitWithAck: (event: string, ...args: unknown[]) =>
        new Promise<unknown>((resolve, reject) => {
          if (!this.connected) return reject(new Error('offline'));
          const id = this.nextId++;
          const timer = setTimeout(() => {
            this.waiting.delete(id);
            reject(new Error('no answer'));
          }, ms);
          this.waiting.set(id, (answer) => {
            clearTimeout(timer);
            resolve(answer);
          });
          this.ws!.send(JSON.stringify([id, event, ...args]));
        }),
    };
  }

  private open() {
    if (this.ws || !this.wanted) return;
    if (this.retry) clearTimeout(this.retry);
    const ws = new WebSocket(this.url);
    this.ws = ws;
    const giveUp = setTimeout(() => ws === this.ws && !this.connected && this.drop(), 7000);
    ws.onopen = () => {
      if (ws !== this.ws) return;
      clearTimeout(giveUp);
      this.connected = true;
      this.tries = 0;
      this.heard = Date.now();
      this.beat = setInterval(() => this.check(), 10_000);
      this.fire('connect');
    };
    ws.onmessage = (e) => {
      if (ws !== this.ws) return;
      this.heard = Date.now();
      if (e.data === 'pong') return;
      const [event, ...args] = JSON.parse(e.data as string);
      if (event !== 0) return this.fire(event, ...args);
      this.waiting.get(args[0])?.(args[1]);
      this.waiting.delete(args[0]);
    };
    ws.onclose = () => ws === this.ws && this.drop();
  }

  private check() {
    if (Date.now() - this.heard > 21_000) return this.drop();
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send('ping');
  }

  private wake() {
    if (!this.wanted) return;
    if (!this.connected) {
      this.tries = 0;
      return this.open();
    }
    const before = this.heard;
    this.ws!.send('ping');
    setTimeout(() => this.connected && this.heard === before && this.drop(), 4000);
  }

  private drop(reason = 'transport close') {
    const { ws, connected } = this;
    if (!ws) return;
    this.ws = null;
    this.connected = false;
    if (this.beat) clearInterval(this.beat);
    ws.close();
    if (connected) this.fire('disconnect', reason);
    else this.fire('connect_error');
    if (this.wanted) this.retry = setTimeout(() => this.open(), Math.min(4000, 500 * 2 ** this.tries++));
  }
}
