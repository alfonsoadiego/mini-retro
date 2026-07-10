import { describe, it, expect, beforeEach } from "bun:test";
import { store } from "../public/src/board/store.ts";

// The real store (not a copy): it has no DOM dependencies.
const participant = (id: string, sub: string, name: string) => ({ id, sub, name });

describe("author filter", () => {
  beforeEach(() => {
    store.clearAuthorFilter();
    store.setParticipants([]);
  });

  it("should start empty, meaning everyone is shown", () => {
    expect(store.getState().authorFilter).toEqual([]);
  });

  it("should add a sub when toggled on", () => {
    store.toggleAuthorFilter("user-1");
    expect(store.getState().authorFilter).toEqual(["user-1"]);
  });

  it("should remove a sub when toggled twice", () => {
    store.toggleAuthorFilter("user-1");
    store.toggleAuthorFilter("user-1");
    expect(store.getState().authorFilter).toEqual([]);
  });

  it("should accumulate several people", () => {
    store.toggleAuthorFilter("user-1");
    store.toggleAuthorFilter("user-2");
    expect(store.getState().authorFilter).toEqual(["user-1", "user-2"]);
  });

  it("should clear every selection", () => {
    store.toggleAuthorFilter("user-1");
    store.toggleAuthorFilter("user-2");
    store.clearAuthorFilter();
    expect(store.getState().authorFilter).toEqual([]);
  });

  it("should notify subscribers on toggle", () => {
    let calls = 0;
    const unsub = store.subscribe(() => calls++);
    store.toggleAuthorFilter("user-1");
    unsub();
    expect(calls).toBe(1);
  });

  it("should not notify when clearing an already empty filter", () => {
    let calls = 0;
    const unsub = store.subscribe(() => calls++);
    store.clearAuthorFilter();
    unsub();
    expect(calls).toBe(0);
  });

  it("should drop the filter for a participant who disconnects", () => {
    store.setParticipants([participant("p1", "user-1", "Alice")]);
    store.toggleAuthorFilter("user-1");
    store.removeParticipant("p1");
    expect(store.getState().authorFilter).toEqual([]);
  });

  it("should keep the filter while the same person has another tab open", () => {
    store.setParticipants([
      participant("p1", "user-1", "Alice"),
      participant("p2", "user-1", "Alice"),
    ]);
    store.toggleAuthorFilter("user-1");
    store.removeParticipant("p1");
    expect(store.getState().authorFilter).toEqual(["user-1"]);
  });

  it("should not disturb other people's filters when one leaves", () => {
    store.setParticipants([
      participant("p1", "user-1", "Alice"),
      participant("p2", "user-2", "Bob"),
    ]);
    store.toggleAuthorFilter("user-1");
    store.toggleAuthorFilter("user-2");
    store.removeParticipant("p1");
    expect(store.getState().authorFilter).toEqual(["user-2"]);
  });
});
