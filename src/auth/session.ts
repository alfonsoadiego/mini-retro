import { config } from "../config.ts";

export interface SessionPayload {
  sub: string;
  name: string;
  email: string;
  roles: string[];
  exp: number;
}

const encoder = new TextEncoder();

async function getKey(): Promise<CryptoKey> {
  const keyData = encoder.encode(config.sessionSecret);
  return crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function toBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let str = "";
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function createSession(payload: Omit<SessionPayload, "exp">): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + config.sessionTtlHours * 3600;
  const data = JSON.stringify({ ...payload, exp });
  const encoded = toBase64Url(encoder.encode(data));

  const key = await getKey();
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(encoded));
  const sigStr = toBase64Url(sig);

  return `${encoded}.${sigStr}`;
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, sigStr] = parts as [string, string];

  try {
    const key = await getKey();
    const sig = fromBase64Url(sigStr);
    const valid = await crypto.subtle.verify("HMAC", key, sig, encoder.encode(encoded));
    if (!valid) return null;

    const json = new TextDecoder().decode(fromBase64Url(encoded));
    const payload = JSON.parse(json) as SessionPayload;

    if (payload.exp < Math.floor(Date.now() / 1000)) return null;

    return payload;
  } catch {
    return null;
  }
}
