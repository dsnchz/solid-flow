import { isServer } from "@solidjs/web";
import {
  $PROXY,
  createEffect,
  createSignal,
  createStore,
  DEV,
  isPending,
  type StoreSetter,
  untrack,
} from "solid-js";

import type { Edge, Node } from "@/types";

import { seedNodeRow } from "../nodeSeed";
import { ownSetterOf } from "./ownSetter";

/** A seed handed from an adoption effect's compute to its effect, which empties it. */
type SeedBox<T> = { rows: T[] | undefined };

/**
 * The graph-membership slice of the flow's props: the two controlled axes
 * and their uncontrolled counterparts. Expressed structurally so the
 * headless tests can supply plain objects.
 */
export type GraphSeedSource<NodeType extends Node = Node, EdgeType extends Edge = Edge> = {
  readonly nodes?: readonly NodeType[];
  readonly edges?: readonly EdgeType[];
  readonly defaultNodes?: readonly NodeType[];
  readonly defaultEdges?: readonly EdgeType[];
};

const isStore = (rows: object): boolean => $PROXY in rows;

/** Makes `rows` hold what `next` does, writing only the slots that differ. */
const replaceRows = <T>(rows: T[], next: readonly T[]) => {
  for (let i = 0; i < next.length; i++) if (rows[i] !== next[i]) rows[i] = next[i]!;
  if (rows.length !== next.length) rows.length = next.length;
};

/**
 * The rows of `from` and a setter for them. A store is held inside one of our
 * own, where it stays itself: reads follow it and writes land in it, whatever
 * kind it is. (`createStore(from)` did the same up to Solid 2.0.4; since 2.0.5
 * it makes an unconnected copy of an async, derived or optimistic store.)
 */
const storeOver = <T extends object>(from: T[]) => {
  // Nothing writes on the server, where asking a pending store what it is suspends.
  if (isServer || !isStore(from)) {
    const [rows, setRows] = createStore<T[]>(from);
    return { from, rows, setRows };
  }
  const own = ownSetterOf(from);
  if (own) return { from, rows: from, setRows: own };
  const [held, setHeld] = createStore({ rows: from });
  const setRows: StoreSetter<T[]> = (write) =>
    setHeld((draft) => {
      const next = write(draft.rows);
      if (next !== undefined && next !== draft.rows) replaceRows(draft.rows, next);
    });
  return { from, rows: untrack(() => held.rows), setRows };
};

/**
 * One axis' rows, and the store behind them. A store created over the user's
 * store writes through to it, which is the controlled contract (moves,
 * `addNodes`, deletions reach the user's store). That holds only for the store
 * it was created over: rows put into an existing one are copied by slot, so
 * its membership writes stay in the flow, and the user's next write undoes
 * them. A user store that arrives later (every flow in a SolidFlowProvider,
 * a `nodes` prop that switches stores) therefore replaces the store behind
 * the axis; writing it into the one before would also overwrite that store,
 * which is the user's too.
 */
const createAxis = <T extends object>(seed: T[]) => {
  const [backing, setBacking] = createSignal(storeOver(seed));
  const setRows: StoreSetter<T[]> = (write) => untrack(backing).setRows(write);
  return {
    rows: () => backing().rows,
    setRows,
    adopt: (next: T[]) => {
      const { from } = untrack(backing);
      if (isStore(next) || isStore(from)) {
        // The same store needs nothing: its rows are read live.
        if (from !== next) setBacking(storeOver(next));
      } else setRows(() => next);
    },
  } as const;
};

