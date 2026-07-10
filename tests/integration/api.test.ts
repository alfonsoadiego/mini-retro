import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { Hono } from "hono";
import { setupTestDb, resetDb } from "../helpers/db.ts";
import { adminRoutes } from "../../src/routes/admin.ts";
import { boardRoutes } from "../../src/routes/board.ts";
import { createSession } from "../../src/auth/session.ts";
import { updateBoard, type Board } from "../../src/models/board.ts";

// Set test session secret
process.env.SESSION_SECRET = "test-api-secret-32-bytes-long!!!";

// Build a test app that mimics the real one but without OIDC
function createTestApp() {
  const app = new Hono();
  app.route("/api/admin", adminRoutes);
  app.route("/api", boardRoutes);
  return app;
}

async function makeAdminToken(): Promise<string> {
  return createSession({
    sub: "admin-user-1",
    name: "Admin",
    email: "admin@test.com",
    roles: ["retro-admin"],
  });
}

async function makeUserToken(): Promise<string> {
  return createSession({
    sub: "regular-user-1",
    name: "User",
    email: "user@test.com",
    roles: [],
  });
}

function withCookie(token: string): Record<string, string> {
  return { Cookie: `session=${token}` };
}

beforeEach(() => {
  setupTestDb();
});

afterEach(() => {
  resetDb();
});

describe("Admin API integration", () => {
  it("should reject requests without auth", async () => {
    const app = createTestApp();
    const res = await app.request("/api/admin/boards");
    expect(res.status).toBe(401);
  });

  it("should reject requests from non-admin users", async () => {
    const app = createTestApp();
    const token = await makeUserToken();
    const res = await app.request("/api/admin/boards", {
      headers: withCookie(token),
    });
    expect(res.status).toBe(403);
  });

  it("should create a board", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const res = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Sprint 42" }),
    });

    expect(res.status).toBe(201);
    const board = (await res.json()) as Board;
    expect(board.name).toBe("Sprint 42");
    expect(board.id).toBeTruthy();
    expect(board.created_by).toBe("admin-user-1");
  });

  it("should create a board with custom columns", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const res = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Custom", columns: ["A", "B"] }),
    });

    expect(res.status).toBe(201);
  });

  it("should reject board creation with empty name", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const res = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "" }),
    });

    expect(res.status).toBe(400);
  });

  it("should reject board creation with name too long", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const res = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "x".repeat(101) }),
    });

    expect(res.status).toBe(400);
  });

  it("should reject board creation with more than 5 columns", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const res = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "TooMany",
        columns: ["1", "2", "3", "4", "5", "6"],
      }),
    });

    expect(res.status).toBe(400);
  });

  it("should list boards", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    // Create 2 boards
    await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Board 1" }),
    });
    await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Board 2" }),
    });

    const res = await app.request("/api/admin/boards", {
      headers: withCookie(token),
    });

    expect(res.status).toBe(200);
    const boards = (await res.json()) as Board[];
    expect(boards.length).toBe(2);
  });

  it("should update a board", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Original" }),
    });
    const created = (await createRes.json()) as Board;

    const updateRes = await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Updated" }),
    });

    expect(updateRes.status).toBe(200);
    const updated = (await updateRes.json()) as Board;
    expect(updated.name).toBe("Updated");
  });

  it("should reject update with name too long", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test" }),
    });
    const created = (await createRes.json()) as Board;

    const res = await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "x".repeat(101) }),
    });

    expect(res.status).toBe(400);
  });

  it("should return 404 when updating non-existent board", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const res = await app.request("/api/admin/boards/non-existent", {
      method: "PATCH",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Nope" }),
    });

    expect(res.status).toBe(404);
  });

  it("should delete a board", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "ToDelete" }),
    });
    const created = (await createRes.json()) as Board;

    const deleteRes = await app.request(`/api/admin/boards/${created.id}`, {
      method: "DELETE",
      headers: withCookie(token),
    });

    expect(deleteRes.status).toBe(200);

    // Should no longer be in the list
    const listRes = await app.request("/api/admin/boards", {
      headers: withCookie(token),
    });
    const boards = (await listRes.json()) as Board[];
    expect(boards.length).toBe(0);
  });

  it("should return 404 when deleting non-existent board", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const res = await app.request("/api/admin/boards/ghost", {
      method: "DELETE",
      headers: withCookie(token),
    });

    expect(res.status).toBe(404);
  });

  it("should patch name and reveal_cards in same request", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Combo" }),
    });
    const created = (await createRes.json()) as Board;

    const res = await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "ComboNew", reveal_cards: 0 }),
    });
    const board = (await res.json()) as Board;
    expect(board.name).toBe("ComboNew");
    expect(board.reveal_cards).toBe(0);
    expect(board.is_active).toBe(1);
  });

  it("should patch only reveal_cards without altering name", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "OnlyReveal" }),
    });
    const created = (await createRes.json()) as Board;

    const res = await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ reveal_cards: 0 }),
    });
    const board = (await res.json()) as Board;
    expect(board.name).toBe("OnlyReveal");
    expect(board.reveal_cards).toBe(0);
  });

  it("should expose reveal_cards in board GET", async () => {
    const app = createTestApp();
    const adminToken = await makeAdminToken();
    const userToken = await makeUserToken();

    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(adminToken), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Reveal GET" }),
    });
    const created = (await createRes.json()) as Board;

    await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(adminToken), "Content-Type": "application/json" },
      body: JSON.stringify({ reveal_cards: 0 }),
    });

    const res = await app.request(`/api/boards/${created.id}`, {
      headers: withCookie(userToken),
    });
    const board = (await res.json()) as Record<string, unknown>;
    expect(board.reveal_cards).toBe(0);
  });

  it("should reject reveal_cards PATCH from non-admin user", async () => {
    const app = createTestApp();
    const adminToken = await makeAdminToken();
    const userToken = await makeUserToken();

    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(adminToken), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Forbidden" }),
    });
    const created = (await createRes.json()) as Board;

    const res = await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(userToken), "Content-Type": "application/json" },
      body: JSON.stringify({ reveal_cards: 0 }),
    });
    expect(res.status).toBe(403);
  });

  it("should toggle reveal_cards via PATCH", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Blind" }),
    });
    const created = (await createRes.json()) as Board;
    expect(created.reveal_cards).toBe(1);

    let res = await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ reveal_cards: 0 }),
    });
    let board = (await res.json()) as Board;
    expect(board.reveal_cards).toBe(0);
    expect(board.is_active).toBe(1);

    res = await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ reveal_cards: 1 }),
    });
    board = (await res.json()) as Board;
    expect(board.reveal_cards).toBe(1);
  });

  it("should ignore hidden_by supplied in the PATCH body", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Spoof" }),
    });
    const created = (await createRes.json()) as Board;

    const res = await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ reveal_cards: 0, hidden_by: "someone-else", hidden_by_name: "Mallory" }),
    });
    const board = (await res.json()) as Board;
    expect(board.reveal_cards).toBe(0);
    expect(board.hidden_by).toBeNull();
    expect(board.hidden_by_name).toBeNull();
  });

  it("should clear hidden_by when revealing via PATCH", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "PatchReveal" }),
    });
    const created = (await createRes.json()) as Board;
    updateBoard(created.id, { reveal_cards: 0, hidden_by: "admin-1", hidden_by_name: "Alice" });

    const res = await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ reveal_cards: 1 }),
    });
    const board = (await res.json()) as Board;
    expect(board.reveal_cards).toBe(1);
    expect(board.hidden_by).toBeNull();
    expect(board.hidden_by_name).toBeNull();
  });

  it("should deactivate and reactivate a board", async () => {
    const app = createTestApp();
    const token = await makeAdminToken();

    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Toggle" }),
    });
    const created = (await createRes.json()) as Board;

    // Deactivate
    let res = await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: 0 }),
    });
    let board = (await res.json()) as Board;
    expect(board.is_active).toBe(0);

    // Reactivate
    res = await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(token), "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: 1 }),
    });
    board = (await res.json()) as Board;
    expect(board.is_active).toBe(1);
  });
});

