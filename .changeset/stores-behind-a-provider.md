---
"@dschz/solid-flow": patch
---

Fixed: deleted nodes and edges could come back, and stores could be overwritten, when the flow did not have your `nodes` / `edges` store from the start.

- Inside a `SolidFlowProvider`, the delete key, `deleteElements`, `addNodes` and `addEdges` changed the flow but not the store you passed, so your next write to it undid them. They now reach your store, as they already did without a provider. An `onDelete` handler that removes the elements itself still works and is no longer needed.
- Inside a `SolidFlowProvider`, moves and `updateNode` did not reach an async store (`createNodeStore(async () => ...)`). They do now.
- Switching the `nodes` or `edges` prop from one store to another overwrote the contents of the first store with those of the second. The first store is now left alone.

Inside a provider, an optimistic store now follows the same rule as without one: a deletion made outside an action reverts. Before, the element left the screen and stayed in the store.
