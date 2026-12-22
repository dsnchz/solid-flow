import { defaultsOf, isKind, type KindId, kindOf } from "./kinds";

/** A graph as plain data: small enough for a link. */
export type Patch = {
  readonly nodes: readonly PatchNode[];
  readonly wires: readonly Wire[];
};
export type PatchNode = {
  readonly id: string;
  readonly kind: KindId;
  readonly x: number;
  readonly y: number;
  readonly values: Readonly<Record<string, number>>;
};
export type Wire = { readonly from: string; readonly to: string; readonly input: string };

const COLUMN = 252;
const ROW = 250;

const patch = (
  nodes: Record<string, readonly [KindId, number, number, Record<string, number>?]>,
  wires: readonly (readonly [from: string, to: string, input: string])[],
): Patch => ({
  nodes: Object.entries(nodes).map(([id, [kind, column, row, values]]) => ({
    id,
    kind,
    x: column * COLUMN,
    y: row * ROW,
    values: { ...defaultsOf(kind), ...values },
  })),
  wires: wires.map(([from, to, input]) => ({ from, to, input })),
});

export const PATCHES = {
  Island: patch(
    {
      clouds: ["clouds", 0, 0.1, { scale: 2.1, speed: 0.22 }],
      cursor: ["cursor", 0, 1.1, { size: 0.4, level: 0.5 }],
      height: ["blend", 1, 0.55],
      contour: ["contour", 2, -0.3, { lines: 14, width: 1.3 }],
      palette: ["palette", 2, 0.62, { colors: 1, spread: 1.05 }],
      relief: ["relief", 2, 1.7, { depth: 0.22, sun: 2.4 }],
      land: ["blend", 3, 1.1, { mode: 1 }],
      map: ["blend", 4, 0.3, { mode: 2, amount: 0.75 }],
      grade: ["grade", 4, 1.35, { light: 1.3 }],
      screen: ["screen", 5, 0.7],
    },
    [
      ["clouds", "height", "a"],
      ["cursor", "height", "b"],
      ["height", "contour", "in"],
      ["height", "palette", "in"],
      ["height", "relief", "in"],
      ["palette", "land", "a"],
      ["relief", "land", "b"],
      ["contour", "map", "a"],
      ["grade", "map", "b"],
      ["land", "grade", "in"],
      ["map", "screen", "in"],
    ],
  ),
  Rosette: patch(
    {
      cells: ["cells", 0, 0, { scale: 4.4, speed: 0.7 }],
      lead: ["cells", 0, 1.15, { scale: 4.4, speed: 0.7, walls: 1 }],
      palette: ["palette", 1, 0, { colors: 3, spread: 1.7 }],
      glass: ["blend", 2, 0.6, { mode: 1 }],
      kaleidoscope: ["kaleidoscope", 3, 0.6, { slices: 10, spin: 0.12 }],
      swirl: ["swirl", 4, 0.6, { twist: 2.6, size: 0.8 }],
      screen: ["screen", 5, 0.7],
    },
    [
      ["cells", "palette", "in"],
      ["palette", "glass", "a"],
      ["lead", "glass", "b"],
      ["glass", "kaleidoscope", "in"],
      ["kaleidoscope", "swirl", "in"],
      ["swirl", "screen", "in"],
    ],
  ),
  Print: patch(
    {
      rings: ["rings", 0, 0, { count: 2.2, speed: 0.6 }],
      clouds: ["clouds", 0, 1.05, { scale: 1.8, speed: 0.6 }],
      warp: ["warp", 1, 0.5, { amount: 0.8 }],
      palette: ["palette", 2, 0.5, { colors: 0, spread: 1, shift: 0.12 }],
      halftone: ["halftone", 3, 0.5, { count: 58, angle: 0.45 }],
      screen: ["screen", 4, 0.6],
    },
    [
      ["rings", "warp", "in"],
      ["clouds", "warp", "by"],
      ["warp", "palette", "in"],
      ["palette", "halftone", "in"],
      ["halftone", "screen", "in"],
    ],
  ),
  Silk: patch(
    {
      clouds: ["clouds", 0, 0, { scale: 1.1, speed: 0.4 }],
      cursor: ["cursor", 0, 1.02, { size: 0.55, level: 0.5 }],
      push: ["blend", 1, 0.1],
      waves: ["waves", 1, 1.24, { count: 1.5, angle: 0.95, speed: 0.3 }],
      warp: ["warp", 2, 0.75, { amount: 0.8 }],
      relief: ["relief", 3, 0, { depth: 0.2, sun: 2.2 }],
      palette: ["palette", 3, 1.05, { colors: 5, spread: 0.92, shift: 0.04 }],
      cloth: ["blend", 4, 0.45, { mode: 1 }],
      grade: ["grade", 5, 0.45, { light: 1.55, contrast: 0.95, color: 1.05 }],
      screen: ["screen", 6, 0.55],
    },
    [
      ["clouds", "push", "a"],
      ["cursor", "push", "b"],
      ["push", "warp", "by"],
      ["waves", "warp", "in"],
      ["warp", "relief", "in"],
      ["warp", "palette", "in"],
      ["relief", "cloth", "a"],
      ["palette", "cloth", "b"],
      ["cloth", "grade", "in"],
      ["grade", "screen", "in"],
    ],
  ),
} as const satisfies Record<string, Patch>;
export type PatchName = keyof typeof PATCHES;
export const PATCH_NAMES = Object.keys(PATCHES) as readonly PatchName[];

