import type { JSX } from "@solidjs/web";
import { onSettled, type ParentProps } from "solid-js";

import { createSolidFlow } from "@/browser/createSolidFlow";
import { typedSolidFlowContext } from "@/contexts/flow";
import { getDefaultFlowStateProps } from "@/core/defaults";
import type { SolidFlowProps } from "@/core/flowProps";
import { propDefaults } from "@/core/propDefaults";
import type { Edge, Node } from "@/types";

/** Hoists flow state above `SolidFlow` so hooks work outside the component (multi-panel UIs). */
export const SolidFlowProvider = <NodeType extends Node = Node, EdgeType extends Edge = Edge>(
  props: ParentProps<SolidFlowProps<NodeType, EdgeType>>,
): JSX.Element => {
  const _props = propDefaults(props, getDefaultFlowStateProps());
  const solidFlow = createSolidFlow(_props);

  // A returned cleanup, not onCleanup: `reset` writes signals, which onCleanup
  // may not do in development (Solid 2.0.5).
  onSettled(() => () => solidFlow.actions.reset());

  // In Solid 2.0 the context object IS the provider component.
  const ContextProvider = typedSolidFlowContext<NodeType, EdgeType>();

  return <ContextProvider value={solidFlow}>{props.children}</ContextProvider>;
};
