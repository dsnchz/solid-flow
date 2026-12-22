/** What a node has to say about itself: its inputs, what can be set, and a piece of GLSL. */
export type Kind = {
  readonly label: string;
  readonly group: Group;
  readonly inputs: readonly Input[];
  readonly params: readonly Param[];
  /**
   * The body of the node's function `vec3 f(vec2 p)`: a color for each point `p` of the picture,
   * which is one unit high and has its origin in the middle. `inputs` are functions of the same
   * kind, `values` the numbers that were set.
   */
  readonly glsl: (
    inputs: Readonly<Record<string, (point: string) => string>>,
    values: Readonly<Record<string, string>>,
  ) => string;
};

type Input = { readonly id: string; readonly label: string };
export type Param = {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  /** Names for the numbers 0, 1, 2, ...: the setting is one of them. */
  readonly choices?: readonly string[];
};

export const GROUPS = {
  source: { label: "Sources", color: "#ffb84d" },
  shape: { label: "Shape", color: "#5cc8ff" },
  mix: { label: "Combine", color: "#a48bff" },
  color: { label: "Color", color: "#ff7ab8" },
  screen: { label: "Screen", color: "#ffffff" },
} as const;
export type Group = keyof typeof GROUPS;

/** Five colors each, from dark to light. */
export const PALETTES: readonly (readonly string[])[] = [
  ["#0b0614", "#4a0f3c", "#c2273d", "#ff8a3c", "#ffe9b0"],
  ["#04121f", "#0a4a5c", "#17a398", "#a8e6a1", "#fff8d6"],
  ["#0a0420", "#3a0ca3", "#7b2ff7", "#f72585", "#ffd6e8"],
  ["#020b16", "#05445e", "#1fd1a5", "#b388ff", "#f5f0ff"],
  ["#0d1208", "#31491f", "#7a8f2c", "#d8c15a", "#fff6dc"],
  ["#1b1464", "#ff4e8b", "#ffa69e", "#7ee8fa", "#eec0ff"],
  ["#101820", "#5b2a1d", "#b5562b", "#e8b27a", "#f4ead5"],
  ["#0c0c10", "#3b3f4a", "#8d94a3", "#d9dce2", "#ffffff"],
];

const IN: Input = { id: "in", label: "Picture" };
const BY: Input = { id: "by", label: "By" };

const number = (
  id: string,
  label: string,
  value: number,
  min: number,
  max: number,
  step?: number,
): Param => ({ id, label, value, min, max, step });

