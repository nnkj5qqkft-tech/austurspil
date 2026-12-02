import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser, type SessionUser } from "./auth";
import { errorResponse, forbidden, HttpError } from "./http";

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export interface Ctx {
  req: NextRequest;
  params: Record<string, string>;
  user: SessionUser | null;
  q: URLSearchParams;
}
export interface AuthedCtx extends Ctx {
  user: SessionUser;
}
type Handler = (ctx: Ctx) => Promise<unknown>;
interface RouteDef {
  method: Method;
  parts: string[];
  handler: Handler;
  auth?: boolean;
  role?: "moderator" | "admin";
}

export class Router {
  private routes: RouteDef[] = [];

  private add(method: Method, path: string, handler: Handler, opts: { auth?: boolean; role?: "moderator" | "admin" } = {}) {
    this.routes.push({ method, parts: path.split("/").filter(Boolean), handler, ...opts });
    return this;
  }
  get(path: string, h: (c: Ctx) => Promise<unknown>) {
    return this.add("GET", path, h);
  }
  /** Public route with any method (used for login/register/logout). */
  open(method: Method, path: string, h: (c: Ctx) => Promise<unknown>) {
    return this.add(method, path, h);
  }
  /** Authenticated routes. */
  authed(method: Method, path: string, h: (c: AuthedCtx) => Promise<unknown>) {
    return this.add(method, path, h as Handler, { auth: true });
  }
  admin(method: Method, path: string, h: (c: AuthedCtx) => Promise<unknown>, role: "moderator" | "admin" = "admin") {
    return this.add(method, path, h as Handler, { auth: true, role });
  }
  merge(other: Router) {
    this.routes.push(...other.routes);
    return this;
  }

  private match(method: string, segs: string[]) {
    let methodMismatch = false;
    for (const r of this.routes) {
      if (r.parts.length !== segs.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      for (let i = 0; i < r.parts.length; i++) {
        const p = r.parts[i];
        if (p.startsWith(":")) params[p.slice(1)] = decodeURIComponent(segs[i]);
        else if (p !== segs[i]) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      if (r.method !== method) {
        methodMismatch = true;
        continue;
      }
      return { route: r, params };
    }
    return methodMismatch ? "method" : null;
  }

  async handle(req: NextRequest, segs: string[]) {
    try {
      const m = this.match(req.method, segs);
      if (m === null) throw new HttpError(404, "Unknown API endpoint.", "NOT_FOUND");
      if (m === "method") throw new HttpError(405, "Method not allowed.", "METHOD");
      if (req.method !== "GET") {
        const origin = req.headers.get("origin");
        const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
        const okOrigin = origin ? safeHost(origin) === host : req.headers.get("sec-fetch-site") !== "cross-site";
        if (!okOrigin) throw new HttpError(403, "Cross-site request blocked.", "CSRF");
      }
      const user = await getSessionUser();
      const { route, params } = m;
      if ((route.auth || route.role) && !user) throw new HttpError(401, "Please sign in to continue.", "UNAUTHENTICATED");
      if (route.role && user) {
        const ok = route.role === "moderator" ? user.role !== "user" : user.role === "admin";
        if (!ok) throw forbidden();
      }
      const out = await route.handler({ req, params, user, q: req.nextUrl.searchParams });
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      return errorResponse(e);
    }
  }
}

function safeHost(origin: string) {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

export const int = (v: string | null | undefined, name = "id") => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Invalid ${name}.`, "VALIDATION");
  return n;
};
