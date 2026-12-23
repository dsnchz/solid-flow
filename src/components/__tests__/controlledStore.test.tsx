import { render } from "@solidjs/testing-library";
import { createSignal, createStore, type Store, type StoreSetter } from "solid-js";
import { describe, expect, it } from "vitest";

import { settle } from "@/__tests__/settle";
import { useInternalSolidFlow } from "@/contexts";
import { useSolidFlow } from "@/hooks/useSolidFlow";
import type { Edge, Node } from "@/types";

import { SolidFlow } from "../SolidFlow";
import { SolidFlowProvider } from "../SolidFlowProvider";

// The controlled contract, asserted on the CALLER's stores. `flow.nodes` and
// the DOM are the flow's side: they can look right while the store the app
// passed was never written, and then its next write brings a deleted node back.

const makeNode = (id: string, x = 0): Node => ({
  id,
  position: { x, y: 0 },
  data: { label: id },
  width: 100,
  height: 40,
});
const threeNodes = () => [makeNode("a"), makeNode("b", 200), makeNode("c", 400)];
const twoEdges = (): Edge[] => [
  { id: "ab", source: "a", target: "b" },
  { id: "bc", source: "b", target: "c" },
];

type AppStore<T> = readonly [Store<T[]>, StoreSetter<T[]>];
type Graph = { readonly nodes: AppStore<Node>; readonly edges: AppStore<Edge> };

const plain = (): Graph => ({
  nodes: createStore(threeNodes()),
  edges: createStore(twoEdges()),
});
const loaded = (): Graph => ({
  nodes: createStore(async () => threeNodes(), [] as Node[]),
  edges: createStore(async () => twoEdges(), [] as Edge[]),
});

const ids = (rows: readonly { readonly id: string }[]) => rows.map(({ id }) => id);

const mount = async (make: () => Graph, options: { provider: boolean; intercept?: boolean }) => {
  let graph!: Graph;
  let commands!: ReturnType<typeof useSolidFlow>;
  let internal!: ReturnType<typeof useInternalSolidFlow>;
  let show!: (next: Graph) => void;
  const Probe = () => {
    commands = useSolidFlow();
    internal = useInternalSolidFlow();
    return null;
  };
  const App = () => {
    graph = make();
    const [shown, setShown] = createSignal(graph);
    show = (next) => setShown(() => next);
    return (
      <SolidFlow
        nodes={shown().nodes[0]}
        edges={shown().edges[0]}
        onNodesChange={options.intercept ? () => {} : undefined}
        onEdgesChange={options.intercept ? () => {} : undefined}
        width={800}
        height={600}
      >
        <Probe />
      </SolidFlow>
    );
  };
  const { container } = render(() =>
    options.provider ? (
      <SolidFlowProvider>
        <App />
      </SolidFlowProvider>
    ) : (
      <App />
    ),
  );
  await settle();
  const onScreen = () =>
    [...container.querySelectorAll<HTMLElement>(".solid-flow__node")].map((el) => el.dataset.id);
  return { graph, commands, internal, show, onScreen };
};

describe.each([
  { name: "SolidFlow alone", provider: false },
  { name: "SolidFlow in a SolidFlowProvider", provider: true },
])("the app's stores: $name", ({ provider }) => {
  describe.each([
    { source: "a store", make: plain },
    { source: "an async store", make: loaded },
  ])("$source", ({ make }) => {
    it.each([{ intercept: false }, { intercept: true }])(
      "the delete key removes the node for good (onNodesChange: $intercept)",
      async ({ intercept }) => {
        const { graph, commands, onScreen } = await mount(make, {
          provider,
          intercept,
        });
        commands.updateNode("a", { selected: true });
        await settle();
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace" }));
        await settle();
        expect(ids(graph.nodes[0])).toEqual(["b", "c"]);
        expect(ids(graph.edges[0])).toEqual(["bc"]);

        // The app's next writes must not bring it back.
        graph.nodes[1]((nodes) => {
          nodes.push(makeNode("d", 600));
        });
        graph.edges[1]((edges) => {
          edges.push({ id: "cd", source: "c", target: "d" });
        });
        await settle();
        expect(onScreen()).toEqual(["b", "c", "d"]);
        expect(ids(commands.flow.edges)).toEqual(["bc", "cd"]);
      },
    );

    it("added elements and moves arrive in them", async () => {
      const { graph, commands, internal } = await mount(make, { provider });
      commands.addNodes(makeNode("d", 600));
      commands.addEdges({ id: "cd", source: "c", target: "d" });
      internal.actions.updateNodePositions(new Map([["b", { position: { x: 250, y: 30 } }]]));
      await settle();
      expect(ids(graph.nodes[0])).toEqual(["a", "b", "c", "d"]);
      expect(ids(graph.edges[0])).toEqual(["ab", "bc", "cd"]);
      expect({ ...graph.nodes[0][1]!.position }).toEqual({ x: 250, y: 30 });
    });
  });

  it("showing another store leaves the first as it was, and deletes from the second", async () => {
    const { graph: first, commands, show, onScreen } = await mount(plain, { provider });
    const second: Graph = {
      nodes: createStore([makeNode("x"), makeNode("y", 200)]),
      edges: createStore<Edge[]>([{ id: "xy", source: "x", target: "y" }]),
    };
    show(second);
    await settle();
    expect(onScreen()).toEqual(["x", "y"]);
    expect(ids(first.nodes[0])).toEqual(["a", "b", "c"]);
    expect(ids(first.edges[0])).toEqual(["ab", "bc"]);

    await commands.deleteElements({ nodes: [{ id: "x" }] });
    await settle();
    expect(ids(second.nodes[0])).toEqual(["y"]);
    expect(ids(second.edges[0])).toEqual([]);

    show(first);
    await settle();
    expect(onScreen()).toEqual(["a", "b", "c"]);
    expect(ids(second.nodes[0])).toEqual(["y"]);
  });
});
