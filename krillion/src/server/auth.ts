import crypto from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { cache } from "react";
import { one, sql } from "./db";

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number, opts: crypto.ScryptOptions) => Promise<Buffer>;

export const SESSION_COOKIE = "kr_session";
const SESSION_DAYS = 30;

export interface SessionUser {
  id: string;
  email: string;
  username: string;
  role: "user" | "moderator" | "admin";
  onboarded: boolean;
  displayName: string;
  avatarUrl: string | null;
}

export async function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  const N = 16384, r = 8, p = 1;
  const key = await scrypt(pw, salt, 64, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(pw: string, stored: string) {
  const [alg, N, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt") return false;
  const expected = Buffer.from(hash, "base64");
  const key = await scrypt(pw, Buffer.from(salt, "base64"), expected.length, { N: +N, r: +r, p: +p });
  return crypto.timingSafeEqual(key, expected);
}

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export async function createSession(userId: string, userAgent: string | null) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await sql(`insert into sessions (id, user_id, expires_at, user_agent) values ($1, $2, $3, $4)`, [
    sha256(token),
    userId,
    expires,
    userAgent?.slice(0, 200) ?? null,
  ]);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await sql(`delete from sessions where id = $1`, [sha256(token)]);
  jar.delete(SESSION_COOKIE);
}

export async function destroyAllSessions(userId: string) {
  await sql(`delete from sessions where user_id = $1`, [userId]);
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await one<SessionUser & { last_seen_at: Date | null }>(
    `select u.id, u.email, u.username, u.role, u.onboarded, u.last_seen_at,
            coalesce(nullif(p.display_name, ''), u.username) as "displayName", p.avatar_url as "avatarUrl"
       from sessions s
       join users u on u.id = s.user_id
       left join user_profiles p on p.user_id = u.id
      where s.id = $1 and s.expires_at > now() and u.status = 'active'`,
    [sha256(token)],
  );
  if (!row) return null;
  if (!row.last_seen_at || Date.now() - new Date(row.last_seen_at).getTime() > 5 * 60_000) {
    sql(`update users set last_seen_at = now() where id = $1`, [row.id]).catch(() => {});
  }
  const { last_seen_at: _ignored, ...user } = row;
  void _ignored;
  return user;
});
