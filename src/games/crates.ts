// Original rooms. # wall, @ courier, $ crate, . dock.
export const rooms = [
  ["#######", "#     #", "# @$ .#", "#     #", "#######"],
  ["#######", "#   . #", "#   $ #", "#  #  #", "# @   #", "#######"],
  ["########", "#   #  #", "# .   .#", "#  $ $ #", "#   @  #", "########"],
  [
    "########",
    "#  . . #",
    "# #  # #",
    "#  $ $ #",
    "#   #  #",
    "# @    #",
    "########",
  ],
  [
    "#########",
    "# .  #  #",
    "#  $ # .#",
    "##  @ $ #",
    "#   #   #",
    "#       #",
    "#########",
  ],
  [
    "########",
    "#  #   #",
    "#  . $ #",
    "# $ #  #",
    "#  # . #",
    "#  @   #",
    "########",
  ],
  [
    "#########",
    "# .   . #",
    "# # $ # #",
    "#  $ $  #",
    "#   #   #",
    "# @ .   #",
    "#########",
  ],
  [
    "#########",
    "#    .  #",
    "# #$# # #",
    "#   . $ #",
    "# $ # # #",
    "# @   . #",
    "#########",
  ],
];
export type Cargo = { player: number; boxes: number[] };
export function room(index: number) {
  const rows = rooms[index],
    map = rows.join("");
  const find = (symbol: string) =>
    Array.from(map, (c, i) => (c === symbol ? i : -1)).filter((i) => i >= 0);
  return {
    map,
    columns: rows[0].length,
    targets: find("."),
    initial: { player: map.indexOf("@"), boxes: find("$") },
  };
}
export type Direction = "left" | "right" | "up" | "down";
export function walk(
  level: ReturnType<typeof room>,
  cargo: Cargo,
  dir: Direction,
) {
  const step = { left: -1, right: 1, up: -level.columns, down: level.columns }[
    dir
  ];
  const player = cargo.player + step;
  if (level.map[player] === "#") return cargo;
  if (!cargo.boxes.includes(player)) return { player, boxes: cargo.boxes };
  const to = player + step;
  if (level.map[to] === "#" || cargo.boxes.includes(to)) return cargo;
  return { player, boxes: cargo.boxes.map((b) => (b === player ? to : b)) };
}
export const solved = (targets: number[], cargo: Cargo) =>
  targets.every((t) => cargo.boxes.includes(t));
