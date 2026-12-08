/**
 * In-browser API router. The UI calls api("/path") and this dispatches to the data layer
 * directly — no network, no server. Responses keep the same JSON shapes the UI expects.
 */
import { getSessionUser, type SessionUser } from "./auth";
import { errorResponse, forbidden, HttpError } from "./http";

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export interface Ctx {
  req: Request;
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
  open(method: Method, path: string, h: (c: Ctx) => Promise<unknown>) {
    return this.add(method, path, h);
  }
  authed(method: Method, path: string, h: (c: AuthedCtx) => Promise<unknown>) {
    return this.add(method, path, h as Handler, { auth: true });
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

  async handle(req: Request): Promise<Response> {
    try {
      const url = new URL(req.url);
      const segs = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
      const m = this.match(req.method, segs);
      if (m === null) throw new HttpError(404, "Unknown API endpoint.", "NOT_FOUND");
      if (m === "method") throw new HttpError(405, "Method not allowed.", "METHOD");
      const user = await getSessionUser();
      const { route, params } = m;
      if ((route.auth || route.role) && !user) throw new HttpError(401, "Set up your profile to continue.", "UNAUTHENTICATED");
      if (route.role && user?.role !== "admin") throw forbidden();
      const out = await route.handler({ req, params, user, q: url.searchParams });
      if (out instanceof Response) return out;
      return Response.json(out ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  }
}

export const int = (v: string | null | undefined, name = "id") => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Invalid ${name}.`, "VALIDATION");
  return n;
};
