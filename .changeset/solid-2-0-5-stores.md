---
"@dschz/solid-flow": patch
---

Fixed on Solid 2.0.5 and later, whose new store engine changed what a store made from another store does:

- A flow with an async store (`createNodeStore(async () => ...)`), a live one (an async generator), a derived one or an optimistic one showed no nodes, or did not follow the store. These work again, on Solid 2.0.0 to 2.0.6.
- Unmounting a `SolidFlowProvider` threw `REACTIVE_WRITE_IN_OWNED_SCOPE` in development.
- A child node kept its position inside its parent after the parent was removed.
- A subflow warned `RUN_WITH_ANCESTOR_OWNER` in development.

Commands that add, remove or change elements inside an `action` need the store to come from `createOptimisticNodeStore` / `createOptimisticEdgeStore` on Solid 2.0.5 and later: there, a raw `createOptimisticStore` takes writes from its own setter only.
