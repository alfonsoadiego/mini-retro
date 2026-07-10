import type { Context, Next } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { createSession } from "../auth/session.ts";
import { config } from "../config.ts";

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Stands in for the OIDC login when DEV_AUTH=true: mints the same signed
 * session cookie the Keycloak callback would, then redirects so the request
 * is retried with the cookie in place.
 *
 * `?dev_user=Bob` swaps identity, which is how you get a second person on a
 * board without a second Keycloak account.
 */
export async function devAutoLogin(c: Context, next: Next) {
  if (!config.devAuth) return next();

  const requested = c.req.query("dev_user")?.trim();
  const hasSession = !!getCookie(c, "session");

  // Only intercept page navigations; API/WS calls keep their normal 401.
  const wantsHtml = c.req.header("accept")?.includes("text/html") ?? false;
  if (!wantsHtml || (hasSession && !requested)) return next();

  const name = requested || config.devUserName;
  const sub = requested ? `dev-${slug(name)}` : config.devUserSub;

  const token = await createSession({
    sub,
    name,
    email: `${slug(name)}@dev.local`,
    roles: [config.adminRole],
  });

  setCookie(c, "session", token, {
    httpOnly: true,
    secure: false,
    sameSite: "Lax",
    path: "/",
    maxAge: config.sessionTtlHours * 3600,
  });

  const url = new URL(c.req.url);
  url.searchParams.delete("dev_user");
  return c.redirect(url.pathname + url.search);
}
