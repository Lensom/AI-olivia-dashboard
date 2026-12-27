import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissUndo, getUndo, offerUndo, putAllBack, putBack, takeUndo, UNDO_MS } from "./undo";

describe("the undo toast", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    dismissUndo();
    vi.useRealTimers();
  });

  it("runs the undo once when taken, and closes", () => {
    const undo = vi.fn();
    offerUndo("/tasks", "Task deleted", undo);
    takeUndo();
    takeUndo();
    expect(undo).toHaveBeenCalledTimes(1);
    expect(getUndo()).toBeNull();
  });

  it("goes away by itself", () => {
    offerUndo("/tasks", "Task deleted", () => {});
    vi.advanceTimersByTime(UNDO_MS - 1);
    expect(getUndo()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(getUndo()).toBeNull();
  });

  it("a new offer replaces the last and keeps its own full time", () => {
    offerUndo("/tasks", "first", () => {});
    vi.advanceTimersByTime(UNDO_MS - 100);
    offerUndo("/games", "second", () => {});
    vi.advanceTimersByTime(200);
    expect(getUndo()?.text).toBe("second");
  });

  it("a change on another page doesn't withdraw this page's offer", () => {
    offerUndo("/tasks", "Task deleted", () => {});
    dismissUndo("/games");
    expect(getUndo()?.owner).toBe("/tasks");
    dismissUndo("/tasks");
    expect(getUndo()).toBeNull();
  });

  it("a failed save withdraws only the offer it made", () => {
    const first = offerUndo("/tasks", "first", () => {});
    offerUndo("/tasks", "second", () => {});
    dismissUndo("/tasks", first);
    expect(getUndo()?.text).toBe("second");
  });
});

describe("putBack", () => {
  const a = { id: "a" };
  const b = { id: "b" };
  const c = { id: "c" };

  it("puts the row back where it was", () => {
    expect(putBack([a, c], b, 1)).toEqual([a, b, c]);
  });

  it("goes to the end when the list got shorter or the place is unknown", () => {
    expect(putBack([a], c, 5)).toEqual([a, c]);
    expect(putBack([a], c, -1)).toEqual([a, c]);
  });

  it("does nothing when the row is already there, so undoing twice adds it once", () => {
    const list = [a, b];
    expect(putBack(list, b, 0)).toBe(list);
  });
});

describe("putAllBack", () => {
  const [a, b, c, d, e] = ["a", "b", "c", "d", "e"].map((id) => ({ id }));

  it("restores the order whatever order the rows are given in", () => {
    const removed = [{ item: d, index: 3 }, { item: a, index: 0 }, { item: b, index: 1 }];
    expect(putAllBack([c, e], removed)).toEqual([a, b, c, d, e]);
  });

  it("keeps rows added since and doesn't double one that's already back", () => {
    const added = { id: "new" };
    expect(putAllBack([added, a, c], [{ item: b, index: 1 }, { item: c, index: 2 }])).toEqual([added, b, a, c]);
  });
});
