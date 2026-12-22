import { Errored, lazy, Loading, Show } from "solid-js";

import { SolidFlowProvider } from "@/index";

import ErrorPage from "./ErrorPage";
import { useExampleParam } from "./exampleParam";

// Each loads by itself: the first page does not wait for 37 examples, nor they for it.
const Home = lazy(() => import("./home/Home").then(({ Home }) => ({ default: Home })));
const ExamplePage = lazy(() => import("./ExamplePage"));

export const App = () => {
  const [example] = useExampleParam();
  return (
    <Errored
      fallback={(e: () => unknown, r: () => void) => <ErrorPage error={e() as Error} reset={r} />}
    >
      <SolidFlowProvider>
        <Loading>
          <Show when={example()} fallback={<Home />}>
            <ExamplePage />
          </Show>
        </Loading>
      </SolidFlowProvider>
    </Errored>
  );
};
