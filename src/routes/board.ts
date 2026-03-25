import { Hono } from "hono";
import { requireAuth } from "../middleware/requireAuth.ts";
import { getBoardFull } from "../models/board.ts";

export const boardRoutes = new Hono();

boardRoutes.use("/boards/:id", requireAuth);

boardRoutes.get("/boards/:id", (c) => {
  const id = c.req.param("id");
  const board = getBoardFull(id);
  if (!board) return c.json({ error: "Board not found" }, 404);
  return c.json(board);
});
