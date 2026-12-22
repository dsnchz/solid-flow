import "./home.css";

import type { OnConnectEnd } from "@xyflow/system";
import { createEffect, createMemo, createSignal, For, onCleanup, Show, untrack } from "solid-js";

import {
  Background,
  Controls,
  createEdgeStore,
  createNodeStore,
  type EdgeConnection,
  type FitViewOptions,
  MiniMap,
  Panel,
  SolidFlow,
  useSolidFlow,
} from "@/index";

import { createPainter, type Painter, type Report } from "./createPainter";
import { glide, STILL } from "./glide";
import { defaultsOf, GROUPS, type Group, isKind, KIND_IDS, type KindId, kindOf } from "./kinds";
import {
  closesCircle,
  fromHash,
  type Patch,
  PATCH_NAMES,
  type PatchName,
  PATCHES,
  shuffled,
  toHash,
} from "./patches";
import { type PictureData, PictureNode } from "./PictureNode";
import { type Studio, StudioContext } from "./studio";
import { Wire } from "./Wire";

const REPO = "https://github.com/dsnchz/solid-flow";
const INSTALL = "npm install @dschz/solid-flow";
const DRAGGED = "application/solid-flow-kind";
const PHONE = matchMedia("(max-width: 800px)").matches;

const nodeTypes = { picture: PictureNode };
const edgeTypes = { wire: Wire };

const wireOf = (source: string, target: string, targetHandle: string) => ({
  id: `${source}>${target}/${targetHandle}`,
  type: "wire" as const,
  source,
  target,
  targetHandle,
});
const nodesOf = (patch: Patch, prefix = "") =>
  patch.nodes.map(({ id, kind, x, y, values }) => ({
    id: prefix + id,
    type: "picture" as const,
    position: { x, y },
    data: { kind, values: { ...values } },
  }));
const wiresOf = (patch: Patch, prefix = "") =>
  patch.wires.map((w) => wireOf(prefix + w.from, prefix + w.to, w.input));

/** Every node of this page is a picture; the store's type knows the built-in ones as well. */
const dataOf = (node: { readonly data: unknown }) => node.data as PictureData;

/** Room for the panels around the graph. */
const FIT: FitViewOptions = {
  padding: PHONE
    ? { left: "14px", right: "14px", top: "215px", bottom: "110px" }
    : { left: "350px", right: "40px", top: "84px", bottom: "50px" },
  duration: STILL ? 0 : 500,
};

let made = 0;
const newId = () => `new-${++made}`;

