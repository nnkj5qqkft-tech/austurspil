/**
 * Database access. Uses embedded PostgreSQL (PGlite, persisted to ./.data/pglite) by default,
 * or a real Postgres server (e.g. Supabase) when DATABASE_URL is set. Both run the same SQL
 * migrations from db/migrations.
 */
import fs from "node:fs";
import path from "node:path";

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

async function createPglite(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");
  const { fuzzystrmatch } = await import("@electric-sql/pglite/contrib/fuzzystrmatch");
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite");
  if (!dir.startsWith("memory://")) fs.mkdirSync(dir, { recursive: true });
  const parsers = {
    [INT8]: (v: string) => Number(v),
    [NUMERIC]: (v: string) => parseFloat(v),
    [DATE]: (v: string) => v,
  };
  const pg = await PGlite.create(dir, { extensions: { pg_trgm, fuzzystrmatch }, parsers });
  return {
    async query<T>(text: string, params: unknown[] = []) {
      const r = await pg.query<T>(text, params);
      return r.rows;
    },
    async exec(text: string) {
      await pg.exec(text);
    },
    async transaction<T>(fn: (q: Querier) => Promise<T>) {
      return pg.transaction(async (tx) =>
        fn({
          async query<R>(text: string, params: unknown[] = []) {
            const r = await tx.query<R>(text, params);
            return r.rows;
          },
        }),
      );
    },
  };
}

async function createPg(url: string): Promise<Db> {
  const pgmod = await import("pg");
  const pg = pgmod.default ?? pgmod;
  pg.types.setTypeParser(INT8, (v: string) => Number(v));
  pg.types.setTypeParser(NUMERIC, (v: string) => parseFloat(v));
  pg.types.setTypeParser(DATE, (v: string) => v);
  const pool = new pg.Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX || 10),
    ssl: process.env.DATABASE_SSL === "false" ? undefined : url.includes("localhost") ? undefined : { rejectUnauthorized: false },
  });
  return {
    async query<T>(text: string, params: unknown[] = []) {
      const r = await pool.query(text, params as unknown[]);
      return r.rows as T[];
    },
    async exec(text: string) {
      await pool.query(text);
    },
    async transaction<T>(fn: (q: Querier) => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn({
          async query<R>(text: string, params: unknown[] = []) {
            const r = await client.query(text, params as unknown[]);
            return r.rows as R[];
          },
        });
        await client.query("commit");
        return out;
      } catch (e) {
        await client.query("rollback");
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

async function migrate(db: Db) {
  await db.exec(`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
  const dir = path.join(process.cwd(), "db", "migrations");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const done = new Set((await db.query<{ name: string }>(`select name from schema_migrations`)).map((r) => r.name));
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), "utf8");
    await db.exec(`begin;\n${sql}\n;insert into schema_migrations(name) values ('${f.replace(/'/g, "")}');\ncommit;`);
    console.log(`[db] applied migration ${f}`);
  }
}

const g = globalThis as unknown as { __krillionDb?: Promise<Db> };

function getDb(): Promise<Db> {
  if (!g.__krillionDb) {
    g.__krillionDb = (async () => {
      const url = process.env.DATABASE_URL;
      const db = url ? await createPg(url) : await createPglite();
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
