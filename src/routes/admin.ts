import { Hono } from "hono";
import { requireAdmin } from "../middleware/requireAuth.ts";
import { rateLimit } from "../middleware/rateLimit.ts";
import {
  createBoard,
  listBoards,
  getBoard,
  updateBoard,
  deleteBoard,
} from "../models/board.ts";

export const adminRoutes = new Hono();

// All admin routes require admin role
adminRoutes.use("/*", rateLimit(60));
adminRoutes.use("/*", requireAdmin);

adminRoutes.get("/boards", (c) => {
  const boards = listBoards();
  return c.json(boards);
});

adminRoutes.post("/boards", async (c) => {
  const body = await c.req.json<{ name?: string; columns?: string[] }>();
  const user = c.get("user");

  if (!body.name || body.name.trim().length === 0) {
    return c.json({ error: "Board name is required" }, 400);
  }
  if (body.name.length > 100) {
    return c.json({ error: "Board name too long (max 100)" }, 400);
  }
  if (body.columns && body.columns.length > 5) {
    return c.json({ error: "Max 5 columns" }, 400);
  }

  const board = createBoard(body.name.trim(), user.sub, body.columns);
  return c.json(board, 201);
});

adminRoutes.patch("/boards/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ name?: string; is_active?: number; reveal_cards?: number }>();

  if (body.name && body.name.length > 100) {
    return c.json({ error: "Board name too long (max 100)" }, 400);
  }

  // hidden_by is owned by the board:reveal flow; revealing here clears it.
  const board = updateBoard(id, {
    name: body.name,
    is_active: body.is_active,
    reveal_cards: body.reveal_cards,
    ...(body.reveal_cards === 1 ? { hidden_by: null, hidden_by_name: null } : {}),
  });
  if (!board) return c.json({ error: "Board not found" }, 404);
  return c.json(board);
});

adminRoutes.delete("/boards/:id", (c) => {
  const id = c.req.param("id");
  const deleted = deleteBoard(id);
  if (!deleted) return c.json({ error: "Board not found" }, 404);
  return c.json({ ok: true });
});
