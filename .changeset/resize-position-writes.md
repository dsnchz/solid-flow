---
"@dschz/solid-flow": patch
---

Update node coordinates in place during resize. This avoids Solid's `IMMUTABLE_UPDATE_IN_STORE` diagnostic and keeps readers of an unchanged coordinate from rerunning, with or without `onNodesChange`.
