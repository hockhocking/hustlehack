import path from 'node:path';
import { createApp } from './app.js';
import { createStore } from './store.js';

const PORT = Number(process.env.PORT ?? 4000);
const DATABASE_URL = process.env.DATABASE_URL;
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? '*';

const localFilePath = path.resolve(process.cwd(), 'data/local-store.json');
const store = createStore({
  databaseUrl: DATABASE_URL,
  localFilePath: DATABASE_URL ? null : localFilePath,
});

const app = createApp(store, CORS_ORIGIN);

app.listen(PORT, () => {
  console.log(
    `[hustlehack-api] listening on http://localhost:${PORT} (storage: ${store.mode})`
  );
});
