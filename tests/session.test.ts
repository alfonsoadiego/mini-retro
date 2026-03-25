import { describe, it, expect } from "bun:test";
import { createSession, verifySession } from "../src/auth/session.ts";

process.env.SESSION_SECRET = "test-secret-key-for-testing-only!";

describe("Session management", () => {
  it("should create and verify a valid session", async () => {
    const token = await createSession({
      sub: "user-123",
      name: "Test User",
      email: "test@example.com",
      roles: ["retro-admin"],
    });

    expect(typeof token).toBe("string");
    expect(token.split(".").length).toBe(2);

    const payload = await verifySession(token);
    expect(payload).not.toBeNull();
    expect(payload!.sub).toBe("user-123");
    expect(payload!.name).toBe("Test User");
    expect(payload!.email).toBe("test@example.com");
    expect(payload!.roles).toContain("retro-admin");
  });

  it("should reject a tampered token (modified payload)", async () => {
    const token = await createSession({
      sub: "user-123",
      name: "Test",
      email: "test@example.com",
      roles: [],
    });

    // Tamper with the payload part
    const [payload, sig] = token.split(".");
    const tampered = payload!.slice(0, -2) + "xx" + "." + sig;
    expect(await verifySession(tampered)).toBeNull();
  });

  it("should reject a tampered token (modified signature)", async () => {
    const token = await createSession({
      sub: "user-123",
      name: "Test",
      email: "test@example.com",
      roles: [],
    });

    const [payload, sig] = token.split(".");
    const tampered = payload + "." + sig!.slice(0, -4) + "xxxx";
    expect(await verifySession(tampered)).toBeNull();
  });

  it("should reject empty string", async () => {
    expect(await verifySession("")).toBeNull();
  });

  it("should reject token without dot separator", async () => {
    expect(await verifySession("nodothere")).toBeNull();
  });

  it("should reject token with three parts", async () => {
    expect(await verifySession("a.b.c")).toBeNull();
  });

  it("should reject token with invalid base64 payload", async () => {
    expect(await verifySession("!!!invalid.base64")).toBeNull();
  });

  it("should include expiration in payload", async () => {
    const token = await createSession({
      sub: "user-123",
      name: "Test",
      email: "test@example.com",
      roles: [],
    });

    const payload = await verifySession(token);
    expect(payload).not.toBeNull();
    expect(payload!.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
    // Expiry should be approximately 8 hours from now (default TTL)
    const eightHoursFromNow = Math.floor(Date.now() / 1000) + 8 * 3600;
    expect(Math.abs(payload!.exp - eightHoursFromNow)).toBeLessThan(5);
  });

  it("should preserve all session data through create/verify round-trip", async () => {
    const input = {
      sub: "keycloak-sub-456",
      name: "Maria Garcia",
      email: "maria@company.com",
      roles: ["retro-admin", "developer"],
    };

    const token = await createSession(input);
    const payload = await verifySession(token);

    expect(payload!.sub).toBe(input.sub);
    expect(payload!.name).toBe(input.name);
    expect(payload!.email).toBe(input.email);
    expect(payload!.roles).toEqual(input.roles);
  });

  it("should produce different tokens for different payloads", async () => {
    const token1 = await createSession({ sub: "user-1", name: "A", email: "a@t.com", roles: [] });
    const token2 = await createSession({ sub: "user-2", name: "B", email: "b@t.com", roles: [] });
    expect(token1).not.toBe(token2);
  });

  it("should produce tokens that are URL-safe (no +, /, =)", async () => {
    // Generate several tokens to increase chance of catching base64 issues
    for (let i = 0; i < 10; i++) {
      const token = await createSession({
        sub: `user-${i}-${crypto.randomUUID()}`,
        name: "Test+User/With=Special",
        email: "special+chars@test.com",
        roles: ["role/with+special=chars"],
      });
      expect(token).not.toContain("+");
      expect(token).not.toContain("/");
      expect(token).not.toContain("=");
    }
  });

  it("should handle unicode names correctly", async () => {
    const token = await createSession({
      sub: "user-unicode",
      name: "Alejandro Garcia",
      email: "test@test.com",
      roles: [],
    });

    const payload = await verifySession(token);
    expect(payload!.name).toBe("Alejandro Garcia");
  });

  it("should handle empty roles array", async () => {
    const token = await createSession({
      sub: "user-noroles",
      name: "No Roles",
      email: "noroles@test.com",
      roles: [],
    });

    const payload = await verifySession(token);
    expect(payload!.roles).toEqual([]);
    expect(payload!.roles.length).toBe(0);
  });
});