/** Other numbers for every setting, within its bounds and not too far from where it is good. */
export const shuffled = (kind: KindId, values: Readonly<Record<string, number>>) =>
  Object.fromEntries(
    kindOf(kind).params.map(({ id, min, max, step, choices }) => {
      if (id === "mode" || id === "walls") return [id, values[id]!];
      const any = min + Math.random() ** (choices ? 1 : 1.7) * (max - min);
      const near = choices ? any : values[id]! * 0.45 + any * 0.55;
      return [id, step ? Math.round(near / step) * step : near];
    }),
  );

/** A graph as the end of a link, and back. */
export const toHash = ({ nodes, wires }: Patch): string => {
  const at = new Map(nodes.map((node, i) => [node.id, i]));
  const short = [
    nodes.map((n) => [
      n.kind,
      Math.round(n.x),
      Math.round(n.y),
      ...kindOf(n.kind).params.map((p) => Number(n.values[p.id]!.toFixed(3))),
    ]),
    wires.map((w) => [at.get(w.from), at.get(w.to), w.input]),
  ];
  return `#picture=${encodeURIComponent(btoa(JSON.stringify(short)))}`;
};

/** Reads a link's graph. A link can say anything: what makes no sense is left out. */
export const fromHash = (hash: string): Patch | undefined => {
  const encoded = /^#picture=(.+)$/.exec(hash)?.[1];
  if (!encoded) return undefined;
  let read: unknown;
  try {
    read = JSON.parse(atob(decodeURIComponent(encoded)));
  } catch {
    return undefined;
  }
  if (!Array.isArray(read) || !Array.isArray(read[0]) || !Array.isArray(read[1])) return undefined;
  const nodes: PatchNode[] = [];
  read[0].slice(0, 60).forEach((row: unknown, i) => {
    if (!Array.isArray(row) || !isKind(row[0])) return;
    const [kind, x, y, ...numbers] = row as [KindId, ...unknown[]];
    const values = Object.fromEntries(
      kindOf(kind).params.map((p, j) => {
        const value = Number(numbers[j]);
        return [p.id, Number.isFinite(value) ? Math.min(Math.max(value, p.min), p.max) : p.value];
      }),
    );
    nodes.push({ id: `n${i}`, kind, x: Number(x) || 0, y: Number(y) || 0, values });
  });
  const known = new Map(nodes.map((n) => [n.id, n]));
  const wires: Wire[] = [];
  for (const row of read[1] as unknown[]) {
    if (!Array.isArray(row)) continue;
    const wire = { from: `n${row[0]}`, to: `n${row[1]}`, input: String(row[2]) };
    const target = known.get(wire.to);
    if (!known.has(wire.from) || !target) continue;
    if (!kindOf(target.kind).inputs.some((input) => input.id === wire.input)) continue;
    if (wires.some((w) => w.to === wire.to && w.input === wire.input)) continue;
    if (!closesCircle(wires, wire.from, wire.to)) wires.push(wire);
  }
  return nodes.length > 0 ? { nodes, wires } : undefined;
};

/** Whether a wire from one node to another would lead back to where it starts. */
export const closesCircle = (
  wires: readonly { readonly from: string; readonly to: string }[],
  from: string,
  to: string,
): boolean => {
  const upstream = new Set([from]);
  for (const id of upstream) {
    for (const wire of wires) if (wire.to === id) upstream.add(wire.from);
  }
  return upstream.has(to);
};
