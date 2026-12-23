import { renderToStream } from "@solidjs/web";
import { Position } from "@xyflow/system";
import { type Accessor, createMemo, Loading } from "solid-js";
import { describe, expect, it } from "vitest";

import { createEdgeStore, createNodeStore, createOptimisticNodeStore } from "@/core";
import { MiniMap, SolidFlow, SolidFlowProvider } from "@/index";

// Streaming server renders of a flow whose graph is still loading: the shell
// goes out with the fallback, and the flow follows once its data is there.

const after = <T,>(ms: number, value: T) =>
  new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

const handles = (type: "source" | "target", x: number) => [
  {
    type,
    position: type === "source" ? Position.Right : Position.Left,
    x,
    y: 20,
    width: 6,
    height: 6,
  },
];
const loadNodes = (ms = 5) =>
  after(ms, [
    {
      id: "a",
      position: { x: 0, y: 0 },
      data: { label: "first" },
      width: 100,
      height: 40,
      handles: handles("source", 100),
    },
    {
      id: "b",
      position: { x: 300, y: 0 },
      data: { label: "second" },
      width: 100,
      height: 40,
      handles: handles("target", 0),
    },
  ]);
const loadEdges = (ms = 5) => after(ms, [{ id: "ab", source: "a", target: "b" }]);

/** The whole stream, or a failure when it does not end. */
const stream = (App: () => unknown) =>
  new Promise<string>((resolve, reject) => {
    let html = "";
    const timer = setTimeout(() => reject(new Error(`the stream never ended: ${html}`)), 1500);
    renderToStream(() => App() as never).pipe({
      write: (chunk: string) => {
        html += chunk;
      },
      end: () => {
        clearTimeout(timer);
        resolve(html);
      },
    } as never);
  });
const ids = (html: string) =>
  [
    ...html.matchAll(
      /class="solid-flow__node [^>]*?data-id="(\w+)"|data-id="(\w+)"[^>]*?class="solid-flow__node /g,
    ),
  ].map((match) => match[1] ?? match[2]);

const size = { width: 800, height: 600 };

describe("a flow whose data is loading, streamed", () => {
  it.each([
    { store: "createNodeStore", create: () => createNodeStore(() => loadNodes())[0] },
    {
      store: "createOptimisticNodeStore",
      create: () => createOptimisticNodeStore(() => loadNodes())[0],
    },
    {
      store: "a live createNodeStore",
      create: () =>
        createNodeStore(async function* () {
          yield await loadNodes();
        })[0],
    },
  ])("ends with the nodes and the edge in it: $store", async ({ create }) => {
    const html = await stream(() => {
      const nodes = create();
      const [edges] = createEdgeStore(() => loadEdges(15));
      return (
        <Loading fallback={<p>loading</p>}>
          <SolidFlow nodes={nodes} edges={edges} {...size}>
            <MiniMap />
          </SolidFlow>
        </Loading>
      );
    });
    expect(html).toContain("loading");
    expect(ids(html)).toEqual(["a", "b"]);
    expect(html).toContain("first");
    expect(html).toMatch(/<g data-id="ab"/);
  });

  it("ends when something next to the flow loads for longer", async () => {
    const Late = (props: { readonly text: Accessor<string> }) => {
      // Read in setup: the whole boundary, the flow included, is set up again.
      const text = props.text();
      return <p>{text}</p>;
    };
    const html = await stream(() => {
      const [nodes] = createNodeStore(() => loadNodes());
      const text = createMemo(() => after(30, "arrived"));
      return (
        <Loading fallback="wait">
          <SolidFlow nodes={nodes} {...size} />
          <Late text={text} />
        </Loading>
      );
    });
    expect(ids(html)).toEqual(["a", "b"]);
    expect(html).toContain("arrived");
  });

  it("renders the graph a provider is given", async () => {
    const html = await stream(() => {
      const [nodes] = createNodeStore(() => loadNodes());
      return (
        <Loading fallback="wait">
          <SolidFlowProvider nodes={nodes}>
            <SolidFlow nodes={nodes} {...size} />
          </SolidFlowProvider>
        </Loading>
      );
    });
    expect(ids(html)).toEqual(["a", "b"]);
  });
});
