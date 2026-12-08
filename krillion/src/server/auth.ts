/**
 * Krillion is single-player in the browser: there's one local profile per browser, no passwords.
 * It acts as the "signed-in user" for every data-layer call.
 */
import { one, sql } from "./db";

export interface SessionUser {
  id: string;
  email: string;
  username: string;
  role: "user" | "moderator" | "admin";
  onboarded: boolean;
  displayName: string;
  avatarUrl: string | null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  return one<SessionUser>(
    `select u.id, u.email, u.username, u.role, u.onboarded,
            coalesce(nullif(p.display_name, ''), u.username) as "displayName", p.avatar_url as "avatarUrl"
       from users u left join user_profiles p on p.user_id = u.id
      order by u.created_at limit 1`,
  );
}

export async function createLocalUser(username: string) {
  if (await getSessionUser()) throw new Error("A profile already exists in this browser.");
  const u = await one<{ id: string }>(`insert into users (email, username, password_hash) values ($1, $2, 'local') returning id`, [
    `${username.toLowerCase()}@local`,
    username,
  ]);
  await sql(`insert into user_profiles (user_id, display_name) values ($1, $2)`, [u!.id, username]);
  await sql(`insert into user_preferences (user_id) values ($1)`, [u!.id]);
  return u!.id;
}