/**
 * The controlled/uncontrolled seeding policy — the subtlest contract in the
 * library, extracted so it is headless-testable (WP3).
 *
 * Controlled vs uncontrolled, PER AXIS (React Flow defaultNodes/defaultEdges
 * parity). Controlled: the user's array/store owns membership and the reset
 * effects below track it. Uncontrolled: defaults seed the flow-owned store
 * once and commands/completed connections own membership (they already write
 * these stores; the only controlled-mode difference is that a re-seed
 * clobbers them). Mode is observable as `config().nodes !== undefined` —
 * nodes/edges deliberately have NO merged default, so absence survives the
 * prop merges. A provider-created flow starts with neither and adopts
 * whichever axis the inner SolidFlow supplies via setConfig (controlled
 * arrays through the reset effects; defaults through the one-shot adoption
 * effect).
 *
 * The stores are plain writable stores, NOT the projection form of
 * createStore: deriving from a store-proxy source rewraps every element on
 * structural writes, so a single addEdge/addNode would churn all row
 * identities and recreate the whole mapArray pipeline (verified empirically
 * on rc.1). Defaults are shallow-copied: the flow owns membership of its
 * store and must not splice the caller's array (runtime fields still write
 * onto the shared row objects, same as controlled mode).
 */
export const createSeededGraphStores = <NodeType extends Node = Node, EdgeType extends Edge = Edge>(
  props: GraphSeedSource<NodeType, EdgeType>,
  config: () => GraphSeedSource<NodeType, EdgeType>,
) => {
  // The controlled seed, read ONCE and deliberately untracked: a later
  // change arrives through the reset effects below, which track config().
  // Unmarked, each read of a signal-backed prop is a STRICT_READ_UNTRACKED.
  const seedNodes = untrack(() => props.nodes);
  const seedEdges = untrack(() => props.edges);

  if (DEV && seedNodes !== undefined && props.defaultNodes !== undefined) {
    console.warn(
      "[solid-flow] Both `nodes` and `defaultNodes` were supplied; `nodes` wins and the flow is controlled. Pass one or the other.",
    );
  }
  if (DEV && seedEdges !== undefined && props.defaultEdges !== undefined) {
    console.warn(
      "[solid-flow] Both `edges` and `defaultEdges` were supplied; `edges` wins and the flow is controlled. Pass one or the other.",
    );
  }

  // Defaults may come from an async-seeded store ("seed the flow from server
  // truth"). Component setup is untracked, so reading pending rows here is a
  // hard error — probe with isPending (the contract-blessed non-reading
  // check) and hand a pending seed to the one-shot adoption effect below,
  // whose tracked compute holds on NotReadyError and adopts on settle.
  // Even the prop GETTER is a pending read when the default comes from an
  // async store, so every access — including undefined-checks — must happen
  // inside isPending's accessor (absent prop -> accessor returns undefined
  // -> not pending) or behind a short-circuit that skips it while pending.
  const nodeDefaultsPending =
    seedNodes === undefined && isPending(() => props.defaultNodes?.length);
  const edgeDefaultsPending =
    seedEdges === undefined && isPending(() => props.defaultEdges?.length);

  // Uncontrolled seeds are copied ROW by row (shallow): the flow owns its
  // draft, so flow writes must never land on the caller's objects — which
  // may be another store's row proxies (the draft-then-commit pattern seeds
  // from an async server store). Controlled axes keep the user's proxy: there
  // write-through IS the contract.
  const copyRows = <T extends object>(rows: readonly T[] | undefined): T[] =>
    (rows ?? []).map((row) => ({ ...row }));
  // Drag and resize write x/y in place. A shallow copy alone would
  // still write through a position proxy supplied by defaultNodes.
  // Uncontrolled node rows leave the copy with `measured` seeded (see
  // core/nodeSeed.ts); controlled rows are the user's own objects and
  // are seeded by the node store factories instead.
  const copyNodeRows = (rows: readonly NodeType[] | undefined): NodeType[] =>
    (rows ?? []).map((row) => seedNodeRow({ ...row, position: { ...row.position } }));
  const nodesAxis = createAxis<NodeType>(
    (seedNodes ?? (nodeDefaultsPending ? [] : copyNodeRows(props.defaultNodes))) as NodeType[],
  );
  const edgesAxis = createAxis<EdgeType>(
    (seedEdges ?? (edgeDefaultsPending ? [] : copyRows(props.defaultEdges))) as EdgeType[],
  );

  // Whether each axis has consumed its one-time seed (from either prop).
  // A provider-created flow (via setConfig) or a pending async default can
  // still adopt later, through the one-shot adoption effect.
  let nodeSeedAdopted =
    seedNodes !== undefined || (!nodeDefaultsPending && props.defaultNodes !== undefined);
  let edgeSeedAdopted =
    seedEdges !== undefined || (!edgeDefaultsPending && props.defaultEdges !== undefined);

  // An undefined axis is uncontrolled (or a provider flow not yet adopted):
  // never re-seed it — defaults are initial-only by contract, and a re-seed
  // here would clobber flow-owned membership. A provider flow adopting a
  // controlled axis flips undefined -> array here and seeds through the same
  // path. The `{ next }` wrapper defeats the effect's equals check — a
  // store-proxy's identity is stable even when its contents changed, and the
  // per-element reads make the tracking STRUCTURAL (length + slot identity),
  // so wholesale replacement through a stable proxy still re-seeds.
  createEffect(
    () => {
      const next = config().nodes as NodeType[] | undefined;
      if (next) for (const node of next) void node;
      return { next };
    },
    ({ next }) => {
      if (!next) return;
      nodeSeedAdopted = true;
      nodesAxis.adopt(next);
    },
    { defer: true, name: "controlledNodesReset" },
  );
  createEffect(
    () => {
      const next = config().edges as EdgeType[] | undefined;
      if (next) for (const edge of next) void edge;
      return { next };
    },
    ({ next }) => {
      if (!next) return;
      edgeSeedAdopted = true;
      edgesAxis.adopt(next);
    },
    { defer: true, name: "controlledEdgesReset" },
  );

  // One-shot late adoption of DEFAULTS, one effect per axis. Two callers:
  // provider-created flows (defaults arrive via setConfig after the provider
  // seeded the store) and async defaults (pending at setup — the compute's
  // read throws NotReadyError, the effect holds, and adoption happens on
  // settle). Not deferred: a pending-at-mount default needs its initial run.
  // Each axis adopts at most once, and never over a controlled axis.
  // The compute hands the copied seed over in a BOX the effect empties: an
  // effect keeps its last computed value for its lifetime, so returning the
  // array itself pinned every seeded row (and its store target) after the
  // rows were deleted from the flow — the largest library-side retention in
  // the heap attribution (bench round 19).
  createEffect(
    (): SeedBox<NodeType> | undefined => {
      const defaultNodes = config().defaultNodes;
      // Copy in the COMPUTE: row reads must happen in a tracking scope (the
      // body is untracked, and a pending source must throw HERE to hold).
      return defaultNodes ? { rows: copyNodeRows(defaultNodes) } : undefined;
    },
    (box) => {
      const rows = box?.rows;
      if (box) box.rows = undefined;
      if (rows && !nodeSeedAdopted && untrack(() => config().nodes) === undefined) {
        nodeSeedAdopted = true;
        nodesAxis.setRows(() => rows);
      }
    },
    { name: "defaultNodesAdoption" },
  );
  createEffect(
    (): SeedBox<EdgeType> | undefined => {
      const defaultEdges = config().defaultEdges;
      return defaultEdges ? { rows: copyRows(defaultEdges) } : undefined;
    },
    (box) => {
      const rows = box?.rows;
      if (box) box.rows = undefined;
      if (rows && !edgeSeedAdopted && untrack(() => config().edges) === undefined) {
        edgeSeedAdopted = true;
        edgesAxis.setRows(() => rows);
      }
    },
    { name: "defaultEdgesAdoption" },
  );

  // Getters: the store behind an axis can change, so read it where it is used.
  return {
    get nodesStore() {
      return nodesAxis.rows();
    },
    setNodesStore: nodesAxis.setRows,
    get edgesStore() {
      return edgesAxis.rows();
    },
    setEdgesStore: edgesAxis.setRows,
  } as const;
};