export const KINDS = {
  clouds: {
    label: "Clouds",
    group: "source",
    inputs: [],
    params: [number("scale", "Scale", 2.4, 0.5, 9), number("speed", "Speed", 0.5, 0, 2)],
    glsl: (_, v) => `return vec3(0.5 + 0.75 * clouds(p * ${v.scale}, time * ${v.speed}));`,
  },
  cells: {
    label: "Cells",
    group: "source",
    inputs: [],
    params: [
      number("scale", "Scale", 5, 1, 18),
      number("speed", "Speed", 0.6, 0, 3),
      number("walls", "Walls", 0, 0, 1),
    ],
    glsl: (_, v) => `vec2 d = cells(p * ${v.scale}, time * ${v.speed});
  return vec3(mix(d.x, smoothstep(0.0, 0.16, d.y - d.x), ${v.walls}));`,
  },
  waves: {
    label: "Waves",
    group: "source",
    inputs: [],
    params: [
      number("count", "Count", 5, 1, 40),
      number("angle", "Angle", 0.6, 0, 3.14),
      number("speed", "Speed", 0.5, -3, 3),
    ],
    glsl: (_, v) => `float x = dot(p, vec2(cos(${v.angle}), sin(${v.angle})));
  return vec3(0.5 + 0.5 * sin(x * ${v.count} * TAU - time * ${v.speed} * 2.0));`,
  },
  rings: {
    label: "Rings",
    group: "source",
    inputs: [],
    params: [number("count", "Count", 5, 0.5, 30), number("speed", "Speed", 0.5, -3, 3)],
    glsl: (_, v) =>
      `return vec3(0.5 + 0.5 * sin(length(p) * ${v.count} * TAU - time * ${v.speed} * 2.0));`,
  },
  cursor: {
    label: "Cursor",
    group: "source",
    inputs: [],
    params: [number("size", "Size", 0.35, 0.05, 1.2), number("level", "Level", 1, 0, 2)],
    glsl: (_, v) => `float d = length(p - cursor) / ${v.size};
  return vec3(${v.level} * exp(-d * d * 3.0));`,
  },
  warp: {
    label: "Warp",
    group: "shape",
    inputs: [IN, BY],
    params: [number("amount", "Amount", 0.35, 0, 1.5)],
    glsl: (i, v) =>
      `vec2 d = vec2(light(${i.by!("p")}), light(${i.by!("p.yx + vec2(3.1, -1.7)")})) - 0.5;
  return ${i.in!(`p + d * ${v.amount}`)};`,
  },
  kaleidoscope: {
    label: "Kaleidoscope",
    group: "shape",
    inputs: [IN],
    params: [number("slices", "Slices", 6, 2, 24, 1), number("spin", "Spin", 0.15, -1, 1)],
    glsl: (i, v) => `float slice = TAU / ${v.slices};
  float a = mod(atan(p.y, p.x) + time * ${v.spin}, slice);
  a = abs(a - slice * 0.5);
  return ${i.in!("length(p) * vec2(cos(a), sin(a))")};`,
  },
  swirl: {
    label: "Swirl",
    group: "shape",
    inputs: [IN],
    params: [number("twist", "Twist", 4, -14, 14), number("size", "Size", 0.7, 0.1, 1.5)],
    glsl: (i, v) => `float a = ${v.twist} * exp(-dot(p, p) / (${v.size} * ${v.size}) * 3.0);
  return ${i.in!("mat2(cos(a), sin(a), -sin(a), cos(a)) * p")};`,
  },
  mosaic: {
    label: "Mosaic",
    group: "shape",
    inputs: [IN],
    params: [number("count", "Count", 28, 4, 120, 1), number("gap", "Gap", 0.12, 0, 0.6)],
    glsl: (i, v) => `vec2 q = p * ${v.count};
  vec2 f = abs(fract(q) - 0.5) * 2.0;
  float tile = 1.0 - smoothstep(1.0 - ${v.gap} - 0.08, 1.0 - ${v.gap} + 0.08, max(f.x, f.y));
  return ${i.in!(`(floor(q) + 0.5) / ${v.count}`)} * tile;`,
  },
  blend: {
    label: "Blend",
    group: "mix",
    inputs: [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ],
    params: [
      {
        ...number("mode", "Mode", 0, 0, 4, 1),
        choices: ["Add", "Multiply", "Screen", "Difference", "Lighten"],
      },
      number("amount", "Amount", 1, 0, 1),
    ],
    glsl: (i, v) => `return blend(${i.a!("p")}, ${i.b!("p")}, int(${v.mode}), ${v.amount});`,
  },
  mask: {
    label: "Mask",
    group: "mix",
    inputs: [{ id: "a", label: "Dark" }, { id: "b", label: "Light" }, BY],
    params: [number("level", "Level", 0.5, 0, 1), number("soft", "Softness", 0.2, 0.005, 1)],
    glsl: (i, v) =>
      `float m = smoothstep(${v.level} - ${v.soft} * 0.5, ${v.level} + ${v.soft} * 0.5, light(${i.by!("p")}));
  return mix(${i.a!("p")}, ${i.b!("p")}, m);`,
  },
  contour: {
    label: "Contour",
    group: "mix",
    inputs: [IN],
    params: [number("lines", "Lines", 10, 2, 40, 1), number("width", "Width", 1.2, 0.5, 5)],
    glsl: (i, v) => `float x = light(${i.in!("p")}) * ${v.lines};
  float d = abs(fract(x + 0.5) - 0.5);
  float w = max(fwidth(x), 0.0001) * ${v.width};
  return vec3(1.0 - smoothstep(w * 0.5, w * 1.1, d));`,
  },
  relief: {
    label: "Relief",
    group: "mix",
    inputs: [IN],
    params: [number("depth", "Depth", 0.35, 0, 1.5), number("sun", "Sun", 2.3, 0, 6.28)],
    glsl: (i, v) => `const float e = 0.004;
  float h = light(${i.in!("p")});
  vec2 g = vec2(light(${i.in!("p + vec2(e, 0.0)")}) - h, light(${i.in!("p + vec2(0.0, e)")}) - h) / e;
  vec3 n = normalize(vec3(-g * ${v.depth}, 1.0));
  vec3 l = normalize(vec3(cos(${v.sun}), sin(${v.sun}), 0.8));
  float s = max(dot(n, l), 0.0);
  return vec3(s * 0.85 + 0.35 * pow(max(dot(reflect(-l, n), vec3(0.0, 0.0, 1.0)), 0.0), 24.0));`,
  },
  palette: {
    label: "Palette",
    group: "color",
    inputs: [IN],
    params: [
      { ...number("colors", "Colors", 0, 0, PALETTES.length - 1, 1), choices: [] },
      number("spread", "Spread", 1, 0.2, 5),
      number("shift", "Shift", 0, 0, 1),
    ],
    glsl: (i, v) =>
      `return palette(light(${i.in!("p")}) * ${v.spread} + ${v.shift}, int(${v.colors}));`,
  },
  grade: {
    label: "Grade",
    group: "color",
    inputs: [IN],
    params: [
      number("light", "Light", 1, 0, 2.5),
      number("contrast", "Contrast", 1.1, 0.3, 3),
      number("color", "Color", 1.1, 0, 2.5),
    ],
    glsl: (i, v) => `vec3 c = (${i.in!("p")} * ${v.light} - 0.5) * ${v.contrast} + 0.5;
  return clamp(mix(vec3(light(c)), c, ${v.color}), 0.0, 1.0);`,
  },
  halftone: {
    label: "Halftone",
    group: "color",
    inputs: [IN],
    params: [number("count", "Count", 60, 12, 160, 1), number("angle", "Angle", 0.5, 0, 1.57)],
    glsl: (
      i,
      v,
    ) => `mat2 turn = mat2(cos(${v.angle}), sin(${v.angle}), -sin(${v.angle}), cos(${v.angle}));
  vec2 q = turn * p * ${v.count};
  vec3 c = ${i.in!(`(floor(q) + 0.5) * turn / ${v.count}`)};
  float r = sqrt(clamp(light(c), 0.0, 1.0)) * 0.72;
  float d = length(fract(q) - 0.5);
  float w = max(fwidth(q.x) + fwidth(q.y), 0.02) * 0.5;
  return c / max(light(c), 0.35) * (1.0 - smoothstep(r - w, r + w, d));`,
  },
  screen: {
    label: "Screen",
    group: "screen",
    inputs: [IN],
    params: [],
    glsl: (i) => `return ${i.in!("p")};`,
  },
} as const satisfies Record<string, Kind>;

export type KindId = keyof typeof KINDS;
export const KIND_IDS = Object.keys(KINDS) as readonly KindId[];
export const kindOf = (id: KindId): Kind => KINDS[id];

export const isKind = (value: unknown): value is KindId =>
  typeof value === "string" && Object.hasOwn(KINDS, value);

/** The settings a new node starts with. */
export const defaultsOf = (id: KindId): Record<string, number> =>
  Object.fromEntries(kindOf(id).params.map((param) => [param.id, param.value]));
