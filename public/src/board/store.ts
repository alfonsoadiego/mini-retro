export interface Column {
  id: string;
  board_id: string;
  name: string;
  color: string;
  position: number;
}

export interface Reaction {
  id: string;
  card_id: string;
  user_id: string;
  user_name: string;
  emoji: string;
}

export interface Card {
  id: string;
  column_id: string;
  board_id: string;
  author_id: string;
  author_name: string;
  content: string;
  position: number;
  created_at: string;
  reactions: Reaction[];
}

export interface Participant {
  id: string;
  name: string;
  sub: string;
}

export interface BoardData {
  id: string;
  name: string;
  columns: (Column & { cards: Card[] })[];
}

export interface CursorInfo {
  participantId: string;
  name: string;
  x: number;
  y: number;
  lastUpdate: number;
}

export interface BoardState {
  board: BoardData | null;
  participants: Participant[];
  cursors: Map<string, CursorInfo>;
  locked: boolean;
  revealed: boolean;
  hiddenBy: string | null;
  hiddenByName: string | null;
  /** Author subs whose cards stay visible. Empty means "show everyone". */
  authorFilter: string[];
  connectionStatus: "connected" | "connecting" | "disconnected";
}

type Listener = () => void;

class Store {
  private state: BoardState = {
    board: null,
    participants: [],
    cursors: new Map(),
    locked: false,
    revealed: true,
    hiddenBy: null,
    hiddenByName: null,
    authorFilter: [],
    connectionStatus: "disconnected",
  };

  private listeners = new Set<Listener>();

  getState(): BoardState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    for (const l of this.listeners) l();
  }

  setConnectionStatus(status: BoardState["connectionStatus"]) {
    this.state = { ...this.state, connectionStatus: status };
    this.notify();
  }

  setBoardState(board: BoardData) {
    this.state = { ...this.state, board };
    this.notify();
  }

  setParticipants(participants: Participant[]) {
    this.state = { ...this.state, participants };
    this.notify();
  }

  addParticipant(participant: Participant) {
    if (this.state.participants.some((p) => p.id === participant.id)) return;
    this.state = {
      ...this.state,
      participants: [...this.state.participants, participant],
    };
    this.notify();
  }

  removeParticipant(participantId: string) {
    const leaving = this.state.participants.find((p) => p.id === participantId);
    const participants = this.state.participants.filter((p) => p.id !== participantId);

    // Drop the filter for a sub that no longer has any connection open,
    // otherwise their cards would stay hidden with nothing to click to undo it.
    const stillHere = leaving
      ? participants.some((p) => p.sub === leaving.sub)
      : true;
    const authorFilter =
      leaving && !stillHere
        ? this.state.authorFilter.filter((s) => s !== leaving.sub)
        : this.state.authorFilter;

    this.state = { ...this.state, participants, authorFilter };
    this.notify();
  }

  addCard(card: Card) {
    if (!this.state.board) return;
    const columns = this.state.board.columns.map((col) => {
      if (col.id === card.column_id) {
        return { ...col, cards: [...col.cards, card] };
      }
      return col;
    });
    this.state = {
      ...this.state,
      board: { ...this.state.board, columns },
    };
    this.notify();
  }

  updateCard(card: Card) {
    if (!this.state.board) return;
    const columns = this.state.board.columns.map((col) => ({
      ...col,
      cards: col.cards.map((c) => (c.id === card.id ? card : c)),
    }));
    this.state = {
      ...this.state,
      board: { ...this.state.board, columns },
    };
    this.notify();
  }

  deleteCard(cardId: string) {
    if (!this.state.board) return;
    const columns = this.state.board.columns.map((col) => ({
      ...col,
      cards: col.cards.filter((c) => c.id !== cardId),
    }));
    this.state = {
      ...this.state,
      board: { ...this.state.board, columns },
    };
    this.notify();
  }

  moveCard(card: Card) {
    if (!this.state.board) return;
    // Remove from old column, add to new
    const columns = this.state.board.columns.map((col) => {
      const filtered = col.cards.filter((c) => c.id !== card.id);
      if (col.id === card.column_id) {
        const newCards = [...filtered];
        newCards.splice(card.position, 0, card);
        return { ...col, cards: newCards };
      }
      return { ...col, cards: filtered };
    });
    this.state = {
      ...this.state,
      board: { ...this.state.board, columns },
    };
    this.notify();
  }

  renameColumn(columnId: string, name: string) {
    if (!this.state.board) return;
    const columns = this.state.board.columns.map((col) =>
      col.id === columnId ? { ...col, name } : col
    );
    this.state = {
      ...this.state,
      board: { ...this.state.board, columns },
    };
    this.notify();
  }

  recolorColumn(columnId: string, color: string) {
    if (!this.state.board) return;
    const columns = this.state.board.columns.map((col) =>
      col.id === columnId ? { ...col, color } : col
    );
    this.state = {
      ...this.state,
      board: { ...this.state.board, columns },
    };
    this.notify();
  }

  addColumn(column: Column) {
    if (!this.state.board) return;
    this.state = {
      ...this.state,
      board: {
        ...this.state.board,
        columns: [...this.state.board.columns, { ...column, cards: [] }],
      },
    };
    this.notify();
  }

  deleteColumn(columnId: string) {
    if (!this.state.board) return;
    const columns = this.state.board.columns.filter((c) => c.id !== columnId);
    this.state = {
      ...this.state,
      board: { ...this.state.board, columns },
    };
    this.notify();
  }

  updateReactions(cardId: string, reactions: Reaction[]) {
    if (!this.state.board) return;
    const columns = this.state.board.columns.map((col) => ({
      ...col,
      cards: col.cards.map((c) =>
        c.id === cardId ? { ...c, reactions } : c
      ),
    }));
    this.state = {
      ...this.state,
      board: { ...this.state.board, columns },
    };
    this.notify();
  }

  setLocked(locked: boolean) {
    this.state = { ...this.state, locked };
    this.notify();
  }

  setRevealed(revealed: boolean, hiddenBy: string | null = null, hiddenByName: string | null = null) {
    this.state = { ...this.state, revealed, hiddenBy, hiddenByName };
    this.notify();
  }

  /** Local-only view filter; never leaves this browser. */
  toggleAuthorFilter(sub: string) {
    const current = this.state.authorFilter;
    const authorFilter = current.includes(sub)
      ? current.filter((s) => s !== sub)
      : [...current, sub];
    this.state = { ...this.state, authorFilter };
    this.notify();
  }

  clearAuthorFilter() {
    if (this.state.authorFilter.length === 0) return;
    this.state = { ...this.state, authorFilter: [] };
    this.notify();
  }

  updateCursor(participantId: string, name: string, x: number, y: number) {
    const cursors = new Map(this.state.cursors);
    if (x < 0 || y < 0) {
      cursors.delete(participantId);
    } else {
      cursors.set(participantId, { participantId, name, x, y, lastUpdate: Date.now() });
    }
    this.state = { ...this.state, cursors };
    this.notify();
  }

  removeCursor(participantId: string) {
    const cursors = new Map(this.state.cursors);
    cursors.delete(participantId);
    this.state = { ...this.state, cursors };
    this.notify();
  }
}

export const store = new Store();
