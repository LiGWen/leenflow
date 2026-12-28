import { describe, it, expect } from "vitest";
import { position, reply, size } from "../src/games/gomoku";
import { advance, settle, startDrop, width, height } from "../src/games/drops";
import { room, rooms, solved, walk, type Cargo } from "../src/games/crates";

describe("five in a row", () => {
  it.each([1, size, size + 1, size - 1])("finds wins on axis %i", (step) => {
    const line = Array.from({ length: 5 }, (_, i) => 7 + step * i);
    const result = position(
      line.flatMap((p, i) => (i === 4 ? [p] : [p, 200 + i])),
    );
    expect(result.winner).toBe(1);
    expect(result.line.sort((a, b) => a - b)).toEqual(line);
  });
  it("does not wrap and defends a split threat unless white can win", () => {
    expect(position([13, 60, 14, 61, 15, 62, 16, 63, 17]).winner).toBe(0);
    expect(reply(position([0, 60, 1, 61, 3, 62, 4]).board)).toBe(2);
    expect(reply(position([0, 60, 1, 61, 3, 62, 4, 63, 100]).board)).toBe(64);
  });
});
describe("gem pairs", () => {
  it("separates columns and scores cascades", () => {
    const grid = startDrop().grid;
    grid.splice(-width, 5, 2, 2, 2, 1, 1);
    grid.splice(-2 * width + 3, 2, 1, 1);
    grid[grid.length - 3 * width + 3] = 2;
    const result = settle(grid);
    expect(result.chain).toBe(2);
    expect(result.score).toBe(120);
    expect(result.grid.every((v) => !v)).toBe(true);
  });
  it("stops at walls, lands both gems, and ends on blocked spawn", () => {
    const d = startDrop();
    d.x = 0;
    expect(advance(d, "left", [1, 2])).toBe(d);
    expect(advance(d, "drop", [1, 2]).grid.filter(Boolean)).toEqual(d.gems);
    for (let row = 0; row < height; row++)
      d.grid[row * width + 3] = (row % 2) + 1;
    const over = advance(d, "drop", [1, 2]);
    expect(over.over).toBe(true);
    expect(advance(over, "down", [1, 1])).toBe(over);
  });
});
describe("cargo", () => {
  it("rejects double pushes and walls", () => {
    const level = room(0),
      cargo = { player: 16, boxes: [17, 18] };
    expect(walk(level, cargo, "right")).toBe(cargo);
    expect(walk(level, { ...cargo, player: 8 }, "up").player).toBe(8);
  });
  it.each(rooms.map((_, i) => i))(
    "room %i is solvable by legal moves",
    (index) => {
      const level = room(index);
      expect(rooms[index].every((row) => row.length === level.columns)).toBe(
        true,
      );
      expect(level.initial.boxes.length).toBe(level.targets.length);
      const queue: Cargo[] = [level.initial],
        seen = new Set<string>();
      for (const current of queue) {
        if (solved(level.targets, current)) return;
        for (const dir of ["up", "right", "down", "left"] as const) {
          const next = walk(level, current, dir);
          const key = `${next.player}:${[...next.boxes].sort()}`;
          if (next === current || seen.has(key)) continue;
          seen.add(key);
          queue.push(next);
        }
      }
      throw Error("No solution");
    },
  );
});
