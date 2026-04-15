// Client -> Server messages
export type ClientMessage =
  | { type: "card:add"; columnId: string; content: string }
  | { type: "card:update"; cardId: string; content: string }
  | { type: "card:delete"; cardId: string }
  | { type: "card:move"; cardId: string; toColumnId: string; position: number }
  | { type: "column:rename"; columnId: string; name: string }
  | { type: "column:add"; name: string }
  | { type: "column:delete"; columnId: string }
  | { type: "column:recolor"; columnId: string; color: string }
  | { type: "cursor:move"; x: number; y: number }
  | { type: "card:react"; cardId: string; emoji: string }
  | { type: "board:lock"; locked: boolean }
  | { type: "board:reveal"; revealed: boolean };

export function parseClientMessage(raw: string): ClientMessage | null {
  try {
    const msg = JSON.parse(raw) as Record<string, unknown>;
    if (typeof msg.type !== "string") return null;

    switch (msg.type) {
      case "card:add":
        if (typeof msg.columnId !== "string" || typeof msg.content !== "string")
          return null;
        if (msg.content.length === 0 || msg.content.length > 1000) return null;
        return { type: "card:add", columnId: msg.columnId, content: msg.content };

      case "card:update":
        if (typeof msg.cardId !== "string" || typeof msg.content !== "string")
          return null;
        if (msg.content.length === 0 || msg.content.length > 1000) return null;
        return { type: "card:update", cardId: msg.cardId, content: msg.content };

      case "card:delete":
        if (typeof msg.cardId !== "string") return null;
        return { type: "card:delete", cardId: msg.cardId };

      case "card:move":
        if (
          typeof msg.cardId !== "string" ||
          typeof msg.toColumnId !== "string" ||
          typeof msg.position !== "number"
        )
          return null;
        return {
          type: "card:move",
          cardId: msg.cardId,
          toColumnId: msg.toColumnId,
          position: msg.position,
        };

      case "column:rename":
        if (typeof msg.columnId !== "string" || typeof msg.name !== "string")
          return null;
        if (msg.name.length === 0 || msg.name.length > 100) return null;
        return { type: "column:rename", columnId: msg.columnId, name: msg.name };

      case "column:add":
        if (typeof msg.name !== "string") return null;
        if (msg.name.length === 0 || msg.name.length > 100) return null;
        return { type: "column:add", name: msg.name };

      case "column:delete":
        if (typeof msg.columnId !== "string") return null;
        return { type: "column:delete", columnId: msg.columnId };

      case "column:recolor":
        if (typeof msg.columnId !== "string" || typeof msg.color !== "string")
          return null;
        if (!/^#[0-9a-fA-F]{6}$/.test(msg.color)) return null;
        return { type: "column:recolor", columnId: msg.columnId, color: msg.color };

      case "cursor:move":
        if (typeof msg.x !== "number" || typeof msg.y !== "number") return null;
        return { type: "cursor:move", x: msg.x, y: msg.y };

      case "card:react":
        if (typeof msg.cardId !== "string" || typeof msg.emoji !== "string")
          return null;
        return { type: "card:react", cardId: msg.cardId, emoji: msg.emoji };

      case "board:lock":
        if (typeof msg.locked !== "boolean") return null;
        return { type: "board:lock", locked: msg.locked };

      case "board:reveal":
        if (typeof msg.revealed !== "boolean") return null;
        return { type: "board:reveal", revealed: msg.revealed };

      default:
        return null;
    }
  } catch {
    return null;
  }
}
