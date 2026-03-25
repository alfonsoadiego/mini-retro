export interface Column {
  id: string;
  board_id: string;
  name: string;
  color: string;
  position: number;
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

export interface BoardState {
  board: BoardData | null;
  participants: Participant[];
  connectionStatus: "connected" | "connecting" | "disconnected";
}

type Listener = () => void;

class Store {
  private state: BoardState = {
    board: null,
    participants: [],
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
    this.state = {
      ...this.state,
      participants: this.state.participants.filter((p) => p.id !== participantId),
    };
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
}

export const store = new Store();
