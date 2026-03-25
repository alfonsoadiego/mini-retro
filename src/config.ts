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
} as const;
