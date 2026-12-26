import { PgStore } from './pgStore';

if (!process.env.DATABASE_URL) {
  console.error('Set DATABASE_URL first (see .env.example).');
  process.exit(1);
}
const store = new PgStore(process.env.DATABASE_URL, process.env.DATABASE_SSL === 'true');
await store.migrate();
await store.close();
console.log('Database is ready.');
