import type { Context, Next } from "hono";
import { config } from "../config.ts";

interface WindowEntry {
  count: number;
  windowStart: number;
}

const windows = new Map<string, WindowEntry>();

// Cleanup every minute
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of windows) {
    if (now - entry.windowStart > 120_000) windows.delete(key);
  }
}, 60_000);

function getClientIp(c: Context): string {
  if (config.trustProxy) {
    const forwarded = c.req.header("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0]!.trim();
  }
  return "unknown";
}

export function rateLimit(maxRequests: number, windowMs: number = 60_000) {
  return async (c: Context, next: Next) => {
    const ip = getClientIp(c);
    const key = `${ip}:${c.req.path}`;
    const now = Date.now();

    const entry = windows.get(key);
    if (!entry || now - entry.windowStart > windowMs) {
      windows.set(key, { count: 1, windowStart: now });
    } else {
      entry.count++;
      if (entry.count > maxRequests) {
        return c.json({ error: "Too many requests" }, 429);
      }
    }

    await next();
  };
}
