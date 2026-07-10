import { describe, it, expect } from "bun:test";
import { REACTION_EMOJIS, EMOJI_COLUMNS } from "../public/src/board/emojis.ts";
import { VALID_EMOJIS } from "../src/models/card.ts";

describe("reaction emojis", () => {
  it("should offer exactly what the server accepts", () => {
    expect([...REACTION_EMOJIS].sort()).toEqual([...VALID_EMOJIS].sort());
  });

  it("should have no duplicates in the picker", () => {
    expect(new Set(REACTION_EMOJIS).size).toBe(REACTION_EMOJIS.length);
  });

  it("should fill whole rows of the grid", () => {
    expect(REACTION_EMOJIS.length % EMOJI_COLUMNS).toBe(0);
  });

  it("should keep the original six as the first row", () => {
    expect(REACTION_EMOJIS.slice(0, 6)).toEqual(["👍", "❤️", "🔥", "🎯", "💡", "👀"]);
  });

  it("should preserve variation selectors exactly as the server stores them", () => {
    // "❤️" and "☠️" carry U+FE0F; a mismatch here would be invisible but fatal
    for (const e of REACTION_EMOJIS) expect(VALID_EMOJIS.has(e)).toBe(true);
  });
});
