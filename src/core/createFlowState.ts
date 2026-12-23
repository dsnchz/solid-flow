import { isServer } from "@solidjs/web";
import {
  changeParentNode,
  getInternalNodesBounds,
  getViewportForBounds,
  infiniteExtent,
  mergeAriaLabelConfig,
  type NodeLookup,
  type PanZoomInstance,
  type Rect,
  type SelectionRect,
  type Transform,
  type Viewport,
} from "@xyflow/system";
import { createEffect, createMemo, createSignal, createStore, merge, untrack } from "solid-js";

import type {
  BuiltInEdgeTypes,
  BuiltInNodeTypes,
  Edge,
  EdgeTypes,
  InternalNode,
  Node,
  NodeTypes,
} from "@/types";

import { createFlowChanges } from "./changes";
import { createChangeAppliers } from "./commands/applyChanges";
import { createElementCommands } from "./commands/elements";
import { createGeometryCommands } from "./commands/geometry";
import { createSelectionCommands } from "./commands/selection";
import { createViewportCommands } from "./commands/viewport";
import { createConnectionState } from "./connectionState";
import { createCullingViewport } from "./culling";
import { createCullPins } from "./cullPins";
import { getDefaultFlowStateProps } from "./defaults";
import { type DragOverlay } from "./dragOverlay";
import { RecordMapFacade } from "./facades";
import type { SolidFlowProps } from "./flowProps";
import { FLOW_PROP_KEYS } from "./flowProps";
import { createFlowReadSurface } from "./flowReadSurface";
import { type FlowCommands } from "./flowState";
import { createGeometryFeed } from "./geometryFeed";
import { createInitialFitView } from "./initialFitView";
import { createMeasurementIngest } from "./measurementIngest";
import { createOverlayRelease } from "./overlayRelease";
import { connectionKey, createLazyConnections } from "./projections/connections";
import { createEdgeBoxes } from "./projections/edgeBoxes";
import { createEdgeLookup } from "./projections/edgeLookup";
import {
  createInternalNodes,
  type EndpointVersions,
  type NodeGeometry,
  type NodeMeasurements,
} from "./projections/internalNodes";
import { createEdgeMarkers } from "./projections/markers";
import { sameIds } from "./projections/mountedIds";
import { createOnScreenIds } from "./projections/onScreenIds";
import { createParentIds } from "./projections/parentIds";
import { createReportedIds } from "./projections/reportedIds";
import { createResolvedEdges, type EdgeEndpoints } from "./projections/resolvedEdges";
import { getSelectedNodesBounds } from "./projections/selectedBounds";
import { propDefaults } from "./propDefaults";
import { createRowIndex } from "./rowIndex";
import { type SelectionOverlay } from "./selectionOverlay";
import { createSeededGraphStores } from "./stores/seeding";

/**
 * DOM- and component-adjacent dependencies injected into the headless graph.
 * Everything is optional so the graph runs fully headless (tests, servers).
 */
export type FlowStateInjections = {
  /** Built-in node renderers merged beneath the user's `nodeTypes`. */
  initialNodeTypes?: NodeTypes | BuiltInNodeTypes;
  /** Built-in edge renderers merged beneath the user's `edgeTypes`. */
  initialEdgeTypes?: EdgeTypes | BuiltInEdgeTypes;
};

const getInitialViewport = (
  fitView: boolean | undefined,
  initialViewport: Viewport | undefined,
  width: number,
  height: number,
  nodeLookup: NodeLookup,
) => {
  if (fitView && !initialViewport && width && height) {
    const bounds = getInternalNodesBounds(nodeLookup, {
      filter: (node) =>
        !!((node.width || node.initialWidth) && (node.height || node.initialHeight)),
    });
    return getViewportForBounds(bounds, width, height, 0.5, 2, 0.1);
  } else {
    return initialViewport ?? { x: 0, y: 0, zoom: 1 };
  }
};

/**
 * The ids of a store array, subscribed to its structure only: enumerating
 * the array is ONE source that changes when a slot or the length does
 * (committed or optimistic), where reading each slot and its id was two per
 * row. The ids are read untracked: a row's id is its identity, never edited
 * in place (a different id is a different row, in a different slot).
 */
const rowIds = (rows: readonly { readonly id: string }[]): string[] => {
  Reflect.ownKeys(rows);
  return untrack(() => rows.map((row) => row.id));
};

/**
 * Plain enumerable getters over a signal-held props object, one per key —
 * merge-compatible (no proxy, no memo) so the merged store stays a plain
 * object with bound getters. See the `store` construction below.
 */
const propGetters = <T extends object, K extends keyof T>(
  source: () => T,
  keys: readonly K[],
): { readonly [P in K]: T[P] } => {
  const out = {} as { [P in K]: T[P] };
  for (const key of keys) {
    Object.defineProperty(out, key, {
      enumerable: true,
      configurable: true,
      get: () => source()[key],
    });
  }
  return out;
};

