import { LitElement, html } from "lit";
import type { Column, Card } from "../store.ts";
import { REACTION_EMOJIS, EMOJI_COLUMNS } from "../emojis.ts";

export class RetroColumn extends LitElement {
  static properties = {
    column: { type: Object },
    currentUserSub: { type: String },
    locked: { type: Boolean },
    revealed: { type: Boolean },
    authorFilter: { type: Array },
    newCardText: { state: true },
    editingCardId: { state: true },
    editText: { state: true },
    pickerCardId: { state: true },
  };

  declare column: Column & { cards: Card[] };
  declare currentUserSub: string;
  declare locked: boolean;
  declare revealed: boolean;
  declare authorFilter: string[];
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

  private get _isFiltering(): boolean {
    return (this.authorFilter || []).length > 0;
  }

  private get _visibleCards(): Card[] {
    const cards = this.column.cards || [];
    if (!this._isFiltering) return cards;
    return cards.filter((c) => this.authorFilter.includes(c.author_id));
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

  private _onDragStart(e: DragEvent, cardId: string) {
    e.dataTransfer!.setData("text/plain", cardId);
    e.dataTransfer!.effectAllowed = "move";
    (e.target as HTMLElement).classList.add("dragging");
  }

  private _onDragEnd(e: DragEvent) {
    (e.target as HTMLElement).classList.remove("dragging");
  }

  private _onDragOver(e: DragEvent) {
    e.preventDefault();
    e.dataTransfer!.dropEffect = "move";
    const cardsEl = (e.currentTarget as HTMLElement);
    cardsEl.classList.add("drag-over");
  }

  private _onDragLeave(e: DragEvent) {
    (e.currentTarget as HTMLElement).classList.remove("drag-over");
  }

  private _onDrop(e: DragEvent) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).classList.remove("drag-over");
    const cardId = e.dataTransfer!.getData("text/plain");
    if (!cardId) return;

    // Drop position is derived from the rendered cards, so a filtered column
    // would compute an index into the wrong list. Reordering stays off while
    // filtering (the UI also blocks it).
    if (this._isFiltering) return;

    // Calculate drop position based on mouse Y relative to existing cards
    const cardsEl = e.currentTarget as HTMLElement;
    const cardEls = Array.from(cardsEl.querySelectorAll(".retro-card"));
    let position = cardEls.length;
    for (let i = 0; i < cardEls.length; i++) {
      const rect = cardEls[i]!.getBoundingClientRect();
      if (e.clientY < rect.top + rect.height / 2) {
        position = i;
        break;
      }
    }

    this._send({ type: "card:move", cardId, toColumnId: this.column.id, position });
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

    // The picker is anchored to this row, not to the "+" button: the button
    // drifts right as chips are added and a 3-row picker would overflow the column.
    return html`
      <div style="position:relative;display:flex;flex-wrap:wrap;gap:4px;margin-top:8px;align-items:center">
        ${Array.from(groups.entries()).map(
          ([emoji, g]) => html`
            <button
              class="reaction-chip ${g.myVote ? "my-vote" : ""}"
              style="display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;font-size:0.75rem;background:var(--bg-glass);border:1px solid var(--border-glass);cursor:pointer"
              title="${g.users.join(", ")}"
              @click=${() => this._react(card.id, emoji)}
            >${emoji} ${g.count}</button>
          `
        )}
        <button style="width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:0.9rem;color:var(--text-secondary);background:var(--bg-glass);border:1px solid var(--border-glass);cursor:pointer"
          @click=${() => this._togglePicker(card.id)}>+</button>
        ${this.pickerCardId === card.id
          ? html`
              <div class="emoji-picker" style="grid-template-columns:repeat(${EMOJI_COLUMNS},28px)">
                ${REACTION_EMOJIS.map(
                  (e) => html`<button title=${e} style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;border-radius:4px;font-size:1rem;cursor:pointer;background:none;border:none" @click=${() => this._react(card.id, e)}>${e}</button>`
                )}
              </div>
            `
          : null}
      </div>
    `;
  }

  render() {
    const col = this.column;
    if (!col) return html``;

    const visible = this._visibleCards;
    const total = (col.cards || []).length;
    const canDrag = !this.locked && !this._isFiltering;

    return html`
      <div class="retro-column ${this._isFiltering ? "column-filtered" : ""}" style="--col-accent: ${col.color}">
        <div class="column-header">
          ${!this.locked ? html`<input type="color" class="column-color-picker" .value=${col.color}
            @change=${this._recolor} title="Change column color" />` : null}
          ${this.locked
            ? html`<span class="column-title" style="padding:2px 6px">${col.name}</span>`
            : html`<input class="column-title" .value=${col.name}
                @blur=${this._renameColumn}
                @keydown=${(e: KeyboardEvent) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />`}
          <span class="column-card-count" title=${this._isFiltering ? `${visible.length} of ${total} cards shown` : ""}>
            ${this._isFiltering ? `${visible.length}/${total}` : total}
          </span>
        </div>

        <div class="column-cards"
          @dragover=${canDrag ? this._onDragOver : null}
          @dragleave=${canDrag ? this._onDragLeave : null}
          @drop=${canDrag ? this._onDrop : null}
        >
          ${this._isFiltering && visible.length === 0
            ? html`<div class="column-empty-filtered">No cards from the selected people</div>`
            : null}
          ${visible.map((card) => {
            const isOwn = card.author_id === this.currentUserSub;
            const hidden = this.revealed === false && !isOwn;
            return this.editingCardId === card.id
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
                  <div class="retro-card ${hidden ? "card-hidden" : ""} ${this.pickerCardId === card.id ? "picker-open" : ""}"
                    draggable=${canDrag && !hidden ? "true" : "false"}
                    @dragstart=${canDrag && !hidden ? (e: DragEvent) => this._onDragStart(e, card.id) : null}
                    @dragend=${canDrag && !hidden ? this._onDragEnd : null}
                  >
                    ${hidden
                      ? html`
                          <div class="card-content card-content-hidden">${"▒".repeat(Math.min(40, Math.max(12, card.content.length)))}</div>
                          <div class="card-footer">
                            <span class="card-author card-author-hidden">
                              <span class="card-author-dot"></span>
                              🤐 hidden until reveal
                            </span>
                          </div>`
                      : html`
                          <div class="card-content">${card.content}</div>
                          ${this._renderReactions(card)}
                          <div class="card-footer">
                            <span class="card-author">
                              <span class="card-author-dot"></span>
                              ${card.author_name}
                            </span>
                            <div class="card-actions">
                              ${!this.locked && isOwn
                                ? html`
                                    <button class="card-action-btn" title="Edit" @click=${() => this._startEdit(card)}>&#9998;</button>
                                    <button class="card-action-btn delete" title="Delete" @click=${() => this._deleteCard(card.id)}>&#10005;</button>`
                                : null}
                            </div>
                          </div>`}
                  </div>`;
          })}
        </div>

        ${!this.locked ? html`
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
        ` : null}
      </div>
    `;
  }
}
customElements.define("retro-column", RetroColumn);
