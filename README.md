<p align="center">
  <!-- the %20%20 suffix works around a banner-generator bug that clips a trailing W -->
  <img src="https://assets.solidjs.com/banner?project=solid-flow%20%20&type=Ecosystem&background=tiles" alt="@dschz/solid-flow banner" />
</p>

# Solid Flow

[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![npm](https://img.shields.io/npm/v/@dschz/solid-flow?color=blue)](https://www.npmjs.com/package/@dschz/solid-flow)
[![JSR](https://jsr.io/badges/@dschz/solid-flow)](https://jsr.io/@dschz/solid-flow)
[![Bundle Size](https://img.shields.io/bundlephobia/minzip/@dschz/solid-flow)](https://bundlephobia.com/package/@dschz/solid-flow)
[![CI](https://github.com/dsnchz/solid-flow/actions/workflows/ci.yaml/badge.svg)](https://github.com/dsnchz/solid-flow/actions/workflows/ci.yaml)

A SolidJS port of [React Flow](https://reactflow.dev/) and [Svelte Flow](https://svelteflow.dev/): build node-based editors, diagrams, and interactive graphs with the same battle-tested gesture system ([@xyflow/system](https://github.com/xyflow/xyflow)) and an API designed around Solid's fine-grained reactivity.

[![A node editor that paints, made with solid-flow](https://raw.githubusercontent.com/dsnchz/solid-flow/HEAD/assets/solid-flow-playground.jpg)](https://dsnchz.github.io/solid-flow/)

**[Try it live](https://dsnchz.github.io/solid-flow/)** · [37 examples](https://dsnchz.github.io/solid-flow/?example=QuickStart)

## Version pairing

| Solid Flow | SolidJS         | Status                                       |
| ---------- | --------------- | -------------------------------------------- |
| `1.x`      | `solid-js` 2.x  | Current (`latest`)                           |
| `0.2.x`    | `solid-js` 1.8+ | Maintenance (fixes): `@dschz/solid-flow@0.2` |

The 1.x line is built for SolidJS 2.0 and its deferred, fine-grained reactive graph, and requires `solid-js` and `@solidjs/web` 2.0.0 or newer. Keep `solid-js` and `@solidjs/web` on matching 2.0 versions — mixing them breaks at import time. Upgrading from 0.2.x? See [Migrating from 0.2.x](#migrating-from-02x).

## Key Features

- **Easy to use:** Zooming and panning, single- and multi-selection of graph elements, and keyboard shortcuts out of the box
- **Customizable:** Built-in node types (Input, Output, Default, Group) and edge types (Bezier, Straight, Step, SmoothStep) with full support for custom nodes and edges — including edge reconnection via `EdgeReconnectAnchor`
- **Fine-grained by construction:** A node drag is a handful of DOM attribute writes — no virtual DOM, no component re-renders, no memoization ceremony
- **Scales to large graphs:** Off-screen elements are viewport-culled by default, and an opt-in `onlyRenderVisibleElements` mode only mounts what's visible — stress-tested at 10,000 nodes, where a node drag costs the same 25–28 ms of script as at 100 ([benchmark](#solid-flow-0x-vs-1x))
- **Type-guided data:** Your custom components are the schema — node/edge stores narrow each element's `data` by its `type` field, with autocomplete for type names
- **Server data, first-class:** Load the graph from an API, stream it live from a server push, batch-save drafts, or sync per-mutation with optimistic stores — all through SolidJS 2.0's async model, no cache library required
- **Rich plugins:** Background patterns, interactive MiniMap (custom minimap nodes, click handlers), zoom Controls, Node and Edge Toolbars, and Node Resizer
- **Accessible:** Keyboard navigation, screen reader support, ARIA labels, and focus management
- **SSR-ready:** Renders on the server (a dedicated SSR test lane keeps it that way)

## Installation

```sh
npm  install @dschz/solid-flow solid-js @solidjs/web
pnpm add     @dschz/solid-flow solid-js @solidjs/web
yarn add     @dschz/solid-flow solid-js @solidjs/web
bun  add     @dschz/solid-flow solid-js @solidjs/web
```

`solid-js` and `@solidjs/web` are **peer dependencies** — install both on matching 2.0 versions.

### From JSR

```sh
npx jsr add @dschz/solid-flow     # or: pnpm add jsr:@dschz/solid-flow, bunx jsr add, deno add jsr:@dschz/solid-flow
```

The [JSR package](https://jsr.io/@dschz/solid-flow) is the compiled browser build with the same API and types. JSR has no export conditions, so it lacks the `solid` condition server rendering compiles from: for SSR (SolidStart), install from npm.

JSR cannot export `.css` files, so there `@dschz/solid-flow/style.css`, `base.css` and `xy-theme.css` are modules: importing one installs the stylesheet once, first in `<head>` (so the `xyflow` layer still comes before yours), and exports its text as `css` (for a shadow root or a `<style>` of your own). The same `import "@dschz/solid-flow/style.css"` line works with either registry. Where a Content Security Policy forbids inline styles, use the real files, which ship in the package: alias the import to them in your bundler, or link the copy jsr.io serves.

```ts
// vite.config.ts
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@dschz/solid-flow/style.css": fileURLToPath(
        new URL("./node_modules/@dschz/solid-flow/dist/styles/style.css", import.meta.url),
      ),
    },
  },
});
```

```html
<link rel="stylesheet" href="https://jsr.io/@dschz/solid-flow/1.0.0/dist/styles/style.css" />
```

Building with an AI agent? The package ships an [`llms.txt`](./llms.txt) cheatsheet: a compact, agent-oriented map of the API with its core conventions, typed store factories, events, and the patterns for saving to a server.

## Quick Start

```tsx
import {
  Background,
  Controls,
  createEdgeStore,
  createNodeStore,
  type EdgeConnection,
  MiniMap,
  Panel,
  SolidFlow,
} from "@dschz/solid-flow";
import "@dschz/solid-flow/style.css"; // required styles, import once

export const Flow = () => {
  const [nodes, setNodes] = createNodeStore([
    { id: "1", type: "input", data: { label: "Input" }, position: { x: 250, y: 0 } },
    { id: "2", type: "default", data: { label: "Default" }, position: { x: 100, y: 100 } },
    { id: "3", type: "output", data: { label: "Output" }, position: { x: 250, y: 200 } },
  ]);

  const [edges, setEdges] = createEdgeStore([
    { id: "e1-2", source: "1", target: "2" },
    { id: "e2-3", source: "2", target: "3" },
  ]);

  // Your stores own which elements exist — adopt new connections into
  // your edge store (see "Who owns the data" below).
  const onConnect = (connection: EdgeConnection) => {
    setEdges((edges) => {
      edges.push(connection);
    });
  };

  const nudge = () => {
    // SolidJS 2.0 store writes are drafts: mutate what changed.
    setNodes((nodes) => {
      nodes[0]!.position.x += 20;
    });
  };

  return (
    <SolidFlow nodes={nodes} edges={edges} onConnect={onConnect} fitView>
      <Controls />
      <MiniMap />
      <Background variant="dots" />
      <Panel position="top-left">
        <button onClick={nudge}>Nudge first node</button>
      </Panel>
    </SolidFlow>
  );
};
```

## Creating your graph

Everything the flow renders comes from two inputs — nodes and edges — and each accepts the same range of sources. Pick the row that matches where your data lives; every deeper section below is linked from here:

| Your data is…                    | Create it with                                                                                   | Details                                                                |
| -------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Defined inline                   | A plain array, or `createNodeStore([...])` / `createEdgeStore([...])` for typed autocomplete     | [Quick Start](#quick-start), [typing](#your-components-are-the-schema) |
| Loaded from an API               | `createNodeStore(async () => ...)` — reads hold until the data lands                             | [Loading from an API](#loading-your-graph-from-an-api)                 |
| Streamed from a server           | `createNodeStore(async function* () { ... })` — every yield updates the graph                    | [Live flows](#live-flows-server-pushed-graphs)                         |
| Edited locally, saved in batches | An async store _outside_ the flow + `defaultNodes`; one action commits `toObject()`              | [Draft-then-commit](#persisting-your-graph-to-a-server)                |
| Synced per-mutation              | `createOptimisticNodeStore` / `createOptimisticEdgeStore` — optimistic actions render mid-flight | [Per-mutation sync](#per-mutation-sync-optimistic-stores)              |

Orthogonal to all of these is **who owns membership**, chosen per axis by which prop you pass: `nodes`/`edges` (controlled — your store decides what exists) or `defaultNodes`/`defaultEdges` (uncontrolled — the seed is read once and the flow takes over). The contract details live in [Who owns the data](#who-owns-the-data).

## Your components are the schema

`createNodeStore` / `createEdgeStore` derive each element's `data` type from the component registered for its `type` — the renderer map is the single source of truth, and the stores narrow against it:

```tsx
import { createNodeStore, Handle, type NodeProps, type NodeTypes } from "@dschz/solid-flow";

const CounterNode = (props: NodeProps<{ count: number }, "counter">) => (
  <div style={{ padding: "10px", background: "white", border: "1px solid #333" }}>
    <Handle type="target" position="top" />
    <div>count: {props.data.count}</div>
    <Handle type="source" position="bottom" />
  </div>
);

const nodeTypes = { counter: CounterNode } satisfies NodeTypes;

const [nodes] = createNodeStore<typeof nodeTypes>([
  // "counter" narrows data to { count: number }; built-ins still work
  { id: "a", type: "counter", data: { count: 1 }, position: { x: 0, y: 0 } },
  { id: "b", type: "default", data: { label: "hi" }, position: { x: 0, y: 100 } },
  // { id: "c", type: "countr", ... }   <-- compile error: unknown type name
]);

<SolidFlow nodes={nodes} nodeTypes={nodeTypes} />;
```

The same guided unions are exported as standalone types, so plain arrays, props, and vanilla stores get identical narrowing:

```tsx
import type { SolidFlowEdge, SolidFlowNode } from "@dschz/solid-flow";

const initialNodes = [
  { id: "a", type: "counter", data: { count: 1 }, position: { x: 0, y: 0 } },
] satisfies SolidFlowNode<typeof nodeTypes>[];
```

## Who owns the data

The stores you pass as `nodes` / `edges` props are **controlled** — a deliberate contract:

- **Your store owns membership.** Which nodes and edges exist is decided by your store. Any write form works: draft mutations update in place (`O(changed)`), and wholesale replacement (`setNodes(() => next)`) re-seeds the flow — rows are keyed by `id`, so surviving elements keep their runtime state.
- **The flow writes runtime fields onto your rows.** Dragging updates `position`, selection updates `selected`, measurement fills `measured` — on the same objects you provided, so reading your store is always live.
- **Deletions reach your store.** The delete key and `commands.deleteElements(...)` remove the nodes and their edges from the stores you passed, so there is nothing to do in `onDelete`; veto one with `onBeforeDelete`. Two sources need your part: a plain array or derived list has no store to write to, so remove the elements from its source in `onDelete`; and an optimistic store keeps a deletion only when an [action](#per-mutation-sync-optimistic-stores) confirms it.
- **Completed connections are yours to adopt.** They are the one membership change the flow leaves to you: a finished connection reaches you only through `onConnect` — push it into your store to keep it (like the Quick Start's handler). No adoption, no edge.
- **Your writes are authoritative; the flow's are best-effort.** Explicit commands like `commands.addNodes(...)` and the runtime fields above reach your store through the same write-through, but they are not durable against you: a wholesale replacement (`setNodes(() => next)`) re-seeds from exactly your array, and anything it doesn't contain vanishes. (On optimistic stores, flow-side write-throughs revert with the overlay — rendering doesn't depend on them landing.)

**Prefer letting the flow own the data?** Pass `defaultNodes` / `defaultEdges` instead of `nodes` / `edges` for an **uncontrolled** flow (React Flow parity): the arrays seed the flow once (rows are copied, so the flow's draft never writes onto your objects; later values are ignored), and membership belongs to the flow — commands like `addNodes` and completed connections persist with no adoption step. Read live state through `useSolidFlow()`'s `flow.nodes` / `flow.edges`. The two axes are independent, so you can control edges while leaving nodes uncontrolled (or vice versa); supplying both props on one axis is a mistake (`nodes` wins, with a dev warning).

### Intercepting the flow's writes (`onNodesChange`)

The flow's own writes can pass through you first, as Svelte Flow 2's `onnodeschange` / `onedgeschange`: with `onNodesChange` / `onEdgesChange` set, each write arrives as a `NodeChangeset` / `EdgeChangeset` (@xyflow/system 1.0, the type React Flow 13 hands its `onNodesChange`). Drop changes or add your own, and the flow applies what is left through its usual per-row writes:

```tsx
import { type NodeChangeset, SolidFlow } from "@dschz/solid-flow";

const onNodesChange = (changes: NodeChangeset) => {
  // "locked" never moves
  for (const change of changes.getForNode("locked")) {
    if (change.type === "position") changes.remove(change);
  }
};

<SolidFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} />;
```

- **What passes through:** drags and arrow-key moves (`position`), selection (`select`), measured and resized sizes (`dimensions`), deletions (`remove`), new connections on an uncontrolled edges axis and reconnects, and the commands `addNodes` / `addEdges`, `updateNode` / `updateNodeData` / `updateEdge`, `changeParent` and `deleteElements`. `setNodes` / `setEdges` and your own store writes do not; they are already yours.
- **When:** gesture and measurement writes are batched into one changeset per task, applied right after your callback. Commands deliver at once (so they stay inside an optimistic action), and so does a click's selection, which a drag reads back in the same event.
- **Unset, nothing changes:** the writes land directly, exactly as without the prop.
- `onDelete`, `onNodesDelete` and `onEdgesDelete` still report the deletion `onBeforeDelete` allowed; dropping a `remove` change keeps the element after them.

## Loading your graph from an API

Both stores accept an async seed — pass `async () => data` instead of an array. No memo, no lifecycle juggling: reads are not-ready until the data lands (SolidJS 2.0's async model), so a `<Loading>` boundary holds the flow and swaps in the graph when it arrives. Afterwards the stores behave exactly like their array-seeded counterparts — drafts, adoption, wholesale replacement.

```tsx
import { Loading } from "@solidjs/web";

const fetchNodes = async () => (await fetch("/api/graph/nodes")).json();
const fetchEdges = async () => (await fetch("/api/graph/edges")).json();

export const Flow = () => {
  const [nodes] = createNodeStore(fetchNodes);
  const [edges, setEdges] = createEdgeStore(fetchEdges);

  return (
    <Loading fallback={<div>Loading graph…</div>}>
      <SolidFlow nodes={nodes} edges={edges} fitView>
        <Background variant="dots" />
      </SolidFlow>
    </Loading>
  );
};
```

Where the boundary goes is your design decision (SolidJS 2.0: "fetch high, block low") — one `<Loading>` can cover the flow together with its toolbar and sidebar, or sit tight around the flow alone. Without any boundary the flow renders immediately (canvas, controls, background) and the graph pops in when the data arrives — there is deliberately no `fallback` prop. See the AsyncData playground example for the full version (including connection adoption after the async seed).

## Live flows (server-pushed graphs)

The async seed can also be an async **generator** — "a value that keeps arriving". The store is unsettled until the first yield, then every yield updates the graph with fine-grained reconciliation. Paired with a `live()` server function, that is a collaborative, server-pushed flow in a handful of lines:

```tsx
import { live } from "@solidjs/web/server-functions";

const graphStream = live(async function* () {
  "use server";
  for await (const state of subscribeToGraph()) yield state.nodes;
});

const [nodes] = createNodeStore(() => graphStream());
<SolidFlow nodes={nodes} edges={edges} fitView />;
```

Membership changes, node moves, and removals all stream through — see the LiveFlow playground example for a self-contained version with a simulated server.

## Persisting your graph to a server

A graph edit session is a transaction of many mutations — drags, connections, deletions — with a commit point, not a stream of independent server writes. Solid Flow's architecture maps to that directly: keep server truth in an async-seeded store _outside_ the flow, seed the flow once from it via `defaultNodes`/`defaultEdges` (an uncontrolled flow owns its draft — commands and completed connections write membership directly), and batch-commit the whole draft with `toObject()` inside one action:

```tsx
import { action, createStore, refresh } from "solid-js";
import { Loading } from "@solidjs/web";

const [serverGraph] = createStore(() => api.loadGraph(), { nodes: [], edges: [] });

// inside the flow (via useSolidFlow):
const save = action(function* () {
  yield api.saveGraph(commands.toObject());
  refresh(serverGraph);
});
```

The pieces reinforce each other: the flow already _shows_ the draft, so no optimistic bookkeeping is needed; the action's pending window drives a "Saving…" affordance; a failed save leaves the draft intact for retry (the flow's store is not a speculative overlay — nothing reverts); and the `refresh` reconcile can't clobber in-progress edits because defaults are initial-only by contract. Works equally with a debounced autosave calling the same action. See the Persistence playground example for the full version with save status and failure handling.

### Per-mutation sync (optimistic stores)

Prefer every mutation to be its own server round-trip? Pass an optimistic store as `nodes`/`edges` — fully supported, using the typed `createOptimisticNodeStore` / `createOptimisticEdgeStore` factories (same guided-union narrowing as the plain factories). A raw `createOptimisticStore` works too, except that flow commands such as `addNodes` cannot write to it inside an action on Solid 2.0.5 and later:

```tsx
import { action, refresh } from "solid-js";
import { createOptimisticNodeStore } from "@dschz/solid-flow";

const [nodes, setNodes] = createOptimisticNodeStore(() => api.listNodes());

const addNode = action(function* (node) {
  setNodes((draft) => {
    draft.push(node);
  }); // renders mid-action
  yield api.createNode(node); // rejection reverts the flow cleanly
  refresh(nodes); // reconcile against server truth
});

<SolidFlow nodes={nodes} edges={edges} />;
```

This is the composition recommended by the SolidJS team in [solid#3085](https://github.com/solidjs/solid/discussions/3085): optimistic adds render mid-action, rejected actions revert the flow cleanly, and flow-driven state — selection, drag positions, measurements — lives in flow-owned sidecars joined at read time, so it survives overlay reverts and `refresh()` reconciles. Two things to know: user mutations belong inside `action` (a direct optimistic-store write outside one reverts immediately — upstream semantics), and drag positions are flow state — persist them yourself in `onNodeDragStop`. For plain stores nothing changes: the flow still writes runtime fields through to your rows.

## The flow API

`useSolidFlow()` returns `{ flow, commands }` (with `commands` also spread at the top level for React/Svelte Flow familiarity). Both are stable identities — destructuring is safe.

```tsx
import { SolidFlowProvider, useSolidFlow } from "@dschz/solid-flow";

const Toolbar = () => {
  const { flow, commands } = useSolidFlow();

  // flow.* reads are reactive: use them in JSX or tracked scopes.
  // flow.nodes, flow.edges, flow.viewport, flow.selection,
  // flow.nodesInitialized, flow.viewportInitialized, ...

  return (
    <div>
      <span>{flow.selection.nodes.length} selected</span>
      <button onClick={() => commands.fitView()}>Fit</button>
      <button onClick={() => commands.zoomIn()}>+</button>
    </div>
  );
};

// Hooks used outside <SolidFlow> children need a provider:
export const App = () => (
  <SolidFlowProvider>
    <Toolbar />
    <Flow />
  </SolidFlowProvider>
);
```

Commands include viewport control (`fitView`, `fitBounds`, `zoomIn`/`zoomOut`, `setZoom`, `setCenter`, `setViewport`, `panBy`), element updates (`updateNode`, `updateNodeData`, `updateEdge`, `addNodes`, `addEdges`, `deleteElements`, `changeParent` to move a node under another parent without moving it on screen), serialization (`toObject`), coordinate conversion (`screenToFlowPosition`, `flowToScreenPosition`), geometry queries (`isNodeIntersecting`, `getIntersectingNodes`, `getNodesBounds`), and connection queries (`getNodeConnections({ nodeId, type?, handleId? })`).

## Hooks

```tsx
const solidFlow = useSolidFlow(); // { flow, commands } — the main API
const nodes = useNodes(); // reactive readonly node array accessor
const edges = useEdges(); // reactive readonly edge array accessor
const viewport = useViewport(); // reactive viewport accessor
const connection = useConnection(); // in-progress connection state
const selectedNodes = useSelectedNodes(); // also useSelectedEdges()
const nodesReady = useNodesInitialized(); // true once every non-hidden node is measured

// Hook parameters that feed reactive reads are accessors, so they can't
// silently go stale when derived from props:
const node = useNode(() => props.nodeId); // one node by id (also useEdge)
const nodeData = useNodesData(() => ["node-1", "node-2"]);
const connections = useNodeConnections(() => ({
  id: "node-1",
  handleType: "target",
  onConnect: (added) => console.log("connected", added), // optional, not called on mount
}));
const internal = useInternalNode(() => props.nodeId); // measured/internal record
const shiftHeld = useKeyPress(() => "Shift"); // usable anywhere, no provider needed

const updateInternals = useUpdateNodeInternals(); // re-measure after handle changes

// Selection listener from any component inside the flow (called on mount, then on change):
useOnSelectionChange(({ nodes, edges }) => console.log(nodes.length, edges.length));

// Which node/edge a nested component is rendered inside — for composable
// custom nodes and edge labels without prop drilling:
const nodeId = useNodeId();
const edgeId = useEdgeId();
```

### Coming from React Flow?

Some React Flow hooks intentionally have no Solid Flow equivalent, because Solid's fine-grained reactivity makes them unnecessary:

- `useOnViewportChange` — reading `flow.viewport` in a tracked scope IS the subscription; wrap side effects in `createEffect` over that read.
- `applyNodeChanges` / `applyEdgeChanges` — `onNodesChange` / `onEdgesChange` hand you the changeset before the flow applies it; there is nothing for you to apply (see [Intercepting the flow's writes](#intercepting-the-flows-writes-onnodeschange)).
- `useNodesState` / `useEdgesState` — use `createNodeStore` / `createEdgeStore` instead.
- `useStore` — the reactive `flow` struct is the supported read surface; there is no public escape hatch into internals.

## Flow errors

When something goes wrong that the flow can recover from, it calls `onFlowError(code, message)` instead of throwing. Without an `onFlowError`, it warns in the console, in development builds of solid-js only (as React Flow and Svelte Flow do). The numbered codes are React Flow's and Svelte Flow's.

| Code             | When                                                                   | What the flow does               |
| ---------------- | ---------------------------------------------------------------------- | -------------------------------- |
| `003`            | A node's `type` is not in `nodeTypes`                                  | Renders it with the default node |
| `005`            | A node with `extent: "parent"` is dragged but has no parent            | Moves it without that extent     |
| `008`            | An edge names a `sourceHandle` / `targetHandle` its node does not have | Does not draw the edge           |
| `012`            | A node is clicked or selected after it was removed                     | Ignores the selection            |
| `015`            | A node is dragged before it was measured                               | Still moves it                   |
| `016`            | An edge is clicked after it was removed                                | Ignores the selection            |
| `parent-missing` | A node's `parentId` names no node, or the chain of parents loops       | Positions it as a top-level node |

```tsx
<SolidFlow
  nodes={nodes}
  edges={edges}
  onFlowError={(code, message) => reportToMonitoring(code, message)}
/>
```

## Custom edges and reconnection

```tsx
import { BaseEdge, EdgeReconnectAnchor, type EdgeProps, getBezierPath } from "@dschz/solid-flow";

const ReconnectableEdge = (props: EdgeProps) => {
  const path = () =>
    getBezierPath({
      sourceX: props.sourceX,
      sourceY: props.sourceY,
      sourcePosition: props.sourcePosition,
      targetX: props.targetX,
      targetY: props.targetY,
      targetPosition: props.targetPosition,
    })[0];

  return (
    <>
      <BaseEdge path={path()} markerEnd={props.markerEnd} />
      {/* drag either end of the edge onto another handle */}
      <EdgeReconnectAnchor type="source" position={{ x: props.sourceX, y: props.sourceY }} />
      <EdgeReconnectAnchor type="target" position={{ x: props.targetX, y: props.targetY }} />
    </>
  );
};
```

Reconnection lifecycle callbacks (`onReconnectStart`, `onReconnect`, `onReconnectEnd`, `onBeforeReconnect`) are available on `<SolidFlow>`.

## Built-in components

**Node types:** `input` (source handle only), `output` (target handle only), `default` (both), `group` (container for subflows)

**Edge types:** `default` (bezier), `straight`, `step`, `smoothstep`

**Plugins:**

- **Background** — dots, lines, and cross patterns
- **Controls** — zoom in/out, fit view, lock interactions
- **MiniMap** — interactive overview with viewport indicator, custom node rendering via `nodeComponent`, and `onClick` / `onNodeClick` handlers
- **NodeToolbar** — context-sensitive toolbars for nodes
- **EdgeToolbar** — toolbars for edges, rendered inside a custom edge component
- **NodeResizer** — interactive node resizing with handles

## Styling

Import one stylesheet, once, anywhere in your app:

```ts
import "@dschz/solid-flow/style.css";
```

From JSR the same import installs the stylesheet through a module (see [From JSR](#from-jsr)).

### The stylesheets

All three are the React Flow / Svelte Flow files of the same names, and all carry the same structural rules (positioning, layering, cursors, handles, edges, the MiniMap, Background, Controls and NodeResizer layout). They differ only in the skin on top:

| Import                           | Skin                                                                                                                                                                                                                                                                                         | Use it when                                                         |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `@dschz/solid-flow/style.css`    | The default theme: built-in nodes with a border, fill, radius, padding and hover / selection shadows; round handles; the selection box; the Controls buttons; edge labels                                                                                                                    | You want the standard look, restyled with theme variables           |
| `@dschz/solid-flow/base.css`     | A minimal skin: a neutral node border (`#555` when selected), node text color, a plain square handle, the selection box. No fills, padding or button styling                                                                                                                                 | You bring your own design and want only what the flow needs to work |
| `@dschz/solid-flow/xy-theme.css` | The xyflow theme of React Flow 13 / Svelte Flow 2 over `base.css`: every node (custom types included) rounded and centered with a soft shadow, an accent border when selected, outlined handles that highlight as connection targets, a tinted canvas, themed group nodes and resize handles | You want the look of the xyflow examples                            |

`@dschz/solid-flow/styles` (the 0.x path) and `@dschz/solid-flow/dist/style.css` / `dist/base.css` / `dist/xy-theme.css` resolve to the same files.

`xy-theme.css` adds `--xy-theme-*` variables of its own, set on `.solid-flow` (override them there, not on an ancestor): `--xy-theme-selected` (`#518ac8`), `--xy-theme-hover`, `--xy-theme-edge-hover`, `--xy-theme-color-focus`, `--xy-theme-focus-border`, `--xy-theme-group-background-color`, `--xy-theme-group-border-color` and `--xy-theme-resize-handle-bg`, plus `--xy-node-boxshadow` for the selected and pressed node shadow. `--xy-theme-primary`, Solid Flow's accent (`#446b9e`; React Flow's is `#ff0073`, Svelte Flow's `#ff4000`), is also set on `:root`, so your own UI can use it.

### Overriding styles

The library CSS sits in the `xyflow` cascade layer, so any rule of yours outside a layer wins over it, whatever the specificity: no `!important`, no selectors written to out-specify the library.

```css
/* beats the library's .solid-flow__node-default rules as written */
.solid-flow__node-default {
  border-radius: 8px;
}
```

If your own CSS is in layers too (Tailwind v4 puts its utilities in one), order them so yours come after: `@layer xyflow, app;`.

### Theme variables

The theme is a set of CSS custom properties. Set `--xy-<name>` on `.solid-flow`, on any ancestor, or in `<SolidFlow style>`; the library's own values live in `--xy-<name>-default`, which you never need to touch. Every color below follows the color scheme unless you set it.

| Area                   | Variables                                                                                                                                                                                                                                           |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nodes (built-in types) | `--xy-node-color`, `--xy-node-background-color`, `--xy-node-border`, `--xy-node-border-radius`, `--xy-node-boxshadow-hover`, `--xy-node-boxshadow-selected`, `--xy-node-group-background-color`; `--xy-node-border-selected` (base.css only)        |
| Edges                  | `--xy-edge-stroke`, `--xy-edge-stroke-width`, `--xy-edge-stroke-selected`, `--xy-edge-label-color`, `--xy-edge-label-background-color`                                                                                                              |
| Connection line        | `--xy-connectionline-stroke`, `--xy-connectionline-stroke-width`                                                                                                                                                                                    |
| Handles                | `--xy-handle-background-color`, `--xy-handle-border-color`                                                                                                                                                                                          |
| Selection box          | `--xy-selection-background-color`, `--xy-selection-border`                                                                                                                                                                                          |
| Controls               | `--xy-controls-button-background-color`, `--xy-controls-button-background-color-hover`, `--xy-controls-button-color`, `--xy-controls-button-color-hover`, `--xy-controls-button-border-color`, `--xy-controls-box-shadow`                           |
| MiniMap                | `--xy-minimap-background-color`, `--xy-minimap-mask-background-color`, `--xy-minimap-mask-stroke-color`, `--xy-minimap-mask-stroke-width`, `--xy-minimap-node-background-color`, `--xy-minimap-node-stroke-color`, `--xy-minimap-node-stroke-width` |
| Background             | `--xy-background-color`, `--xy-background-pattern-color` (all variants), or per variant `--xy-background-pattern-dots-color` / `-lines-color` / `-cross-color`                                                                                      |
| Other                  | `--xy-attribution-background-color`, `--xy-resize-background-color` (NodeResizer)                                                                                                                                                                   |

Component props win over the variables: `<Background bgColor patternColor>`, `<MiniMap bgColor maskColor maskStrokeColor maskStrokeWidth>` and `<ControlButton bgColor bgColorHover color colorHover borderColor>` set the same values for that one component. MiniMap's `nodeColor`, `nodeStrokeColor` and `nodeStrokeWidth` apply to each node shape directly, and the two colors also take a function of the node. Edge arrowhead markers take the edge stroke (`--xy-edge-stroke`) unless the marker has its own `color`; `defaultMarkerColor` on `<SolidFlow>` sets that color for every marker, and `defaultMarkerColor={null}` hands all of them to the edge stroke.

### Color scheme

The flow follows the OS light / dark preference by default, entirely in CSS (`color-scheme` on the container and `light-dark()` in the theme variables), so server-rendered markup and the first paint already match it: there is no flash and nothing to hydrate. To force a scheme:

- `forceColorMode="light"` or `"dark"` on `<SolidFlow>`, for one flow.
- `data-theme="light"` or `"dark"`, or a `light` / `dark` class (Tailwind's class-based dark mode), on an ancestor such as `<html>`, for the whole page. `forceColorMode` wins over both.

Your own theme variables can follow the scheme the same way:

```css
.solid-flow {
  --xy-node-background-color: light-dark(#ffffff, #1f2937);
}
```

`light-dark()` is supported in every current browser (Chrome 123, Firefox 120, Safari 17.5 and later).

### Class names

For rules the variables do not cover, the flow's elements carry stable classes (the React Flow / Svelte Flow names with the `solid-flow` prefix):

| Element        | Classes                                                                                                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Flow container | `.solid-flow`, plus `.light` / `.dark` when a scheme is forced; during a connection `.connecting`, `.connecting-from-source` / `.connecting-from-target` and, in strict mode, `.connection-strict`          |
| Node           | `.solid-flow__node`, `.solid-flow__node-<type>`, and state classes `.selected`, `.selectable`, `.draggable`, `.dragging`, `.parent`                                                                         |
| Edge           | `.solid-flow__edge`, `.solid-flow__edge-<type>`, `.selected`, `.animated`; the path is `.solid-flow__edge-path`, a label `.solid-flow__edge-label`                                                          |
| Handle         | `.solid-flow__handle`, `.source` / `.target`, `.solid-flow__handle-<position>`, `.connectable`, `.connectablestart` / `.connectableend`, `.connectingfrom` / `.connectingto` / `.valid` during a connection |
| Selection box  | `.solid-flow__selection` (inside `.solid-flow__selection-wrapper` for a multi-node selection)                                                                                                               |
| Plugins        | `.solid-flow__controls`, `.solid-flow__controls-button`, `.solid-flow__minimap`, `.solid-flow__background`, `.solid-flow__panel`, `.solid-flow__resize-control`, `.solid-flow__node-toolbar`                |

Handles carry no `.connectionindicator` class: React Flow and Svelte Flow recompute it on every handle when a connection starts, which Solid Flow avoids by deriving the "can connect here" state from the container's classes. A rule written for `.react-flow__handle.connectionindicator` is, in Solid Flow:

```css
.solid-flow:not(.connecting) .solid-flow__handle.connectable.connectablestart,
.solid-flow.connecting.connection-strict.connecting-from-source
  .solid-flow__handle.connectable.connectableend.target:not(.excluded),
.solid-flow.connecting.connection-strict.connecting-from-target
  .solid-flow__handle.connectable.connectableend.source:not(.excluded),
.solid-flow.connecting:not(.connection-strict)
  .solid-flow__handle.connectable.connectableend:not(.excluded) {
  /* … */
}
```

With `style.css` and `base.css`, custom node types get the structural rules only (positioning, cursor, focus): the theme's border, fill and padding apply to the built-in types, so a custom node looks exactly as its component renders it. `xy-theme.css` themes every node, custom types included, as React Flow's and Svelte Flow's does.

## Performance

The design in one line: Solid Flow spends time and memory up front to remember causality, so writes do not have to rediscover their consequences. Every implementation of the xyflow engine indexes the graph eagerly; Solid Flow additionally keeps everything derived from it maintained incrementally through Solid's dependency graph, so an interactive edit costs only the rows it touches. The price is paid at mount and in memory; the return is on every gesture. The trade turns the other way for writes that replace most objects at once, which cost the recomputation the others pay plus the maintenance on top; `docs/ARCHITECTURE.md` has the full account.

Two complementary culling tiers, plus gesture-time spatial queries, keep large graphs fast:

- **CSS culling (always on):** Elements outside the (overscanned) viewport are hidden with `visibility: hidden` + `pointer-events: none`. Everything stays mounted, so component state, measurement, and accessibility semantics are untouched — this tier has no userland contract at all.
- **Gesture-time spatial queries:** Dragging a connection runs upstream's closest-handle search on every pointer move — a full node scan in stock React/Svelte Flow. Solid Flow snapshots node geometry into a spatial grid at gesture start (geometry is frozen mid-gesture) and answers from the pointer's neighborhood: at 10,000 nodes a connection drag went from ~422ms per move (unusable) to ~5ms median. Box selection and `getIntersectingNodes` use the same machinery.
- **`onlyRenderVisibleElements` (opt-in):** Off-screen elements are **unmounted entirely** and remount as the viewport reaches them. At 10,000 nodes this cuts the DOM ~16x, roughly halves memory, and makes node drags several times faster. Positions, selection, and cached measurements live in the flow's data graph — outside your components — so elements come back exactly as they left. Component-_local_ state does not survive unmounting: keep state you care about in `node.data`. Selected elements, unmeasured nodes, and the node holding focus are never unmounted — and an element whose content must keep running off-screen (media, timers, embeds) can opt out of culling entirely with `cullable: false` on the node or edge. For the fastest start, declare each node's size (`measured: { width, height }`) and its `handles`: such a node has nothing to measure, so it is not mounted, and its internal state is not built, until it comes on screen (at 10,000 nodes, mount went from ~2.2 s to ~0.25 s in our bench).

The MiniMap always renders the full graph in either mode — it reads the data graph, not the DOM.

### Solid Flow 0.x vs 1.x

Measured 2026-11-18 on the same stress page: a grid of default nodes, each chained to the next by an edge, controlled state, viewport 1280 × 800 at zoom 1, no fit view or MiniMap. The page was built against 0.2.6 on Solid 1.9.19 and against 1.0.0 ([`d65b7e6`](https://github.com/dsnchz/solid-flow/commit/d65b7e6)) on Solid 2.0.0, each using its documented state-update API (0.2.x: `createNodeStore` / `createEdgeStore` with path setters). Production builds in headless Chromium (Playwright 1.63) on an Apple M4 Pro, AC power, median of three runs with the version order rotated. Gestures are 60 pointer moves and report the browser's script time for the whole gesture; bulk writes report wall time for the write and reactive flush, using the second write for repeated operations. Heap is sampled after forced garbage collection.

At 10,000 nodes and 9,999 edges:

|                                      | 0.2.6    | 1.0.0    | 0.2.6 / 1.0.0 |
| ------------------------------------ | -------- | -------- | ------------- |
| Mount (until every node is measured) | 4,567 ms | 2,612 ms | 1.7x          |
| Heap with the flow mounted           | 588 MB   | 495 MB   | 1.2x          |
| Node drag                            | 1,140 ms | 26 ms    | 44x           |
| Selection drag                       | 515 ms   | 110 ms   | 4.7x          |
| Box selection                        | 1,039 ms | 47 ms    | 22x           |
| Pane drag                            | 10 ms    | 16 ms    | 0.6x          |
| Connection drag                      | 4,946 ms | 73 ms    | 68x           |
| Select all                           | 546 ms   | 253 ms   | 2.2x          |
| Replace the whole graph              | 951 ms   | 382 ms   | 2.5x          |
| Move every node                      | 520 ms   | 347 ms   | 1.5x          |
| Delete half the nodes                | 174 ms   | 120 ms   | 1.5x          |

The gap grows with the graph. A node drag in 0.2.6 costs time in proportion to the number of nodes; in 1.0.0 it stays flat:

| Nodes | 100   | 1,024  | 2,500  | 5,041  | 10,000   |
| ----- | ----- | ------ | ------ | ------ | -------- |
| 0.2.6 | 38 ms | 133 ms | 299 ms | 609 ms | 1,140 ms |
| 1.0.0 | 28 ms | 25 ms  | 25 ms  | 26 ms  | 26 ms    |

The 1.0.0 column runs the library defaults, CSS culling on. 0.2.6 has no culling; with culling turned off (`cullable: false` on every node and edge) every 1.0.0 row above stays within 8% of its default value except two: a connection drag costs 165 ms instead of 73, and select all 210 ms instead of 253.

## Server-side rendering

`<SolidFlow>` renders with `renderToString` and hydrates cleanly (a test lane server-renders flows and hydrates them over that markup: every node and edge element is claimed, not re-created, and the flow is interactive). For meaningful server-rendered layout, give nodes explicit `width` / `height` (there is no DOM to measure on the server) — the same guidance as React/Svelte Flow. What the server markup contains, and what it does not:

- **Nodes** render at their positions when they declare `width` / `height`; custom node components render like any other.
- **Edges** render only when both endpoint nodes also declare their `handles` (`type`, `position`, `x`, `y`, and optionally `width` / `height`, which default to 1 — React Flow's SSR contract); with no DOM to measure handles there is nothing else to lay an edge out from. Custom edge components render through the same path.
- **Background, Controls, MiniMap and NodeResizer** render on the server; the MiniMap shows one shape per node from the declared dimensions.
- **NodeToolbar** does not render on the server: it portals into the mounted flow, and appears on hydration.
- **Culling** is off on the server (there is no viewport to be off-screen of), so every element is in the markup — `onlyRenderVisibleElements` included. The client takes over once the container is measured: hydration claims every element, then the off-screen ones unmount.
- **Async-seeded stores** suspend the render to the nearest `<Loading>` boundary while pending, exactly as on the client: `renderToStream` sends the fallback first and the flow once its data is there.
- **Inside a `SolidFlowProvider`**, give the provider the graph as well (`<SolidFlowProvider nodes={nodes} edges={edges}>`). Without it the flow's nodes and edges are not in the server markup and appear on hydration: the provider renders before the flow inside it.

The SSR test lane (`bun run test:ssr`) pins each of these against the server builds.

One contract note for headless **server-side** usage (from SolidJS 2.0's server semantics): constructing a flow and reading its derived state works under every runtime condition, but _mutating_ stores on the server (commands, setter writes) is deprecated upstream and will eventually throw — server-side state that changes over time should come from async sources (`createNodeStore(async () => …)`), which are fully supported on both builds. One rule when writing your own computations over flow stores: never wrap store reads in a broad `try/catch` — a not-ready async read throws `NotReadyError`, and that propagation is how the server build re-derives (the browser build masks the mistake). Branch on readiness with `isPending()` instead — noting that on the server build `isPending` does not branch either: it rethrows a pending read so the render suspends to the nearest `<Loading>` boundary, which is the server's way of waiting. Rendering, jsdom tests, and browser apps are unaffected.

## Accessibility

- Full keyboard navigation (arrow-key node movement, focus traversal, Escape to deselect)
- Screen reader support with ARIA labels and live announcements
- Focus management, including under viewport culling
- Color scheme support: follows the OS preference by default; `forceColorMode="light" | "dark"` forces a scheme

## Migrating from 0.2.x

The 1.x line targets SolidJS 2.0, which changes how you write to stores, and reworks the read API. The gestures, components, plugins, and commands are otherwise the same. It is also much faster on large graphs: at 10,000 nodes a node drag costs 26 ms of script instead of 1,140 ms (see [Solid Flow 0.x vs 1.x](#solid-flow-0x-vs-1x)).

**1. Upgrade the peer dependencies.** `solid-js` and `@solidjs/web` move to matching 2.0 versions.

**2. Store writes: path setters are gone (SolidJS 2.0).** Every `setNodes` / `setEdges` call site using SolidJS 1.x path syntax becomes a draft callback — the callback's argument is a mutable draft, so mutation is the API. Returning a value instead replaces wholesale.

```tsx
// 0.2.x (SolidJS 1.x) — path syntax
setNodes(0, "position", "x", (x) => x + 20);
setEdges((edge) => edge.id === "e1", "animated", true);

// 1.x (SolidJS 2.0) — draft callback
setNodes((nodes) => {
  nodes[0]!.position.x += 20;
});
setEdges((edges) => {
  const edge = edges.find((e) => e.id === "e1");
  if (edge) edge.animated = true;
});

// wholesale replacement (re-seeds the flow; rows keyed by id are reused)
setNodes(() => nextNodes);
```

**3. `useSolidFlow` reads moved to the reactive `flow` struct.** The flat getters (`getNodes()`, `getEdges()`, `getNode(id)`, `getEdge(id)`, `getInternalNode(id)`, `getViewport()`, `getZoom()`) and `getHandleConnections(params)` are removed:

```tsx
// 0.2.x                          // 1.x
solidFlow.getNodes();
flow.nodes;
solidFlow.getViewport();
flow.viewport;
solidFlow.getZoom();
flow.viewport.zoom;
solidFlow.getNode("a");
flow.nodes.find((n) => n.id === "a");
solidFlow.getInternalNode("a");
useInternalNode(() => "a");
solidFlow.getHandleConnections({ nodeId: "a", type: "source" });
commands.getNodeConnections({ nodeId: "a", type: "source" });
```

`flow.*` reads are reactive — using them in JSX or a tracked scope subscribes. Commands (`fitView`, `setViewport`, `updateNode`, `deleteElements`, ...) are unchanged and now also available namespaced under `commands`.

**4. New connections are no longer written into your edge store.** In 0.2.x the flow inserted the connected edge into your store before `onConnect` fired. Under the 1.x ownership contract your store owns membership: adopt the connection yourself (see the Quick Start's `onConnect`), or it is dropped — an unadopted connection does not render. Uncontrolled flows (`defaultEdges`) keep the 0.2.x behavior: the flow owns membership and inserts the edge itself.

**5. `onlyRenderVisibleElements` now does what it says.** In 0.2.x the prop was accepted but inert. In 1.x it opts into unmount culling (off-screen elements are not mounted at all — see [Performance](#performance)), while the CSS culling tier is always on and needs no prop.

**6. Smaller signature changes.** `useNodes()` / `useEdges()` return `readonly` arrays; `useHandleEdgeSelect` is removed (it was internal plumbing — select edges through `commands`). `clickConnect` now defaults to `true` (0.2.x: off unless passed), so a click on a handle arms a connection; pass `clickConnect={false}` to keep the 0.2.x behavior.

**7. Styling and theming.** Import `@dschz/solid-flow/style.css` (the old `@dschz/solid-flow/styles` path still works), `base.css` for the minimal skin, or `xy-theme.css` for the xyflow theme; see [Styling](#styling). `colorMode` and `colorModeSSR` are replaced by `forceColorMode`: 0.2.x defaulted to light, 1.x follows the OS, so pass `forceColorMode="light"` to keep the old look, and drop `colorModeSSR` (the server no longer has to guess). `useColorMode` is removed. The library CSS now sits in the `xyflow` cascade layer, so overrides that needed `!important` or extra specificity can lose both. Nodes with children no longer get a lavender fill (`.solid-flow__node.parent`); style `.parent` yourself to keep it. `ResizeControl` is now `NodeResizeControl`, and the renderer internals (`NodeWrapper`, `EdgeWrapper`, `Pane`, `Zoom`, the built-in node components, …) are no longer exported.

**8. Gesture engine changes from `@xyflow/system` 1.0 (shared with React Flow 13 and Svelte Flow 2).**

| 0.2.x                                                                        | 1.x                                                                                                                                                                                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `paneClickDistance` (default `0`)                                            | `paneDragThreshold` (default `1`): the pane pans or starts a selection box only after the pointer moved further; a shorter movement is a click, with every mouse button `panOnDrag` enables |
| `nodeClickDistance`                                                          | removed: a node click is swallowed only after a drag that moved nodes; tune drags with `nodeDragThreshold`                                                                                  |
| `onConnectEnd` / `onReconnectEnd` `to` in screen coordinates                 | `to` in flow coordinates: drop the `screenToFlowPosition` conversion                                                                                                                        |
| numeric `fitViewOptions.padding` / `fitBounds` padding as a fraction (`0.1`) | a number is pixels; pass a percentage string (`"10%"`). The default is `"5%"`                                                                                                               |
| `setViewport` / `setCenter` / `fitBounds` resolve `true`                     | they resolve `false` when an interaction or another viewport change interrupts the animation                                                                                                |
| `HandleConnection` type                                                      | `NodeConnection`                                                                                                                                                                            |

## Examples

**[Try the live playground](https://dsnchz.github.io/solid-flow/)**: its first page is a node editor that paints, with a live preview in every node.
The [37 examples](https://dsnchz.github.io/solid-flow/?example=QuickStart) are online too.

The repository ships that playground with 35+ runnable examples — custom nodes and edges, edge reconnection, drag & drop, subflows, validation, minimap customization, a 10k-node stress test, accessibility, and more:

```bash
bun install
bun start
```

## Contributing: Getting Started

Some pre-requisites before install dependencies:

- Install Node Version Manager (NVM)
  ```bash
  curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.41.0/install.sh | bash
  ```
- Install Bun
  ```bash
  curl -fsSL https://bun.sh/install | bash
  ```

### Installing Dependencies

```bash
nvm use
bun install
```

### Local Development Build

```bash
bun start
```

### Testing

```bash
bun run test            # unit + component tests (vitest, jsdom)
bun run test:ssr        # SSR lane (node environment, server builds)
bun run test:hydration  # hydration lane (server-renders, then hydrates in jsdom)
bun run test:e2e        # browser gesture harness (Playwright)
```

### Linting & Formatting

```bash
bun run lint    # checks source for lint violations
bun run format  # checks source for format violations

bun run lint:fix    # fixes lint violations
bun run format:fix  # fixes format violations
```

### Contributing

The only requirements when contributing are:

- You keep a clean git history in your branch
  - rebasing `main` instead of making merge commits.
- Using proper commit message formats that adhere to [conventional commits](https://www.conventionalcommits.org/en/v1.0.0/)
  - Additionally, squashing (via rebase) commits that are not [conventional commits](https://www.conventionalcommits.org/en/v1.0.0/)
- CI checks pass before merging into `main`
