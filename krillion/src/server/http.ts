import { ZodError, type ZodType } from "zod";
import { sql } from "./db";

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export const bad = (msg: string, code?: string) => new HttpError(400, msg, code);
export const notFound = (msg = "Not found") => new HttpError(404, msg, "NOT_FOUND");
export const forbidden = (msg = "You don't have permission to do that.") => new HttpError(403, msg, "FORBIDDEN");

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) {
    return Response.json({ error: e.message, code: e.code }, { status: e.status });
  }
  if (e instanceof ZodError) {
    const first = e.issues[0];
    const where = first?.path?.length ? `${first.path.join(".")}: ` : "";
    return Response.json({ error: `${where}${first?.message ?? "Invalid input"}`, code: "VALIDATION" }, { status: 400 });
  }
  const err = e as { code?: string; message?: string; constraint?: string };
  if (err?.code === "23505") return Response.json({ error: "That already exists.", code: "CONFLICT" }, { status: 409 });
  if (err?.code === "23514") return Response.json({ error: "Some values are out of range.", code: "VALIDATION" }, { status: 400 });
  console.error("[api] unhandled", e);
  return Response.json({ error: "Something went wrong on our side. Please try again.", code: "INTERNAL" }, { status: 500 });
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw bad("Request body must be JSON.");
  }
  return schema.parse(json);
}

/** Fixed-window rate limiting for anti-spam. Throws 429 when exceeded. */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const rows = await sql<{ count: number }>(
    `insert into rate_limits (key, window_start, count) values ($1, now(), 1)
     on conflict (key) do update set
       count = case when rate_limits.window_start < now() - make_interval(secs => $2) then 1 else rate_limits.count + 1 end,
       window_start = case when rate_limits.window_start < now() - make_interval(secs => $2) then now() else rate_limits.window_start end
     returning count`,
    [key, windowSec],
  );
  if ((rows[0]?.count ?? 0) > limit) {
    throw new HttpError(429, "You're doing that too often. Please wait a moment and try again.", "RATE_LIMITED");
  }
}
