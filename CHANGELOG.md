# @dschz/solid-flow

## 1.0.4

### Patch Changes

- f199f97: Fixed: streaming a flow from the server (`renderToStream`) never ended when its `nodes` or `edges` came from an async, live or optimistic store. The page stayed on the `<Loading>` fallback. The flow now follows the fallback as soon as its data is there, and hydrates.

## 1.0.3

### Patch Changes

- 408b0a1: Fixed on Solid 2.0.5 and later, whose new store engine changed what a store made from another store does (the engine is `@solidjs/signals`, so an app with an older `solid-js` can have it too):

  - A flow with an async store (`createNodeStore(async () => ...)`), a live one (an async generator), a derived one or an optimistic one showed no nodes, or did not follow the store. These work again, on Solid 2.0.0 to 2.0.6.
  - Unmounting a `SolidFlowProvider` threw `REACTIVE_WRITE_IN_OWNED_SCOPE` in development.
  - A child node kept its position inside its parent after the parent was removed.
  - A subflow warned `RUN_WITH_ANCESTOR_OWNER` in development.

  Commands that add, remove or change elements inside an `action` need the store to come from `createOptimisticNodeStore` / `createOptimisticEdgeStore` on Solid 2.0.5 and later: there, a raw `createOptimisticStore` takes writes from its own setter only.

## 1.0.2

### Patch Changes

- 67021c0: Fixed: deleted nodes and edges could come back, and stores could be overwritten, when the flow did not have your `nodes` / `edges` store from the start.

  - Inside a `SolidFlowProvider`, the delete key, `deleteElements`, `addNodes` and `addEdges` changed the flow but not the store you passed, so your next write to it undid them. They now reach your store, as they already did without a provider. An `onDelete` handler that removes the elements itself still works and is no longer needed.
  - Inside a `SolidFlowProvider`, moves and `updateNode` did not reach an async store (`createNodeStore(async () => ...)`). They do now.
  - Switching the `nodes` or `edges` prop from one store to another overwrote the contents of the first store with those of the second. The first store is now left alone.

  Inside a provider, an optimistic store now follows the same rule as without one: a deletion made outside an action reverts. Before, the element left the screen and stayed in the store.

## 1.0.1

### Patch Changes

