---
"@dschz/solid-flow": patch
---

Resizing a node from the left or top no longer invalidates readers of an unchanged coordinate. Shared positions stay independent during resize, and resizing a draft seeded from `defaultNodes` leaves the source store alone.
