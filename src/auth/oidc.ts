import { KeyCloak } from "arctic";
import { config } from "../config.ts";

let keycloak: KeyCloak | null = null;

export function getOidc(): KeyCloak {
  if (!keycloak) {
    keycloak = new KeyCloak(
      config.oidcIssuer,
      config.oidcClientId,
      config.oidcClientSecret,
      config.oidcRedirectUri
    );
  }
  return keycloak;
}

export interface UserInfo {
  sub: string;
  name: string;
  email: string;
  roles: string[];
}

/** Decode a JWT payload without verification (we trust it — it came from Keycloak over TLS) */
function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid JWT");
  const payload = parts[1]!;
  // base64url -> base64 -> JSON
  const padded = payload.replace(/-/g, "+").replace(/_/g, "/");
  const json = atob(padded);
  return JSON.parse(json) as Record<string, unknown>;
}

/** Extract user info from the access token JWT (roles live here, not in userinfo endpoint) */
export function extractUserInfo(accessToken: string): UserInfo {
  const payload = decodeJwtPayload(accessToken);

  // Realm roles
  const realmAccess = payload.realm_access as { roles?: string[] } | undefined;
  const realmRoles = realmAccess?.roles ?? [];

  // Client roles (mini-retro specific)
  const resourceAccess = payload.resource_access as Record<string, { roles?: string[] }> | undefined;
  const clientRoles = resourceAccess?.[config.oidcClientId]?.roles ?? [];

  const roles = [...realmRoles, ...clientRoles];

  return {
    sub: (payload.sub as string) || "",
    name: (payload.preferred_username as string) || (payload.name as string) || "Unknown",
    email: (payload.email as string) || "",
    roles,
  };
}
