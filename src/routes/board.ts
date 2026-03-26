import { Hono } from "hono";
import { requireAuth } from "../middleware/requireAuth.ts";
import { getBoardFull } from "../models/board.ts";

export const boardRoutes = new Hono();

boardRoutes.use("/boards/:id", requireAuth);
boardRoutes.use("/boards/:id/export", requireAuth);

boardRoutes.get("/boards/:id", (c) => {
  const id = c.req.param("id");
  const board = getBoardFull(id);
  if (!board) return c.json({ error: "Board not found" }, 404);
  return c.json(board);
});

boardRoutes.get("/boards/:id/export", (c) => {
  const id = c.req.param("id");
  const board = getBoardFull(id);
  if (!board) return c.json({ error: "Board not found" }, 404);

  const date = new Date(board.created_at + "Z").toISOString().split("T")[0];
  let md = `# ${board.name}\n\n`;
  md += `> Date: ${date}\n\n`;

  for (const col of board.columns) {
    md += `## ${col.name}\n\n`;

    if (col.cards.length === 0) {
      md += `_No items_\n\n`;
      continue;
    }

    for (const card of col.cards) {
      md += `- ${card.content} — _${card.author_name}_`;

      const reactions = card.reactions || [];
      if (reactions.length > 0) {
        const groups = new Map<string, number>();
        for (const r of reactions) {
          groups.set(r.emoji, (groups.get(r.emoji) || 0) + 1);
        }
        const reactionStr = Array.from(groups.entries())
          .map(([emoji, count]) => `${emoji}${count}`)
          .join(" ");
        md += ` ${reactionStr}`;
      }

      md += `\n`;
    }

    md += `\n`;
  }

  const filename = `${board.name.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase()}-${date}.md`;

  return new Response(md, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
});
