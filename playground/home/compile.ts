import { type KindId, kindOf, PALETTES } from "./kinds";

/** What of the graph makes the programs. Where its nodes are and what they are set to does not. */
export type Wiring = {
  readonly kinds: Readonly<Record<string, KindId>>;
  /** What is wired to an input, by `node/input`. */
  readonly inputs: Readonly<Record<string, string>>;
};

export type Program = {
  readonly source: string;
  /** Which settings the numbers in `v` are, in order. */
  readonly values: readonly { readonly node: string; readonly param: string }[];
};

const channels = (hex: string) =>
  [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(", ");

const HEAD = `#version 300 es
precision highp float;
uniform vec2 origin, size, cursor;
uniform float time;
out vec4 color;
const float TAU = 6.2831853;

float light(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

uint hash(ivec2 i) {
  uvec2 q = uvec2(i) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  return n ^ (n >> 15);
}
// Gradients that turn with time, so that the noise flows in place.
vec2 slope(ivec2 i, float t) {
  float a = float(hash(i)) * (TAU / 4294967295.0) + t;
  return vec2(cos(a), sin(a));
}
float noise(vec2 p, float t) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(dot(slope(i, t), f), dot(slope(i + ivec2(1, 0), t), f - vec2(1.0, 0.0)), u.x),
    mix(dot(slope(i + ivec2(0, 1), t), f - vec2(0.0, 1.0)), dot(slope(i + ivec2(1, 1), t), f - 1.0), u.x),
    u.y);
}
float clouds(vec2 p, float t) {
  const mat2 turn = mat2(1.6, 1.2, -1.2, 1.6);
  float sum = 0.0, part = 0.62;
  for (int i = 0; i < 4; i++) {
    sum += part * noise(p, t);
    p = turn * p + 7.3;
    t *= 1.35;
    part *= 0.48;
  }
  return sum;
}
// How far the nearest cell's center is, and the second nearest one's.
vec2 cells(vec2 p, float t) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p), d = vec2(8.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    uint n = hash(i + ivec2(x, y));
    vec2 center = vec2(x, y) + 0.5 + 0.42 * sin(t + TAU * vec2(n & 0xffffu, n >> 16) / 65535.0);
    float far = length(center - f);
    d = far < d.x ? vec2(far, d.x) : vec2(d.x, min(d.y, far));
  }
  return d;
}
vec3 blend(vec3 a, vec3 b, int mode, float amount) {
  vec3 c = mode == 0 ? a + b
    : mode == 1 ? a * b
    : mode == 2 ? 1.0 - (1.0 - a) * (1.0 - b)
    : mode == 3 ? abs(a - b)
    : max(a, b);
  return mix(a, c, amount);
}
const vec3 COLORS[${PALETTES.length * 5}] = vec3[](${PALETTES.flat()
  .map((hex) => `vec3(${channels(hex)})`)
  .join(", ")});
// There and back again, so that it never jumps.
vec3 palette(float x, int which) {
  x = abs(mod(x + 1.0, 2.0) - 1.0) * 4.0;
  int i = int(min(floor(x), 3.0));
  return mix(COLORS[which * 5 + i], COLORS[which * 5 + i + 1], smoothstep(0.0, 1.0, x - float(i)));
}
`;

/** The program that draws what a node makes of everything wired to it. */
export const compile = (wiring: Wiring, node: string): Program => {
  const numbers = new Map<string, number>();
  const functions: string[] = [];
  const values: { node: string; param: string }[] = [];

  // A node comes after what it is wired to, once, however many wires lead there. (The flow refuses
  // a wire that would close a circle.)
  const visit = (id: string): number => {
    const known = numbers.get(id);
    if (known !== undefined) return known;
    const kind = kindOf(wiring.kinds[id]!);
    const inputs = Object.fromEntries(
      kind.inputs.map((input) => {
        const from = wiring.inputs[`${id}/${input.id}`];
        const number = from === undefined ? undefined : visit(from);
        return [
          input.id,
          (point: string) => (number === undefined ? "vec3(0.0)" : `f${number}(${point})`),
        ];
      }),
    );
    const settings = Object.fromEntries(
      kind.params.map((param) => {
        values.push({ node: id, param: param.id });
        return [param.id, `v[${values.length - 1}]`];
      }),
    );
    const number = numbers.size;
    numbers.set(id, number);
    functions.push(`vec3 f${number}(vec2 p) {\n  ${kind.glsl(inputs, settings)}\n}`);
    return number;
  };
  const last = visit(node);

  return {
    source: `${HEAD}uniform float v[${Math.max(values.length, 1)}];
${functions.join("\n")}
void main() {
  color = vec4(f${last}((gl_FragCoord.xy - origin - size * 0.5) / size.y), 1.0);
}`,
    values,
  };
};