const Shelf = (props: { onAdd: (kind: KindId) => void }) => (
  <div class="shelf">
    <For each={(Object.keys(GROUPS) as Group[]).filter((group) => group !== "screen")}>
      {(group) => (
        <div class="shelf-group" style={{ "--group": GROUPS[group].color }}>
          <h3>{GROUPS[group].label}</h3>
          <For each={KIND_IDS.filter((id) => kindOf(id).group === group)}>
            {(id) => (
              <button
                type="button"
                draggable="true"
                title="Drag it onto the picture, or onto a wire"
                onDragStart={(event) => {
                  event.dataTransfer?.setData(DRAGGED, id);
                  if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => props.onAdd(id)}
              >
                {kindOf(id).label}
              </button>
            )}
          </For>
        </div>
      )}
    </For>
  </div>
);

/** Where a wire was let go over nothing: what to put at its end. */
type Loose = {
  readonly x: number;
  readonly y: number;
  readonly from: { readonly node: string; readonly input: string | undefined };
};

export const Home = () => {
  let canvas!: HTMLCanvasElement;
  const { commands } = useSolidFlow();

  const start = fromHash(location.hash) ?? PATCHES.Island;
  const [nodes, setNodes] = createNodeStore<typeof nodeTypes>(nodesOf(start));
  const [edges, setEdges] = createEdgeStore<typeof edgeTypes>(wiresOf(start));

  const [chosen, setChosen] = createSignal<PatchName | undefined>(
    start === PATCHES.Island ? "Island" : undefined,
  );
  const [bare, setBare] = createSignal(false);
  const [target, setTarget] = createSignal<string>();
  const [loose, setLoose] = createSignal<Loose>();
  const [copied, setCopied] = createSignal<"link" | "install">();
  const [report, setReport] = createSignal<Report>();
  const [painted, setPainted] = createSignal(true);
  const [runs, setRuns] = createSignal(0, { ownedWrite: true });
  const seen = new Set<string>();

  /**
   * What makes the programs: which nodes there are, and what is wired to what. Not where they are,
   * and not what they are set to, so neither builds a program again.
   */
  const wiring = createMemo(
    () => ({
      kinds: Object.fromEntries(nodes.map((n) => [n.id, dataOf(n).kind])) as Record<string, KindId>,
      inputs: Object.fromEntries(edges.map((e) => [`${e.target}/${e.targetHandle}`, e.source])),
    }),
    { equals: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  const screen = () => Object.entries(wiring().kinds).find(([, kind]) => kind === "screen")?.[0];

  // The painter is WebGL on a canvas: outside Solid, so effects start it and tell it of new wires.
  const [painter, setPainter] = createSignal<Painter>();
  const previews = new Map<string, HTMLCanvasElement>();
  createEffect(
    () => undefined,
    () => {
      const started = createPainter(canvas, previews, settingsOf, {
        still: STILL,
        onReport: setReport,
      });
      setPainted(started !== undefined);
      setPainter(started);
      return started?.stop;
    },
  );
  createEffect(
    () => ({ painter: painter(), wiring: wiring(), screen: screen() }),
    ({ painter, wiring, screen }) => painter?.rewire(wiring, screen),
  );
  const settingsOf = (id: string) => {
    const node = nodes.find((n) => n.id === id);
    return node && dataOf(node).values;
  };

  const now = (): Patch => ({
    nodes: nodes.map((n) => ({
      id: n.id,
      kind: dataOf(n).kind,
      x: n.position.x,
      y: n.position.y,
      values: { ...dataOf(n).values },
    })),
    wires: edges.map((e) => ({ from: e.source, to: e.target, input: e.targetHandle ?? "" })),
  });

  /** Puts a wire in. An input takes one: the one before it goes. */
  const connect = (source: string, node: string, input: string) =>
    setEdges((all) => [
      ...all.filter((e) => e.target !== node || e.targetHandle !== input),
      wireOf(source, node, input),
    ]);

  const add = (kind: KindId, position: { x: number; y: number }, values = defaultsOf(kind)) => {
    const id = newId();
    setNodes((all) => {
      all.push({ id, type: "picture", position, data: { kind, values } });
    });
    setChosen(undefined);
    return id;
  };
  /** Puts a node into a wire. */
  const splice = (id: string, kind: KindId, wire: string) => {
    const edge = edges.find((e) => e.id === wire);
    const input = kindOf(kind).inputs[0];
    if (!edge || !input) return;
    const { source, target, targetHandle } = edge;
    connect(source, id, input.id);
    connect(id, target, targetHandle!);
  };

  const wireAt = (event: DragEvent) =>
    document
      .elementsFromPoint(event.clientX, event.clientY)
      .map((element) => element.closest<SVGElement>(".solid-flow__edge")?.dataset.id)
      .find((id) => id !== undefined);
  const drop = (event: DragEvent) => {
    event.preventDefault();
    const kind = event.dataTransfer?.getData(DRAGGED);
    const wire = target();
    setTarget(undefined);
    if (!isKind(kind)) return;
    const { x, y } = commands.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const id = add(kind, { x: x - 104, y: y - 70 });
    if (wire !== undefined) splice(id, kind, wire);
  };
  const addInTheMiddle = (kind: KindId) => {
    const place = commands.screenToFlowPosition({
      x: innerWidth * (PHONE ? 0.5 : 0.62),
      y: innerHeight / 2,
    });
    const nudge = (made % 6) * 26;
    add(kind, { x: place.x - 104 + nudge, y: place.y - 90 + nudge });
  };

  const letGo: OnConnectEnd = (event, state) => {
    if (state.isValid || !state.fromHandle || !(event.target instanceof Element)) return;
    if (!event.target.classList.contains("solid-flow__pane")) return;
    const { clientX: x, clientY: y } = "changedTouches" in event ? event.changedTouches[0]! : event;
    const { nodeId, type, id } = state.fromHandle;
    setLoose({ x, y, from: { node: nodeId, input: type === "target" ? (id ?? "") : undefined } });
  };
  const addAtLoose = (kind: KindId) => {
    const at = loose();
    if (!at) return;
    setLoose(undefined);
    const { x, y } = commands.screenToFlowPosition(at);
    const { node, input } = at.from;
    if (input === undefined) {
      connect(node, add(kind, { x, y: y - 160 }), kindOf(kind).inputs[0]!.id);
    } else connect(add(kind, { x: x - 208, y: y - 90 }), node, input);
  };

  const load = (patch: Patch, name?: PatchName) => {
    // Names of their own, so that these are new nodes and not the ones before with other data.
    const prefix = `${newId()}-`;
    setNodes(() => nodesOf(patch, prefix));
    setEdges(() => wiresOf(patch, prefix));
    setChosen(name);
    setLoose(undefined);
    // The nodes have their size after the next frame.
    requestAnimationFrame(() => requestAnimationFrame(() => void commands.fitView(FIT)));
  };
  const surprise = () => {
    const from = now().nodes;
    const to = new Map(from.map((n) => [n.id, shuffled(n.kind, n.values)]));
    setChosen(undefined);
    glide(1400, (at) =>
      setNodes((all) => {
        for (const { id, kind, values } of from) {
          const node = all.find((n) => n.id === id);
          if (!node) continue;
          for (const { id: param, choices, step } of kindOf(kind).params) {
            const value = values[param]! + (to.get(id)![param]! - values[param]!) * at;
            dataOf(node).values[param] = choices
              ? to.get(id)![param]!
              : step
                ? Math.round(value)
                : value;
          }
        }
      }),
    );
  };
  const tidy = async () => {
    const { default: dagre } = await import("@dagrejs/dagre");
    const graph = new dagre.graphlib.Graph();
    graph.setGraph({ rankdir: "LR", nodesep: 34, ranksep: 74 });
    graph.setDefaultEdgeLabel(() => ({}));
    const from = nodes.map((n) => ({
      id: n.id,
      ...n.position,
      width: n.measured?.width ?? 208,
      height: n.measured?.height ?? 250,
    }));
    for (const { id, width, height } of from) graph.setNode(id, { width, height });
    for (const edge of edges) graph.setEdge(edge.source, edge.target);
    dagre.layout(graph);
    const to = new Map(
      from.map(({ id, width, height }) => {
        const { x, y } = graph.node(id);
        return [id, { x: x - width / 2, y: y - height / 2 }];
      }),
    );
    glide(600, (at) => {
      setNodes((all) => {
        for (const { id, x, y } of from) {
          const node = all.find((n) => n.id === id);
          const goal = to.get(id)!;
          if (!node) continue;
          node.position.x = x + (goal.x - x) * at;
          node.position.y = y + (goal.y - y) * at;
        }
      });
      if (at === 1) void commands.fitView(FIT);
    });
  };

  const copy = async (what: "link" | "install") => {
    if (what === "link") history.replaceState(null, "", toHash(now()));
    await navigator.clipboard.writeText(what === "link" ? location.href : INSTALL);
    setCopied(what);
    setTimeout(() => setCopied(undefined), 1600);
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      setLoose(undefined);
      setBare(false);
    }
  };
  addEventListener("keydown", onKey);
  onCleanup(() => removeEventListener("keydown", onKey));

  const studio: Studio = {
    previews,
    kindOf: (node) => wiring().kinds[node],
    isWired: (node, input) => wiring().inputs[`${node}/${input}`] !== undefined,
    set: (node, param, value) => {
      setNodes((all) => {
        const found = all.find((n) => n.id === node);
        if (found) dataOf(found).values[param] = value;
      });
    },
    toScreen: (node) => {
      const to = untrack(screen);
      if (to !== undefined) connect(node, to, "in");
    },
    duplicate: (node) => {
      const found = nodes.find((n) => n.id === node);
      if (!found) return;
      const { x, y } = found.position;
      const id = add(dataOf(found).kind, { x: x + 40, y: y + 40 }, { ...dataOf(found).values });
      for (const edge of edges.filter((e) => e.target === node)) {
        connect(edge.source, id, edge.targetHandle!);
      }
    },
    remove: (node) => void commands.deleteElements({ nodes: [{ id: node }] }),
    target,
    ran: (node) => {
      seen.add(node);
      setRuns((n) => n + 1);
    },
  };

  return (
    <StudioContext value={studio}>
      <main
        class={["home", { bare: bare() }]}
        onPointerMove={(event) => painter()?.point(event.clientX, event.clientY)}
      >
        <canvas
          ref={(el) => (canvas = el)}
          class="painting"
          aria-label="The picture the graph makes"
        />

        <SolidFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          forceColorMode="dark"
          fitView
          fitViewOptions={FIT}
          minZoom={0.15}
          maxZoom={2}
          deleteKey={["Backspace", "Delete"]}
          isValidConnection={({ source, target }) =>
            !closesCircle(
              edges.map((e) => ({ from: e.source, to: e.target })),
              source,
              target,
            )
          }
          onConnect={(wire: EdgeConnection) =>
            connect(wire.source, wire.target, wire.targetHandle!)
          }
          onConnectEnd={letGo}
          onReconnect={(old, to) => {
            setEdges((all) => all.filter((e) => e.id !== old.id));
            connect(to.source, to.target, to.targetHandle!);
          }}
          onReconnectEnd={(_event, edge, _type, state) => {
            if (!state.isValid) setEdges((all) => all.filter((e) => e.id !== edge.id));
          }}
          onDelete={(gone) => {
            // The stores are this page's: what is deleted on the screen is still in them.
            const ids = new Set([...gone.nodes, ...gone.edges].map((element) => element.id));
            setNodes((all) => all.filter((n) => !ids.has(n.id)));
            setEdges((all) => all.filter((e) => !ids.has(e.id)));
          }}
          onPaneClick={() => setLoose(undefined)}
          onMoveStart={() => setLoose(undefined)}
          onDragOver={(event) => {
            event.preventDefault();
            setTarget(wireAt(event));
          }}
          onDragLeave={() => setTarget(undefined)}
          onDrop={drop}
        >
          <Background variant="dots" gap={26} size={1.4} />
          <Show when={!PHONE}>
            <Controls position="bottom-right" orientation="horizontal" />
            <MiniMap
              position="bottom-right"
              width={190}
              height={110}
              nodeBorderRadius={14}
              nodeColor={(node) => GROUPS[kindOf(dataOf(node).kind).group].color}
            />
          </Show>
          <Panel position={PHONE ? "bottom-center" : "top-right"} class="bar">
            <div class="choices" role="group" aria-label="Pictures to start from">
              <For each={PATCH_NAMES}>
                {(name) => (
                  <button
                    type="button"
                    aria-pressed={chosen() === name ? "true" : "false"}
                    onClick={() => load(PATCHES[name], name)}
                  >
                    {name}
                  </button>
                )}
              </For>
            </div>
            <button type="button" onClick={surprise}>
              Surprise me
            </button>
            <button type="button" onClick={() => void tidy()}>
              Tidy up
            </button>
            <button type="button" onClick={() => void copy("link")}>
              {copied() === "link" ? "Link copied" : "Copy link"}
            </button>
            <button type="button" onClick={() => setBare(true)}>
              Hide graph
            </button>
          </Panel>
        </SolidFlow>

        <aside class="side">
          <h1>solid-flow</h1>
          <p>
            Node editors for SolidJS. This one paints: every node is a small program on your
            graphics card, and the picture behind it is what the wires say. Pull one out.
          </p>
          <nav>
            <a class="primary" href={REPO}>
              GitHub
            </a>
            <a href={`${REPO}/tree/main/playground/home`}>The code</a>
            <a href="?example=QuickStart">37 examples</a>
          </nav>
          <button type="button" class="install" title="Copy" onClick={() => void copy("install")}>
            <code>{INSTALL}</code>
            <span>{copied() === "install" ? "Copied" : "Copy"}</span>
          </button>
          <Shelf onAdd={addInTheMiddle} />
          <dl class="numbers">
            <div>
              <dt>nodes</dt>
              <dd>{nodes.length}</dd>
            </div>
            <div>
              <dt>wires</dt>
              <dd>{edges.length}</dd>
            </div>
            <div title="How often a node's component ran again after it was added. Moving a slider, dragging a node and plugging in a wire change only what they are about.">
              <dt>node re-renders</dt>
              <dd>{runs() - seen.size}</dd>
            </div>
            <div title="Frames a second, and the size the picture is painted at">
              <dt>{report() ? `${report()!.width} × ${report()!.height}` : "painting"}</dt>
              <dd>{report()?.frames ?? "…"} fps</dd>
            </div>
          </dl>
          <Show when={!painted()}>
            <p class="warning">This browser has no WebGL 2, so the nodes have nothing to show.</p>
          </Show>
        </aside>

        <Show when={loose()}>
          {(at) => (
            <div
              class="loose"
              role="menu"
              style={{
                left: `${Math.min(at().x, innerWidth - 190)}px`,
                top: `${Math.min(at().y, innerHeight - 300)}px`,
              }}
            >
              <For
                each={KIND_IDS.filter(
                  (id) =>
                    id !== "screen" &&
                    (at().from.input !== undefined || kindOf(id).inputs.length > 0),
                )}
              >
                {(id) => (
                  <button
                    type="button"
                    role="menuitem"
                    style={{ "--group": GROUPS[kindOf(id).group].color }}
                    onClick={() => addAtLoose(id)}
                  >
                    {kindOf(id).label}
                  </button>
                )}
              </For>
            </div>
          )}
        </Show>
        <Show when={bare()}>
          <button type="button" class="back" onClick={() => setBare(false)}>
            Show the graph
          </button>
        </Show>
      </main>
    </StudioContext>
  );
};
