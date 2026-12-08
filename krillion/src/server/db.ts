/**
 * Database access. Krillion runs entirely in the browser: PostgreSQL (PGlite, compiled to
 * WebAssembly) persisted in IndexedDB. Tests run the same code with an in-memory database.
 * Migrations are bundled from db/migrations by scripts/gen-migrations.mjs.
 */
import { MIGRATIONS } from "./migrations.gen";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

export interface Querier {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
}

interface Db extends Querier {
  exec(text: string): Promise<void>;
  transaction<T>(fn: (q: Querier) => Promise<T>): Promise<T>;
}

const INT8 = 20;
const NUMERIC = 1700;
const DATE = 1082;

export const DB_NAME = "krillion";

async function create(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");
  const { fuzzystrmatch } = await import("@electric-sql/pglite/contrib/fuzzystrmatch");
  const dir = typeof window === "undefined" ? process.env.PGLITE_DIR || "memory://" : `idb://${DB_NAME}`;
  const parsers = {
    [INT8]: (v: string) => Number(v),
    [NUMERIC]: (v: string) => parseFloat(v),
    [DATE]: (v: string) => v,
  };
  const pg = await PGlite.create(dir, { extensions: { pg_trgm, fuzzystrmatch }, parsers, relaxedDurability: true });
  return {
    async query<T>(text: string, params: unknown[] = []) {
      return (await pg.query<T>(text, params)).rows;
    },
    async exec(text: string) {
      await pg.exec(text);
    },
    async transaction<T>(fn: (q: Querier) => Promise<T>) {
      return pg.transaction(async (tx) =>
        fn({
          async query<R>(text: string, params: unknown[] = []) {
            return (await tx.query<R>(text, params)).rows;
          },
        }),
      );
    },
  };
}

async function migrate(db: Db) {
  await db.exec(`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
  const done = new Set((await db.query<{ name: string }>(`select name from schema_migrations`)).map((r) => r.name));
  for (const m of MIGRATIONS) {
    if (done.has(m.name)) continue;
    await db.exec(`begin;\n${m.sql}\n;insert into schema_migrations(name) values ('${m.name.replace(/'/g, "")}');\ncommit;`);
  }
}

const g = globalThis as unknown as { __krillionDb?: Promise<Db> };

function getDb(): Promise<Db> {
  if (!g.__krillionDb) {
    g.__krillionDb = (async () => {
      const db = await create();
      await migrate(db);
      return db;
    })();
    g.__krillionDb.catch(() => {
      g.__krillionDb = undefined;
    });
  }
  return g.__krillionDb;
}

export async function sql<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await getDb()).query<T>(text, params);
}

export async function one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await sql<T>(text, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (q: Querier) => Promise<T>): Promise<T> {
  return (await getDb()).transaction(fn);
}

/** Deletes the whole local database (Settings → Reset). */
export async function destroyDatabase() {
  g.__krillionDb = undefined;
  await new Promise<void>((resolve) => {
    const r = indexedDB.deleteDatabase(`/pglite/${DB_NAME}`);
    r.onsuccess = r.onerror = r.onblocked = () => resolve();
  });
}
