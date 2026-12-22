import { Dynamic } from "@solidjs/web";

import { AppStateBar } from "./AppStateBar";
import { SolidFlowExamplesMap } from "./constants";
import { useExampleParam } from "./exampleParam";

/** One example at a time, chosen with `?example=`. */
const ExamplePage = () => {
  const [example] = useExampleParam();
  const component = () =>
    SolidFlowExamplesMap[example() as keyof typeof SolidFlowExamplesMap] ??
    SolidFlowExamplesMap.Overview;

  return (
    <div style={{ display: "flex", "flex-direction": "column", width: "100vw", height: "100vh" }}>
      <AppStateBar />
      <Dynamic component={component()} />
    </div>
  );
};
export default ExamplePage;