- 5bca06f: `getIntersectingNodes` and `isNodeIntersecting` count full containment either way round, as React Flow and Svelte Flow do: with `partially` set to `false`, a node lying wholly inside the rect counts (before, only a node covering the whole rect did, so the call usually returned nothing). A node or rect without a size (a hidden or not yet measured node) never counts as intersecting; before, it matched everything it was compared with (xyflow#6164).
- 64337a4: `useNodeConnections` no longer calls `onConnect` / `onDisconnect` when the node or handle it observes changes (`id`, `handleType` or `handleId`): switching from one node to another changes no edge, so it is a new starting point, like the mount. Before, every connection of the old node was reported as disconnected and every connection of the new one as connected (xyflow#6163).
- 34a1f71: Types: `useNodesData` called with a list of ids takes `Accessor<string[]>` and always returns an array (empty when no id names a node). It also accepted an accessor that could return `undefined` or `null`, typed the result as an array, and returned `undefined` in that case, so `.map()` on it could throw. For a list that may be missing, pass `() => ids() ?? []`. The single-id form is unchanged: it accepts a missing id and returns `undefined` until the id names a node.
- c40ee69: Keyboard shortcuts work in a flow rendered into another window (a same-origin popout from `window.open`, rendered with a portal): the delete key, the selection, multi-selection, pan and zoom activation keys, and `useKeyPress` inside the flow listen to the window the flow is in. They listened to the opener's window, so keys pressed in the popout did nothing and keys pressed in the opener acted on the popout's flow (xyflow#6124).
- 093cc72: `NodeResizer` / `NodeResizeControl`: changing `onResizeStart`, `onResize`, `onResizeEnd` or `shouldResize` no longer re-arms the resize gesture. The new handler is called from the next event on, and a touch resize in progress is not cut short (before, a new handler rebound the drag listeners, which ended a touch resize without `onResizeEnd`, and a mouse resize in progress kept calling the old handler) (xyflow#6127).

## 1.0.0

**Solid Flow 1.0 is here: node-based UIs for SolidJS 2.0, on the same engine as React Flow 13 and Svelte Flow 2.** It is rebuilt from the ground up on Solid 2.0's reactive model, and it is fast where graphs get big: dragging a node costs 25–28 ms of script whether the graph has 100 nodes or 10,000.

### Highlights

**Fine-grained, all the way down.** A node drag is a handful of DOM attribute writes. No virtual DOM, no component re-renders, no memoization ceremony: Solid Flow keeps everything it derives from your graph up to date through Solid's dependency graph, so an edit costs only the rows it touches.

**Fast at scale.** Script time for 60 pointer moves at 10,000 nodes and 9,999 edges, on the same stress page in all three libraries:

| Gesture at 10,000 nodes | Solid Flow 1.0 | React Flow 13 | Svelte Flow 2 |
| ----------------------- | -------------- | ------------- | ------------- |
| Node drag               | 28 ms          | 4,384 ms      | 493 ms        |
| Selection drag          | 111 ms         | 4,409 ms      | 556 ms        |
| Box selection           | 47 ms          | 1,182 ms      | 194 ms        |
| Connection drag         | 167 ms         | 469 ms        | 3,096 ms      |
| Node drag with MiniMap  | 34 ms          | 4,555 ms      | 1,797 ms      |
| Node resize             | 27 ms          | 4,418 ms      | 504 ms        |

Measured 2026-11-17 on a 1.0 pre-release build against React Flow 13.0.2 and Svelte Flow 2.0.2: production builds in headless Chromium on an Apple M4 Pro, median of two runs, with Solid Flow's culling off so every node is mounted, as in the other two.

And against 0.2.6, same page, library defaults:

| At 10,000 nodes | 0.2.6    | 1.0.0    | Faster |
| --------------- | -------- | -------- | ------ |
| Node drag       | 1,140 ms | 26 ms    | 44x    |
| Connection drag | 4,946 ms | 73 ms    | 68x    |
| Box selection   | 1,039 ms | 47 ms    | 22x    |
| Selection drag  | 515 ms   | 110 ms   | 4.7x   |
| Mount           | 4,567 ms | 2,612 ms | 1.7x   |

Off-screen elements are culled by default, and `onlyRenderVisibleElements` unmounts them for the biggest graphs. Method and every measured row: "Performance" in the README.

**What it costs.** The speed is bought up front. Solid Flow builds and keeps a dependency graph of everything it derives from your nodes and edges, so a gesture recomputes only what it touches; building that graph makes mounting slower and takes more memory, and a write that replaces most of the graph at once pays the recomputation the others pay plus the upkeep of that graph. Same page, same runs:

| At 10,000 nodes            | Solid Flow 1.0 | React Flow 13 | Svelte Flow 2 |
| -------------------------- | -------------- | ------------- | ------------- |
| Mount                      | 2,671 ms       | 1,666 ms      | 1,398 ms      |
| Heap with the flow mounted | 491 MB         | 240 MB        | 452 MB        |
| Replace the whole graph    | 418 ms         | 199 ms        | 248 ms        |
| Move every node at once    | 347 ms         | 219 ms        | 272 ms        |
| Select all                 | 209 ms         | 145 ms        | 251 ms        |
| Pane drag (script time)    | 16 ms          | 14 ms         | 12 ms         |

Other bulk writes go the other way (updating every node's data: 68 ms against 163 and 223; deleting half the nodes: 126 against 155 and 158). If your app mostly loads big graphs and replaces them wholesale, React Flow and Svelte Flow do that work faster; if people edit them, Solid Flow keeps every gesture fast as the graph grows.

**Your store is the graph.** Hand the flow a store and it renders it: controlled `createNodeStore` / `createEdgeStore`, uncontrolled `defaultNodes` / `defaultEdges`, an async function that suspends to the nearest `<Loading>`, an async generator for a live, server-pushed graph, or an optimistic store that applies edits instantly and reverts cleanly when a save fails. `onNodesChange` / `onEdgesChange` let you inspect, drop or extend every write the flow makes before it lands.

**Your components are the schema.** `nodeTypes` and `edgeTypes` type your data: each node's `data` narrows by its `type`, type names autocomplete, and a misspelled type is a compile error.

**Parity with React Flow 13 and Svelte Flow 2, and then some.** Built on `@xyflow/system` 1.0, with the APIs you know from both: `changeParent`, `getNodeConnections`, element hooks, `useKeyPress`, MiniMap custom nodes, reconnect anchors, toolbars and resizers. It also goes past upstream: no more stuck modifier keys after macOS overlays, no more drags that keep following the cursor after Alt+Tab (both still open in xyflow), and a per-element culling opt-out, `cullable: false`.

**Styling that gets out of your way.** `style.css`, `base.css` and the new `xy-theme.css`, all in the `xyflow` cascade layer, so your own CSS wins without `!important`. Dark mode is CSS-only: the flow follows the OS through `light-dark()`, and server-rendered markup paints in the right scheme from the first frame.

**Ready for servers and agents.** Server rendering and hydration are covered by their own test lanes, the package ships on npm and JSR, and an `llms.txt` gives coding agents a compact map of the API.

### Upgrading from 0.2.x

1.0 needs SolidJS 2.0 (`solid-js` and `@solidjs/web` `^2.0.0`); 0.2.x remains the SolidJS 1.x line. "Migrating from 0.2.x" in the README walks through the upgrade, and the entries below call out each breaking change as "Breaking". The full list of changes since 0.2.x follows.

### Major Changes

- a376b55: Solid Flow 1.0, built for SolidJS 2.0.

  The library is rebuilt on SolidJS 2.0's reactive model (draft-based store writes, deferred updates, the two-argument effect) with a redesigned read API, and on `@xyflow/system` 1.0, the engine shared with React Flow 13 and Svelte Flow 2. From 1.0 on, breaking changes take a major version. "Migrating from 0.2.x" in the README walks through the upgrade; the entries below list every change since 0.2.x.

  Breaking changes:

  - The peer dependencies are `solid-js` `^2.0.0` and `@solidjs/web` `^2.0.0` (0.2.x required `solid-js` `>=1.8.0`). SolidJS 1.x is not supported on this line; the 0.2.x line remains the SolidJS 1.x maintenance line.
  - `jsxImportSource` for consumers compiling against the `solid` export condition is `@solidjs/web`.
  - Store writes follow SolidJS 2.0: path-syntax setters (`setNodes(0, "position", "x", (x) => x + 20)`) are gone. Write through a draft callback (`setNodes((nodes) => { nodes[0]!.position.x += 20; })`), or return an array to replace the graph wholesale (rows keyed by id are reused).

### Minor Changes

- 32d6f36: `EdgeReconnectAnchor` follows Svelte Flow's:

  - Breaking (custom CSS): it renders as one element, the edge label itself. The element carries `solid-flow__edge-label transparent solid-flow__edgeupdater solid-flow__edgeupdater-{type}` (plus `nopan` and your `class`), takes `size` as its width and height, and receives your `style` and extra attributes. In 0.2.x an edge label wrapped a second element that carried the updater classes, size and an inline `cursor`/`background`/`border`; selectors that reached the updater through the label (`.solid-flow__edge-label > .solid-flow__edgeupdater`) need updating. The updater's `cursor: move` now comes from the stylesheet.
  - `onReconnectingChange` reports when the anchor's reconnect gesture starts and ends (the Solid translation of Svelte Flow's `bind:reconnecting`), and the `reconnecting` prop is honored as a controlled override.
  - `dragThreshold` sets the pointer travel before a reconnect gesture starts, defaulting to the flow's `connectionDragThreshold`.

  Reconnect fixes: `onBeforeReconnect` returning `undefined` now cancels the reconnect as documented (the edge was written anyway and `onReconnect` still fired). `onReconnectStart`, `onReconnect` and `onReconnectEnd` all receive the edge as it was when the gesture started, as in Svelte Flow (the later callbacks could receive the already reconnected edge).

- e437fd1: New store sources for `createNodeStore` / `createEdgeStore`, and support for SolidJS 2.0 optimistic stores:

  - Async seeds: pass `async () => data` (SolidJS 2.0 "Fetch High"). Reads are not ready until the data lands, and `SolidFlow` surfaces that first-load pending state to the nearest `<Loading fallback>` boundary (provider-adopted flows included) instead of silently rendering an empty graph. Once seeded, the stores are ordinary writable stores. See "Loading your graph from an API" in the README.
  - Live flows: pass an async generator, a value that keeps arriving. The store is unsettled until the first yield, then every yield streams into the graph with fine-grained updates: membership changes, node moves and removals all flow through. Paired with a server function that yields, this is a server-pushed, collaborative flow in a handful of lines; see "Live flows" in the README.
  - Optimistic stores: a `createOptimisticStore` passed as `nodes` / `edges` composes with the flow end to end (the "Write Sync, Run Async" pattern). Selection, measurements and drag positions live in flow-owned overlays joined with your rows at read time, so clicks select, drags move, and both survive `refresh()` reconciles; membership is rendered from your store, so an optimistic add appears immediately mid-action, a rejected action reverts the flow cleanly, and flow commands work inside open action transactions. On plain stores the flow still writes `selected`, `measured` and dragged positions through onto your rows, and your own writes to them govern. `createOptimisticNodeStore` / `createOptimisticEdgeStore` are typed twins of the plain factories (an inline array, an async function or an async generator, `data` narrowed by `type`, the derived forms keeping the `Refreshable` brand so `refresh()` typechecks). See "Per-mutation sync (optimistic stores)" in the README.

  Behavior change: a fresh DOM measurement now supersedes a `measured` value seeded on the node (in 0.2.x the seeded value always won). A seeded `measured` still governs until the DOM measures the node (server rendering, persisted layouts).

- fe86d29: Stylesheets are published under React Flow's and Svelte Flow's paths: `@dschz/solid-flow/style.css` (the full default theme) and the new `@dschz/solid-flow/base.css` (the structural rules with a minimal skin, for apps that bring their own), plus their `./dist/style.css` and `./dist/base.css` forms. The 0.2.x import `@dschz/solid-flow/styles` still works and resolves to `style.css`. `package.json` is exported for tools.

  The library stylesheets sit in the `xyflow` cascade layer, as in React Flow 13 and Svelte Flow 2. Any rule of yours outside a layer overrides them regardless of specificity, so restyling no longer needs `!important` or selectors that out-specify the library's. If your own CSS is itself layered, order the layers explicitly, for example `@layer xyflow, app;`.

  The package declares `"sideEffects": ["*.css"]`, as React Flow and Svelte Flow do, so bundlers can prune unused modules while keeping a side-effect-only stylesheet import.

- New stylesheet `@dschz/solid-flow/xy-theme.css` (and `./dist/xy-theme.css`): the xyflow theme React Flow 13 and Svelte Flow 2 ship under the same name, over `base.css`. Every node, custom types included, is rounded and centered with a soft shadow and an accent border when selected; handles are outlined and highlight where a connection can start or end; the canvas is tinted; group nodes and NodeResizer handles are themed. Its `--xy-theme-*` variables match upstream's; the accent, `--xy-theme-primary`, is Solid Flow's `#446b9e` (selected `#518ac8`). Import it instead of `style.css`.

- `onNodesChange` / `onEdgesChange`, as Svelte Flow 2's `onnodeschange` / `onedgeschange`: the flow's own writes (drags and arrow-key moves, selection, measured and resized sizes, deletions, new connections on an uncontrolled edges axis, reconnects, and the commands `addNodes`, `addEdges`, `updateNode`, `updateNodeData`, `updateEdge`, `changeParent`, `deleteElements`) arrive as a `NodeChangeset` / `EdgeChangeset` before they land; drop changes or add your own, and the flow applies what is left through its usual per-row writes. Gesture and measurement writes are batched per task; commands and click selection deliver at once. Unset, writes land directly as before. `NodeChangeset`, `EdgeChangeset` and the change types (`NodeChange`, `EdgeChange`, `PositionChange`, `SelectionChange`, …) are exported. See "Intercepting the flow's writes" in the README.

- 486f358: Declare `autoPanSpeed`, `panOnScrollSpeed`, and `ariaLiveMessage` as proper `SolidFlowProps`. The flow already consumed all three, but they were never on the public type, so passing them was a type error.
- 2e1cd74: Event-callback parity with React Flow: `onNodeDoubleClick`, `onEdgeDoubleClick`, `onEdgePointerMove`, `onPaneScroll`, `onPanePointerEnter` / `onPanePointerMove` / `onPanePointerLeave`, and `onViewportChange` (fires on every viewport change, programmatic ones included). The event surface now covers everything Svelte Flow exposes plus the React Flow set.
- b2c1b44: `useSolidFlow()` returns `{ flow, commands }`. `flow` (`FlowState`) is the canonical read surface: the graph roots, the `internalNodes` and `connections` records, `selection`, viewport, interaction and config state; every property read in a tracked scope is a live subscription. `commands` (`FlowCommands`) is the write surface, and every command is also spread onto the returned object for upstream familiarity, so `const { fitView } = useSolidFlow()` keeps working. New commands: `setNodes`, `setEdges`, `panBy` and `updateNodeInternals`. `FlowState`, `FlowSelection`, `FlowCommands`, `ConnectionsRecord` and `connectionKey` are exported from the package entrypoint.

  Breaking: the imperative getters are removed (`getNode`, `getNodes`, `getEdge`, `getEdges`, `getViewport`, `getZoom`, `getInternalNode`, `getHandleConnections`). Read the same state from `flow` instead (`flow.nodes`, `flow.internalNodes[id]`, `flow.viewport`, `flow.connections`), or use the new `getNodeConnections` command; in Solid, reads inside event handlers are already untracked, so no getter wrapper is needed. The per-edge geometry the renderers draw is internal, as in React Flow and Svelte Flow: a custom edge receives its geometry as props (`sourceX`, `targetY`, …). `useNodes()` and `useEdges()` return `readonly` arrays: mutate through commands, not array methods.

- a98599f: Color scheme is now CSS-only, as in React Flow 13 and Svelte Flow 2. The flow follows the OS preference by default through `color-scheme` and `light-dark()`, so server-rendered markup and the first paint already match it with no client-side switch.

  Breaking changes:

  - `colorMode` and `colorModeSSR` are replaced by `forceColorMode?: "light" | "dark"`. Leave it unset to follow the OS (the old `colorMode="system"`); set it to force a scheme (the old `colorMode="light"` / `"dark"`). `SolidFlow` defaulted to `colorMode="light"` in 0.2.x, so pass `forceColorMode="light"` to keep the old look. `colorModeSSR` has no replacement: the server no longer has to guess.
  - A `data-theme="light" | "dark"` attribute or a `light` / `dark` class on an ancestor (for example `<html>`, as in Tailwind's class-based dark mode) forces the scheme page-wide; `forceColorMode` wins over both.
  - `useColorMode` is removed. The flow no longer resolves the scheme in JavaScript; code that needs it can read `matchMedia("(prefers-color-scheme: dark)")` directly.
  - The `ColorMode` type is `"light" | "dark"`, the type of `forceColorMode`, matching `@xyflow/system` 1.x. It no longer includes `"system"`. `ColorModeClass` is removed; use `ColorMode`.
  - The theme colors are CSS `light-dark()` values chosen by the flow container's `color-scheme`, instead of a separate `.solid-flow.dark` override block per stylesheet. The root carries the `light` / `dark` class only when `forceColorMode` sets it, so custom selectors keyed on `.solid-flow.dark` no longer match an OS-driven dark scheme. Overriding a theme variable (`--xy-node-background-color` and friends) works as before.

  The container declares `color-scheme`, so browser-drawn controls inside the flow (inputs, scrollbars in custom nodes) follow the flow's theme. The dark scheme uses React Flow's and Svelte Flow's colors: background dots `#555`, lines and cross `#333` (they were all `#777`, noticeably brighter), and edge labels `#141414` with `#f8f8f8` text (they kept a white background in dark mode).

- 34b904f: New hooks, for React Flow and Svelte Flow parity:

  - `useNodeId` and `useEdgeId` are public: learn which node or edge a nested component is rendered inside (composable custom nodes and edge labels without prop drilling).
  - Element hooks matching upstream's latest additions (xyflow#5868): `useNode`, `useEdge`, `useSelectedNodes`, `useSelectedEdges`, all reactive; `useNode` and `useEdge` take the id as an `Accessor`.
  - `useKeyPress`: reactive key and combo tracking usable anywhere, hardened beyond upstream: combos re-activate when the base key is pressed again while the modifier stays held (fixing the pattern behind xyflow#2248), and stuck modifiers self-heal from later input events.
  - `useOnSelectionChange(onChange)`: registers a selection listener from any component inside the flow. `onChange` receives `{ nodes, edges }` once on mount and then whenever the selected node or edge ids change, and the listener is removed when the component unmounts. It fires on the same rules as the `onSelectionChange` prop.

  The `onSelectionChange` prop is subscribed only while a handler is set, as in React Flow, and a handler set after mount is now called with the current selection (it was not called until the selection next changed).

  Breaking: `useHandleEdgeSelect` is removed (internal plumbing that was never meant for apps; select edges through `commands` instead).

- c198c96: `MiniMap` closes its React Flow parity gaps and stays usable on large graphs:

  - Custom `nodeComponent`: render your own SVG representation per node, receiving the exported `MiniMapNodeProps` (id, flow-space geometry, colors, selection, and the node's own style, whose background also feeds the default rect's fill, matching upstream). The default `MiniMapNode` is exported for composition.
  - `onClick` (a pane click, receiving the position in flow coordinates) and `onNodeClick` (receiving the clicked user node). Custom `nodeComponent`s receive the wired `onClick` through `MiniMapNodeProps`.
  - `offsetScale` scales the padding around the graph (default `5`).
  - The `nodeColor`, `nodeStrokeColor` and `nodeClass` callbacks receive the user node, matching upstream (they received the internal node).
  - Performance: the viewBox and mask math no longer re-run unmemoized full-graph bounds scans on every drag or pan frame, so the MiniMap stays interactive on large graphs. Graph bounds are sampled incrementally: during a drag only the moving nodes are re-read, and a still graph is never rescanned.
  - A graph whose nodes are not measured yet no longer produces an infinite bounds rect that could poison the viewport with `NaN` through the minimap's pan controller.

- ad9d781: Breaking: the package no longer exports its internal components. The public components match React Flow's and Svelte Flow's: `SolidFlow`, `SolidFlowProvider`, `Handle`, the built-in edges (`BaseEdge`, `BezierEdge`, `SmoothStepEdge`, `StepEdge`, `StraightEdge`), `EdgeLabel`, `EdgeLabelRenderer`, `EdgeReconnectAnchor`, `Panel`, `ViewportPortal` and the plugins. Removed: `NodeWrapper`, `EdgeWrapper`, `NodeRenderer`, `EdgeRenderer`, `Pane`, `Zoom`, `Viewport` (the component; the `Viewport` type is unchanged), `NodeSelection`, `Selection`, `ConnectionLine`, `Marker`, `MarkerDefinition`, the built-in node components (`DefaultNode`, `InputNode`, `OutputNode`, `GroupNode`) and the `*EdgeInternal` edges. These were renderer internals with no supported use.

  Breaking: `ResizeControl` is renamed `NodeResizeControl`, the name React Flow and Svelte Flow export (and keep in their next majors). Update imports: `import { NodeResizeControl } from "@dschz/solid-flow"`. Props are unchanged.

- 941c08a: The guided node and edge unions behind `createNodeStore` / `createEdgeStore` are exported as `SolidFlowNode<typeof nodeTypes>` / `SolidFlowEdge<typeof edgeTypes>`, so the same per-type data narrowing works on plain arrays, props, and vanilla stores (`satisfies SolidFlowNode<typeof nodeTypes>[]`, or bare `satisfies SolidFlowNode[]` for the built-in types). The unions are also more robust: the `type` discriminant is the renderer-map key (what actually gets matched), components with odd-but-legal signatures degrade to open data instead of collapsing their key to `never`, and omitting the generic still rejects custom type names loudly (`NoInfer` guards the argument).
- 2b61ff8: Uncontrolled flows via `defaultNodes` / `defaultEdges` (React Flow parity). When you pass defaults instead of the controlled `nodes` / `edges` props, the flow owns element state: the arrays seed it once (later values are ignored, and the rows are copied, so the flow never writes onto your objects), and membership belongs to the flow: commands like `addNodes` / `deleteElements` and completed connections write through and persist, with no adoption step. The two axes are independent (nodes and edges can each be controlled or uncontrolled), the mode works under `SolidFlowProvider`, and supplying both props on one axis warns in dev with the controlled prop winning. See "Who owns the data" in the README.

  `defaultNodes` / `defaultEdges` also accept rows from an async-seeded store ("seed the flow from server truth"): while the source is pending the flow seeds empty (cover it with `<Loading>` if desired) and adopts the rows when the data settles. This enables the draft-then-commit persistence pattern described in "Persisting your graph to a server" in the README: server truth in an async store outside the flow, edits accumulating in the flow-owned draft, and one action batch-submitting `toObject()`; a failed save keeps the draft, and a refresh cannot clobber edits.

- 5ef430e: Viewport culling in two tiers:

  - Breaking: `onlyRenderVisibleElements` now does what its name says (0.2.x accepted the prop but it was inert). With it, off-viewport nodes and edges are unmounted entirely and remount as the viewport reaches them, matching React Flow's and Svelte Flow's semantics for the prop; it still defaults to `false`. At 10k nodes this cuts the DOM ~16x, roughly halves memory, and makes node drags several times faster. The data graph is unaffected: positions, selection, and cached measurements live outside the components, so remounted elements come back exactly as they left. Component-local state (signals inside custom nodes, uncontrolled inputs) does not survive unmounting: keep state in `node.data`. Never unmounted: selected elements, unmeasured nodes, and the element holding DOM focus. A node whose size (`measured`) and `handles` are declared is not mounted while it is off screen (its edges anchor on the declared handles until it mounts), and an edge is culled by the box spanning its two nodes, as in React Flow and Svelte Flow.
  - A CSS culling tier is always on and needs no prop: elements outside an overscanned viewport are hidden with `visibility: hidden` + `pointer-events: none` and stay mounted, so component state and measurement are untouched. Selected elements are never hidden.
  - `cullable: false` on a node or edge exempts it from both tiers: the CSS tier never hides it and `onlyRenderVisibleElements` never unmounts it. Use it for elements whose content must keep running off screen (media playback, timers, third-party embeds). Fills the gap tracked upstream as xyflow/xyflow#5487.

### Patch Changes

- Apps that compile the package's `solid` export condition themselves (Vite with `@solidjs/vite-plugin`, SolidStart) crashed on load with `Cannot access 'onSelectNodeHandler' before initialization` and rendered no nodes; 1.0.0-next.22 was affected too. The build minifier merged separate declarations into one statement ending in JSX, and Solid's compiler sets an element up before the statement that holds it, so the node element read its click handler before the handler existed. The JSX build no longer merges statements, and an end-to-end test compiles the shipped JSX build the way such an app does.
- Dev warnings: the warnings about passing both `nodes` and `defaultNodes` (or `edges` and `defaultEdges`) now show; the build stripped every `console` call from the package, so they never did. Without an `onFlowError`, flow errors warn as `[solid-flow] <code>: <message>` with a link to the new "Flow errors" table in the README (the old link pointed at solidflow.dev, which does not exist). All of these run under solid-js's development build only (its `DEV` export), so production builds stay silent, as in React Flow and Svelte Flow. Reporting an unknown node type no longer also triggers Solid's `STRICT_READ_UNTRACKED` dev warning.
- Clicking an edge that was already removed reports `016` ("Edge with id … does not exist") instead of `012`, the code and message for a missing node (React Flow and Svelte Flow parity).
- The attribution links to the GitHub repository instead of solidflow.dev, which does not exist.
- Errors during a mouse or touch drag reach `onFlowError`: `005` (a node with `extent: "parent"` but no parent) and `015` (a node dragged before it was measured) were dropped, because the drag never received the flow's error handler. Moving nodes with the arrow keys already reported them.
- The JSR package works outside Deno and ships the stylesheets. It published the TypeScript sources, and JSR copies `.tsx` files as they are, with `npm:` imports that bundlers cannot resolve, so a Vite app installing it from JSR failed to build; it now publishes the compiled browser build with its types. JSR cannot export `.css` files, so there `@dschz/solid-flow/style.css`, `base.css` and `xy-theme.css` are modules that install the stylesheet in `<head>` once and export its text as `css`; the `.css` files ship too, for a bundler alias or a `<link>` to jsr.io. Server rendering needs the npm package (JSR has no export conditions). See "From JSR" in the README.
- 69dc618: Moving a selected node with an arrow key announces its new position to screen readers, after snapping and extent clamping, instead of the position it had before the move (React Flow 13.0.2 and Svelte Flow 2.0.2, xyflow#6130).
- 3a88e69: Breaking: the connection state that `onConnectEnd` and `onReconnectEnd` receive carries `to` in flow coordinates instead of screen coordinates (`@xyflow/system` 1.0, as in React Flow 13 and Svelte Flow 2). Code that converted it with `screenToFlowPosition` should use it as is.
- 953badb: `EdgeLabel` moves its element into the flow's edge-label layer the way Svelte Flow does (1.x and 2.0), instead of rendering through a portal. Clicking a label selects its edge only with `selectEdgeOnClick`, which also gives it the pointer cursor (before, the click bubbled through the portal to the edge); the built-in edges' labels set it, as in Svelte Flow, so clicking one still selects its edge. `EdgeLabelRenderer` keeps its portal (React Flow's contract).
- 3a88e69: Breaking: `nodeClickDistance` is removed, as in React Flow 13 and Svelte Flow 2. Whether a click on a node fires now depends only on whether a drag moved nodes: the click after a drag that moved them (or after a release outside the node) is swallowed, and any other click fires, including one after a jitter shorter than `nodeDragThreshold` (before, any pointer movement past `nodeClickDistance`, `0` by default, swallowed it). Use `nodeDragThreshold` (and `snapGrid`) to tune it.
- 3a88e69: Connection APIs follow `@xyflow/system` 1.0, as in React Flow 13 and Svelte Flow 2:

  - Breaking (types): the `HandleConnection` type export is removed; use `NodeConnection`, which has the same shape. The connection index, `useNodeConnections` and the `Handle` `onConnect` / `onDisconnect` callbacks report `NodeConnection`s.
  - New command `getNodeConnections({ nodeId, type?, handleId? })`, as on React Flow 13's `useReactFlow` and Svelte Flow 2's `useSvelteFlow`, replacing the removed `getHandleConnections`: the `NodeConnection`s of a node, filtered by handle type and, with a type, by handle id. Read in a tracked scope it subscribes like `flow.connections`.
  - `useNodeConnections` accepts `onConnect` and `onDisconnect`: each is called with the connections that appeared or went away (an edge replaced by a new id between the same handles counts as both), not for the connections present on mount. They are read when a change lands, so the accessor can return a different callback later.
  - The `HandleBounds` type is exported: `@xyflow/system` 1.0's name for a measured handle's geometry (it was `Handle`), the type of `ConnectionLineComponentProps`' `fromHandle` / `toHandle`, as React Flow 13 and Svelte Flow 2 export it.

  Fixed: the `Handle` `onConnect` / `onDisconnect` callbacks and `useNodeConnections` no longer miss changes on a handle with several connections or on a partial removal. The connection lookup is kept as immutable per-key snapshots; it used to be one map mutated in place, so a change compared equal to the previous state.

- 8a23817: `NodeResizer` fixes:

  - Resizing a node from its top or left edge moves it when the new position has a 0 coordinate. A node on the `y: 0` line (or landing on `x: 0`) used to keep its old position while its size changed, so it grew in the wrong direction.
  - Resizing a parent node from its top or left edge no longer clears the `width` and `height` of its child nodes. The resizer repositions the children to keep them in place, and that position-only change used to write `undefined` over their size, so explicitly sized children collapsed to their content size.
  - `NodeResizer` no longer puts its `visible` prop on every resize control as a DOM attribute; like Svelte Flow, it keeps its own props off the controls.
  - `NodeResizerProps` types `color`, as React Flow and Svelte Flow do. It already reached the controls at runtime; TypeScript rejected it.

- 2e97b66: A `class` given to `NodeToolbar` is added to the toolbar's own `solid-flow__node-toolbar` class instead of replacing it, as in React Flow (`EdgeToolbar` already did).
- 2e07e71: `onPaneContextMenu` fires when right-click panning is on (`panOnDrag` includes `2`), as in React Flow and Svelte Flow 2: a right click that does not pan reports the `mouseup` event, and a right-drag pan stays silent. It never fired with right-click panning on. Its `event` is now typed `MouseEvent` (was `PointerEvent`), which covers both the native `contextmenu` and that `mouseup`.
- 3a88e69: Breaking: `paneClickDistance` is replaced by `paneDragThreshold` (default `1`), as in React Flow 13 and Svelte Flow 2. The pane starts panning or a selection box only once the pointer has moved further than the threshold; a shorter movement is a click (`onPaneClick`, or `onPaneContextMenu` when panning with the right mouse button), with every mouse button `panOnDrag` enables. Rename the prop; the old default `0` made any movement a drag.
- 7a85a2f: Parent nodes no longer need to come before their children in the `nodes` array, as in React Flow 13 and Svelte Flow 2 (`@xyflow/system` 1.0). A child is positioned inside its parent wherever either sits in the array, including chains whose ancestors all come later, and a child is linked as soon as its parent is added. A node whose parent is missing, or whose `parentId`s form a cycle, keeps its own position and reports `parent-missing` through `onFlowError` with the upstream message `Parent node with id "<parentId>" is missing for child node with id "<id>"` (previously: "Parent node <parentId> not found. Please make sure that parent nodes are in front of their child nodes in the nodes array."). With `zIndexMode="auto"`, root parents get their z blocks in the order their first child resolves, as upstream does. Deleting a parent node (`deleteElements` or the Delete key) removes all of its descendants, wherever they sit in the array; a node with `deletable: false` keeps itself and its subtree.

  New command `changeParent(nodeId, parentId)`, as in React Flow 13 and Svelte Flow 2: moves a node under another parent (`null` for none) without moving it on screen, recomputing its `position` relative to the new parent (origin included), for example to drop a node into a group.

  An internal node's `internals.isParent` tells whether the node currently has children (`@xyflow/system` 1.0's `InternalNode`): it turns `true` when a child names it as `parentId` and back to `false` when its last child goes away.

- f0b7358: `fitView` works for every flow mounted under a `SolidFlowProvider`, not just the first. The provider's state outlives each `<SolidFlow>`, and a later flow fitted as soon as its pan-zoom mounted, before any of its own nodes was measured: an empty fit that left the `initialViewport` in place, and with `maxZoom={Infinity}` drew a frame with an infinite zoom (a `NaN` minimap and background pattern). Unmounting a `<SolidFlow>` under a `SolidFlowProvider` also clears the provider state's DOM node and destroys the pan/zoom controller, so a provider that outlives its flow no longer keeps the detached canvas DOM alive.
- 24b5d92: `selectionOnDrag` stays off while the left mouse button pans: with `panOnDrag` set to a button list that includes `0` (for example `[0, 2]`), a left drag on the pane now pans instead of panning and drawing a selection box at once, as in Svelte Flow 2. Only `panOnDrag={true}` turned it off before.
- 3a88e69: `setViewport`, `setCenter` and `fitBounds` resolve `false` when a user interaction or another viewport change interrupts their animation, and `true` when it finishes (they always resolved `true`); `fitView`, `zoomIn`, `zoomOut` and `setZoom` do the same through `@xyflow/system` 1.0, where an interrupted animated `fitView()` used to leave its promise pending. Breaking: `fitBounds` pads by `"5%"` by default (was `0.1`), and a numeric `padding` in `fitViewOptions` / `fitBounds` options is in pixels; pass a percentage string for a relative padding (`0.1` was about `"4.5%"`, `2` about `"33%"`).
- 3a88e69: Built on `@xyflow/system` 1.0 (1.0.1), the gesture engine of React Flow 13 and Svelte Flow 2 (0.2.x was on 0.0.80). Its breaking changes have their own entries; it brings these fixes: rapid pinch-zooms no longer corrupt the viewport (xyflow#5949); `fitView` handles hidden nodes that were never measured (xyflow#5841), and keeps the viewport when no node can be fitted (all hidden, or none of the requested `nodes`) instead of zooming to `maxZoom` (xyflow#6158); panning with a multi-selection rectangle works (xyflow#5878); `NodeResizer` always fires `onResizeEnd` after `onResizeStart`, and its resize values are correct when `shouldResize` returns false; middle-mouse panning on nodes, edges and selections follows `panOnDrag`; resizing a node with a fixed `extent` and a non-default `origin` stays inside the extent; step and smooth-step edges keep their `borderRadius` at bends next to a straight run; the pan/zoom controller disconnects its pane `ResizeObserver` when the flow unmounts.
- 486f358: Fixes:

  - The `nodesConnectable` prop was inert (it was wired to `nodesDraggable`).
  - The flow `id` (default `"1"`) no longer leaks onto the root element as a DOM id, which produced duplicate ids across flows, and the delete callbacks no longer leak onto it as bogus DOM listeners.
  - A user `style` on a node can no longer override the flow-computed width/height (defeating measured size), culling visibility, transform, and z-index. User style controls cosmetics; the flow owns size, stacking, positioning, visibility, and pointer-events.
  - Programmatic `deleteElements()` fires `onDelete` (only the Backspace path did). All delete paths notify identically.
  - `screenToFlowPosition` always snapped to a `[1, 1]` grid because its snap guard could never be false; fractional positions now survive when snapping is off.
  - Edge selectability is resolved the same way everywhere: box selection ignored `elementsSelectable`, selecting edges a click could not. Every path now checks the edge's `selectable`, then `defaultEdgeOptions.selectable`, then `elementsSelectable`.
  - `getIntersectingNodes` returns `[]` for an unknown node id instead of crashing.
  - The measurement pass receives the flow-level `nodeExtent`, aligning `expandParent` rect math with the clamping rule positions follow.

- 881bb19: Breaking: `clickConnect` now defaults to `true`, matching React Flow (`connectOnClick`) and Svelte Flow (`clickConnect`). Clicking a handle and then a compatible handle connects them without a drag. It had no default in 0.2.x, so click-to-connect was off unless the prop was passed. In a flow that did not pass `clickConnect`, a click on a handle now arms a connection (the root gets the `connecting` class and `onClickConnectStart` fires). Pass `clickConnect={false}` to keep the old behavior. `clickConnect` also takes effect when it changes after mount; handles already rendered used to keep the setting they were created with.
- 6fbb387: Breaking: completed connections are no longer written into a controlled edges store. In 0.2.x the flow inserted the connected edge into your store before `onConnect` fired. Your store now owns membership: the connection reaches you only through `onConnect`, and adopting it (pushing it into your store, as the README's Quick Start does) is what makes it exist; an unadopted connection is dropped and does not render. Uncontrolled flows (`defaultEdges`) keep the 0.2.x behavior: the flow owns membership and inserts the edge itself.
- 3c79b0d: `<ControlButton bgColor>` sets the button's background; only `bgColorHover` used to take effect. (React Flow and Svelte Flow ship the same gap.)
- 6a713da: Stylesheet fixes bringing the CSS to parity with React Flow and Svelte Flow:

  - Centered panels are centered: `top-center` / `bottom-center` sat 15px right of center, and `center-left` / `center-right` were centered horizontally instead of vertically.
  - NodeResizer handles are 5px (were 4px) and stay centered on the node's corners when `autoScale` enlarges them on a zoomed-out viewport.
  - Horizontal `<Controls>` separate their buttons with a right border instead of the vertical layout's bottom borders.
  - The control-button styles apply to `ControlButton`s only (`.solid-flow__controls-button`), not to every `<button>` inside `<Controls>`.
  - In the default theme a selected built-in node keeps its border and shows selection as its box shadow (it switched to a `#555` border with no dark value). The selected border and `--xy-node-border-selected` now apply with `base.css` only; restyle selection in the default theme through `--xy-node-boxshadow-selected`.
  - The default theme hides the browser focus outline on every selectable node, custom types included, and on the multi-node selection box.
  - The flow container is `direction: ltr`, so right-to-left pages do not mirror the Controls or panels.
  - The pane is `touch-action: none`, so touch drags pan or box-select instead of scrolling the page.
  - `<Background bgColor>` takes precedence over an app-wide `--xy-background-color`.
  - The flow's layer containers are `user-select: none`, so drags across the pane and label layers no longer select page text.
  - `<EdgeLabel transparent>` drops the label background (the prop had no effect).
  - Breaking (visual): nodes with children no longer get a lavender fill (`.solid-flow__node.parent`, a rule neither React Flow nor Svelte Flow has). It overrode the group background, `--xy-node-group-background-color` included, and the background of any built-in node with children. The `.parent` class stays; style it yourself to keep the fill.
  - The pane's grab cursor sits on a pseudo-element covering the pane, as in React Flow 13 and Svelte Flow 2, so content inside the flow (edge labels, custom elements in the label layer) no longer inherits it.
  - `user-select: none` also declares `-webkit-user-select`, which Safari reads instead, so node text and the flow's layers are not selected during drags there.

- e640d39: Fewer runtime dependencies: `@solid-primitives/map`, `@solid-primitives/media`, `@solid-primitives/resize-observer` and `clsx` are gone (the color scheme is CSS-only now), which also drops `@solid-primitives/rootless` and `@solid-primitives/static-store` from installs. The remaining dependencies, `@solid-primitives/event-listener` 3.0.0 and `@xyflow/system` 1.0.1, are pinned exactly in both the npm and the JSR package; 0.2.x declared caret ranges, so installs could resolve versions the library was not tested with.
- 2c56a55: Harden input state against focus loss (fixes two long-standing upstream xyflow bugs on our side):

  - Stuck modifier keys self-heal (xyflow/xyflow#5679): OS overlays like the macOS screenshot HUD swallow the keyup without blurring the window, leaving selection/multi-selection/zoom-activation state stuck "held". Every subsequent keyboard, pointer, or wheel event now reconciles stored key state against the event's actual modifier flags before anything reads it.
  - Window blur ends in-flight pointer gestures (xyflow/xyflow#5852): Alt+Tab while holding the mouse button meant the window-level release never arrived, so the node (or pan, or connection line) kept chasing the cursor after refocus. Losing window focus now ends any node drag, pan or connection in progress at its last position.

- 3c0a946: Breaking (custom CSS): handles no longer get the `connectionindicator` class. The possible-target handle styling during a connection is derived from root-level classes in CSS; target `.solid-flow.connecting .solid-flow__handle.connectable.connectableend` (see the handle styles) instead.
- c9b4048: Documentation: the npm and JSR packages ship an `llms.txt` agent cheatsheet, a compact, agent-oriented map of the API: its core conventions (store-based state, optional `onNodesChange` / `onEdgesChange` filters, pointer-named events, CSS color scheme), the typed store factories including the optimistic ones, the events, and the draft-then-commit and per-mutation patterns for saving to a server. Every exported symbol carries JSDoc, including documented re-declarations of the `@xyflow/system` types whose upstream declarations are undocumented.
- 8dfe53d: Arrowhead markers without an explicit color (`color: null`, or `defaultMarkerColor={null}`) take the edge stroke. They wrote `var(--xy-edge-stroke)` into an SVG attribute, which only resolved when the app itself set that variable; otherwise a closed arrowhead rendered as a black triangle and an open `arrow` marker was invisible. A stylesheet rule now colors them from `--xy-edge-stroke`, falling back to the theme's edge color, as in React Flow and Svelte Flow. Explicit marker colors are applied as inline style and still win.
- 2bb8adb: Every node row the flow adopts (from `defaultNodes`, `createNodeStore` / `createOptimisticNodeStore` and `addNodes`) carries `measured`, `selected: false` and `dragging: false` from the start. `measured` is an empty object until the DOM has measured the node (`node.measured.width` is `undefined` before the first measurement), and the measuring pass writes `width` and `height` into that object instead of replacing it. A value you supply is kept, nothing is required on input, and a raw store you built yourself gets each key the first time the flow writes it. Internal nodes always carry an explicit `selected` boolean.
- 628dc25: `Node.domAttributes` is typed: a mistranslated omit clause (`keyof JSX.HTMLAttributes`, i.e. everything) had collapsed the escape hatch to `{}`, disabling autocomplete and checking entirely. It now accepts plain attributes while excluding event handlers, refs, and content injection, matching Svelte Flow's intent.
- 3ff2a30: Upstream parity: `screenToFlowPosition` accepts a `snapGrid` override in its options next to `snapToGrid`. Hiding a node now hides its edges, as in React Flow and Svelte Flow. Two new flow props: `deselectOnSelection` (default `true`; set to `false` to keep the existing selection and add the boxed elements to it) and `isNodeSelectable`, a predicate that excludes nodes from box and lasso selection after they are found inside the rect, without affecting click selection. `pathOptions` on an edge now reach the built-in edge types (`curvature` for the default edge, `offset` for the step edge, `borderRadius`, `offset` and `stepPosition` for the smooth-step edge), as in React Flow; the edge type declares the key, and the smooth-step component forwards the `stepPosition` option `@xyflow/system` supports.
- e355096: Large graphs stay interactive during gestures and bulk deletes (measured at 10k nodes):

  - Connection drags: the closest-handle search reads a spatial grid of node geometry snapshotted at gesture start (geometry is frozen mid-gesture) instead of scanning every node on each pointer move, and handles follow equality-cut connection state instead of the per-move connection object, so snapping onto a handle touches two handles instead of all of them. A connection drag costs about 5 ms median per pointer move. The possible-target handle styling is derived from root-level classes in CSS, so a connection gesture no longer starts with a hitch.
  - Box selection narrows its per-move sweep through the same grid and tracks membership in a `Set` instead of a per-node `ids.includes`; `getIntersectingNodes` shares one grid build across calls in the same task (it remains a snapshot API).
  - `deleteElements` and the Delete key no longer scan the deleted list once per remaining node and edge, nor look up one by one the edges the deleted nodes already take with them: deleting 1,000 or 5,000 of 10k nodes takes about 0.2 s, and deleting every node and edge at once (select all, then Delete) under a second.

- d664898: Server rendering: the MiniMap renders its node shapes in server markup instead of an empty panel (the SVG no longer waits for the pan-zoom instance, which only exists after mount). A declared handle without `width` / `height` is laid out as 1x1, as in React Flow and Svelte Flow, so an edge between nodes that declare their own `handles` lays out without measured handle sizes. The README's server-side rendering section states the full contract: edges need both endpoint nodes to declare `handles`, `NodeToolbar` does not server-render, culling is off on the server, and async seeds suspend to the nearest `<Loading>` boundary.
- 5f1bb81: The public types for `Position`, `ConnectionLineType`, `ConnectionMode`, `MarkerType`, `PanOnScrollMode`, `ResizeControlVariant`, and `SelectionMode` are now string unions instead of the nominal upstream enums — `const p: Position = "right"` and literal-typed helpers now typecheck (every prop already accepted literals). The exported member objects are unchanged (`Position.Top` still compiles everywhere and remains required for system-typed node fields like `sourcePosition`).
- b5faa64: `ViewportPortal` renders into the viewport, so its content pans and zooms with the graph. It looked for a container the flow never rendered and fell back to `document.body`. It now follows Svelte Flow's contract: content goes in front of the nodes by default, or behind the edges with `target="back"`, and other attributes (`class`, `style`, …) go on its wrapper `div`. The `ViewportPortalProps` type is exported.
- 36ddea3: Runtime errors route through `onFlowError` (one error channel; without a handler, a console warning in development) instead of some going straight to `console.warn`. A node or edge with an unknown `type` renders the `default` component instead of nothing, as upstream does: an unknown node type reports error 003 through `onFlowError`, and an unknown edge type renders silently, as in Svelte Flow.

## 1.0.0-next.22

### Minor Changes

- ed4ddb5: The `ColorMode` type is now `"light" | "dark"`, the type of `forceColorMode`, matching `@xyflow/system` 1.x. It no longer includes `"system"`: leave `forceColorMode` unset to follow the OS. `ColorModeClass` is removed; use `ColorMode`.
- fe86d29: Stylesheets are published under React Flow's and Svelte Flow's paths: `@dschz/solid-flow/style.css` (the full default theme) and the new `@dschz/solid-flow/base.css` (the structural rules with a minimal skin, for apps that bring their own), plus their `./dist/style.css` and `./dist/base.css` forms. `@dschz/solid-flow/styles` still works and resolves to `style.css`. `package.json` is exported for tools.
- 0a9fd97: The library stylesheets now sit in the `xyflow` cascade layer, as in React Flow 13 and Svelte Flow 2. Any rule of yours outside a layer overrides them regardless of specificity, so restyling no longer needs `!important` or selectors that out-specify the library's. If your own CSS is itself layered, order the layers explicitly, for example `@layer xyflow, app;`.
- a98599f: Color scheme is now CSS-only, as in React Flow 13 and Svelte Flow 2. The flow follows the OS preference by default through `color-scheme` and `light-dark()`, so server-rendered markup and the first paint already match it with no client-side switch.

  Breaking changes:

  - `colorMode` and `colorModeSSR` are replaced by `forceColorMode?: "light" | "dark"`. Leave it unset to follow the OS (the old `colorMode="system"`); set it to force a scheme (the old `colorMode="light"` / `"dark"`). `colorModeSSR` has no replacement: the server no longer has to guess.
  - A `data-theme="light" | "dark"` attribute on an ancestor (for example `<html>`) forces the scheme page-wide; `forceColorMode` wins over it.
  - `useColorMode` and `flow.colorMode` are removed. The flow no longer resolves the scheme in JavaScript; code that needs it can read `matchMedia("(prefers-color-scheme: dark)")` directly.

- 1fb88b1: `ResizeControl` is renamed `NodeResizeControl`, the name React Flow and Svelte Flow export (and keep in their next majors). Update imports: `import { NodeResizeControl } from "@dschz/solid-flow"`. Props are unchanged.
- ad9d781: The package no longer exports its internal components. The public components now match React Flow's and Svelte Flow's: `SolidFlow`, `SolidFlowProvider`, `Handle`, the built-in edges (`BaseEdge`, `BezierEdge`, `SmoothStepEdge`, `StepEdge`, `StraightEdge`), `EdgeLabel`, `EdgeLabelRenderer`, `EdgeReconnectAnchor`, `Panel`, `ViewportPortal` and the plugins. Removed: `NodeWrapper`, `EdgeWrapper`, `NodeRenderer`, `EdgeRenderer`, `Pane`, `Zoom`, `Viewport` (the component; the `Viewport` type is unchanged), `NodeSelection`, `Selection`, `ConnectionLine`, `Marker`, `MarkerDefinition`, the built-in node components (`DefaultNode`, `InputNode`, `OutputNode`, `GroupNode`) and the `*EdgeInternal` edges. These were renderer internals with no supported use, and exporting them would have made every change to them a breaking change after 1.0.
- b352ade: New `useOnSelectionChange(onChange)` hook (React Flow / Svelte Flow parity): registers a selection listener from any component inside the flow. `onChange` receives `{ nodes, edges }` once on mount and then whenever the selected node or edge ids change, and the listener is removed when the component unmounts. It fires on the same rules as the `onSelectionChange` prop, which now shares its implementation.

### Patch Changes

- 766fe25: The dark-mode background patterns use React Flow's and Svelte Flow's colors: dots `#555`, lines and cross `#333` (they were all `#777`, noticeably brighter).
- 3c79b0d: `<ControlButton bgColor>` sets the button's background; only `bgColorHover` used to take effect. (React Flow and Svelte Flow ship the same gap.)
- b1b4127: The theme colors are now CSS `light-dark()` values chosen by the flow container's `color-scheme`, instead of a separate `.solid-flow.dark` override block per stylesheet. Colors are unchanged. The container now declares `color-scheme`, so browser-drawn controls inside the flow (inputs, scrollbars in custom nodes) follow the flow's theme. Overriding a theme variable (`--xy-node-background-color` and friends) works as before.
- 6a713da: Stylesheet fixes bringing the CSS to parity with React Flow and Svelte Flow:

  - Centered panels are centered: `top-center` / `bottom-center` sat 15px right of center, and `center-left` / `center-right` were centered horizontally instead of vertically.
  - NodeResizer handles are 5px (were 4px) and stay centered on the node's corners when `autoScale` enlarges them on a zoomed-out viewport.
  - Horizontal `<Controls>` separate their buttons with a right border instead of the vertical layout's bottom borders.
  - The control-button styles apply to `ControlButton`s only (`.solid-flow__controls-button`), not to every `<button>` inside `<Controls>`.
  - In the default theme a selected built-in node keeps its border and shows selection as its box shadow (it switched to a `#555` border with no dark value). The selected border and `--xy-node-border-selected` now apply with `base.css` only; restyle selection in the default theme through `--xy-node-boxshadow-selected`.
  - The default theme hides the browser focus outline on every selectable node, custom types included, and on the multi-node selection box.
  - The flow container is `direction: ltr`, so right-to-left pages do not mirror the Controls or panels.
  - The pane is `touch-action: none`, so touch drags pan or box-select instead of scrolling the page.
  - `<Background bgColor>` takes precedence over an app-wide `--xy-background-color`.
  - The flow's layer containers are `user-select: none`, so drags across the pane and label layers no longer select page text.
  - `<EdgeLabel transparent>` drops the label background (the prop had no effect).

- 3705f54: The stylesheet import is no longer dropped by webpack. The package declared `"sideEffects": false`, which lets webpack (and Rspack) prune a side-effect-only `import "@dschz/solid-flow/styles"` from production builds, leaving the flow unstyled. It now declares `"sideEffects": ["*.css"]`, as React Flow and Svelte Flow do.
- e640d39: `@solid-primitives/media` is no longer a dependency (the color scheme is CSS-only now), which also drops `@solid-primitives/rootless` and `@solid-primitives/static-store` from installs.
- b846ac8: Edge labels follow the dark color scheme: they used to keep a white background in dark mode. They now use `#141414` with `#f8f8f8` text, as in React Flow and Svelte Flow.
- 8dfe53d: Arrowhead markers without an explicit color (`color: null`, or `defaultMarkerColor={null}`) take the edge stroke again. They wrote `var(--xy-edge-stroke)` into an SVG attribute, which only resolved when the app itself set that variable; otherwise a closed arrowhead rendered as a black triangle and an open `arrow` marker was invisible. A stylesheet rule now colors them from `--xy-edge-stroke`, falling back to the theme's edge color, as in React Flow and Svelte Flow. Explicit marker colors are applied as inline style and still win.
- c4eb810: Setting a key prop to `null` (`deleteKey`, `selectionKey`, `multiSelectionKey`, `panActivationKey`, `zoomActivationKey`) now disables that key, as documented. `null` used to fall back to the default key, so for example `deleteKey={null}` still deleted the selection on Backspace. Leaving a prop out (or passing `undefined`) still uses the default.
- 752adc0: `updateNodeData`, and `updateNode` / `updateEdge` updaters that spread the row (`(node) => ({ ...node, data })`), no longer deselect a selected node or edge on an optimistic store whose rows carry `selected: false` (the shape `toObject()` persists). The spread passed the row's reverted `selected: false` back, and it was treated as a deselect. An object patch with `selected`, or an updater that changes it, still selects and deselects.
- dbe4316: Resizing a parent node from its top or left edge no longer clears the `width` and `height` of its child nodes. The resizer repositions the children to keep them in place, and that position-only change used to write `undefined` over their size, so explicitly sized children collapsed to their content size.
- 67ebae9: Resizing a node from its top or left edge now moves it when the new position has a 0 coordinate. A node on the `y: 0` line (or landing on `x: 0`) used to keep its old position while its size changed, so it grew in the wrong direction.
- 7aa26fb: A flow whose initial edges include one with `selected: true` no longer crashes on creation (`Cannot access 'edgeLookup' before initialization`). The selection starts with the nodes and edges the rows declare as selected.
- c557b33: A flow prop passed as an explicit `undefined` now keeps the flow's default. A wrapper that forwards its own optional props (`minZoom={props.minZoom}`) used to override the defaults whenever its caller left one out: `minZoom` became `undefined` instead of 0.5, `colorMode` resolved to nothing and dropped the theme class, and so on. This applies to `<SolidFlow>`, `<SolidFlowProvider>` and the headless flow state.
- b5faa64: `ViewportPortal` renders into the viewport again, so its content pans and zooms with the graph. It looked for a container the flow never rendered and fell back to `document.body`. It now follows Svelte Flow's contract: content goes in front of the nodes by default, or behind the edges with `target="back"`, and other attributes (`class`, `style`, …) go on its wrapper `div`. The `ViewportPortalProps` type is exported.

## 1.0.0-next.21

### Patch Changes

- 881bb19: `clickConnect` now defaults to `true`, matching React Flow (`connectOnClick`) and Svelte Flow (`clickConnect`). Clicking a handle and then a compatible handle connects them without a drag. It had no default here, so click-to-connect was off unless the prop was passed. Behavior change: in a flow that did not pass `clickConnect`, a click on a handle now arms a connection (the root gets the `connecting` class and `onClickConnectStart` fires). Pass `clickConnect={false}` to keep the old behavior.
- 22e6b1d: Passing `nodes` or `edges` from a signal no longer triggers a `STRICT_READ_UNTRACKED` dev warning at mount. The flow reads the initial controlled arrays once at setup, on purpose (later changes arrive through its reset effects); those reads are now marked untracked.
- 970af35: `@solid-primitives/event-listener` moves to 3.0.0-next.5, its latest prerelease (no code change from 3.0.0-next.3), and the JSR package now pins both `@solid-primitives` dependencies exactly, as the npm package does. JSR installs previously resolved them through caret ranges and could pick up prereleases the library was not tested with.
- d5f844a: Ending a node drag no longer replaces the node's drag-state entry with a fresh copy; it updates the two fields that changed in place, like every drag frame already did, so only what reads those fields re-runs.
- 1573eae: Slightly cheaper drags. The library no longer registers a delegated `pointermove`, so a pointer move during a drag skips the runtime's event-delegation walk: the pane listens directly, and nodes and edges attach a listener only when `onNodePointerMove` / `onEdgePointerMove` is passed. The node drag controller also reads only the settings each drag step needs instead of rebuilding a 15-field object about five times per move. At 10,000 nodes a 60-move node drag went from about 31 to 29 ms of script, and a node drag with the minimap from about 48 to 45; nothing else moved.
- 076a5ea: `clickConnect` now takes effect when it changes after mount. Handles decided at creation whether to listen for click-to-connect, so turning the prop on or off later did nothing for handles already rendered. The dev engine had been reporting this as a `STRICT_READ_UNTRACKED` warning from `<Handle>`, one per handle, on every mount.
- 5bed95a: Hydration works. A server-rendered flow failed to hydrate: client-only setup (window key listeners, the color-scheme media query, the pane's listeners, each node's and edge's element wiring) consumed hydration ids the server never produced, so every element after it missed its server markup and the client rendered a detached copy instead. That setup now runs outside the hydration id sequence while hydrating. A new hydration test lane server-renders flows and hydrates them in jsdom, asserting that every node and edge element is claimed, updates land in it, and the flow is interactive.
- b1a7295: The MiniMap no longer recomputes its scale and viewBox on every pan or zoom inside the graph's bounds. Its bounding rect (the graph bounds joined with the visible viewport) came out as a fresh but equal object each time, so everything reading it re-ran; it now compares by value.
- 4ee1df7: Smoother pans on large graphs. Which nodes and edges are inside the culling viewport is now a per-row boolean signal instead of a keyed store record. The record cost the engine O(keys) to commit whenever its keys changed, a ~4 ms hitch at 10,000 nodes each time a pan crossed a culling step, and about 1 ms per frame while dragging a node at the pane edge with auto-pan running. A 60-move pane drag at 10,000 nodes went from about 22 to 15 ms of script (25 to 16 with culling on); nothing else moved outside run-to-run noise.
- bfd5b8d: `<Panel>` (and so `Controls`, `MiniMap` and the attribution) rendered its children twice on every mount and kept the second copy: the prop-defaults helper read each prop twice, and a JSX `children` getter renders on every read. It now reads once.
- 3408746: The `solid-js` and `@solidjs/web` peer ranges now start at `2.0.0-rc.10` (were `^2.0.0-rc.0`). The library is built and tested only against rc.10, earlier release candidates lack engine fixes filed from this library (solidjs/solid#3350, #3351, #3352, #3664, #3665), and Solid's release candidates rename internal exports between versions, so the old range admitted installs that could break at import time.
- 816a69c: A server render no longer writes a signal. Each node's layout bumped a geometry change counter, which on the server is a `SERVER_WRITE` (a dev warning in Solid 2.0 today, slated to become an error). Nothing on the server reads that counter, so it is skipped there; the geometry itself is still recorded for server-side layout such as the minimap.
- fda78ad: A programmatic viewport change (`setViewport`, `fitView`, the Controls) no longer prints a `STRICT_READ_UNTRACKED` dev warning. The pan-zoom callback checks whether a pan is already in progress; that one-time read is now marked untracked.

## 1.0.0-next.20

### Patch Changes

- 212f0f3: Whole-graph writes cost less at 10,000 nodes. Replacing the graph with fresh objects of the same ids went from 706 to about 570 ms, selecting every node from 524 to 438 ms, and deselecting every node from 433 to about 345 ms. Every per-row map the flow keeps (selection presence, unmeasured presence, connections, markers) is keyed by id, so a same-id replacement re-derives each row instead of disposing and recreating it. The row's user snapshot no longer reads `selected` or `dragging`, which the row joins itself, so a selection write takes the row's leaf path instead of a full rebuild. The flow settings each row reads (origin, extent, z-index mode, elevation, connection mode, default edge options) come through one value-equal memo per projection, so a config change that leaves them equal wakes no row. The selection box bounds read the row derive's plain geometry map instead of every selected row through the store proxies. Drag frames write the moved position in place in both the row and the drag overlay. Deleting half the graph costs about 30 ms more (211 to about 240 ms) from the keyed maps.
- 5727927: BaseEdge installs an attribute spread only when extra attributes are passed (the built-in edge types pass none), takes its default without a per-edge getter object, and the edge wrapper attaches pointerenter, pointerleave and dblclick listeners only when the flow passes the matching callback, like nodes (10k mount 2.7 s -> 2.6 s, heap 713 -> 685 MB, 50,022 -> 20,025 listeners). Which BaseEdge props are extra attributes is read once from the keys present when the edge mounts.
- f5b3fd4: Handle takes its defaults without a per-handle getter object and installs an attribute spread only when extra attributes are passed, so its own attributes compile to a static template instead of one spread re-collecting every attribute on any change (10k mount 2.6 s -> 2.3 s, heap 685 -> 651 MB). Which Handle props are extra attributes is read once from the keys present when the handle mounts; the attributes the handle sets itself keep winning over a colliding extra prop.
- e1237ac: Node wrappers attach `pointerenter`/`pointerleave` listeners only when `onNodePointerEnter`/`onNodePointerLeave` are passed, and focus autopan listens through delegated `focusin` (5 listeners per node at 10k, from 8). A one-off `getIntersectingNodes` query walks the geometry map directly (0.35 ms at 10k, from 1.4); repeated queries in the same task still share the spatial grid.
- 2bb8adb: Every node row the flow adopts carries `measured` from the start (an empty object until the DOM has measured it; `node.measured.width` is `undefined` before the first measurement): rows from `defaultNodes`, `createNodeStore` / `createOptimisticNodeStore` and `addNodes` are seeded while still plain, and the measuring pass writes `width` and `height` as leaves into that object instead of replacing it, so a re-measure no longer rebuilds the row (an identical pass 224 -> 22 ms at 10k; mount 2.3 -> 2.2 s). A row from a raw store you built yourself gets the key on its first measurement, as before.
- e04c7a5: MiniMap renders its node component through `dynamic()` instead of the `<Dynamic>` component that solid-js rc.9 deprecates: one factory per MiniMap instance rather than a merge, an omit and a fresh factory per node. A runtime swap of `nodeComponent` still re-renders every node with the new component.
- 183a011: Faster mount at scale (10k nodes: 3.6 s -> 3.1 s, heap 870 -> 832 MB). Row elements now mount in the settle flush instead of inside the initial render (the store is still seeded synchronously, so children read the graph during their own setup); the culling viewport and pan-zoom exist before the first row does. Per-row diet: one `Show` per row (the renderers decide `hidden`), the `domAttributes` spread is installed only for rows that have them, the unknown-type report rides the measure effect, and a `Handle` creates its connection effect only when `onConnect`/`onDisconnect` is passed. Server rendering and hydration keep rendering rows immediately.
- 7cb9ae2: A node's transform is written by its own render effect instead of through the style object, so a moved node writes one property per frame instead of rebuilding and diffing its whole style. Moving every node at 10,000 nodes went from about 355 to 335 ms (505 ms when the nodes are replaced with fresh objects, from about 550), and a 30-node selection drag from about 120 to 105 ms of script. Server-rendered markup still carries the transform. A user `transform` in a node's style never applied and still does not.
- b375f23: The node wrapper attaches its dblclick listener only when onNodeDoubleClick is passed (10,000 fewer listeners at 10k nodes), builds the element style as one literal, and runs its measure request and resize observation from one effect (heap 651 -> 643 MB at 10k; selection drag script time 168 -> 136 ms).
- 3ff2a30: Upstream parity, first sweep (tracking issue #23). `@xyflow/system` 0.0.83: NodeResizer always fires `onResizeEnd` after `onResizeStart`, and resize values are correct when `shouldResize` returns false. `screenToFlowPosition` accepts a `snapGrid` override in its options next to `snapToGrid`. Hiding a node now hides its edges, as in React Flow and Svelte Flow. Two new flow props: `deselectOnSelection` (default `true`; set to `false` to keep the existing selection and add the boxed elements to it) and `isNodeSelectable`, a predicate that excludes nodes from box and lasso selection after they are found inside the rect, without affecting click selection. `pathOptions` on an edge now reach the built-in edge types (`curvature` for the default edge, `offset` for the step edge, `borderRadius`, `offset` and `stepPosition` for the smooth-step edge), as in React Flow; the edge type declares the key, and the smooth-step component forwards the `stepPosition` option `@xyflow/system` supports.
- 346d616: Node row projections write only the leaves that changed on a measurement, selection or drag update instead of handing the engine a fresh row to reconcile (a user-row change still reconciles), and the measurement ingest writes its root leaf-wise with handle bounds as frozen records compared by identity, so an identical re-measure notifies nothing (10k mount 2.9 s -> 2.7 s, heap 819 -> 713 MB; an identical re-measure pass costs 90% less).
- 8baabb6: Every node row the flow adopts now carries `selected: false` and `dragging: false` from the start, the way it already carries `measured`: rows from `defaultNodes`, `createNodeStore`, `createOptimisticNodeStore` and `addNodes` read back with both keys present, so a fresh row is explicitly unselected rather than missing the key. A value you supply is kept, and a raw store you built yourself is left alone until the flow first writes the key. Nothing is required on input. This is a shape decision, not a performance change.
- 8f0a12f: solid-js 2.0.0-rc.10 (with `@solidjs/web`, `@solidjs/signals`, `@solidjs/compiler` and `@solidjs/diagnostics` in lockstep; `@solidjs/vite-plugin` 3.0.0-next.46). Both engine regressions filed from this library against rc.9 are fixed: enumerating a store object no longer allocates a presence node per key (solidjs/solid#3664), and an optimistic store's second setter inside an open action no longer sees a hole where the first pushed a row (solidjs/solid#3665), so flow commands work inside an action again. On the 10k stress graph the JS heap after mount drops from 656 to 632 MB and the heap retained after deleting or unmounting the graph drops by about 4 MB; whole-graph replacement is 4 to 9 percent faster; every interaction is unchanged.
- b2eb258: solid-js 2.0.0-rc.9 (with `@solidjs/web`, `@solidjs/signals`, `@solidjs/compiler` and `@solidjs/diagnostics` in lockstep; `@solidjs/vite-plugin` 3.0.0-next.44). Mount and drag are flat on the 10k stress graph. Two engine regressions were isolated with headless repros and filed upstream (solidjs/solid#3664, #3665): enumerating a store object (the row projection's node spread) now allocates a presence node per key, which costs about 57 MB more JS heap after a 10k mount and 69 MB more retained after unmount than rc.8; and inside an open action an optimistic store's second setter can see a hole where the first setter pushed a row, so the row index scan now treats a hole as a miss instead of crashing. The playground's attribution probe moves to rc.9's named `costs()` export.
- 5c5a362: Node row projections read the user row through a per-node snapshot memo, so a measurement, selection or drag-overlay change re-derives the geometry without re-enumerating the user node (10k mount 3.1 s -> 2.9 s, heap 832 -> 819 MB; a full re-measure pass costs 40% less).

## 1.0.0-next.19

### Patch Changes

- 538bff0: solid-js 2.0.0-rc.8 (with `@solidjs/web`, `@solidjs/signals`, `@solidjs/compiler` and `@solidjs/diagnostics` in lockstep). rc.8 carries the three engine fixes filed from this library (solidjs/solid#3350, #3351, #3352), and on the 10k stress graph an edge reconnect drops from ~22 ms to ~11 ms while memory retained after deleting every element drops from 51 MB to 35 MB and after unmounting the flow from 333 MB to 284 MB, with no library change. The connections index now deletes emptied handle keys directly instead of pruning them lazily (the root-write clone that motivated lazy pruning is gone). The playground's attribution probe moves to rc.8's `solid-js/attribution` entry.

## 1.0.0-next.18

### Patch Changes

- d664898: Server rendering: edges are now visible in server markup (they rendered with `visibility:hidden` because viewport culling engaged with no mounted container; culling now requires a DOM node), and the MiniMap renders its node shapes on the server instead of an empty panel (the SVG no longer waits for the pan-zoom instance, which only exists after mount). The README's server-side rendering section now states the full contract: edges need declared `handles`, NodeToolbar does not server-render, culling is off on the server, and async seeds suspend to the nearest `<Loading>` boundary.

## 1.0.0-next.17

### Patch Changes

- e731bdc: Idle priming of the selection views no longer throws while an async-seeded nodes or edges store is still pending. The prime runs on a plain timer with no reactive owner, so on a slow first load (data arriving after the browser's first idle callback) the read escaped as an uncaught NotReadyError. It now probes through `isPending`, which primes when the graph is ready and stays quiet otherwise.

## 1.0.0-next.16

### Patch Changes

- 1b94270: Smooth pane drags on large graphs. Two causes of periodic frame drops during a pan at 10k nodes are gone: (1) every node and edge wrapper subscribed to the quantized culling viewport, so each quarter-viewport step re-ran ~20k culling memos through the store proxies (50–66 ms frames); on-screen membership is now computed once per step from the flow's plain geometry maps into keyed records, and rows subscribe per key, so a step touches only the rows that entered or left. (2) The pane changed its `cursor` at drag start and end; `cursor` is inherited, so the browser re-styled every descendant (~70 ms). The pan cursor is now a leaf cover element shown while a pan is held, and node drags show the node's own cursor. Frame gaps during a 2.5 s pane drag at 10k: five at 50–66 ms → none above 25 ms.

## 1.0.0-next.15

### Patch Changes

- 9a6bff3: Uncontrolled flows no longer retain their initial seed after the rows are deleted: the one-shot `defaultNodes` / `defaultEdges` adoption effects returned the copied seed array, and an effect keeps its last computed value for its lifetime, so every seeded row stayed reachable after a delete. The seed is now handed over in a box the effect empties.
- ca7ae2e: Faster edge reconnects: the connections index no longer rebuilds a fresh record (and has the engine reconcile and clone all of it) on every edge change. Its derive now applies only the changed edges' entries to the draft and never deletes root keys on a reconnect — a handle whose last connection is removed keeps an empty sub-record until the next never-seen handle key is added, which prunes it. `updateEdge(targetHandle)` at 10k nodes + 10k edges: 34 → 21 ms mean.
- 05f0f10: Faster drag start: XYDrag's gesture start scanned every node through the reactive lookup to find the selected ones and the dragged node. The drag controller now receives a gesture-scoped view that iterates only those candidates (selected ids plus the dragged id) while still resolving any node by id. First drag frame at 10k nodes: 19 ms → 2 ms; selection-box drag worst frame 16 ms → 1 ms.
- 6da4f9a: Remaining fan-in derivations become keyed/per-row (guided by SolidJS rc.7's `HUGE_FAN_IN` diagnostics): `nodesInitialized` reads a keyed unmeasured-node record instead of four leaves of every node, the measurements garbage collector reads the shared id list, the connections index and the edge-marker definitions derive per edge and merge by key. A measurement write, a reconnect or a marker change now re-derives one row instead of the whole graph. Core reactive nodes are named so dev diagnostics and `DEV.attribution.costs()` identify them; the stress example enables attribution with `?attr=1`.
- 05f0f10: Gesture starts no longer walk every node. The internal-node derive now reports each row's absolute rect to a plain geometry map the moment it changes, and the three gesture-start scans read that map instead of the reactive rows: the connection gesture's spatial-grid arm, box selection's arm, and the minimap's dragged/static partition. At 10k nodes the minimap's first sample during a drag drops from ~40 ms to ~1 ms; the connection arm from ~25 ms to ~2 ms.
- 828461a: Three small gesture-path fixes: the measurement ingest's idle scheduling now carries a two-frame timeout so edges cannot lag a resizing node under continuous input; the pan/zoom controller no longer rebinds its handlers on every connection or box-selection move (it tracks equality-cut booleans instead of the per-move connection object and rect); and per-frame drag handler params are only built when an `onNodeDrag` handler is registered.
- b70649a: `getIntersectingNodes` / `isNodeIntersecting` build their per-task spatial grid from the flow's plain geometry map instead of reading every node through the reactive rows. First call in a task at 10k nodes: 32 ms → 1.2 ms, identical results.
- 74a9617: Memory: deleted rows are now released. The keyed row records (`internalNodes`, `layoutedEdges`, `edgeLookup`) stored row proxies, which the store engine re-wraps under the record's own projection family — every nested field a consumer read through a record then belonged to the long-lived record rather than the row, and deleting the row left those signals (and their last values) attached for the flow's lifetime (~26 KB per deleted node+edge pair; 260 MB retained after deleting a 10k graph). Records now hold frozen holders that hand out the row store's own proxy, so `record[id]` is identity-stable with the row and its leaves die with it: 37 MB retained after delete-all at 10k, and the mounted heap is ~13% smaller (one signal per leaf instead of two). Also, unmounting a `SolidFlow` canvas under a `SolidFlowProvider` now clears the state's `domNode` and destroys the pan/zoom controller, so a hoisted state no longer pins the detached canvas DOM (~490 MB → the state's own data at 10k).
- 0113729: MiniMap graph bounds are sampled incrementally. A full bounds pass reads ~7 proxy leaves per node (~29ms at 10k nodes in the browser) and previously ran every 500ms for as long as a minimap was mounted. The minimap now partitions the graph once per drag (dragged rows and their descendants move, everything else is a frozen box) and unions only the moving rows per animation frame; idle re-samples are driven by a cheap geometry-version poll, so a still graph is never rescanned. Node drags now also set the flow-level `dragging` flag (upstream parity) — previously only pane drags did, so the minimap's per-frame sampling never ran during node drags and lagged behind by up to 500ms.
- 837cf5b: Large-graph mount and programmatic updates. A CDP profile of a 10k-node mount attributed most of the time to one engine path: the compiler turns a JSX spread with a dynamic expression (`{...node().domAttributes}`) into a memo-backed `merge`, and every attribute binding on that element then reads through the memo, which marks the whole dirty heap while rows are still mounting. Node and edge wrappers now apply `domAttributes` with a direct spread from the ref, and the internal store reads config through plain getters instead of a memo-backed merge source. `updateNode` / `updateEdge` merge by writing fields into the draft row instead of replacing the array slot, so an `updateNodeData` no longer re-derives every id list and lookup (reconnect and marker writes at 10k edges drop accordingly). Uncontrolled seeds (`defaultNodes` / `defaultEdges`) now copy rows, so the flow's draft never writes onto the caller's objects — the draft-then-commit pattern's server truth stays untouched by drags and updates alike.
- 9bde6e5: Faster mount: each node and edge wrapper now resolves its row once (a memo) instead of ~50 times per render through the record, renders its user component through `dynamic()` directly instead of `<Dynamic>` (which re-copied every prop per row), and assigns element classes as one string instead of the array/object form that flattens and diffs a key map on every assignment. Mount at 10k nodes + 10k edges: 3.25 s → 2.6 s in a production build; selection drag 0.6 → 0.35 ms per move.
- 7ad0027: Large-graph mount is ~2x faster. Node and edge wrappers created effects over their element ref signal (dblclick wiring, measurement requests, the ResizeObserver, drag setup); because the ref is written while the row mounts, those effects sat dirty in the reactive engine's pending heap for the whole synchronous mount, and every later row's first memo read re-marked that heap — an O(N²) cost that was about half of a 10k-node production mount. The wrappers now wire their element from the ref callback under the component owner, so no effect depends on the ref signal. 10k nodes mount in ~4.3s instead of ~9.7s; gestures and writes are unchanged. The `dragging` class and node-component prop now come from the flow-owned `dragging` field rather than the drag helper's local signal.
- f28fa4e: Per-frame writers resolve their target rows by index instead of walking the whole draft. Drag position writes, selection flips (click, box selection, deselect), arrow-key moves and measurement write-back used to iterate every row of the nodes/edges draft to find their handful of targets — at 10k nodes that was ~20k proxy trap reads per drag frame and per box-selection move. A membership-cadence id → index map (`createRowIndex`) now resolves each target in O(1), and the selection writers derive their candidates from the keyed presence record (the delta between current and target selection).
- f28fa4e: Multi-selection wrapper bounds derive from the keyed selected-presence record (O(selected) reads and subscriptions) instead of a tracked scan of every node. The previous memo subscribed every node's `selected` leaf and rebuilt those subscriptions on every frame of a selection-mode drag; at 10k nodes that was a ~20k-dependency memo on the per-frame path.
- c2860cd: SolidJS 2.0.0-rc.7 support (trio in lockstep; the native compiler is now `@solidjs/compiler`). rc.7's store-engine diet lands directly on the 10k-node hot paths: node drag ~7.4 → ~5.8 ms/move (−22%), connection gesture ~2.85 → ~2.4 ms/move (−15%), drag first frame 32 → 26 ms, measured on production builds. Full gate and headless runtime matrix green.

## 1.0.0-next.14

### Patch Changes

- 6fbb387: Completed connections are no longer written into a controlled edges store. The completion write pierced into the user's store (the internal store wraps their proxy), so the documented `onConnect` adoption push produced a duplicate row with the same id — invisible in the DOM (the derived edge record is keyed by id) but persisted by `toObject()`. Connection completion is now a no-op on a controlled axis: the connection reaches you only through `onConnect`, and adopting it is what makes it exist (unadopted connections are dropped). Uncontrolled flows (`defaultEdges`) are unchanged — the flow owns membership and inserts the edge itself. Playground examples that relied on the auto-insert now adopt, and the README/llms.txt ownership contract is updated to match.
- 5f1bb81: The public types for `Position`, `ConnectionLineType`, `ConnectionMode`, `MarkerType`, `PanOnScrollMode`, `ResizeControlVariant`, and `SelectionMode` are now string unions instead of the nominal upstream enums — `const p: Position = "right"` and literal-typed helpers now typecheck (every prop already accepted literals). The exported member objects are unchanged (`Position.Top` still compiles everywhere and remains required for system-typed node fields like `sourcePosition`).

## 1.0.0-next.13

### Minor Changes

- 2a3363a: Typed optimistic store factories: `createOptimisticNodeStore` / `createOptimisticEdgeStore` — guided-union twins of the plain factories for the per-mutation sync pattern, mirroring the full core surface: an inline array, an async function, or an async generator (`data` narrowed by `type`; the derived forms keep the `Refreshable` brand so `refresh()` typechecks). Purely a typing convenience: a raw `createOptimisticStore` composes with the flow identically.

### Patch Changes

- 7619b3f: SolidJS 2.0.0-rc.4 support. rc.4 ships the fix for the torn mid-action reads through derived stores that our optimistic-compat questions surfaced upstream (solidjs/solid#3089) — our contract spikes confirm the mid-action read artifact is gone, the full runtime matrix stays green, and drag performance improved slightly (mean ~4.7 → ~3.7 ms/move at 10k nodes).

## 1.0.0-next.12

### Minor Changes

- ee73976: Live flows: `createNodeStore` / `createEdgeStore` now accept an async **generator** source — "a value that keeps arriving". The store is unsettled until the first yield, then every yield streams into the graph with fine-grained updates: membership changes, node moves, and removals all flow through. Paired with a `live()` server function this is a server-pushed, collaborative flow in a handful of lines — see the new LiveFlow playground example and the "Live flows" README section.

### Patch Changes

- e7d2d33: The sidecar release effect now confirms against row proxies captured at write time instead of resolving rows through the keyed lookup records — pulling a derived record inside the write flush triggered an O(sources) marking wave. Drag-start first frame at 10k nodes drops from ~250ms to ~45ms (~35x faster than two releases ago), and drag mean improves to ~4.7 ms/move.

## 1.0.0-next.11

### Minor Changes

- 89a0993: Drag positions are now sidecar-backed (third slice of the solid#3085 composition): per-frame gesture positions live in a flow-owned overlay joined at read time, so dragging works — and dragged positions persist, including across `refresh()` reconciles — over `createOptimisticStore` inputs. The parity contract is unchanged for plain stores: your rows stay live during the drag, later position writes through your own store govern, and undo back to the exact pre-drag position works.
- f3a2005: Measurements are now sidecar-authoritative (second slice of the solid#3085 composition, after selection): rendering and `nodesInitialized` read the flow-owned measurements root joined with your rows, so both work correctly over `createOptimisticStore` inputs where the row write-through reverts. Precedence change: a fresh DOM measurement now supersedes a user-seeded `measured` value (previously the user seed always won); user-seeded `measured` still governs the pre-measurement window (SSR sizing, persisted layouts), and the write-through onto your rows remains for plain stores.
- 7402b1f: Full `createOptimisticStore` support — the final slice. Membership is now rendered from the user-facing store (a derived record's enumeration doesn't surface optimistic membership edits mid-action; direct row reads do), so an optimistic node/edge add appears immediately mid-action, a rejected action reverts the flow cleanly, and flow commands work inside open action transactions. `updateNode`/`updateEdge` route `selected` through the selection sidecar, so programmatic selection composes over optimistic stores like gesture selection. Together with the selection, drag-position, and measurement sidecars, the optimistic-compat acceptance suite is fully green: Solid Flow now composes with the part-2 "Write Sync, Run Async" pattern end to end.
- fb606a2: Selection is now sidecar-backed — the composition recommended by the SolidJS team in solidjs/solid#3085. Flow-driven selection lives in a library-owned keyed overlay joined with your rows at read time, with best-effort write-through onto your rows preserving the existing contract (reading `selected` off your store stays live for plain stores, and user writes to `selected` through your own store still govern). The payoff: selection now works and persists over `createOptimisticStore` inputs — clicks select, deselects route correctly, and selection survives `refresh()` reconciles — the first slice of full optimistic-store support. Internal nodes now always carry an explicit `selected` boolean (previously absent when the user row had none).

### Patch Changes

- 824cf89: Drag-start cost at 10k nodes cut ~6.5x (first gesture frame 1605ms → ~250ms; drag mean 16.5 → 6.3 ms/move), root-caused by CPU profiling: `unselectNodesAndEdges` deselected every element unconditionally (now O(actually-selected) via the joined views), the selection views were whole-graph filter memos rebuilding two subscriptions per element per recompute (now keyed presence projections with O(changed) updates), and the internal record facade's `in`-first probe subscribed every keyed consumer record-wide (now a present-key fast path). The spike predates the sidecar work — it was invisible in mean-only benchmarks.

## 1.0.0-next.10

### Minor Changes

- 2e1cd74: `defaultNodes` / `defaultEdges` now accept rows from an async-seeded store — "seed the flow from server truth". While the source is pending the flow seeds empty (cover it with `<Loading>` if desired) and adopts the rows when the data settles; previously this was a hard `PENDING_ASYNC_UNTRACKED_READ` error. This enables the documented draft-then-commit persistence pattern (new README section + Persistence playground example): server truth in an async store outside the flow, edits accumulating in the flow-owned draft, one action batch-submitting `toObject()` — a failed save keeps the draft, and the refresh reconcile can't clobber edits. Passing a `createOptimisticStore` as `nodes`/`edges` is documented as unsupported (flow-internal writes would revert with the overlay).
- 2e1cd74: Event-callback parity with React Flow: `onNodeDoubleClick`, `onEdgeDoubleClick`, `onEdgePointerMove`, `onPaneScroll`, `onPanePointerEnter` / `onPanePointerMove` / `onPanePointerLeave`, and `onViewportChange` (fires on every viewport change, programmatic ones included). The event surface now covers everything Svelte Flow exposes plus the React Flow set, except `onNodesChange`/`onEdgesChange`, which don't exist by design in a store-based flow.

### Patch Changes

- c9b4048: Ship an `llms.txt` agent cheatsheet in the npm and JSR packages: a compact, agent-oriented map of the API that front-loads what an agent trained on React Flow gets wrong here (no change reducers, store-based state, pointer-named events, Solid 2.0 async rules, draft-then-commit persistence).

## 1.0.0-next.9

### Minor Changes

- 2f2fff5: New element hooks matching upstream's latest additions (xyflow#5868): `useNode`, `useEdge`, `useSelectedNodes`, `useSelectedEdges` — all reactive, all Accessor-input. Plus a pinned immunity suite for upstream bugs Solid Flow dodges structurally: connections and MiniMap panning survive full flow remounts (xyflow#5971/#5933), `setNodes` inside `onNodeDrag` doesn't freeze the dragged node (xyflow#4760), edges never leave the DOM when nodes are added (xyflow#5970), non-adjacent edges aren't re-laid-out by node moves (the failure mode behind xyflow#5958), and the pan-activation key enables primary-button panning with `panOnDrag` off (xyflow#5923). New Remount playground example.

### Patch Changes

- ab5e00a: SolidJS 2.0.0-rc.3 support. rc.3 fixes the node-build store-setter defect we reported (solidjs/solid#3064), narrowing the headless-node gap to one remaining upstream issue we isolated and filed during verification: the node build never re-derives `createProjection` after source changes (solidjs/solid#3073). Browser builds, jsdom, and SSR rendering remain unaffected; production drag performance is at parity with rc.2.
- c5d0e04: Bump `@xyflow/system` to 0.0.81, inheriting upstream fixes for rapid-pinch viewport corruption (xyflow#5949), fitView with never-measured hidden nodes (xyflow#5841), and multi-select-rectangle panning (xyflow#5878). The `ProOptions` type (removed from system's exports) is now defined and exported by Solid Flow directly — no API change for consumers importing it from `@dschz/solid-flow`.
- 5603274: Packaging fix: `@solidjs/web` was declared as BOTH a regular dependency and a peer dependency, which could give npm consumers a second nested copy of the Solid runtime (two reactive systems = broken context in confusing ways). It is now peer-only, and the `solid-js` peer range is restored to `^2.0.0-rc.0` (it had been accidentally exact-pinned). If your installation ever showed duplicate `solid-js`/`@solidjs/web` copies under `@dschz/solid-flow`, this resolves it.

## 1.0.0-next.8

### Minor Changes

- f5d3995: Two parity features: `useKeyPress` (reactive key/combo tracking usable anywhere — hardened beyond upstream: combos re-activate when the base key is re-pressed while the modifier stays held, fixing the pattern behind xyflow#2248, and stuck modifiers self-heal from later input events) and MiniMap `offsetScale` (scales the padding around the graph, default 5 — the last MiniMap parity gap).

### Patch Changes

- 3c0a946: Two more large-graph wins (benchmarked at 10k nodes): connection gestures now average 2.4ms per move with no start-of-gesture hitch (was a ~490ms spike — the possible-target handle affordance is derived from root-level classes in CSS instead of a per-handle computation), and dragging with the MiniMap open costs the same as without it (76 → 17ms/move — graph bounds are sampled per animation frame during drags instead of tracked through the reactive lookup). Breaking for custom CSS only: handles no longer emit the `connectionindicator` class; target `.solid-flow.connecting .solid-flow__handle.connectable.connectableend` (see handle styles) instead.
- 36ddea3: Consistency sweep (audit WP4): all runtime warnings route through `onFlowError` (one error channel, console fallback); unknown node/edge types now render the `default` component instead of nothing, reporting error003/error011 (upstream parity); the internal layouted-edge accessor is named `getLayoutedEdge` to stop shape confusion with the raw `edgeLookup`; `useNodes`/`useEdges` read the public flow surface; duplicated internals unified (the XYHandle gesture params shared by Handle and EdgeReconnectAnchor — fixing a silent validation-handling divergence — the keyed-record projection tail, and the renderers' focus tracker); ConnectionLine and MiniMap drop all non-null assertions in favor of narrowed types; MiniMap attribute callbacks (`nodeColor` etc.) now receive the user node, matching upstream.

## 1.0.0-next.7

### Minor Changes

- e437fd1: Async-seeded stores: `createNodeStore` / `createEdgeStore` now also accept `async () => data` (SolidJS 2.0 "Fetch High") — no memo required, the function goes straight to the store's projection derive. Reads are not-ready until the data lands, and `SolidFlow` surfaces that first-load pending state to your `<Loading fallback>` boundary — including for provider-adopted flows — instead of silently rendering an empty graph. After the seed resolves the stores are ordinary writable stores (drafts, connection adoption, wholesale replacement). New AsyncData playground example + "Loading your graph from an API" README section.
- 486f358: Declare `autoPanSpeed`, `panOnScrollSpeed`, and `ariaLiveMessage` as proper `SolidFlowProps`. The core already consumed all three, but they were never on the public type, so passing them was a type error. (Found by the new FLOW_PROP_KEYS compile-time contract.)

### Patch Changes

- 486f358: Bug sweep from the 2026-08-24 quality audit, every fix with a regression test:

  - `nodesConnectable` prop was inert (a copy-paste wired it to `nodesDraggable`).
  - The flow `id` (default `"1"`) leaked onto the root element as a DOM id, producing duplicate ids across flows; delete callbacks leaked as bogus DOM listeners. Flow props are now stripped via an exported `FLOW_PROP_KEYS` list whose completeness is a compile-time contract, so omit-list drift is a type error.
  - A user `style` on a node could override the flow-computed width/height (defeating measured size), culling visibility, transform, and z-index. Ownership is now explicit: user style controls cosmetics; the flow owns size, stacking, positioning, visibility, and pointer-events.
  - Programmatic `deleteElements()` never fired `onDelete` (only the Backspace path did). All delete paths now notify identically.
  - `screenToFlowPosition` always snapped to a `[1, 1]` grid because its snap guard could never be false; fractional positions now survive when snapping is off.
  - Edge selectability was resolved three different ways — box selection ignored `elementsSelectable` entirely, selecting edges a click could not. One `isEdgeSelectable` rule (edge flag, then `defaultEdgeOptions.selectable`, then `elementsSelectable`) now serves every path.
  - `getIntersectingNodes` crashed on an unknown node id instead of returning `[]`.
  - The measurement pass now receives the flow-level `nodeExtent`, aligning `expandParent` rect math with the projection's clamping rule.
  - Removed the vestigial `reconnectRadius` threading and the dead unexported `EdgeAnchor` component (our reconnection API is Svelte-parity: you render your own anchor children).

- 0a42977: Performance sweep (benchmarked before/after at 2.5k and 10k nodes):

  - **MiniMap is now usable on large graphs.** Its viewBox/mask math re-ran ~30 unmemoized full-graph bounds scans per drag/pan frame — 1.5 seconds per mouse move at 2,500 nodes, and a hard freeze at 10,000. One memo chain later it's 20ms/move at 2.5k (74x) and 76ms at 10k (from frozen). Also fixed: pre-measurement graphs produced an Infinity bounds rect that could poison the shared viewport with NaN through the minimap's pan controller.
  - Box selection membership is a Set instead of per-node `ids.includes` (was O(nodes x selection)).
  - `store.nodeTypes` / `edgeTypes` / `connection` / `selectedNodes` / `selectedEdges` no longer allocate on every read (memoized); `actions.setViewport` has a stable identity; the selection box computes its bounds once per change instead of 7x per render; edge pointer handlers are wired directly.

- 52b75d1: SolidJS 2.0.0-rc.2 support: the reactive-graph workarounds for solidjs/solid#3037 (first-nested-derive subscription stranding) are deleted now that the fix ships upstream, and rc.2's fix for solidjs/solid#3038 (the companion-walk flush cost we reported) makes 10k-node drags ~14% faster in production builds. Known upstream issue filed during verification: rc.2's node build ignores store setters that return a replacement array (solidjs/solid#3064) — browser builds, jsdom, and SSR rendering are unaffected.
- e355096: Spatial queries (benchmarked at 10k nodes): connection drags are now interactive on large graphs — per-move cost went from ~422ms (every pointermove ran upstream's full node scan PLUS a ~20k-handle reactive fan-out) to ~5ms median / 17ms p95, a 31x mean improvement. Three pieces: a gesture-scoped spatial grid feeds XYHandle's closest-handle search from the pointer's neighborhood (node geometry is frozen during gestures, so the snapshot is exact); handles subscribe to equality-cut connection state instead of the per-move connection object; and the hover-target is a keyed record, so snapping onto a handle touches two handles instead of all of them. Box selection narrows its per-move sweep through the same grid, and `getIntersectingNodes` shares one grid build across same-task calls (the per-dragged-node collision pattern drops from N full scans to one build + N neighborhood queries; it remains a snapshot/pull API).
- 3dbf594: Internal restructuring (WP3): the controlled/uncontrolled seeding policy, the measurement ingest lifecycle, and the selection command group now live in their own headless-testable core modules; dead internals removed (unused signal setters, unread store getters, a triply-plumbed pane click-distance path, vestigial actions). Behavioral fix riding along: `addSelectedEdges` now uses Set membership like `addSelectedNodes` (was O(edges x selection) per box selection).

## 1.0.0-next.6

### Major Changes

- a376b55: Solid Flow 1.0 — built for SolidJS 2.0.

  The 0.3.0 prerelease line graduates to 1.0: the library is a ground-up rebuild on SolidJS 2.0's reactive foundation (draft-based store writes, deferred updates, the two-arg effect model) with a deliberately redesigned public API. From 1.0 on, breaking changes cost a major — the 0.x escape hatch is closed.

  Highlights of the line (see the 0.3.0-next.\* entries below for details):

  - Controlled node/edge stores with a clear ownership contract: your store owns membership, the flow writes runtime fields onto shared row objects; any write form works (drafts are O(changed), wholesale replacement re-seeds with keyed row reuse).
  - Two-tier viewport culling: an always-on CSS tier, plus opt-in `onlyRenderVisibleElements` unmount culling (at 10k nodes: ~16x less DOM, ~half the heap, ~3.7x faster drags) with `cullable: false` per-element opt-out.
  - Typed component schemas: `NodeProps`/`EdgeProps` with `SolidFlowNode`/`SolidFlowEdge` guided unions, `satisfies`-friendly everywhere.
  - Feature parity gaps closed (MiniMap custom nodes and click handlers, edge reconnection, SSR) plus fixes for issues still open upstream in xyflow (stuck modifier keys after OS overlays, drags surviving window blur, connection-line clipping).

  Requires `solid-js` and `@solidjs/web` 2.x. The 0.2.x line remains the SolidJS 1.9+ maintenance line.

### Minor Changes

- 941c08a: Rename the guided union types: `NodesFor` → `SolidFlowNode` and `EdgesFor` → `SolidFlowEdge` (breaking for prerelease users of the old names; no aliases kept — the stable 1.0 ships only the new names). The old names only read well with an explicit argument (`NodesFor<typeof nodeTypes>`); the new ones read correctly bare too (`satisfies SolidFlowNode[]`). Semantics are unchanged: element-level unions narrowed by your renderer map, `satisfies`-friendly anywhere.
- 2b61ff8: Uncontrolled flows via `defaultNodes` / `defaultEdges` (React Flow parity). When you pass defaults instead of the controlled `nodes` / `edges` props, the flow owns element state: the arrays seed it once (later values are ignored), and membership belongs to the flow — commands like `addNodes` / `deleteElements` and completed connections write through and persist, with no adoption step. The two axes are independent (nodes and edges can each be controlled or uncontrolled), the mode works under `SolidFlowProvider`, and supplying both props on one axis warns in dev with the controlled prop winning. See "Who owns the data" in the README and the new Uncontrolled playground example.

## 0.3.0-next.5

### Minor Changes

- defdaae: Add `cullable: false` on nodes and edges to exempt an element from viewport culling on both tiers: the always-on CSS tier never hides it and `onlyRenderVisibleElements` never unmounts it. Use it for elements whose content must keep running off-screen (media playback, timers, third-party embeds). Fills the gap tracked upstream as xyflow/xyflow#5487.

### Patch Changes

- defdaae: Fix `onlyRenderVisibleElements` starving pre-measured nodes of their first mount. A node arriving with `measured` already set (persisted layout, SSR payload, or a remounted flow reusing the same node objects) was unmount-culled before ever mounting, so its handle bounds never populated in that flow instance and every edge touching it silently failed to lay out. Off-viewport nodes now always mount once until their handle bounds exist.
- 2c56a55: Harden input state against focus loss (fixes two long-standing upstream xyflow bugs on our side):

  - Stuck modifier keys self-heal (xyflow/xyflow#5679): OS overlays like the macOS screenshot HUD swallow the keyup without blurring the window, leaving selection/multi-selection/zoom-activation state stuck "held". Every subsequent keyboard, pointer, or wheel event now reconciles stored key state against the event's actual modifier flags before anything reads it.
  - Window blur finalizes in-flight pointer gestures (xyflow/xyflow#5852): Alt+Tab while holding the mouse button meant the window-level release never arrived, so the node (or pan, or connection line) kept chasing the cursor after refocus. Blur now dispatches a synthetic window release that cleanly ends any active d3-drag/d3-zoom/XYHandle gesture at its last position.

## 0.3.0-next.4

### Minor Changes

- e50a170: Edge reconnection works end-to-end. Fixed: `EdgeReconnectAnchor` passed the
  connection updater to XYHandle without a flush, so under Solid 2.0's
  deferred model the gesture's synchronous read-back saw a stale (null)
  `fromHandle` and never matched a drop handle — every reconnect ended with
  `isValid: null` and no edge update. The anchor also gained
  `onReconnectingChange` (the Solid translation of Svelte Flow's
  `bind:reconnecting`) and now honors its `reconnecting` prop as a controlled
  override; a new EdgeReconnect playground example demonstrates the
  selected-edge anchor pattern.
- 612bd96: The guided node/edge unions behind `createNodeStore`/`createEdgeStore` are
  now exported as `NodesFor<typeof nodeTypes>` / `EdgesFor<typeof edgeTypes>`,
  so the same per-type data narrowing works on plain arrays, props, and
  vanilla stores (`satisfies NodesFor<...>[]`). The unions are also more
  robust: the `type` discriminant is now the renderer-map KEY (what actually
  gets matched), components with odd-but-legal signatures degrade to open
  data instead of collapsing their key to `never`, and omitting the generic
  still rejects custom type names loudly (`NoInfer` guards the argument).
- 34b904f: Hooks surface cleanup for React/Svelte Flow parity: `useNodeId` and
  `useEdgeId` are now public (learn which node/edge a nested component is
  rendered inside — composable custom nodes and edge labels without prop
  drilling). BREAKING: `useHandleEdgeSelect` is removed (internal plumbing
  that was never consumed; select edges through `commands` instead).
- 9ac39c9: `MiniMap` supports `onClick` (pane click, receiving the position in flow
  coordinates) and `onNodeClick` (receiving the clicked user node) — React
  Flow parity. Custom `nodeComponent`s receive the wired `onClick` through
  `MiniMapNodeProps`.
- c198c96: `MiniMap` supports a custom `nodeComponent` (React Flow parity): render your
  own SVG representation per node, receiving the exported `MiniMapNodeProps`
  (id, flow-space geometry, colors, selection, and the node's own style —
  whose background also now feeds the default rect's fill, matching upstream).
  The default `MiniMapNode` is exported for composition.
- f018c60: BREAKING: the deprecated imperative getters on `useSolidFlow()` are removed
  (`getNode`, `getNodes`, `getEdge`, `getEdges`, `getViewport`, `getZoom`,
  `getInternalNode`, `getHandleConnections`) — read the same state from `flow`
  instead (`flow.nodes`, `flow.internalNodes[id]`, `flow.viewport`,
  `flow.connections`); in Solid, reads inside event handlers are already
  untracked, so no getter wrapper is needed. `useNodes()` and `useEdges()` now
  return `readonly` arrays — mutate through commands, not array methods.
- 5ef430e: **Breaking (prerelease line):** `onlyRenderVisibleElements` is repurposed to
  mean what its name says — true conditional rendering — and its default flips
  to `false`. Off-viewport nodes and edges are unmounted entirely and remount
  as the viewport reaches them, matching React/Svelte Flow's semantics for the
  prop. At 10k nodes this cuts the DOM ~16x, roughly halves memory, and makes
  node drags ~3.7x faster (unmounting removes most live observers from the
  reactive graph). The data graph is unaffected: positions, selection, and
  cached measurements live outside the components, so remounted elements come
  back exactly as they left. Component-local state (signals inside custom
  nodes, uncontrolled inputs) does not survive unmounting — keep state in
  `node.data`. Never unmounted: selected elements, unmeasured nodes, and the
  element holding DOM focus.

  The previous CSS culling behavior (hide off-viewport elements with
  `visibility: hidden` + `pointer-events: none`, everything stays mounted) is
  now always on and no longer tied to this prop — it is semantics-preserving
  and needs no switch. `CullingSource` accordingly lost its
  `onlyRenderVisibleElements` field.

  Also fixed: `NodeWrapper` now unobserves its element from the shared
  measurement `ResizeObserver` on dispose (previously removed nodes stayed
  pinned in the observer's target list).

### Patch Changes

- 6bce414: Fix the in-progress connection line clipping at a hard boundary and
  rendering beneath nodes: a mangled CSS selector (`connectionline` instead of
  `.solid-flow__connectionline`) meant the line's svg never received
  `overflow: visible`, `z-index: 1001`, or `position: absolute`, so the path
  scissored at the svg box (flow-origin) and its near-node segment hid behind
  the node body.
- 040153e: Fix the `cross` background variant rendering as a blank pane: a flat
  `size: 1` prop default preempted the per-variant default size (cross needs
  6), shrinking each cross to an invisible ~1px speck.
- 628dc25: `Node.domAttributes` is typed again: a mistranslated omit clause
  (`keyof JSX.HTMLAttributes` — i.e. everything) had collapsed the escape
  hatch to `{}`, disabling autocomplete and checking entirely. It now accepts
  plain attributes while excluding event handlers, refs, and content
  injection, matching Svelte Flow's intent.
- 3eb07c9: Wholesale replacements on a store-backed `nodes`/`edges` prop
  (`setNodes(() => nodes.map(...))`) now propagate into the flow. The
  controlled-graph reset tracked the supplied array by reference, and a store
  proxy's identity never changes — so on provider-adopted flows only draft
  mutations worked and React Flow-style map-and-replace updates were silently
  lost. The reset now tracks the array structurally (length + element
  identity): replacements re-seed the internal root, field-level draft writes
  still flow through without churn.

## 0.3.0-next.3

### Patch Changes

- Documentation: every exported symbol now carries JSDoc, including documented
  re-declarations of the `@xyflow/system` types whose upstream declarations are
  undocumented (new `types/system` module). No runtime changes.

## 0.3.0-next.2

### Minor Changes

- a5ee8b3: `onlyRenderVisibleElements` now defaults to `true` and culls with CSS instead
  of unmounting: off-screen nodes and edges stay mounted and get
  `visibility: hidden` + `pointer-events: none`, so custom-node DOM state
  survives off-screen, measurement/fitView/minimap are unaffected, and there is
  no mount/unmount churn while panning. The visible set derives from an
  overscanned, quantized viewport, so panning inside the margin does zero work
  (measured: pan p95 unchanged vs culling off at 1600 and 10k nodes; recomputes
  only on quantization-boundary crossings). Selected elements are never culled.
  Pass `onlyRenderVisibleElements={false}` to keep every element visible — note
  culled elements leave the accessibility tree and tab order while off-screen,
  and keeping everything mounted still costs memory at large graph sizes.

## 0.3.0-next.1

### Minor Changes

- The data graph is now one public reactive struct. `useSolidFlow()` returns
  `{ flow, commands }` — `flow` is the canonical read surface (`FlowState`:
  graph roots, `internalNodes`/`layoutedEdges`/`connections` records,
  `selection`, viewport, interaction and config state; every property read in a
  tracked scope is a live subscription) and `commands` is the write surface
  (`FlowCommands`), with every command also spread onto the returned object for
  upstream familiarity. New public commands: `setNodes`, `setEdges`, `panBy`,
  and `updateNodeInternals`. The imperative getters (`getNode`, `getNodes`,
  `getEdge`, `getEdges`, `getViewport`, `getZoom`, `getInternalNode`,
  `getHandleConnections`) are deprecated in favor of `flow` reads and will be
  removed before 0.3.0 stable. The sugar hooks remain as one-line conveniences
  over the struct. `FlowState`, `FlowSelection`, `FlowCommands`,
  `ConnectionsRecord`, and `connectionKey` are exported from the package
  entrypoint.

### Patch Changes

- Fix the broken `./styles` export (also released as 0.2.4): the build shipped
  `dist/styles/index.css` with relative `@import`s pointing at files not in the
  package. The import tree is now inlined into one flat file and the build
  fails if any `@import` survives.
- Per-row sub-store architecture for the internal node and edge projections:
  each row is its own keyed projection and the public records are shallow
  projections of the row proxies. Dragging one node now costs O(changed) work —
  0.51ms per move at 625 nodes and 1.37ms at 1600 (from 19.4ms), at parity with
  the 0.2.x line at every scale measured, with identical fine-grained DOM
  output.

## 0.3.0-next.0

### Minor Changes

- Migrate to Solid 2.0 (`solid-js@2.0.0-rc.x` + `@solidjs/web`). This is the first release of the 2.0 line, published under the `next` tag.

  **Breaking changes** (0.x semantics: breaking changes ride minor versions):

  - Peer dependencies are now `solid-js@^2.0.0-rc.0` and `@solidjs/web@^2.0.0-rc.0`. Solid 1.x is no longer supported on this line (stay on `0.2.x` for Solid 1.x).
  - `jsxImportSource` for consumers compiling against the `solid` export condition is `@solidjs/web`.

  **Internals modernized for Solid 2.0**:

  - Two-argument `createEffect(compute, apply)` throughout — effects exist only at external-system boundaries (xyflow/system controllers, ResizeObserver, DOM focus)
  - Deferred-read semantics handled at gesture seams (`flush()` at key-state, selection, and connection boundaries)
  - `clsx` dependency removed in favor of native `class` array/object forms
  - Connection lookup now stores immutable per-key snapshots, fixing missed `onConnect`/`onDisconnect` callbacks for handles with multiple connections and for partial removals
  - Handle measurement no longer races the node ref on initial mount (edges failing to appear on first paint)
  - Prop defaulting no longer lets explicitly-forwarded `undefined` props clobber child defaults (mispositioned handles)
  - DOM listeners wired through `@solid-primitives/event-listener`; media queries through `@solid-primitives/media`

  Public API (props, components, hooks), the SSR contract, and the `solid` export condition are unchanged.

## 0.2.3

### Patch Changes

- 4bcb530: Migrate the build pipeline from tsup to tsdown (Rolldown). The published artifacts keep the same shape and paths — Solid-compiled ESM, a JSX-preserved `.jsx` entry for the `solid` export condition, type declarations, and the stylesheet — with `console.*`/`debugger` still stripped from production builds. `babel-preset-solid` is pinned to 1.9.6 so the compiled output stays compatible with the full `solid-js >=1.8.0` peer range.
- 89ef9f6: Fix server-side rendering: `<SolidFlow>` can now be rendered with `renderToString` (e.g. in SolidStart) without crashing. The node `ResizeObserver` was constructed during render (it is now browser-only), and the selection auto-pan cleanup called `cancelAnimationFrame` on disposal even on the server. Nodes that declare `width`/`height` render server-side with correct positions and visibility, and `fitView` with explicit flow `width`/`height` props is computed on the server — matching React Flow 12's SSR contract.

## 0.2.2

### Patch Changes

- 6c58745: Fix Safari compatibility: `requestIdleCallback` is not available in Safari, which broke node measurement. Internal scheduling now falls back to a macrotask where the API is missing. (#19)

## 0.2.1

### Patch Changes

- Add explicit return types to all public API functions (components and hooks). No runtime changes. This satisfies JSR's no-slow-types check — enabling `.d.ts` generation and faster type-checking for JSR consumers — and ships slightly leaner declaration files on npm.

## 0.2.0

### Minor Changes

- 4200a47: Close the feature drift against Svelte Flow 1.6.3:

  - **`zIndexMode` prop** (`'auto' | 'basic' | 'manual'`): controls automatic z-indexing. `'auto'` also manages stacking for sub flows via root-parent z increments, `'basic'` (default) elevates selections only, and `'manual'` disables automatic z-indexing entirely.
  - **`autoPanOnSelection` prop**: the viewport now auto-pans when a drag selection approaches the edges of the container (enabled by default). The selection rectangle origin is anchored in flow space so it stays fixed on the canvas while panning.
  - **`onSelectionChange` prop is now wired** — it previously existed in the types but never fired. It is called with `{ nodes, edges }` whenever the set of selected elements changes.
  - **`<EdgeToolbar />` component**: renders a toolbar/tooltip for an edge inside a custom edge component, visible when the edge is selected (or controlled via `isVisible`).
  - **New hooks**: `useNodesInitialized()`, `useViewportInitialized()`, and `useColorMode()` expose reactive access to node measurement state, pan/zoom readiness, and the resolved color mode.
  - Drag selection now respects `paneClickDistance` before starting, handles `pointercancel`, and supports starting a selection on top of nodes while the selection key is held.
  - `defaultMarkerColor` accepts `null` to defer to the `--xy-edge-stroke` CSS variable.
  - `isValidConnection` is now generic over your edge type.
  - Removed the dead legacy `EdgeUpdateAnchors` component (superseded by `EdgeReconnectAnchor`).

### Patch Changes

- 63a966a: Update `@xyflow/system` from 0.0.68 to 0.0.80, pulling in 12 patch releases of upstream fixes (pan/zoom filter improvements, `fitView` fixes for hidden and unmeasured nodes, `getNodesBounds` no longer stretching to the origin for unresolvable nodes, `extent: 'parent'` resolution, dark-mode background pattern color, and more).

  Port the matching integration changes from Svelte Flow 1.6.3:

  - Thread `panActivationKeyPressed` into the pan/zoom filter so a Control-key pan activation allows primary-button dragging.
  - Prefer touch panning over drag selection when `selectionOnDrag` is combined with mouse-button-specific `panOnDrag` settings.
  - Thread `panOnScrollSpeed`, `selectionOnDrag`, `paneClickDistance`, and `connectionInProgress` through to the pan/zoom instance.

  Fix a race where the initial `fitView` could run before the flow container was measured, producing a zero/invalid viewport (blank canvas). The initial fit now waits for both measured nodes and container dimensions, whichever arrives last.

## 0.1.4

### Patch Changes

- disable bundler minification

## 0.1.3

### Patch Changes

- updates css export path

## 0.1.2

### Patch Changes

- update package keywords

## 0.1.1

### Patch Changes

- Fix repository link

## 0.1.0

### Major Changes

- **🎉 Initial Alpha Release**: First public release of Solid Flow - a highly customizable SolidJS library for building node-based editors, workflow systems, and interactive diagrams

### ✨ Core Features

#### **Main Components**

- **`SolidFlow`**: Main flow component with comprehensive props and event handling
- **`SolidFlowProvider`**: Context provider for multi-flow scenarios and advanced state management

#### **Built-in Node Types**

- **`InputNode`**: Nodes with source handles only (workflow starting points)
- **`OutputNode`**: Nodes with target handles only (workflow ending points)
- **`DefaultNode`**: Standard nodes with both source and target handles
- **`GroupNode`**: Container nodes for organizing and grouping other nodes

#### **Built-in Edge Types**

- **`BezierEdge`**: Smooth curved connections (default styling)
- **`StraightEdge`**: Direct straight-line connections
- **`StepEdge`**: Right-angle step-style connections
- **`SmoothStepEdge`**: Rounded step connections with smooth corners

#### **Plugin Components**

- **`Background`**: Customizable canvas backgrounds with multiple pattern variants:
  - Dots pattern with configurable size and spacing
  - Lines pattern for grid-style backgrounds
  - Cross pattern for intersection guides
  - Support for multiple background layers
- **`Controls`**: Interactive zoom and viewport controls:
  - Zoom in/out buttons
  - Fit view to show all nodes
  - Lock/unlock interaction toggle
  - Horizontal and vertical orientations
  - Custom control button support
- **`MiniMap`**: Interactive overview component:
  - Real-time viewport indicator
  - Clickable navigation
  - Customizable node colors and styling
  - Configurable size and positioning
- **`NodeToolbar`**: Context-sensitive toolbars for nodes:
  - Multiple positioning options (top, bottom, left, right)
  - Alignment controls (start, center, end)
  - Custom toolbar content support
  - Selection-based visibility
- **`NodeResizer`**: Real-time node resizing capabilities:
  - Multiple resize handle positions
  - Custom resize controls and constraints
  - Aspect ratio maintenance
  - Minimum/maximum size limits

### 🎣 **Reactive State Management**

#### **Store-Based Architecture**

- **`createNodeStore()`**: Type-safe reactive store for nodes with full TypeScript support
- **`createEdgeStore()`**: Type-safe reactive store for edges with custom type integration
- **`createSolidFlow()`**: Core flow state management with SolidJS reactivity

#### **Essential Hooks**

- **`useSolidFlow()`**: Main flow instance hook with comprehensive API:
  - `addNodes()`, `updateNode()`, `deleteElements()` for programmatic control
  - `screenToFlowPosition()`, `flowToScreenPosition()` for coordinate transformations
  - `fitView()`, `zoomIn()`, `zoomOut()` for viewport management
- **`useConnection()`**: Real-time connection state during drag operations
- **`useNodesData()`**: Reactive access to specific node data with automatic updates
- **`useNodeConnections()`**: Get connection information for specific nodes
- **`useUpdateNodeInternals()`**: Force node internal updates for custom components

### 🎨 **Customization & Extensibility**

#### **Custom Components**

- Full TypeScript support for custom node and edge components
- `NodeProps<TData, TType>` and `EdgeProps<TData, TType>` for type-safe component creation
- Multiple handle support with custom positioning and styling
- Custom drag handles with selector-based configuration

#### **Type Safety**

- Generic type parameters for nodes and edges throughout the API
- `satisfies NodeTypes` and `satisfies EdgeTypes` patterns for type inference
- Automatic data validation based on node/edge types
- IntelliSense support for custom component properties

#### **Styling & Theming**

- CSS custom properties support for theme customization
- Light/dark/system color modes with SSR support
- Comprehensive CSS class system for styling overrides
- Color mode transitions and user preference detection

### 🎯 **Interaction & Navigation**

#### **Viewport Controls**

- Smooth pan and zoom with mouse, touch, and keyboard support
- Configurable zoom limits and pan boundaries
- Snap-to-grid functionality with customizable grid sizes
- Fit view with padding and specific node targeting

#### **Selection System**

- Single and multi-node/edge selection
- Selection box (drag-to-select multiple items)
- Keyboard shortcuts (Ctrl/Cmd+click, Shift+click)
- Programmatic selection control with event callbacks

#### **Drag & Drop**

- Built-in node dragging with multi-selection support
- External drag-and-drop for adding new elements
- Custom drag handles for specialized interactions
- Auto-panning during drag operations
- Drag threshold configuration

### ♿ **Accessibility Features**

#### **Keyboard Navigation**

- Full tab navigation between focusable elements
- Arrow key navigation for selected nodes
- Enter/Space key activation for selection
- Delete key for removing selected elements
- Customizable keyboard shortcuts and key bindings

#### **Screen Reader Support**

- ARIA labels and descriptions for all interactive elements
- `A11yDescriptions` component for enhanced screen reader context
- Semantic HTML structure throughout components
- Focus management and visual indicators
- High contrast mode compatibility

### ⚡ **Performance & Optimization**

#### **Rendering Performance**

- Fine-grained reactivity using SolidJS's reactive primitives
- Only re-renders components when their specific data changes
- Efficient viewport calculations and coordinate transformations
- Memory-optimized node and edge storage

#### **Large Dataset Handling**

- Stress-tested with hundreds of nodes and edges
- Optimized selection algorithms for large graphs
- Efficient intersection detection and bounds calculations
- `onlyRenderVisibleElements` prop (planned - currently no-op for performance reasons)

### 🔧 **Developer Experience**

#### **Comprehensive Examples**

- **25+ Interactive Examples** in the included playground:
  - Basic usage and getting started
  - Custom nodes and edges with multiple handles
  - Drag and drop from external elements
  - Connection validation and rules
  - Accessibility and keyboard navigation
  - Performance testing with large datasets
  - Subflows and hierarchical organization
  - Edge types and styling variations
  - Node toolbar and resizer implementations

#### **TypeScript Integration**

- Full TypeScript support with strict type checking
- Generic type parameters throughout the API
- IntelliSense support for all components and hooks
- Type-safe custom component creation
- Automatic type inference for node and edge data

#### **Development Tools**

- Comprehensive error handling with development warnings
- Performance monitoring and debugging utilities
- Hot reload support during development
- Source map support for debugging

### 🔗 **Connection System**

#### **Connection Handling**

- Drag-to-connect interface with visual feedback
- Click-to-connect alternative interaction mode
- Connection validation with `isValidConnection` callback
- Custom connection line components with full styling control
- Auto-panning during connection creation

#### **Handle System**

- Multiple handles per node (source and target)
- Custom handle positioning with `Position` enum
- Handle-specific connection rules and validation
- Visual feedback during connection attempts
- Custom handle styling and behavior

### 📊 **Utility Functions**

#### **Coordinate Transformations**

- `screenToFlowPosition()`: Convert screen coordinates to flow coordinates
- `flowToScreenPosition()`: Convert flow coordinates to screen coordinates
- Automatic viewport transformation handling

#### **Graph Utilities**

- `getNodesBounds()`: Calculate bounding box for node collections
- `getIntersectingNodes()`: Find nodes that intersect with a given node
- `getConnectedEdges()`: Get all edges connected to specific nodes
- `getIncomers()` and `getOutgoers()`: Get connected nodes in specific directions

#### **Edge Utilities**

- `addEdge()`: Add new edges to existing collections
- `getBezierPath()`, `getStraightPath()`, `getSmoothStepPath()`: Path calculation utilities
- `getEdgeCenter()`: Calculate center points for edge labeling

### 🏗️ **Architecture & Patterns**

#### **Store-First Design**

- Built around SolidJS's reactive store system rather than signals
- Immutable updates using `produce()` from solid-js/store
- Automatic subscription to store changes throughout the component tree

#### **Event System**

- Comprehensive event handling for all user interactions:
  - Node events: click, drag, hover, focus, context menu
  - Edge events: click, hover, focus, context menu
  - Pane events: click, context menu, viewport changes
  - Selection events: selection start, change, and end
  - Connection events: connection start, connect, and end

#### **Plugin Architecture**

- Modular plugin components that integrate seamlessly
- Consistent API patterns across all plugin components
- Easy integration of custom plugins following established patterns

### 🔄 **Compatibility & Integration**

#### **SolidJS Integration**

- Built specifically for SolidJS 1.8.0+
- Leverages SolidJS's fine-grained reactivity system
- Compatible with SolidJS ecosystem tools and patterns
- SSR support for server-side rendering scenarios

#### **External Dependencies**

- `@xyflow/system`: Core flow logic and utilities (v0.0.68)
- `@solid-primitives/*`: SolidJS primitive utilities for enhanced functionality
- `clsx`: Utility for conditional CSS class names
- Minimal dependency footprint for bundle size optimization

### 📦 **Package & Distribution**

#### **Multiple Export Formats**

- ESM modules with tree-shaking support
- TypeScript declaration files included
- Separate styles export for CSS customization
- Optimized bundle sizes for production use

#### **Development Setup**

- Comprehensive development playground with live examples
- Vite-based development server with HMR
- TypeScript strict mode for development
- ESLint and Prettier configuration included
- Vitest for comprehensive testing

### 🚧 **Known Limitations (Alpha Release)**

- `onlyRenderVisibleElements` prop currently no-op (performance optimization needed)
- Custom MiniMap nodes not yet supported
- Edge reconnect anchors not implemented
- Some advanced React Flow features still in development

### 📋 **Migration Notes**

This is the first release, so no migration is needed. However, developers familiar with React Flow or Svelte Flow should note:

- Uses **stores instead of signals** for state management
- Connection handling uses `onConnect` with store updates rather than state setters
- TypeScript patterns follow SolidJS conventions
- Event handlers receive SolidJS-specific event objects

---

**Full Changelog**: https://github.com/dsnchz/solid-flow/releases/tag/v0.1.0
