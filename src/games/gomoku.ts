export const size = 15;
const axes = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];
const at = (x: number, y: number) =>
  x < 0 || x >= size || y < 0 || y >= size ? -1 : y * size + x;

export function position(moves: number[]) {
  const board = Array<number>(size * size).fill(0);
  moves.forEach((p, i) => (board[p] = (i % 2) + 1));
  const last = moves.at(-1);
  if (last !== undefined) {
    for (const [dx, dy] of axes) {
      const line = [last];
      for (const dir of [-1, 1]) {
        for (let n = dir; ; n += dir) {
          const p = at(
            (last % size) + n * dx,
            Math.floor(last / size) + n * dy,
          );
          if (board[p] !== board[last]) break;
          line.push(p);
        }
      }
      if (line.length >= 5) return { board, line, winner: board[last] };
    }
  }
  return {
    board,
    line: [] as number[],
    winner: moves.length === board.length ? 3 : 0,
  };
}

// White scores every unblocked five-cell window through a candidate, including gaps.
export function reply(board: number[]) {
  let best = -1,
    high = -Infinity;
  board.forEach((stone, p) => {
    if (stone) return;
    const x = p % size,
      y = Math.floor(p / size);
    let score = -Math.hypot(x - 7, y - 7);
    for (const [dx, dy] of axes) {
      for (let start = -4; start <= 0; start++) {
        let black = 0,
          white = 0;
        for (let n = start; n < start + 5; n++) {
          const cell = board[at(x + dx * n, y + dy * n)];
          if (cell === undefined) {
            black = white = 1;
            break;
          }
          if (cell === 1) black++;
          if (cell === 2) white++;
        }
        if (!white) score += [0, 2, 24, 450, 20000][black];
        if (!black) score += [0, 3, 30, 560, 500000][white];
      }
    }
    if (score > high) {
      best = p;
      high = score;
    }
  });
  return best;
}
