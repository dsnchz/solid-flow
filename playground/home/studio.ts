import { createContext, useContext } from "solid-js";

import type { KindId } from "./kinds";

/** What the nodes and wires need of the page they are on. */
export type Studio = {
  readonly previews: Map<string, HTMLCanvasElement>;
  readonly kindOf: (node: string) => KindId | undefined;
  readonly set: (node: string, param: string, value: number) => void;
  /** Whether a wire is there for an input. */
  readonly isWired: (node: string, input: string) => boolean;
  readonly toScreen: (node: string) => void;
  readonly duplicate: (node: string) => void;
  readonly remove: (node: string) => void;
  /** The wire that something is held over. */
  readonly target: () => string | undefined;
  /** Says that a node's component ran. */
  readonly ran: (node: string) => void;
};

export const StudioContext = createContext<Studio>();
export const useStudio = (): Studio => useContext(StudioContext);
