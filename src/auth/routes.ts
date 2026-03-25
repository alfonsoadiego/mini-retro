import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { generateState, generateCodeVerifier } from "arctic";
import { getOidc, extractUserInfo } from "./oidc.ts";
import { createSession, verifySession } from "./session.ts";

export const authRoutes = new Hono();

// In-memory store for PKCE state (short-lived)
const pendingAuth = new Map<string, { codeVerifier: string; returnTo: string }>();

// Cleanup old entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, _] of pendingAuth) {
    // Entries older than 10 minutes
    if (pendingAuth.size > 1000) pendingAuth.delete(key);
  }
}, 5 * 60 * 1000);

authRoutes.get("/login", async (c) => {
  const returnTo = c.req.query("returnTo") || "/";
  const state = generateState();
  const codeVerifier = generateCodeVerifier();

  pendingAuth.set(state, { codeVerifier, returnTo });
  // Auto-cleanup after 10 min
  setTimeout(() => pendingAuth.delete(state), 10 * 60 * 1000);

  const keycloak = getOidc();
  const url = keycloak.createAuthorizationURL(state, codeVerifier, [
    "openid",
    "profile",
    "email",
  ]);

  return c.redirect(url.toString());
});

authRoutes.get("/callback", async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state");

  if (!code || !state) {
    return c.json({ error: "Missing code or state" }, 400);
  }

  const pending = pendingAuth.get(state);
  if (!pending) {
    return c.json({ error: "Invalid or expired state" }, 400);
  }
  pendingAuth.delete(state);

  try {
    const keycloak = getOidc();
    const tokens = await keycloak.validateAuthorizationCode(
      code,
      pending.codeVerifier
    );

    const userInfo = extractUserInfo(tokens.accessToken());

    const sessionToken = await createSession({
      sub: userInfo.sub,
      name: userInfo.name,
      email: userInfo.email,
      roles: userInfo.roles,
    });

    const isProduction = process.env.NODE_ENV === "production";
    setCookie(c, "session", sessionToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: "Lax",
      path: "/",
      maxAge: 8 * 3600,
    });

    return c.redirect(pending.returnTo);
  } catch (err) {
    console.error("OIDC callback error:", err);
    return c.json({ error: "Authentication failed" }, 500);
  }
});

authRoutes.post("/logout", async (c) => {
  deleteCookie(c, "session", { path: "/" });
  return c.json({ ok: true });
});

authRoutes.get("/me", async (c) => {
  const token = getCookie(c, "session");
  if (!token) return c.json({ error: "Not authenticated" }, 401);

  const session = await verifySession(token);
  if (!session) return c.json({ error: "Invalid session" }, 401);

  return c.json({
    sub: session.sub,
    name: session.name,
    email: session.email,
    roles: session.roles,
  });
});

// Returns the session token for WebSocket auth (cookie is httpOnly so JS can't read it)
authRoutes.get("/ws-token", async (c) => {
  const token = getCookie(c, "session");
  if (!token) return c.json({ error: "Not authenticated" }, 401);

  const session = await verifySession(token);
  if (!session) return c.json({ error: "Invalid session" }, 401);

  return c.json({ token });
});
