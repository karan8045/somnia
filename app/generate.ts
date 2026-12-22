import { Scene, rng } from "./client";
export type V = [number, number, number];
export type Box = {
  p: V;
  size: V;
  color: string;
  solid: boolean;
  light: boolean;
};
export function generate(w: Pick<Scene, "biome" | "traits" | "seed">) {
  const boxes: Box[] = [],
    r = rng(w.seed);
  const stone = "#575875",
    black = "#222138",
    gold = "#ffdaa0",
    ice = "#98e7ff",
    chalk = "#9693ac";
  function box(
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    color = stone,
    solid = false,
    light = false,
  ) {
    boxes.push({ p: [x, y, z], size: [a, b, c], color, solid, light });
  }
  function door(x: number, z: number) {
    for (const s of [-1, 1]) box(x + s * 1.45, 2, z, 0.3, 4, 0.65, chalk, true);
    box(x, 4, z, 3.2, 0.35, 0.7, chalk);
    box(
      x,
      2,
      z,
      2.6,
      4,
      0.1,
      w.traits.includes("red door") ? "#ff5850" : gold,
      false,
      true,
    );
  }
  door(0, -9);
  box(0, -0.3, 0, 24, 0.58, 26, stone);
  for (let i = -7; i <= 7; i++) box(0, 0, i * 1.8, 24, 0.01, 0.025, black);
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1])
      box(s * 2, 0.02, 9 - i * 4, 0.1, 0.04, 2.5, gold, false, true);
  if (w.biome === "station" || w.traits.includes("tracks")) {
    for (const side of [-1, 1]) {
      for (let i = -6; i <= 6; i++) {
        box(side * 4.4, 2.65, i * 4, 0.32, 5.3, 0.32, black, true);
        box(side * 4.4, 4.85, i * 4, 3, 0.22, 0.38, black);
        box(side * 4.4, 4.68, i * 4, 2, 0.07, 0.22, gold, false, true);
      }
      box(side * 4.4, 5.4, 0, 4.5, 0.24, 52, black);
      for (let j = -40; j <= 40; j++)
        box(side * 8, 0.02, j, 4, 0.1, 0.3, black);
      for (const s of [-1, 1])
        box(side * 8 + s * 1.15, 0.15, 0, 0.14, 0.2, 82, chalk);
    }
    for (let j = 0; j < 4; j++) {
      box(-8, 1.92, j * 8 - 18, 3.35, 3.4, 7.8, black, true);
      for (let k = -2; k <= 2; k++)
        box(
          -6.3,
          2.4,
          j * 8 - 18 + k * 1.38,
          0.05,
          1.14,
          1.1,
          gold,
          false,
          true,
        );
    }
  }
  if (
    ["school", "mall", "library", "house", "elevator", "hotel"].includes(
      w.biome,
    ) ||
    w.traits.includes("corridor")
  ) {
    box(0, 6, 0, 12, 0.3, 78, black);
    for (const s of [-1, 1])
      for (let i = -7; i <= 7; i++) {
        const z = i * 5;
        box(s * 6, 3, z, 0.4, 6, 5, chalk, true);
        box(s * 5.7, 2, z, 0.28, 4, 2.45, black, true);
        box(s * 5.5, 2.85, z, 0.05, 1, 1.8, ice, false, true);
        box(s * 5.4, 3, z - 2, 0.65, 6, 0.42, stone, true);
        box(0, 5.79, z, 2, 0.07, 0.32, gold, false, true);
        if (w.biome === "school" || w.biome === "library") {
          box(s * 3.9, 1, z, 1.45, 0.15, 2.5, black, true);
          for (const j of [-1, 1])
            box(s * 3.9, 0.49, z + j, 0.84, 1, 0.1, black);
        }
      }
  } else if (w.biome === "forest") {
    for (let i = 0; i < 160; i++) {
      const x = (i % 2 ? 1 : -1) * (4 + r() * 35),
        z = r() * 74 - 37,
        h = r() * 9 + 6;
      box(x, h / 2, z, 0.5, h, 0.5, black, true);
      for (let a = 0; a < 4; a++)
        box(
          x,
          h + a * 1.35,
          z,
          6 - a * 1.4,
          2,
          6 - a * 1.4,
          a % 2 ? "#213653" : "#263858",
        );
    }
  } else {
    for (let i = 0; i < 72; i++) {
      const x = (i % 2 ? 1 : -1) * (14 + r() * 34),
        z = r() * 84 - 42,
        h = 3 + r() * 28;
      box(x, h / 2 - 1, z, 4, h + 2, 4, black, true);
      for (let j = 1; j < h; j += 2)
        if (r() > 0.25)
          box(x - Math.sign(x) * 2.02, j, z, 0.04, 0.26, 3, ice, false, true);
    }
  }
  if (
    w.traits.includes("stairs") ||
    w.biome === "stairs" ||
    w.traits.includes("floating")
  ) {
    for (let i = 0; i < 28; i++)
      box(5, i * 0.3, 6 - i * 0.95, 3, 0.28, 1, chalk);
  }
  if (w.traits.includes("book"))
    for (let i = 0; i < 60; i++)
      box(
        r() * 14 - 7,
        2 + r() * 3,
        r() * 24 - 12,
        0.38,
        0.56,
        0.1,
        r() > 0.5 ? gold : black,
      );
  if (w.traits.includes("key"))
    box(-1.8, 1.3, -2, 0.15, 0.55, 0.15, gold, false, true);
  return boxes;
}
export function walk(p: V, dx: number, dz: number, boxes: Box[]): V {
  const free = (x: number, z: number) =>
    Math.max(Math.abs(x), Math.abs(z)) < 41 &&
    !boxes.some(
      (b) =>
        b.solid &&
        p[1] - 1.5 < b.p[1] + b.size[1] / 2 &&
        Math.abs(b.p[0] - x) < b.size[0] / 2 + 0.28 &&
        Math.abs(b.p[2] - z) < b.size[2] / 2 + 0.28,
    );
  const x = free(p[0] + dx, p[2]) ? p[0] + dx : p[0];
  return [x, p[1], free(x, p[2] + dz) ? p[2] + dz : p[2]];
}
