import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server } from 'socket.io';
import type { ClientEvents, ServerEvents } from '@tarneeba/protocol';
import { createHub, type Connection, type HubOptions } from './hub';

export interface AppOptions extends HubOptions {
  origin?: string;
  webDir?: string;
}

/** The Node.js server: Express for the web app, Socket.IO for the game. */
export function createApp({ origin, webDir, ...options }: AppOptions) {
  const hub = createHub(options);
  const web = express();
  web.disable('x-powered-by');
  web.get('/healthz', (_req, res) => void res.json({ ok: true, ...hub.counts() }));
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
  io.on('connection', (socket) => hub.connect(socket as unknown as Connection));

  return {
    http,
    io,
    async close() {
      hub.close();
      await io.close();
      await options.store.close();
    },
  };
}
