import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import { config } from "./config.ts";
import { initSchema } from "./db/schema.ts";
import { authRoutes } from "./auth/routes.ts";
import { adminRoutes } from "./routes/admin.ts";
import { boardRoutes } from "./routes/board.ts";
import { wsHandler } from "./ws/handler.ts";
import { verifySession } from "./auth/session.ts";
import { getBoard } from "./models/board.ts";
import { devAutoLogin } from "./middleware/devAuth.ts";

// Refuse to start rather than silently serve an app with auth disabled.
if (process.env.DEV_AUTH === "true" && process.env.NODE_ENV === "production") {
  console.error("FATAL: DEV_AUTH=true is not allowed with NODE_ENV=production");
  process.exit(1);
}

// Initialize database
initSchema();

const app = new Hono();

// Health check (no auth)
app.get("/health", (c) => c.json({ ok: true }));

// Dev-only: auto-login without Keycloak (no-op unless DEV_AUTH=true)
app.use("*", devAutoLogin);

// Auth routes (OIDC)
app.route("/auth", authRoutes);

// API routes
app.route("/api/admin", adminRoutes);
app.route("/api", boardRoutes);

// SPA routes - serve board.html for /board/:id
app.get("/board/:id", async (c) => {
  const file = Bun.file("./public/board.html");
  return new Response(await file.text(), {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
});

// Static files - no cache for JS/CSS to avoid stale deploys behind CDN
app.use("/*", async (c, next) => {
  await next();
  const path = c.req.path;
  if (path.endsWith(".js") || path.endsWith(".css")) {
    c.header("Cache-Control", "no-cache, must-revalidate");
  }
});
app.use("/*", serveStatic({ root: "./public" }));

if (config.devAuth) {
  console.warn(
    `⚠  DEV_AUTH enabled — auth bypassed, everyone is "${config.devUserName}" (admin).\n` +
      `   Use ?dev_user=Bob to join as somebody else.`
  );
}

console.log(`Mini Retro running on http://localhost:${config.port}`);

const server = Bun.serve({
  port: config.port,
  async fetch(req, server) {
    const url = new URL(req.url);

    // Handle WebSocket upgrade for /ws/:boardId
    const wsMatch = url.pathname.match(/^\/ws\/([^/]+)$/);
    if (wsMatch && req.headers.get("upgrade")?.toLowerCase() === "websocket") {
      const boardId = wsMatch[1]!;
      const token = url.searchParams.get("token");

      if (!boardId || !token) {
        return new Response("Missing boardId or token", { status: 400 });
      }

      const upgraded = server.upgrade(req, {
        data: {
          boardId,
          pendingToken: token,
          participantId: crypto.randomUUID(),
        },
      });

      if (upgraded) return undefined;
      return new Response("WebSocket upgrade failed", { status: 500 });
    }

    // Everything else goes to Hono
    return app.fetch(req);
  },
  websocket: wsHandler,
});
