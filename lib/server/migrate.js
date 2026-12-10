// `npm run db:migrate`: apply db/schema.sql (idempotent) to DATABASE_URL.
// Without DATABASE_URL it checks the schema against a throwaway in-memory PGlite.
import { pathToFileURL } from 'node:url';
import { applySchema, createNeonDb, createPgliteDb } from './db.js';
import { databaseUrl } from './env.js';

export async function migrate() {
  const url = databaseUrl();
  if (url) {
    const db = await createNeonDb(url);
    const n = await applySchema(db);
    return { target: 'neon', statements: n };
  }
  const db = await createPgliteDb(); // createPgliteDb applies the schema itself
  await db.close?.();
  return { target: 'pglite', statements: null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = databaseUrl();
  console.log(url ? 'Applying db/schema.sql to DATABASE_URL...' : 'DATABASE_URL is not set: checking db/schema.sql against an in-memory database...');
  migrate()
    .then((r) => {
      console.log(r.target === 'neon' ? `Done. ${r.statements} statements applied.` : 'Schema is valid. Set DATABASE_URL to apply it to Neon.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err?.message || err);
      process.exit(1);
    });
}