describe("Board API integration", () => {
  it("should reject requests without auth", async () => {
    const app = createTestApp();
    const res = await app.request("/api/boards/some-id");
    expect(res.status).toBe(401);
  });

  it("should return 404 for non-existent board", async () => {
    const app = createTestApp();
    const token = await makeUserToken();

    const res = await app.request("/api/boards/non-existent", {
      headers: withCookie(token),
    });

    expect(res.status).toBe(404);
  });

  it("should return full board data for authenticated user", async () => {
    const app = createTestApp();
    const adminToken = await makeAdminToken();
    const userToken = await makeUserToken();

    // Admin creates a board
    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(adminToken), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Viewable" }),
    });
    const created = (await createRes.json()) as Board;

    // Regular user fetches it
    const res = await app.request(`/api/boards/${created.id}`, {
      headers: withCookie(userToken),
    });

    expect(res.status).toBe(200);
    const board = (await res.json()) as Record<string, unknown>;
    expect(board.name).toBe("Viewable");
    expect(Array.isArray(board.columns)).toBe(true);
    expect((board.columns as unknown[]).length).toBe(3);
  });

  it("should return locked boards (read-only)", async () => {
    const app = createTestApp();
    const adminToken = await makeAdminToken();
    const userToken = await makeUserToken();

    // Create and lock
    const createRes = await app.request("/api/admin/boards", {
      method: "POST",
      headers: { ...withCookie(adminToken), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Locked" }),
    });
    const created = (await createRes.json()) as Board;

    await app.request(`/api/admin/boards/${created.id}`, {
      method: "PATCH",
      headers: { ...withCookie(adminToken), "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: 0 }),
    });

    // User should still see it (locked, not deleted)
    const res = await app.request(`/api/boards/${created.id}`, {
      headers: withCookie(userToken),
    });

    expect(res.status).toBe(200);
    const board = (await res.json()) as Record<string, unknown>;
    expect(board.is_active).toBe(0);
  });
});
