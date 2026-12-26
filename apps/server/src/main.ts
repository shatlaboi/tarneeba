import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { PgStore } from './pgStore';
import { MemoryStore, type Store } from './store';

const { DATABASE_URL, DATABASE_SSL, PORT = '3001', WEB_ORIGIN } = process.env;

let store: Store;
if (DATABASE_URL) {
  const pgStore = new PgStore(DATABASE_URL, DATABASE_SSL === 'true');
  await pgStore.migrate();
  store = pgStore;
} else {
  console.warn('DATABASE_URL is not set: profiles and statistics will be lost when the server stops.');
  store = new MemoryStore();
}

const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
const app = createApp({ store, origin: WEB_ORIGIN, webDir });
app.http.listen(Number(PORT), () => console.log(`Tarneeba is running on http://localhost:${PORT}`));

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().finally(() => process.exit(0)));
}
