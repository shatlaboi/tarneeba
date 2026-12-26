# Tarneeba – طرنيبة

Tarneeb for four, in Arabic and English. Play offline against bots, or online in real time with friends.

## Run it

You need Node.js 22.12 or newer.

```bash
npm install
npm run dev        # web app on http://localhost:5173, game server on :3001
```

Without a database everything works, but online profiles and statistics are forgotten when the server stops.

To run it the way it runs in production:

```bash
npm run build
npm start          # one server for app and game: http://localhost:3001
```

To play from phones on the same Wi‑Fi, open `http://<your computer's IP>:3001`. Installing the app and playing it with no connection need HTTPS, so those work once it is deployed (or on `localhost`).

## Database

**Supabase**

1. Create a project, then open **Connect** and copy the *Session pooler* connection string.
2. Copy `apps/server/.env.example` to `apps/server/.env` and set:
   ```
   DATABASE_URL=postgresql://postgres.xxxx:PASSWORD@...pooler.supabase.com:5432/postgres
   DATABASE_SSL=true
   ```
3. Start the server. It creates its tables by itself. `npm run db:migrate` does the same on demand, or paste `apps/server/db/schema.sql` into the SQL editor.

Row level security is switched on with no policies, so the tables cannot be read through Supabase's public API. Only the game server reaches them.

`DATABASE_SSL=true` encrypts the connection but does not check the server's certificate. To check it, put `sslmode=verify-full&sslrootcert=/path/to/ca.crt` in `DATABASE_URL` and leave `DATABASE_SSL` as `false`.

**Your own PostgreSQL (13+)**: set `DATABASE_URL=postgres://user:password@localhost:5432/tarneeba`.

**Docker**: `docker compose up --build` starts the app and a database together on port 3001.

## Deploy

### Cloudflare (free, no container)

`wrangler.jsonc` holds the whole set-up. In the Cloudflare dashboard, go to **Workers & Pages**, choose **Create application**, import this repository and press **Deploy**. Leave the build command empty and the deploy command as `npx wrangler deploy`. Later pushes to `main` deploy by themselves.

One Durable Object runs every room, and profiles and statistics are kept in its built-in database, so no Supabase is needed. Try it locally with `npm run dev:cloudflare`. A new deployment ends matches in progress.

### A container (Render, Railway, a VPS)

One container runs everything. Any host that runs a Dockerfile and supports WebSockets will do (Railway, Render, Fly.io, a VPS).

1. Push this folder to a Git repository and create a service from it. The host finds the `Dockerfile`.
2. Set `DATABASE_URL` (and `DATABASE_SSL=true` for Supabase). Set `PORT` only if the host asks for a specific one.
3. Use `/healthz` as the health check.

HTTPS is required for installing the app, and most hosts provide it.

**Web app on a separate static host:** build with `VITE_SERVER_URL=https://api.example.com npm run build -w @tarneeba/web`, upload `apps/web/dist`, and set `WEB_ORIGIN=https://game.example.com` on the server.

**Run one server instance.** Rooms live in that server's memory, so a second instance would not see them, and a restart ends matches in progress. Finished matches are safe in the database.

## Tests

```bash
npm test                # engine, bots, server and multiplayer
npm run typecheck
npm run simulate        # 200 full matches for every pairing of bot levels (slow: a few minutes)
TEST_DATABASE_URL=postgres://… npm test   # also tests the database code
```

The suite plays 1,500 complete matches, checking after every move that all 52 cards are present and nobody revoked. The multiplayer tests use real socket connections and confirm that no message ever contains another player's cards.

## How it is put together

| Folder | What it does |
| --- | --- |
| `packages/engine` | The rules, scoring, bots and table clock. No interface code, no dependencies. |
| `packages/protocol` | Every message between app and server, and the quick-chat phrases. |
| `apps/server` | Accounts, rooms, matchmaking, statistics. Checks every move with the engine. `hub.ts` is the game service; `app.ts` runs it on Node.js and `worker.ts` on Cloudflare. |
| `apps/web` | The React app. The same table screen draws bot games and online games. |

`TableRunner` in the engine drives a table (bots, timers, pauses). The browser runs it for bot games and the server runs it for online ones.

**Hidden cards.** The full state never leaves the machine running the table. `viewFor(state, seat)` removes the other hands, and both players' screens and bots receive only that view, so bots cannot cheat either.

**Bots.** *Easy* plays legally with random slips. *Medium* bids on hand strength and follows sound table habits. *Hard* counts cards, notes who has run out of a suit, reads the auction, then tries each candidate card on many imagined deals that fit those facts and picks the one worth most for the current contract and score.

### Rules decided where the brief left room

- After four passes the deal moves to the next player. Egyptian mode can keep the same dealer.
- A bid of 13 (13 diamonds in Egyptian mode) ends the auction, since nothing can beat it.
- Egyptian mode scores like classic: a bid of 1 is a contract for 7 tricks, worth the tricks taken.
- Defenders who take all 13 tricks score 13. The kaboot bonus belongs to the bidding side.
- Leaving an online match early counts as a loss and a bot takes the seat.
- A player who misses two turns in a row, or stays disconnected for 12 seconds, has legal moves made for them until they return.

### One-file version

`npm run build:single` writes `apps/web/dist-single/index.html`, a single file with bot games only.

## Licences

Card faces, avatars, icons and sounds were made for this project. The fonts, Alexandria and Aref Ruqaa, are under the SIL Open Font License.
