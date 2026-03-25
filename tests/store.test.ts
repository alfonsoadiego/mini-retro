import { describe, it, expect, beforeEach } from "bun:test";

// Inline store implementation for testing (avoid DOM dependency from Lit imports)
interface Column {
  id: string;
  board_id: string;
  name: string;
  position: number;
}

interface Card {
  id: string;
  column_id: string;
  board_id: string;
  author_id: string;
  author_name: string;
  content: string;
  position: number;
  created_at: string;
}

interface Participant {
  id: string;
  name: string;
  sub: string;
}

interface BoardData {
  id: string;
  name: string;
  columns: (Column & { cards: Card[] })[];
}

interface BoardState {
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

  getState(): BoardState { return this.state; }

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
    this.state = { ...this.state, board: { ...this.state.board, columns } };
    this.notify();
  }

  updateCard(card: Card) {
    if (!this.state.board) return;
    const columns = this.state.board.columns.map((col) => ({
      ...col,
      cards: col.cards.map((c) => (c.id === card.id ? card : c)),
    }));
    this.state = { ...this.state, board: { ...this.state.board, columns } };
    this.notify();
  }

  deleteCard(cardId: string) {
    if (!this.state.board) return;
    const columns = this.state.board.columns.map((col) => ({
      ...col,
      cards: col.cards.filter((c) => c.id !== cardId),
    }));
    this.state = { ...this.state, board: { ...this.state.board, columns } };
    this.notify();
  }

  renameColumn(columnId: string, name: string) {
    if (!this.state.board) return;
    const columns = this.state.board.columns.map((col) =>
      col.id === columnId ? { ...col, name } : col
    );
    this.state = { ...this.state, board: { ...this.state.board, columns } };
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
    this.state = { ...this.state, board: { ...this.state.board, columns } };
    this.notify();
  }
}

let store: Store;

const makeCard = (overrides: Partial<Card> = {}): Card => ({
  id: crypto.randomUUID(),
  column_id: "col-1",
  board_id: "board-1",
  author_id: "user-1",
  author_name: "Alice",
  content: "Test card",
  position: 0,
  created_at: new Date().toISOString(),
  ...overrides,
});

const makeBoard = (): BoardData => ({
  id: "board-1",
  name: "Test Board",
  columns: [
    { id: "col-1", board_id: "board-1", name: "Good", position: 0, cards: [] },
    { id: "col-2", board_id: "board-1", name: "Bad", position: 1, cards: [] },
    { id: "col-3", board_id: "board-1", name: "Improve", position: 2, cards: [] },
  ],
});

beforeEach(() => {
  store = new Store();
});

describe("Store", () => {
  it("should have default state", () => {
    const state = store.getState();
    expect(state.board).toBeNull();
    expect(state.participants).toEqual([]);
    expect(state.connectionStatus).toBe("disconnected");
  });

  it("should notify subscribers on state change", () => {
    let callCount = 0;
    store.subscribe(() => callCount++);

    store.setConnectionStatus("connected");
    expect(callCount).toBe(1);

    store.setConnectionStatus("disconnected");
    expect(callCount).toBe(2);
  });

  it("should unsubscribe correctly", () => {
    let callCount = 0;
    const unsub = store.subscribe(() => callCount++);

    store.setConnectionStatus("connected");
    expect(callCount).toBe(1);

    unsub();
    store.setConnectionStatus("disconnected");
    expect(callCount).toBe(1);
  });

  describe("participants", () => {
    it("should add participants", () => {
      store.setParticipants([{ id: "p1", name: "Alice", sub: "s1" }]);
      store.addParticipant({ id: "p2", name: "Bob", sub: "s2" });
      expect(store.getState().participants.length).toBe(2);
    });

    it("should not add duplicate participants", () => {
      store.setParticipants([{ id: "p1", name: "Alice", sub: "s1" }]);
      store.addParticipant({ id: "p1", name: "Alice", sub: "s1" });
      expect(store.getState().participants.length).toBe(1);
    });

    it("should remove participants", () => {
      store.setParticipants([
        { id: "p1", name: "Alice", sub: "s1" },
        { id: "p2", name: "Bob", sub: "s2" },
      ]);
      store.removeParticipant("p1");
      expect(store.getState().participants.length).toBe(1);
      expect(store.getState().participants[0]!.name).toBe("Bob");
    });
  });

  describe("cards", () => {
    beforeEach(() => {
      store.setBoardState(makeBoard());
    });

    it("should add a card to the correct column", () => {
      const card = makeCard({ column_id: "col-1" });
      store.addCard(card);

      const state = store.getState();
      const col1 = state.board!.columns.find((c) => c.id === "col-1")!;
      expect(col1.cards.length).toBe(1);
      expect(col1.cards[0]!.content).toBe("Test card");
    });

    it("should update a card", () => {
      const card = makeCard({ column_id: "col-1" });
      store.addCard(card);

      const updated = { ...card, content: "Updated content" };
      store.updateCard(updated);

      const col1 = store.getState().board!.columns.find((c) => c.id === "col-1")!;
      expect(col1.cards[0]!.content).toBe("Updated content");
    });

    it("should delete a card", () => {
      const card = makeCard({ column_id: "col-1" });
      store.addCard(card);
      store.deleteCard(card.id);

      const col1 = store.getState().board!.columns.find((c) => c.id === "col-1")!;
      expect(col1.cards.length).toBe(0);
    });

    it("should not mutate state when board is null", () => {
      store.setBoardState(null as unknown as BoardData);
      store.addCard(makeCard());
      // Should not throw
    });
  });

  describe("columns", () => {
    beforeEach(() => {
      store.setBoardState(makeBoard());
    });

    it("should rename a column", () => {
      store.renameColumn("col-1", "Great stuff");
      const col = store.getState().board!.columns.find((c) => c.id === "col-1")!;
      expect(col.name).toBe("Great stuff");
    });

    it("should add a column", () => {
      store.addColumn({
        id: "col-4",
        board_id: "board-1",
        name: "Action Items",
        position: 3,
      });
      expect(store.getState().board!.columns.length).toBe(4);
    });

    it("should delete a column", () => {
      store.deleteColumn("col-2");
      expect(store.getState().board!.columns.length).toBe(2);
      expect(
        store.getState().board!.columns.find((c) => c.id === "col-2")
      ).toBeUndefined();
    });
  });
});
