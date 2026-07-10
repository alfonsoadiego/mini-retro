/**
 * Reaction emojis, rendered as a 6-column grid in the picker.
 *
 * The server keeps its own allowlist in src/models/card.ts and rejects
 * anything outside it, so both lists must stay in sync. A test enforces it.
 */
export const REACTION_EMOJIS = [
  // approval
  "👍", "❤️", "🔥", "🎯", "💡", "👀",
  // celebration
  "😂", "🎉", "🙌", "💯", "⚡", "🚀",
  // concern
  "😕", "👎", "🤔", "🐛", "☠️", "🧊",
] as const;

export const EMOJI_COLUMNS = 6;
