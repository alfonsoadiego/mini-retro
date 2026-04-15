import { describe, it, expect } from "bun:test";
import { parseClientMessage } from "../src/ws/messages.ts";

describe("parseClientMessage", () => {
  describe("card:add", () => {
    it("should parse valid card:add", () => {
      const msg = parseClientMessage(
        JSON.stringify({ type: "card:add", columnId: "col-1", content: "Hello" })
      );
      expect(msg).toEqual({ type: "card:add", columnId: "col-1", content: "Hello" });
    });

    it("should reject empty content", () => {
      const msg = parseClientMessage(
        JSON.stringify({ type: "card:add", columnId: "col-1", content: "" })
      );
      expect(msg).toBeNull();
    });

    it("should reject content over 1000 chars", () => {
      const msg = parseClientMessage(
        JSON.stringify({
          type: "card:add",
          columnId: "col-1",
          content: "x".repeat(1001),
        })
      );
      expect(msg).toBeNull();
    });

    it("should reject missing columnId", () => {
      const msg = parseClientMessage(
        JSON.stringify({ type: "card:add", content: "Hello" })
      );
      expect(msg).toBeNull();
    });

    it("should reject non-string columnId", () => {
      expect(parseClientMessage(JSON.stringify({ type: "card:add", columnId: 42, content: "Hi" }))).toBeNull();
    });

    it("should reject non-string content", () => {
      expect(parseClientMessage(JSON.stringify({ type: "card:add", columnId: "c1", content: 123 }))).toBeNull();
    });

    it("should accept content at exactly 1000 chars", () => {
      const msg = parseClientMessage(
        JSON.stringify({ type: "card:add", columnId: "c1", content: "x".repeat(1000) })
      );
      expect(msg).not.toBeNull();
      expect(msg!.type).toBe("card:add");
    });
  });

  describe("card:update", () => {
    it("should parse valid card:update", () => {
      const msg = parseClientMessage(
        JSON.stringify({ type: "card:update", cardId: "card-1", content: "Updated" })
      );
      expect(msg).toEqual({
        type: "card:update",
        cardId: "card-1",
        content: "Updated",
      });
    });

    it("should reject missing cardId", () => {
      const msg = parseClientMessage(
        JSON.stringify({ type: "card:update", content: "Updated" })
      );
      expect(msg).toBeNull();
    });

    it("should reject non-string cardId", () => {
      expect(parseClientMessage(JSON.stringify({ type: "card:update", cardId: 42, content: "x" }))).toBeNull();
    });

    it("should reject non-string content", () => {
      expect(parseClientMessage(JSON.stringify({ type: "card:update", cardId: "c1", content: true }))).toBeNull();
    });

    it("should reject empty content in card:update", () => {
      expect(parseClientMessage(JSON.stringify({ type: "card:update", cardId: "c1", content: "" }))).toBeNull();
    });

    it("should reject content over 1000 chars in card:update", () => {
      expect(parseClientMessage(JSON.stringify({ type: "card:update", cardId: "c1", content: "x".repeat(1001) }))).toBeNull();
    });

    it("should accept content at exactly 1000 chars in card:update", () => {
      const msg = parseClientMessage(
        JSON.stringify({ type: "card:update", cardId: "c1", content: "x".repeat(1000) })
      );
      expect(msg).not.toBeNull();
    });
  });

  describe("card:delete", () => {
    it("should parse valid card:delete", () => {
      const msg = parseClientMessage(
        JSON.stringify({ type: "card:delete", cardId: "card-1" })
      );
      expect(msg).toEqual({ type: "card:delete", cardId: "card-1" });
    });

    it("should reject missing cardId", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "card:delete" }));
      expect(msg).toBeNull();
    });
  });

  describe("card:move", () => {
    it("should parse valid card:move", () => {
      const msg = parseClientMessage(
        JSON.stringify({
          type: "card:move",
          cardId: "card-1",
          toColumnId: "col-2",
          position: 3,
        })
      );
      expect(msg).toEqual({
        type: "card:move",
        cardId: "card-1",
        toColumnId: "col-2",
        position: 3,
      });
    });

    it("should reject non-number position", () => {
      expect(parseClientMessage(JSON.stringify({
        type: "card:move", cardId: "c1", toColumnId: "c2", position: "first",
      }))).toBeNull();
    });

    it("should reject missing cardId", () => {
      expect(parseClientMessage(JSON.stringify({
        type: "card:move", toColumnId: "c2", position: 0,
      }))).toBeNull();
    });

    it("should reject non-string cardId", () => {
      expect(parseClientMessage(JSON.stringify({
        type: "card:move", cardId: 1, toColumnId: "c2", position: 0,
      }))).toBeNull();
    });

    it("should reject missing toColumnId", () => {
      expect(parseClientMessage(JSON.stringify({
        type: "card:move", cardId: "c1", position: 0,
      }))).toBeNull();
    });

    it("should reject non-string toColumnId", () => {
      expect(parseClientMessage(JSON.stringify({
        type: "card:move", cardId: "c1", toColumnId: 42, position: 0,
      }))).toBeNull();
    });
  });

  describe("column:rename", () => {
    it("should parse valid column:rename", () => {
      const msg = parseClientMessage(
        JSON.stringify({ type: "column:rename", columnId: "col-1", name: "New Name" })
      );
      expect(msg).toEqual({ type: "column:rename", columnId: "col-1", name: "New Name" });
    });

    it("should reject empty name", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:rename", columnId: "c1", name: "" }))).toBeNull();
    });

    it("should reject name over 100 chars", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:rename", columnId: "c1", name: "x".repeat(101) }))).toBeNull();
    });

    it("should accept name at exactly 100 chars", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "column:rename", columnId: "c1", name: "x".repeat(100) }));
      expect(msg).not.toBeNull();
    });

    it("should reject missing columnId", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:rename", name: "Test" }))).toBeNull();
    });

    it("should reject non-string columnId", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:rename", columnId: 1, name: "Test" }))).toBeNull();
    });

    it("should reject non-string name", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:rename", columnId: "c1", name: 42 }))).toBeNull();
    });
  });

  describe("column:add", () => {
    it("should parse valid column:add", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "column:add", name: "Action Items" }));
      expect(msg).toEqual({ type: "column:add", name: "Action Items" });
    });

    it("should reject non-string name", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:add", name: 42 }))).toBeNull();
    });

    it("should reject empty name", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:add", name: "" }))).toBeNull();
    });

    it("should reject name over 100 chars", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:add", name: "x".repeat(101) }))).toBeNull();
    });

    it("should accept name at exactly 100 chars", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "column:add", name: "x".repeat(100) }));
      expect(msg).not.toBeNull();
    });
  });

  describe("column:delete", () => {
    it("should parse valid column:delete", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "column:delete", columnId: "col-1" }));
      expect(msg).toEqual({ type: "column:delete", columnId: "col-1" });
    });

    it("should reject missing columnId", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:delete" }))).toBeNull();
    });

    it("should reject non-string columnId", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:delete", columnId: 42 }))).toBeNull();
    });
  });

  describe("card:react", () => {
    it("should parse valid card:react", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "card:react", cardId: "c1", emoji: "👍" }));
      expect(msg).toEqual({ type: "card:react", cardId: "c1", emoji: "👍" });
    });

    it("should reject missing cardId", () => {
      expect(parseClientMessage(JSON.stringify({ type: "card:react", emoji: "👍" }))).toBeNull();
    });

    it("should reject missing emoji", () => {
      expect(parseClientMessage(JSON.stringify({ type: "card:react", cardId: "c1" }))).toBeNull();
    });

    it("should reject non-string cardId", () => {
      expect(parseClientMessage(JSON.stringify({ type: "card:react", cardId: 42, emoji: "👍" }))).toBeNull();
    });

    it("should reject non-string emoji", () => {
      expect(parseClientMessage(JSON.stringify({ type: "card:react", cardId: "c1", emoji: 42 }))).toBeNull();
    });
  });

  describe("cursor:move", () => {
    it("should parse valid cursor:move", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "cursor:move", x: 50.5, y: 30.2 }));
      expect(msg).toEqual({ type: "cursor:move", x: 50.5, y: 30.2 });
    });

    it("should accept negative coordinates (hide signal)", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "cursor:move", x: -1, y: -1 }));
      expect(msg).toEqual({ type: "cursor:move", x: -1, y: -1 });
    });

    it("should reject missing x", () => {
      expect(parseClientMessage(JSON.stringify({ type: "cursor:move", y: 10 }))).toBeNull();
    });

    it("should reject missing y", () => {
      expect(parseClientMessage(JSON.stringify({ type: "cursor:move", x: 10 }))).toBeNull();
    });

    it("should reject non-number x", () => {
      expect(parseClientMessage(JSON.stringify({ type: "cursor:move", x: "50", y: 30 }))).toBeNull();
    });

    it("should reject non-number y", () => {
      expect(parseClientMessage(JSON.stringify({ type: "cursor:move", x: 50, y: "30" }))).toBeNull();
    });
  });

  describe("board:reveal", () => {
    it("should parse valid board:reveal true", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "board:reveal", revealed: true }));
      expect(msg).toEqual({ type: "board:reveal", revealed: true });
    });

    it("should parse valid board:reveal false", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "board:reveal", revealed: false }));
      expect(msg).toEqual({ type: "board:reveal", revealed: false });
    });

    it("should reject missing revealed", () => {
      expect(parseClientMessage(JSON.stringify({ type: "board:reveal" }))).toBeNull();
    });

    it("should reject numeric revealed (1)", () => {
      expect(parseClientMessage(JSON.stringify({ type: "board:reveal", revealed: 1 }))).toBeNull();
    });

    it("should reject numeric revealed (0)", () => {
      expect(parseClientMessage(JSON.stringify({ type: "board:reveal", revealed: 0 }))).toBeNull();
    });

    it("should reject string revealed (\"true\")", () => {
      expect(parseClientMessage(JSON.stringify({ type: "board:reveal", revealed: "true" }))).toBeNull();
    });

    it("should reject null revealed", () => {
      expect(parseClientMessage(JSON.stringify({ type: "board:reveal", revealed: null }))).toBeNull();
    });
  });

  describe("board:lock edge cases", () => {
    it("should reject string locked", () => {
      expect(parseClientMessage(JSON.stringify({ type: "board:lock", locked: "true" }))).toBeNull();
    });

    it("should reject numeric locked", () => {
      expect(parseClientMessage(JSON.stringify({ type: "board:lock", locked: 1 }))).toBeNull();
    });

    it("should reject missing locked", () => {
      expect(parseClientMessage(JSON.stringify({ type: "board:lock" }))).toBeNull();
    });

    it("should preserve false (not coerced to default)", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "board:lock", locked: false }));
      expect(msg).toEqual({ type: "board:lock", locked: false });
    });
  });

  describe("column:recolor", () => {
    it("should parse valid column:recolor with lowercase hex", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1", color: "#abcdef" }));
      expect(msg).toEqual({ type: "column:recolor", columnId: "c1", color: "#abcdef" });
    });

    it("should parse valid column:recolor with uppercase hex", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1", color: "#FFAA00" }));
      expect(msg!.type).toBe("column:recolor");
    });

    it("should parse valid column:recolor with digits only", () => {
      const msg = parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1", color: "#123456" }));
      expect(msg).not.toBeNull();
    });

    it("should reject color without leading #", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1", color: "abcdef" }))).toBeNull();
    });

    it("should reject 3-digit shorthand hex", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1", color: "#abc" }))).toBeNull();
    });

    it("should reject 7-char hex", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1", color: "#abcdef0" }))).toBeNull();
    });

    it("should reject named color", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1", color: "red" }))).toBeNull();
    });

    it("should reject color with non-hex chars", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1", color: "#zzzzzz" }))).toBeNull();
    });

    it("should reject color with leading garbage before #", () => {
      // anchors ^...$ in the regex must reject prefixed input
      expect(parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1", color: "X#aabbcc" }))).toBeNull();
    });

    it("should reject color with trailing garbage after hex", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1", color: "#aabbccZ" }))).toBeNull();
    });

    it("should reject missing columnId", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:recolor", color: "#aabbcc" }))).toBeNull();
    });

    it("should reject missing color", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1" }))).toBeNull();
    });

    it("should reject non-string columnId", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: 42, color: "#aabbcc" }))).toBeNull();
    });

    it("should reject non-string color", () => {
      expect(parseClientMessage(JSON.stringify({ type: "column:recolor", columnId: "c1", color: 0xff0000 }))).toBeNull();
    });
  });

  describe("invalid messages", () => {
    it("should reject invalid JSON", () => {
      expect(parseClientMessage("not json")).toBeNull();
    });

    it("should reject missing type", () => {
      expect(parseClientMessage(JSON.stringify({ foo: "bar" }))).toBeNull();
    });

    it("should reject unknown type", () => {
      expect(
        parseClientMessage(JSON.stringify({ type: "unknown:action" }))
      ).toBeNull();
    });

    it("should reject non-string type", () => {
      expect(parseClientMessage(JSON.stringify({ type: 42 }))).toBeNull();
    });
  });
});
