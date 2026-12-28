// A hinged pair of gems. Each column settles independently; connected groups cascade.
export const width = 8,
  height = 13;
export type Pair = [number, number];
export type Drop = {
  grid: number[];
  gems: Pair;
  next: Pair;
  x: number;
  y: number;
  turn: number;
  score: number;
  placed: number;
  chain: number;
  over: boolean;
};
export const roll = (): Pair => [
  1 + Math.floor(Math.random() * 4),
  1 + Math.floor(Math.random() * 4),
];
export function startDrop(): Drop {
  return {
    grid: Array(width * height).fill(0),
    gems: roll(),
    next: roll(),
    x: 3,
    y: 0,
    turn: 0,
    score: 0,
    placed: 0,
    chain: 0,
    over: false,
  };
}
export function cells({ x, y, turn }: Drop) {
  const [dx, dy] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ][turn];
  return [
    [x, y],
    [x + dx, y + dy],
  ];
}
const fits = (d: Drop) =>
  cells(d).every(
    ([x, y]) =>
      x >= 0 && x < width && y >= 0 && y < height && !d.grid[x + width * y],
  );
export function settle(input: number[]) {
  const grid = input.slice();
  let score = 0,
    chain = 0;
  for (;;) {
    for (let x = 0; x < width; x++) {
      let cursor = x + (height - 1) * width;
      for (let p = cursor; p >= 0; p -= width) {
        if (grid[p]) {
          grid[cursor] = grid[p];
          cursor -= width;
        }
      }
      for (; cursor >= 0; cursor -= width) grid[cursor] = 0;
    }
    const seen = new Set<number>(),
      clear: number[] = [];
    grid.forEach((color, p) => {
      if (!color || seen.has(p)) return;
      const group = [p];
      seen.add(p);
      for (const i of group) {
        for (const j of [i - width, i + width, i - 1, i + 1]) {
          if (
            grid[j] !== color ||
            seen.has(j) ||
            Math.abs((i % width) - (j % width)) > 1
          )
            continue;
          group.push(j);
          seen.add(j);
        }
      }
      if (group.length >= 4) clear.push(...group);
    });
    if (!clear.length) return { grid, score, chain };
    chain++;
    score += clear.length * 10 * chain;
    clear.forEach((i) => (grid[i] = 0));
  }
}
export function landing(d: Drop) {
  while (fits({ ...d, y: d.y + 1 })) d = { ...d, y: d.y + 1 };
  return d;
}
export type Action = "left" | "right" | "rotate" | "down" | "drop";
export function advance(d: Drop, action: Action, next: Pair): Drop {
  if (d.over) return d;
  if (action === "rotate") {
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
    ]) {
      const r = { ...d, turn: (d.turn + 1) % 4, x: d.x + dx, y: d.y + dy };
      if (fits(r)) return r;
    }
    return d;
  }
  if (action === "left" || action === "right") {
    const shifted = { ...d, x: d.x + (action === "left" ? -1 : 1) };
    return fits(shifted) ? shifted : d;
  }
  const below = { ...d, y: d.y + 1 };
  if (action === "down" && fits(below)) return below;
  const grid = d.grid.slice();
  cells(landing(d)).forEach(([x, y], i) => (grid[x + y * width] = d.gems[i]));
  const settled = settle(grid);
  const result = {
    ...settled,
    x: 3,
    y: 0,
    turn: 0,
    gems: d.next,
    next,
    placed: d.placed + 1,
    score: d.score + settled.score,
    over: false,
  };
  return { ...result, over: !fits(result) };
}
