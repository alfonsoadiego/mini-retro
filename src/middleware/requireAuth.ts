import type { Context, Next } from "hono";
import { getCookie } from "hono/cookie";
import { verifySession, type SessionPayload } from "../auth/session.ts";
import { config } from "../config.ts";

// Extend Hono context with user info
declare module "hono" {
  interface ContextVariableMap {
    user: SessionPayload;
  }
}

export async function requireAuth(c: Context, next: Next) {
  const token = getCookie(c, "session");
  if (!token) {
    return c.json({ error: "Authentication required" }, 401);
  }

  const session = await verifySession(token);
  if (!session) {
    return c.json({ error: "Invalid or expired session" }, 401);
  }

  c.set("user", session);
  await next();
}

export async function requireAdmin(c: Context, next: Next) {
  const token = getCookie(c, "session");
  if (!token) {
    return c.json({ error: "Authentication required" }, 401);
  }

  const session = await verifySession(token);
  if (!session) {
    return c.json({ error: "Invalid or expired session" }, 401);
  }

  if (!session.roles.includes(config.adminRole)) {
    return c.json({ error: "Admin role required" }, 403);
  }

  c.set("user", session);
  await next();
}
