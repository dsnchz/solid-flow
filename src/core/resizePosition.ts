import { type PositionChange, positionChange, type XYPosition } from "@xyflow/system";

import type { Node } from "@/types";

// Two controlled rows can share a position proxy. As with XYResizer's child
// list, check once per gesture, never once per frame. A shared position (null)
// or a new one that arrived mid-gesture needs the old replacement write.
export const positionOwners = (nodes: readonly Node[]) => {
  const owners = new WeakMap<XYPosition, string | null>();
  for (const { id, position } of nodes) {
    owners.set(position, owners.has(position) ? null : id);
  }
  return owners;
};

type Owners = ReturnType<typeof positionOwners>;

// The queued change may outlive the gesture (onEnd before the microtask).
// Keep its ownership snapshot off the public xyflow change object.
const resizes = new WeakMap<PositionChange, Owners>();

export const resizePositionChange = (id: string, next: XYPosition, owners: Owners) => {
  const change = positionChange(id, next);
  resizes.set(change, owners);
  return change;
};

export const isResizePosition = (change: PositionChange) => resizes.has(change);

export const writeResizePosition = (node: Node, next: XYPosition, owners: Owners) => {
  const position = node.position;
  if (owners.get(position) === node.id) {
    position.x = next.x;
    position.y = next.y;
  } else {
    node.position = { x: next.x, y: next.y };
  }
};

export const writePositionChange = (node: Node, change: PositionChange) => {
  if (!change.position) return;
  const owners = resizes.get(change);
  if (owners) writeResizePosition(node, change.position, owners);
  else node.position = change.position;
};
