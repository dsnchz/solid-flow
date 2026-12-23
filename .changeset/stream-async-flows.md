---
"@dschz/solid-flow": patch
---

Fixed: streaming a flow from the server (`renderToStream`) never ended when its `nodes` or `edges` came from an async, live or optimistic store. The page stayed on the `<Loading>` fallback. The flow now follows the fallback as soon as its data is there, and hydrates.
