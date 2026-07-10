/**
 * Dev-only auth bypass. Requires DEV_AUTH=true *and* a non-production
 * NODE_ENV, so a stray DEV_AUTH in a prod environment can never open the app.
 */
export function isDevAuthEnabled(env: {
  DEV_AUTH?: string;
  NODE_ENV?: string;
}): boolean {
  return env.DEV_AUTH === "true" && env.NODE_ENV !== "production";
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  dbPath: process.env.DATABASE_PATH || "./data/retro.db",
  trustProxy: process.env.TRUST_PROXY === "true",

  // OIDC (Keycloak)
  oidcIssuer: process.env.OIDC_ISSUER || "",
  oidcClientId: process.env.OIDC_CLIENT_ID || "",
  oidcClientSecret: process.env.OIDC_CLIENT_SECRET || "",
  oidcRedirectUri: process.env.OIDC_REDIRECT_URI || "",

  // Session
  sessionSecret: process.env.SESSION_SECRET || "change-me-in-production-please",
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS) || 8,

  // Admin role
  adminRole: process.env.ADMIN_ROLE || "retro-admin",

  // Local development without Keycloak
  devAuth: isDevAuthEnabled(process.env),
  devUserSub: process.env.DEV_USER_SUB || "dev-user",
  devUserName: process.env.DEV_USER_NAME || "Dev User",
} as const;
