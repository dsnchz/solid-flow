import { compile, type Program, type Wiring } from "./compile";

/** What the graph's previews are drawn at, in pixels. */
export const PREVIEW = { width: 208, height: 116 } as const;

const VERTEX = `#version 300 es
layout(location = 0) in vec2 corner;
void main() {
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

type Uniform = "origin" | "size" | "cursor" | "time" | "v";
type Built = {
  readonly program: WebGLProgram;
  readonly at: Readonly<Record<Uniform, WebGLUniformLocation | null>>;
};

export type Report = {
  readonly frames: number;
  readonly width: number;
  readonly height: number;
  /** Programs built since the start. */
  readonly programs: number;
};

export type Painter = {
  /** Draws another graph from here on. */
  readonly rewire: (wiring: Wiring, screen: string | undefined) => void;
  readonly point: (x: number, y: number) => void;
  readonly stop: () => void;
};

/**
 * Draws the graph's picture with WebGL, and what each node makes into its canvas in `previews`,
 * which the nodes are free to join and leave. `settingsOf` is asked for a node's
 * numbers in every frame: a moved slider is a number in the next one, and builds nothing.
 *
 * Answers `undefined` in a browser without WebGL 2.
 */
export const createPainter = (
  canvas: HTMLCanvasElement,
  previews: ReadonlyMap<string, HTMLCanvasElement>,
  settingsOf: (node: string) => Readonly<Record<string, number>> | undefined,
  options: { readonly still: boolean; readonly onReport: (report: Report) => void },
): Painter | undefined => {
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false, alpha: false });
  if (!gl) return undefined;
  const parallel = gl.getExtension("KHR_parallel_shader_compile");

  const built = new Map<string, Built | "building" | "failed">();
  const building: { source: string; program: WebGLProgram; shaders: WebGLShader[] }[] = [];
  let vertex: WebGLShader | undefined;
  let wiring: Wiring = { kinds: {}, inputs: {} };
  let screen: string | undefined;
  /** The program of every node, and the one it was last drawn with: that stays until this is built. */
  let programs = new Map<string, Program>();
  const shown = new Map<string, Program>();
  const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();
  const cursor = { x: 0, y: 0, toX: 0, toY: 0 };
  let count = 0;

  /** One triangle that is larger than the picture. */
  const cover = () => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  };
  cover();

  const shaderOf = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const build = (source: string) => {
    if (built.has(source)) return;
    built.set(source, "building");
    vertex ??= shaderOf(gl.VERTEX_SHADER, VERTEX);
    const fragment = shaderOf(gl.FRAGMENT_SHADER, source);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    building.push({ source, program, shaders: [fragment] });
    count++;
  };
  /** Takes over the programs the driver is done with. It builds them beside the page if it can. */
  const collect = () => {
    for (let i = building.length - 1; i >= 0; i--) {
      const { source, program, shaders } = building[i]!;
      if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) continue;
      building.splice(i, 1);
      if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const at = (name: Uniform) => gl.getUniformLocation(program, name);
        built.set(source, {
          program,
          at: {
            origin: at("origin"),
            size: at("size"),
            cursor: at("cursor"),
            time: at("time"),
            v: at("v"),
          },
        });
      } else if (!gl.isContextLost()) {
        console.error(gl.getShaderInfoLog(shaders[0]!), gl.getProgramInfoLog(program));
        built.set(source, "failed");
      }
      for (const shader of shaders) gl.deleteShader(shader);
      // One at a time where the driver makes the page wait for each.
      if (!parallel) return;
    }
  };

  let time = 40;
  const numbers = new Float32Array(256);
  const draw = (node: string, x: number, y: number, width: number, height: number): boolean => {
    const next = programs.get(node);
    if (next && typeof built.get(next.source) === "object") shown.set(node, next);
    const program = shown.get(node);
    const ready = program && built.get(program.source);
    if (typeof ready !== "object") return false;
    program!.values.forEach(({ node, param }, i) => (numbers[i] = settingsOf(node)?.[param] ?? 0));
    gl.useProgram(ready.program);
    gl.uniform2f(ready.at.origin, x, y);
    gl.uniform2f(ready.at.size, width, height);
    gl.uniform2f(ready.at.cursor, cursor.x, cursor.y);
    gl.uniform1f(ready.at.time, time);
    gl.uniform1fv(ready.at.v, numbers, 0, Math.max(program!.values.length, 1));
    gl.viewport(x, y, width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };

  const contextOf = (preview: HTMLCanvasElement) => {
    let context = contexts.get(preview);
    if (!context) {
      preview.width = PREVIEW.width;
      preview.height = PREVIEW.height;
      contexts.set(preview, (context = preview.getContext("2d", { alpha: false })!));
    }
    return context;
  };

  /** Draws the previews side by side on the big canvas, and hands each its piece. */
  const drawPreviews = (nodes: readonly string[]) => {
    const { width, height } = PREVIEW;
    const columns = Math.max(Math.floor(canvas.width / width), 1);
    const room = columns * Math.max(Math.floor(canvas.height / height), 1);
    for (let start = 0; start < nodes.length; start += room) {
      const batch = nodes.slice(start, start + room);
      const placed = batch.map((node, i) => {
        const x = (i % columns) * width;
        const y = Math.floor(i / columns) * height;
        return draw(node, x, y, width, height) && { node, x, y };
      });
      for (const place of placed) {
        if (!place) continue;
        const context = contextOf(previews.get(place.node)!);
        const top = canvas.height - place.y - height;
        context.drawImage(canvas, place.x, top, width, height, 0, 0, width, height);
      }
    }
  };

  // The picture is drawn at the size the graphics card keeps up with, and stretched.
  let quality = 0.75;
  let limit = 1;
  /** The time between two frames, evened out, and the least it has been: the screen's own pace. */
  let pace = 16;
  let best = 16;
  let settled = 0;
  const fit = () => {
    const width = Math.max(Math.round(canvas.clientWidth * quality), PREVIEW.width);
    const height = Math.max(Math.round(canvas.clientHeight * quality), PREVIEW.height);
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
  };
  const adapt = (milliseconds: number) => {
    // Building programs is slow as well, and says nothing about drawing.
    if (building.length > 0) return void (settled = 0);
    if (++settled < 12) return;
    pace += (milliseconds - pace) * 0.06;
    best = Math.min(best, Math.max(pace, 6));
    if (pace > Math.max(best * 1.45, 22) && quality > 0.14) {
      limit = Math.max(quality * 0.92, 0.2);
      quality *= 0.8;
      settled = -30;
      pace = best;
    } else if (pace < best * 1.12 && quality < limit) {
      quality = Math.min(quality * 1.06, limit);
      settled = -10;
    }
  };

  let request = 0;
  let before = performance.now();
  let turn = 0;
  let frames = 0;
  let reported = before;
  const frame = (now: number) => {
    request = requestAnimationFrame(frame);
    const passed = now - before;
    before = now;
    if (gl.isContextLost()) return;
    // A tab that was away does not catch up.
    if (!options.still) time += Math.min(passed / 1000, 0.1);
    if (passed < 200) adapt(passed);
    cursor.x += (cursor.toX - cursor.x) * 0.12;
    cursor.y += (cursor.toY - cursor.y) * 0.12;
    collect();
    fit();
    // Half of the previews in each frame.
    turn ^= 1;
    drawPreviews([...previews.keys()].filter((_, i) => i % 2 === turn));
    if (screen === undefined || !draw(screen, 0, 0, canvas.width, canvas.height)) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0.05, 0.05, 0.06, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    frames++;
    if (now - reported < 500) return;
    options.onReport({
      frames: Math.round((frames * 1000) / (now - reported)),
      width: canvas.width,
      height: canvas.height,
      programs: count,
    });
    frames = 0;
    reported = now;
  };
  request = requestAnimationFrame(frame);

  const rewire = (next: Wiring, on: string | undefined) => {
    wiring = next;
    screen = on;
    programs = new Map(Object.keys(next.kinds).map((node) => [node, compile(next, node)]));
    for (const node of shown.keys()) if (!programs.has(node)) shown.delete(node);
    // The picture first, for what is seen most.
    if (on !== undefined) build(programs.get(on)!.source);
    for (const { source } of programs.values()) build(source);
    // Programs that no graph has used for a while are let go.
    const used = new Set([...programs.values(), ...shown.values()].map((p) => p.source));
    for (const [source, state] of built) {
      if (built.size <= 160) break;
      if (used.has(source) || state === "building") continue;
      if (typeof state === "object") gl.deleteProgram(state.program);
      built.delete(source);
    }
  };

  const lost = (event: Event) => event.preventDefault();
  const restored = () => {
    built.clear();
    building.length = 0;
    shown.clear();
    vertex = undefined;
    cover();
    rewire(wiring, screen);
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);

  return {
    rewire,
    point: (x, y) => {
      cursor.toX = (x - canvas.clientWidth / 2) / canvas.clientHeight;
      cursor.toY = (canvas.clientHeight / 2 - y) / canvas.clientHeight;
    },
    stop: () => {
      cancelAnimationFrame(request);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
};