/**
 * The headless data graph: writable roots, the projection DAG, the internal
 * store surface, and the public FlowState/FlowCommands structs — no DOM, no
 * components. The DOM seams (measurement ingest, media queries, built-in
 * renderer maps) are injected by createSolidFlow; commands invoked by user
 * code may read injected DOM handles (domNode, panZoom) at call time.
 */
export const createFlowState = <NodeType extends Node = Node, EdgeType extends Edge = Edge>(
  props: SolidFlowProps<NodeType, EdgeType>,
  injections: FlowStateInjections = {},
) => {
  // Defaults skip an explicit `undefined` (see propDefaults), as the
  // components do.
  const _props = propDefaults(props, getDefaultFlowStateProps());

  const initialNodeTypes = injections.initialNodeTypes ?? ({} as NodeTypes);
  const initialEdgeTypes = injections.initialEdgeTypes ?? ({} as EdgeTypes);

  /**********************************************************************************/
  /*                                                                                */
  /*                                 Declare Signals                                */
  /*                                                                                */
  /**********************************************************************************/

  // The config-signal is set by SolidFlow to its props.
  const [config, setConfig] = createSignal(_props);

  const ariaLabelConfig = createMemo(() => mergeAriaLabelConfig(config().ariaLabelConfig), {
    name: "ariaLabelConfig",
  });
  const [ariaLiveMessage, setAriaLiveMessage] = createSignal(() => config().ariaLiveMessage);
  const [domNode, setDomNode] = createSignal<HTMLDivElement | null>(null);
  const [dragging, setDragging] = createSignal(false);
  const [elementsSelectable, setElementsSelectable] = createSignal(
    () => config().elementsSelectable,
  );
  // The container size: the `width` / `height` props when given, else the
  // last measured size. A config swap (SolidFlow's `setConfig` in onSettled)
  // re-derives these; without a prop the measured size must survive it, or
  // the culling viewport stays null until the ResizeObserver's first
  // callback and every row mounts before it (#22).
  const [height, setHeight] = createSignal<number>((prev) => config().height ?? prev ?? 0);
  const minZoom = createMemo(() => config().minZoom, { name: "minZoom" });
  const maxZoom = createMemo(() => config().maxZoom, { name: "maxZoom" });
  const [nodesConnectable, setNodesConnectable] = createSignal(() => config().nodesConnectable);
  const [nodesDraggable, setNodesDraggable] = createSignal(() => config().nodesDraggable);
  const [panZoom, setPanZoom] = createSignal<PanZoomInstance | null>(null);
  const [selectionRect, setSelectionRect] = createSignal<SelectionRect | undefined>();
  const [selectionRectMode, setSelectionRectMode] = createSignal<string | undefined>();
  const [snapGrid, setSnapGrid] = createSignal(() => config().snapGrid);
  const translateExtent = createMemo(() => config().translateExtent ?? infiniteExtent, {
    name: "translateExtent",
  });
  const [width, setWidth] = createSignal<number>((prev) => config().width ?? prev ?? 0);

  // Key flags
  const [selectionKeyPressed, setSelectionKeyPressed] = createSignal(false);
  const [multiselectionKeyPressed, setMultiselectionKeyPressed] = createSignal(false);
  const [deleteKeyPressed, setDeleteKeyPressed] = createSignal(false);
  const [panActivationKeyPressed, setPanActivationKeyPressed] = createSignal(false);
  const [zoomActivationKeyPressed, setZoomActivationKeyPressed] = createSignal(false);

  // Graph-membership seeding: the controlled/uncontrolled policy lives in
  // core/stores/seeding.ts (headless-tested); it creates the two writable
  // roots and the reset/late-adoption effects.
  const graph = createSeededGraphStores<NodeType, EdgeType>(props, config);
  const { setNodesStore, setEdgesStore } = graph;

  // The measurements root: DOM-derived per-node state (measured dimensions,
  // handle bounds), written only by the measurement ingest below. Kept apart
  // from the user graph so a controlled nodes-array reset does not wipe
  // measurements (two-root architecture).
  const [measurementsStore, setMeasurementsStore] = createStore<NodeMeasurements>({});

  // Selection sidecar (solid#3085 composition): flow-driven selection, keyed
  // by element id, joined with user rows at read time (core/selectionOverlay).
  // Selection commands write here first and write through to rows best-effort.
  const [selectionOverlay, setSelectionOverlay] = createStore<{
    nodes: SelectionOverlay;
    edges: SelectionOverlay;
  }>({ nodes: {}, edges: {} });

  // Drag-position sidecar (core/dragOverlay.ts): per-frame gesture positions,
  // joined with rows in the internalNodes projection.
  const [dragOverlay, setDragOverlay] = createStore<DragOverlay>({});

  // The adoption pass as a projection: user nodes joined with measurements
  // into internal nodes (absolute positions, z ordering, handle bounds).
  // Replaces the ReactiveMap + mapArray adoption pipeline — no write side.
  // Plain map of every row's absolute rect, maintained by the row derive:
  // gesture starts (connection arm, box selection, minimap partition) read it
  // instead of walking the rows through the store proxies.
  const nodeGeometryFeed = createGeometryFeed<NodeGeometry>("nodeGeometry");
  const nodeGeometry = nodeGeometryFeed.map;
  // Edge culling boxes (projections/edgeBoxes.ts): each edge's endpoint ids,
  // reported by the edge's cold memo or row, boxed over the node rects.
  const edgeEndpointsFeed = createGeometryFeed<EdgeEndpoints>("edgeEndpoints");
  const edgeGeometryFeed = createGeometryFeed<Rect>("edgeGeometry");
  createEdgeBoxes({ nodes: nodeGeometryFeed, endpoints: edgeEndpointsFeed }, edgeGeometryFeed);
  // Each node's endpoint version, filled by the row derive and read by the
  // edge rows (one source per endpoint instead of its geometry leaves).
  const endpointVersions: EndpointVersions = new Map();
  // The selected and unmeasured records, reported by the node and edge rows
  // that already compute both (projections/reportedIds.ts): a presence
  // projection per row re-read the same leaves for every row. Consumers
  // read membership (`Object.keys`, `id in`, `size`, `keys`), never a row.
  const selectedNodes = createReportedIds("selectedNodeIds");
  const selectedEdges = createReportedIds("selectedEdgeIds");
  const unmeasuredNodes = createReportedIds("unmeasuredNodeIds");
  const selectedNodeIds = selectedNodes.record;
  const selectedEdgeIds = selectedEdges.record;
  // Plain sets of the rows pinned against culling by their own state
  // (nodePinned / edgePinned), kept by the row derives: the unmount tier's
  // mounted lists read them instead of every row (#22).
  const nodeCullPins = createCullPins("nodeCullPins");
  const edgeCullPins = createCullPins("edgeCullPins");
  // Rows start cold in the unmount tier (#22), where an off-screen row is
  // never read; read when each row is created. A server render reads every
  // row (nothing culls there), so its rows start hot.
  const lazyRows = () => !isServer && !!config().onlyRenderVisibleElements;
  // Which nodes currently have children (reactive "is parent" answers); the
  // rows read it for `internals.isParent`.
  const parentIds = createParentIds<NodeType>({
    get nodes() {
      return graph.nodesStore;
    },
  });
  const internalNodes = createInternalNodes<NodeType>({
    parentIds,
    endpointVersions,
    reportSelected: selectedNodes.set,
    reportUnmeasured: unmeasuredNodes.set,
    get lazyRows() {
      return lazyRows();
    },
    get nodes() {
      return graph.nodesStore;
    },
    get measurements() {
      return measurementsStore;
    },
    get selectionOverlay() {
      return selectionOverlay.nodes;
    },
    get dragOverlay() {
      return dragOverlay;
    },
    onGeometryChange: nodeGeometryFeed.report,
    reportCullPin: nodeCullPins.set,
    get nodeOrigin() {
      return config().nodeOrigin;
    },
    get nodeExtent() {
      return config().nodeExtent;
    },
    get elevateNodesOnSelect() {
      return config().elevateNodesOnSelect;
    },
    get elevateEdgesOnSelect() {
      return config().elevateEdgesOnSelect;
    },
    get zIndexMode() {
      return config().zIndexMode;
    },
    get onError() {
      return config().onFlowError;
    },
  });

  // Read-only Map view over internalNodes for @xyflow/system interop; reads
  // pass through reactively, so tracked scopes subscribe as before.
  const nodeLookup = new RecordMapFacade<InternalNode<NodeType>>(internalNodes);

  // Seed values, read once at setup: a controlled `viewport` changes later
  // through the effect below.
  const initialViewport = untrack(() =>
    getInitialViewport(
      _props.fitView,
      _props.initialViewport,
      _props.width ?? 0,
      _props.height ?? 0,
      nodeLookup,
    ),
  );

  const [viewportStore, setViewportStore] = createStore<Viewport>(
    untrack(() => _props.viewport) ?? initialViewport,
  );

  // A controlled viewport prop resets the store; when absent, hold the current value
  createEffect(
    () => config().viewport,
    (next) => {
      if (next) setViewportStore(() => next);
    },
    { defer: true, name: "controlledViewportReset" },
  );

  const transform = createMemo(
    () => [viewportStore.x, viewportStore.y, viewportStore.zoom] as Transform,
    { name: "transform" },
  );

  // "All visible nodes measured": the unmeasured record (reported by the
  // rows, above) read as a count. The previous monolithic memo read four
  // leaves of every node (~35k sources @10k) and rebuilt them all on ANY
  // measurement write — every NodeResizer frame (rc.7 HUGE_FAN_IN, bench
  // round 16); an enumeration of the record per measurement batch is O(n)
  // per batch.
  const nodesInitialized = createMemo(
    () => graph.nodesStore.length > 0 && unmeasuredNodes.size() === 0,
    {
      name: "nodesInitialized",
    },
  );

  /**********************************************************************************/
  /*                                                                                */
  /*                                  Declare Store                                 */
  /*                                                                                */
  /**********************************************************************************/

  // The connection gesture's state and the per-handle views of it
  // (core/connectionState.ts, headless-tested).
  const {
    setConnection,
    clickConnectStartHandle,
    setClickConnectStartHandle,
    projected: projectedConnection,
    fromHandle: connectionFromHandle,
    targetByHandle: connectionTargetByHandle,
    originByHandle: connectionOriginByHandle,
    cancel: cancelConnection,
  } = createConnectionState<NodeType>({ transform });

  // B3 (audit): merged renderer maps memoized — the getters below allocated
  // a fresh object PER READ, and every wrapper reads them twice per row.
  const mergedNodeTypes = createMemo(() => ({ ...initialNodeTypes, ...config().nodeTypes }), {
    name: "mergedNodeTypes",
  });
  const mergedEdgeTypes = createMemo(() => ({ ...initialEdgeTypes, ...config().edgeTypes }), {
    name: "mergedEdgeTypes",
  });
  // B5 (audit): selection views memoized — the getters scanned and allocated
  // per read; consumers now share one array identity per selection change.
  // The view memos read the selected records' keys (membership-level
  // subscription, see above) and resolve rows through the lookups.
  // Id index over the edges store (a core projection, no write side). The
  // selected-edges view below resolves rows through it and computes on
  // creation, so it is declared first: a seeded `selected: true` edge
  // otherwise reads it before initialization.
  const edgeLookup = createEdgeLookup<EdgeType>({
    get edges() {
      return graph.edgesStore;
    },
  });
  // The node view and the bounds are LAZY: a memo is eager by default and
  // would rebuild these O(selected) results on every selection write even
  // with no reader (a zoomed-out box selection rewrites 6,500 selected nodes
  // per move; the bounds re-ran on every drag frame of a selected node).
  // Lazy ones compute on read and stay live while observed. The edge view
  // stays eager: drag start used to read it (unselectNodesAndEdges, ~23 ms
  // cold at 10k edges, bench round 59), and with that read gone (4de3d19)
  // making it lazy measured slower on rc.21 (bench round 76: box selection
  // 76 -> 87 ms, select all 282 -> 300, deselect all 252 -> 260; arms
  // lazy-base / lazy-edges). A lazy view must not be read while the flow is
  // disposed (see unselectNodesAndEdges).
  const selectedNodesView = createMemo(
    () =>
      selectedNodes
        .keys()
        .map((id) => nodeLookup.get(id)?.internals.userNode)
        .filter((node): node is NodeType => node !== undefined),
    { name: "selectedNodesView", lazy: true },
  );
  const selectedEdgesView = createMemo(
    () =>
      selectedEdges
        .keys()
        .map((id) => edgeLookup[id])
        .filter((edge): edge is EdgeType => edge !== undefined),
    { name: "selectedEdgesView" },
  );
  // Selection-wrapper box: O(selected) PLAIN reads of the row derive's
  // geometry map, re-run on the feed's tick (NodeSelection renders it; see
  // projections/selectedBounds.ts).
  const selectedNodesBounds = createMemo(
    () => {
      // The tick is tracked only while something is selected: with an empty
      // selection a drag frame must not wake this memo at all.
      if (selectedNodes.size() > 0) nodeGeometryFeed.changes();
      return getSelectedNodesBounds(selectedNodes.keys(), nodeGeometry);
    },
    { name: "selectedNodesBounds", lazy: true },
  );

  // The config-backed keys are PLAIN getters over the config signal. Passing
  // `config` itself as a merge source made merge wrap it in a memo, and every
  // store read then pulled that memo — which marks the dirty heap first
  // (`read -> markHeap`). During a 10k mount, with thousands of pending row
  // computations in the heap, that was ~5s of a 12s mount (profile, bench
  // round 17). Plain getters read the signal directly: no heap marking.
  const store = merge({ width: 0, height: 0 }, propGetters(config, FLOW_PROP_KEYS), {
    get ariaLabelConfig() {
      return ariaLabelConfig();
    },
    get ariaLiveMessage() {
      return ariaLiveMessage();
    },
    get clickConnectStartHandle() {
      return clickConnectStartHandle();
    },
    get connection() {
      return projectedConnection();
    },
    get connectionFromHandle() {
      return connectionFromHandle();
    },
    get connectionTargetByHandle() {
      return connectionTargetByHandle;
    },
    get connectionOriginByHandle() {
      return connectionOriginByHandle;
    },
    get domNode() {
      return domNode();
    },
    get dragging() {
      return dragging();
    },
    get edgeTypes() {
      return mergedEdgeTypes() as EdgeTypes;
    },
    get elementsSelectable() {
      return elementsSelectable();
    },
    get height() {
      return height();
    },
    get lib() {
      /*
       * Made this a derived store get value to prevent overwriting the value. This value is crucial
       * for the underlying @xyflow/system library to identify elements as this is the prefix we use
       * for all the CSS class names across the library.
       */
      return "solid" as const;
    },
    get onError() {
      return config().onFlowError;
    },
    get maxZoom() {
      return maxZoom();
    },
    get minZoom() {
      return minZoom();
    },
    get edges(): EdgeType[] {
      return graph.edgesStore;
    },
    get nodes(): NodeType[] {
      return graph.nodesStore;
    },
    get nodesConnectable() {
      return nodesConnectable();
    },
    get nodesDraggable() {
      return nodesDraggable();
    },
    get nodeTypes() {
      return mergedNodeTypes() as NodeTypes;
    },
    get panZoom() {
      return panZoom();
    },
    get selectedNodes() {
      return selectedNodesView();
    },
    get selectedEdges() {
      return selectedEdgesView();
    },
    get selectionRect() {
      return selectionRect();
    },
    get selectionRectMode() {
      return selectionRectMode();
    },
    get snapGrid() {
      return snapGrid();
    },
    get viewport() {
      return viewportStore;
    },
    get viewportInitialized() {
      return panZoom() !== null;
    },
    get nodesInitialized() {
      return nodesInitialized();
    },
    get visibleEdgeIds() {
      return visibleEdgeIds();
    },
    get visibleNodeIds() {
      return visibleNodeIds();
    },
    get cullingViewport() {
      return cullingViewport();
    },
    get cullingActive() {
      return cullingActive();
    },
    get transform() {
      return transform();
    },
    get translateExtent() {
      return translateExtent();
    },
    get width() {
      return width();
    },

    // key press flags
    get selectionKeyPressed() {
      return selectionKeyPressed();
    },
    get multiselectionKeyPressed() {
      return multiselectionKeyPressed();
    },
    get deleteKeyPressed() {
      return deleteKeyPressed();
    },
    get panActivationKeyPressed() {
      return panActivationKeyPressed();
    },
    get zoomActivationKeyPressed() {
      return zoomActivationKeyPressed();
    },
  });

  /**********************************************************************************/
  /*                                                                                */
  /*                               Visible Nodes/Edges                              */
  /*                                                                                */
  /**********************************************************************************/

  // The #15 culling viewport: quantized/overscanned flow-space rect, null
  // while the container is unmeasured. Two consumers, both through the
  // on-screen membership below: per-element culled memos in
  // NodeWrapper/EdgeWrapper (always-on CSS tier), and the renderers'
  // mounted lists (opt-in onlyRenderVisibleElements tier, createMountedIds).
  const viewportRect = createCullingViewport({
    get width() {
      return store.width;
    },
    get height() {
      return store.height;
    },
    get transform() {
      return transform();
    },
  });
  // Culling is a DOM-viewport concern: without a mounted container there is
  // nothing to be off-screen of. On the server this keeps every element in
  // the markup and visible (edges would otherwise render hidden — the
  // on-screen pass never runs there); on the client the container mounts
  // before it is measured, so this adds no extra flip to the row memos.
  const cullingViewport = createMemo(() => (domNode() ? viewportRect() : null), {
    name: "cullingViewport",
  });
  // Equality-cut flag for the row rules: rows must not subscribe to the
  // viewport itself (every quantization step would wake all 20k of them).
  const cullingActive = createMemo(() => cullingViewport() !== null, { name: "cullingActive" });
  // On-screen membership, computed once per viewport step / geometry change
  // from the plain geometry maps; each row reads its own boolean signal
  // (see projections/onScreenIds.ts).
  const onScreenNodeIds = createOnScreenIds(
    {
      geometry: nodeGeometry,
      get cullingViewport() {
        return cullingViewport();
      },
      changes: nodeGeometryFeed.changes,
      takeChanged: nodeGeometryFeed.takeChanged,
    },
    "onScreenNodeIds",
  );
  const onScreenEdgeIds = createOnScreenIds(
    {
      geometry: edgeGeometryFeed.map,
      get cullingViewport() {
        return cullingViewport();
      },
      changes: edgeGeometryFeed.changes,
      takeChanged: edgeGeometryFeed.takeChanged,
    },
    "onScreenEdgeIds",
  );

  // Structural read only (record keys = node ids): row-level changes — e.g.
  // the dragged node's row rebuilding every move — must not re-run this.
  // Always the FULL id list: the CSS tier hides elements without changing
  // membership, and the opt-in unmount tier gates per row INSIDE the
  // renderer's <For> (a Show around each wrapper) so this list stays stable.
  // Membership from the seeded (user-facing) store, NOT the projection
  // record: a derived record's ENUMERATION does not surface an optimistic
  // membership edit mid-action, while direct row reads pierce the overlay
  // (#3085; spike 30). Renderers guard per-row against not-yet-materialized
  // projection rows.
  // Value-equal: a write that replaces rows but keeps their ids (a measuring
  // pass writing back into a controlled array) keeps the list, so the
  // renderer, the row index and the measurement GC do not re-run.
  const visibleNodeIds = createMemo(() => rowIds(graph.nodesStore), {
    equals: sameIds,
    name: "visibleNodeIds",
  });
  // Membership-cadence id → index maps for the per-frame writers.
  const nodeIndex = createRowIndex<NodeType>(visibleNodeIds);

  // Edge-derived indexes (core projections): fully derived from the edges
  // store — no write side, no GC, no adoption pipeline. edgeLookup is
  // declared above with the selection views that read it. The connection
  // index is built on its first read (see createLazyConnections).
  const connections = createLazyConnections<EdgeType>({
    get edges() {
      return store.edges;
    },
  });

  // The unique edge markers (projections/markers.ts), reported by the edge
  // rows; MarkerDefinition renders the list.
  const edgeMarkers = createEdgeMarkers({
    get id() {
      return store.id;
    },
    get defaultColor() {
      return store.defaultMarkerColor;
    },
    get defaultMarkerStart() {
      return store.defaultEdgeOptions.markerStart;
    },
    get defaultMarkerEnd() {
      return store.defaultEdgeOptions.markerEnd;
    },
  });

  // Edge layout join (core projection): id-keyed record, row identity stable
  // across derive re-runs. Replaces the mapArray layout effect + ReactiveMap.
  const resolvedEdges = createResolvedEdges<NodeType, EdgeType>({
    markers: edgeMarkers,
    reportSelected: selectedEdges.set,
    reportEndpoints: edgeEndpointsFeed.report,
    get lazyRows() {
      return lazyRows();
    },
    reportCullPin: edgeCullPins.set,
    endpointVersion: (id) => endpointVersions.get(id)?.endpoint,
    get selectionOverlay() {
      return selectionOverlay.edges;
    },
    get edges() {
      return store.edges;
    },
    get connectionMode() {
      return store.connectionMode;
    },
    get defaultEdgeOptions() {
      return store.defaultEdgeOptions;
    },
    get elevateEdgesOnSelect() {
      return store.elevateEdgesOnSelect;
    },
    get zIndexMode() {
      return store.zIndexMode;
    },
    get onError() {
      return store.onError;
    },
    nodeLookup,
  });

  // Same membership-vs-layout split as visibleNodeIds; unresolved edges are
  // filtered by the renderer's per-row guard (their resolved row is null).
  const visibleEdgeIds = createMemo(() => rowIds(graph.edgesStore), {
    equals: sameIds,
    name: "visibleEdgeIds",
  });
  const edgeIndex = createRowIndex<EdgeType>(visibleEdgeIds);

  // Named for what it returns: the RESOLVED row (endpoints and geometry joined in).
  // Raw user edges live in `edgeLookup` — near-identical names once made
  // this a shape trap (audit D2).
  // `in` guard: subscribe even while the key is absent, so a caller waiting
  // on an edge (the renderer's mount guard) re-runs when it lands; a present
  // edge's read goes through its row store (created by this read in the
  // unmount tier), so a null row wakes the caller when it resolves.
  const getResolvedEdge = (id: string) => (id in resolvedEdges ? resolvedEdges[id] : undefined);

  /**********************************************************************************/
  /*                                                                                */
  /*                                     Methods                                    */
  /*                                                                                */
  /**********************************************************************************/

  // ── viewport command group (core/commands/viewport.ts): camera movement
  // and coordinate conversion ──
  const viewportCommands = createViewportCommands<NodeType, EdgeType>({
    store,
    nodeLookup,
    defaultFitViewOptions: () => config().fitViewOptions,
  });
  const { fitView, zoomIn, zoomOut, setCenter, panBy } = viewportCommands;

  const resetStoreValues = () => {
    // NOTE: should we reset to the config()-values instead?
    setDragging(false);
    setSelectionRect(undefined);
    setSelectionRectMode(undefined);
    setSelectionKeyPressed(false);
    setMultiselectionKeyPressed(false);
    setDeleteKeyPressed(false);
    setPanActivationKeyPressed(false);
    setZoomActivationKeyPressed(false);
    cancelConnection();
    setClickConnectStartHandle(undefined);
    setViewportStore(() => config().initialViewport ?? { x: 0, y: 0, zoom: 1 });
    setAriaLiveMessage("");
    setSnapGrid(undefined);
  };

  // ── onNodesChange / onEdgesChange (core/changes.ts): the writers below
  // branch on them; the appliers are registered once the writers exist ──
  const changes = createFlowChanges<NodeType, EdgeType>(store);

  // ── element command group (core/commands/elements.ts): structural and
  // field mutations of nodes/edges, plus the gesture-driven writers ──
  const elementCommands = createElementCommands<NodeType, EdgeType>({
    store,
    setNodesStore,
    setEdgesStore,
    setSelectionOverlay,
    setDragOverlay,
    nodeLookup,
    nodeIndex,
    edgeIndex,
    // Presence check only — referencing the store proxy is not a row read,
    // so a still-pending async-seeded store is safe here.
    controlledEdges: () => untrack(() => config().edges) !== undefined,
    changes,
  });
  const { addEdge, updateNodePositions } = elementCommands;

  // ── measurement ingest (core/measurementIngest.ts): DOM-pass writes into
  // the data graph + the measurements GC effect ──
  const { applyMeasurementWrites, applyNodeChanges, writeNodeChanges } =
    createMeasurementIngest<NodeType>({
      setMeasurementsStore,
      setNodesStore,
      nodeIds: visibleNodeIds,
      nodeIndex,
      nodeChanges: changes.nodes,
    });

  // The DOM measuring pass is registered by the wiring layer (createSolidFlow)
  // via setMeasureRequester: core names the nodes to re-measure, the wiring
  // resolves their elements. Headless usage leaves it a no-op.
  let requestMeasure: (ids: readonly string[]) => void = () => {};
  const setMeasureRequester = (fn: (ids: readonly string[]) => void) => {
    requestMeasure = fn;
  };

  const stableSetViewport = (viewport: Viewport) => setViewportStore(() => viewport);

  // ── selection command group (core/commands/selection.ts) ──
  const {
    unselectNodesAndEdges,
    addSelectedNodes,
    addSelectedEdges,
    handleNodeSelection,
    handleEdgeSelection,
    moveSelectedNodes,
    applySelectionDelta,
    writeSelectionDelta,
  } = createSelectionCommands<NodeType, EdgeType>({
    store,
    setNodesStore,
    setEdgesStore,
    setSelectionRect,
    setSelectionRectMode,
    nodeLookup,
    edgeLookup,
    updateNodePositions,
    selectionOverlay,
    setSelectionOverlay,
    selectedNodeIds,
    selectedEdgeIds,
    nodeIndex,
    edgeIndex,
    changes,
  });

  changes.setAppliers(
    createChangeAppliers<NodeType, EdgeType>({
      ...elementCommands.raw,
      writeNodeChanges,
      writeSelectionDelta,
    }),
  );

  // ── overlay release (core/overlayRelease.ts): confirm-then-release
  // lifecycle for the selection and drag sidecars ──
  createOverlayRelease({
    selectionOverlay,
    setSelectionOverlay,
    dragOverlay,
    setDragOverlay,
    nodeLookup,
    hasEdge: (id) => id in edgeLookup,
  });

  const reset = () => {
    resetStoreValues();
    unselectNodesAndEdges();
  };

  /**********************************************************************************/
  /*                                                                                */
  /*                           FlowState / FlowCommands                             */
  /*                                                                                */
  /**********************************************************************************/

  // The public read surface (core/flowReadSurface.ts): stable `flow` and
  // `flow.selection` identities forwarding to the store.
  const flow = createFlowReadSurface<NodeType, EdgeType>(store, internalNodes, connections);

  // The public write surface. Implementations live in the command groups
  // (core/commands/*); this struct is the canonical capability surface and
  // hooks stay aliases.
  const geometryCommands = createGeometryCommands<NodeType, EdgeType>({
    store,
    nodeLookup,
    geometry: nodeGeometry,
    nodeIndex,
  });

  const commands: FlowCommands<NodeType, EdgeType> = {
    fitView: viewportCommands.fitView,
    fitBounds: viewportCommands.fitBounds,
    zoomIn,
    zoomOut,
    setZoom: viewportCommands.setZoom,
    setCenter,
    setViewport: viewportCommands.setViewport,
    panBy,
    screenToFlowPosition: viewportCommands.screenToFlowPosition,
    flowToScreenPosition: viewportCommands.flowToScreenPosition,
    addNodes: elementCommands.addNodes,
    addEdges: elementCommands.addEdges,
    setNodes: setNodesStore,
    setEdges: setEdgesStore,
    updateNode: elementCommands.updateNode,
    updateNodeData: elementCommands.updateNodeData,
    // @xyflow/system 1.0's changeParentNode computes the position under the
    // new parent (origin-corrected) and hands it back for the write.
    changeParent: (nodeId, parentId) =>
      changeParentNode(nodeId, nodeLookup, parentId, store.nodeOrigin, (change) =>
        elementCommands.updateNode(change.nodeId, (node) => ({
          ...node,
          parentId: change.parentId ?? undefined,
          position: { x: change.x, y: change.y },
        })),
      ),
    updateEdge: elementCommands.updateEdge,
    deleteElements: elementCommands.deleteElements,
    getIntersectingNodes: geometryCommands.getIntersectingNodes,
    isNodeIntersecting: geometryCommands.isNodeIntersecting,
    getNodesBounds: geometryCommands.getNodesBounds,
    getNodeConnections: ({ nodeId, type, handleId }) => {
      const record = connections[connectionKey(nodeId, type, handleId)];
      return record ? Object.values(record).map((connection) => ({ ...connection })) : [];
    },
    updateNodeInternals: (id) => requestMeasure(Array.isArray(id) ? id : [id]),
    toObject: elementCommands.toObject,
  };

  /**********************************************************************************/
  /*                                                                                */
  /*                                     Effects                                    */
  /*                                                                                */
  /**********************************************************************************/

  // The `fitView` prop's initial fit (core/initialFitView.ts): once the
  // first measuring pass and the container are both in, whichever is last.
  const initialFitView = createInitialFitView({
    ready: () => Boolean(width() && height() && panZoom()),
    fitView: () => fitView(),
  });

  // External system: keep the d3 zoom transform in sync with the viewport
  // store. The leaves are read in the compute so deep writes retrigger.
  createEffect(
    () => ({
      panZoom: store.panZoom,
      viewport: { x: store.viewport.x, y: store.viewport.y, zoom: store.viewport.zoom },
    }),
    ({ panZoom, viewport }) => {
      panZoom?.syncViewport(viewport);
    },
    { name: "viewportSync" },
  );

  // panZoom is part of each compute: the instance lands after mount and each
  // new instance must receive the current values.
  createEffect(
    () => ({ panZoom: panZoom(), extent: [store.minZoom, store.maxZoom] as [number, number] }),
    ({ panZoom, extent }) => {
      panZoom?.setScaleExtent(extent);
    },
    { name: "scaleExtentSync" },
  );

  createEffect(
    () => ({ panZoom: panZoom(), extent: store.translateExtent }),
    ({ panZoom, extent }) => {
      panZoom?.setTranslateExtent(extent);
    },
    { name: "translateExtentSync" },
  );

  return {
    store,
    /** onNodesChange / onEdgesChange routing (core/changes.ts). */
    changes,
    flow,
    commands,
    internalNodes,
    resolvedEdges,
    nodeLookup,
    edgeLookup,
    parentIds,
    connections,
    selectedNodesBounds,
    selectedNodeIds,
    selectedEdgeIds,
    dragOverlay,
    nodeGeometry,
    /** Ticks on every row geometry report (the minimap re-samples on it). */
    nodeGeometryChanges: nodeGeometryFeed.changes,
    onScreenNodeIds,
    onScreenEdgeIds,
    /** The unique edge markers, sorted by id (MarkerDefinition). */
    markers: edgeMarkers.list,
    nodeCullPins,
    edgeCullPins,
    actions: {
      getResolvedEdge,
      armInitialFitView: initialFitView.arm,
      applyMeasurementWrites,
      applyNodeChanges,
      markInitialNodesMeasured: initialFitView.markNodesMeasured,
      setMeasureRequester,
      setAriaLiveMessage,
      setClickConnectStartHandle,
      setConfig,
      setConnection,
      setDeleteKeyPressed,
      setDomNode,
      setDragging,
      setEdges: setEdgesStore,
      setElementsSelectable,
      setHeight,
      setMultiselectionKeyPressed,
      setNodes: setNodesStore,
      setNodesConnectable,
      setNodesDraggable,
      setPanActivationKeyPressed,
      setPanZoom,
      setSelectionKeyPressed,
      setSelectionRect,
      setSelectionRectMode,
      setViewport: stableSetViewport,
      setWidth,
      setZoomActivationKeyPressed,

      addEdge,
      updateNodePositions,
      zoomIn,
      zoomOut,
      fitView,
      setCenter,

      unselectNodesAndEdges,
      addSelectedNodes,
      applySelectionDelta,
      addSelectedEdges,
      handleNodeSelection,
      handleEdgeSelection,
      moveSelectedNodes,
      panBy,

      cancelConnection,
      reset,
    } as const,
  } as const;
};
