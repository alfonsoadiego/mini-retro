export interface UserInfo {
  sub: string;
  name: string;
  email: string;
  roles: string[];
}

export async function getCurrentUser(): Promise<UserInfo | null> {
  try {
    const res = await fetch("/auth/me");
    if (!res.ok) return null;
    return (await res.json()) as UserInfo;
  } catch {
    return null;
  }
}

export function redirectToLogin(returnTo?: string) {
  const path = returnTo || window.location.pathname;
  window.location.href = `/auth/login?returnTo=${encodeURIComponent(path)}`;
}

export async function getWsToken(): Promise<string | null> {
  try {
    const res = await fetch("/auth/ws-token");
    if (!res.ok) return null;
    const data = (await res.json()) as { token: string };
    return data.token;
  } catch {
    return null;
  }
}
