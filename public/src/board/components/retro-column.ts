import { LitElement, html } from "lit";
import type { Column, Card } from "../store.ts";

const EMOJIS = ["👍", "❤️", "🔥", "🎯", "💡", "👀"];

export class RetroColumn extends LitElement {
  static properties = {
    column: { type: Object },
    currentUserSub: { type: String },
    newCardText: { state: true },
    editingCardId: { state: true },
    editText: { state: true },
    pickerCardId: { state: true },
  };

  declare column: Column & { cards: Card[] };
  declare currentUserSub: string;
  declare newCardText: string;
  declare editingCardId: string | null;
  declare editText: string;
  declare pickerCardId: string | null;

  createRenderRoot() { return this; }

  private _send(detail: Record<string, unknown>) {
    this.dispatchEvent(
      new CustomEvent("send-message", { detail, bubbles: true, composed: true })
    );
  }

  private _renameColumn(e: Event) {
    const input = e.target as HTMLInputElement;
    const name = input.value.trim();
    if (name && name !== this.column.name) {
      this._send({ type: "column:rename", columnId: this.column.id, name });
    }
  }

  private _addCard() {
    const content = (this.newCardText || "").trim();
    if (!content) return;
    this._send({ type: "card:add", columnId: this.column.id, content });
    this.newCardText = "";
  }

  private _startEdit(card: Card) {
    this.editingCardId = card.id;
    this.editText = card.content;
  }

  private _saveEdit() {
    if (this.editingCardId && (this.editText || "").trim()) {
      this._send({
        type: "card:update",
        cardId: this.editingCardId,
        content: this.editText.trim(),
      });
    }
    this.editingCardId = null;
  }

  private _cancelEdit() {
    this.editingCardId = null;
  }

  private _deleteCard(cardId: string) {
    this._send({ type: "card:delete", cardId });
  }

  private _react(cardId: string, emoji: string) {
    this._send({ type: "card:react", cardId, emoji });
    this.pickerCardId = null;
  }

  private _togglePicker(cardId: string) {
    this.pickerCardId = this.pickerCardId === cardId ? null : cardId;
  }

  private _recolor(e: Event) {
    const color = (e.target as HTMLInputElement).value;
    this._send({ type: "column:recolor", columnId: this.column.id, color });
  }

  private _renderReactions(card: Card) {
    const reactions = card.reactions || [];
    // Group by emoji: { emoji: { count, users, myVote } }
    const groups = new Map<string, { count: number; users: string[]; myVote: boolean }>();
    for (const r of reactions) {
      const g = groups.get(r.emoji) || { count: 0, users: [], myVote: false };
      g.count++;
      g.users.push(r.user_name);
      if (r.user_id === this.currentUserSub) g.myVote = true;
      groups.set(r.emoji, g);
    }

    return html`
      <div class="card-reactions">
        ${Array.from(groups.entries()).map(
          ([emoji, g]) => html`
            <button
              class="reaction-chip ${g.myVote ? "my-vote" : ""}"
              title="${g.users.join(", ")}"
              @click=${() => this._react(card.id, emoji)}
            >${emoji} ${g.count}</button>
          `
        )}
        <div class="reaction-add-wrapper">
          <button class="reaction-add-btn" @click=${() => this._togglePicker(card.id)}>+</button>
          ${this.pickerCardId === card.id
            ? html`
                <div class="reaction-picker">
                  ${EMOJIS.map(
                    (e) => html`<button class="reaction-picker-btn" @click=${() => this._react(card.id, e)}>${e}</button>`
                  )}
                </div>
              `
            : null}
        </div>
      </div>
    `;
  }

  render() {
    const col = this.column;
    if (!col) return html``;

    return html`
      <div class="retro-column" style="--col-accent: ${col.color}">
        <div class="column-header">
          <input type="color" class="column-color-picker" .value=${col.color}
            @change=${this._recolor} title="Change column color" />
          <input class="column-title" .value=${col.name}
            @blur=${this._renameColumn}
            @keydown=${(e: KeyboardEvent) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
          <span class="column-card-count">${col.cards.length}</span>
        </div>

        <div class="column-cards">
          ${col.cards.map((card) =>
            this.editingCardId === card.id
              ? html`
                  <div class="retro-card">
                    <textarea class="edit-card-textarea" .value=${this.editText || ""}
                      @input=${(e: InputEvent) => (this.editText = (e.target as HTMLTextAreaElement).value)}
                      @keydown=${(e: KeyboardEvent) => {
                        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) this._saveEdit();
                        if (e.key === "Escape") this._cancelEdit();
                      }}></textarea>
                    <div class="edit-actions">
                      <button class="btn btn-ghost" style="padding:4px 10px;font-size:0.7rem" @click=${this._cancelEdit}>Cancel</button>
                      <button class="btn btn-primary" style="padding:4px 10px;font-size:0.7rem" @click=${this._saveEdit}>Save</button>
                    </div>
                  </div>`
              : html`
                  <div class="retro-card">
                    <div class="card-content">${card.content}</div>
                    ${this._renderReactions(card)}
                    <div class="card-footer">
                      <span class="card-author">
                        <span class="card-author-dot"></span>
                        ${card.author_name}
                      </span>
                      <div class="card-actions">
                        ${card.author_id === this.currentUserSub
                          ? html`
                              <button class="card-action-btn" title="Edit" @click=${() => this._startEdit(card)}>&#9998;</button>
                              <button class="card-action-btn delete" title="Delete" @click=${() => this._deleteCard(card.id)}>&#10005;</button>`
                          : null}
                      </div>
                    </div>
                  </div>`
          )}
        </div>

        <div class="add-card-form">
          <textarea class="add-card-textarea" placeholder="Add a card..."
            .value=${this.newCardText || ""}
            @input=${(e: InputEvent) => (this.newCardText = (e.target as HTMLTextAreaElement).value)}
            @keydown=${(e: KeyboardEvent) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) this._addCard(); }}
          ></textarea>
          ${(this.newCardText || "").trim()
            ? html`<div class="add-card-actions">
                <button class="btn btn-primary" @click=${this._addCard}>Add card</button>
              </div>`
            : null}
        </div>
      </div>
    `;
  }
}
customElements.define("retro-column", RetroColumn);
