import { createMemo } from "solid-js";

import { BaseEdge, EdgeReconnectAnchor, type EdgeProps, getBezierPath } from "@/index";

import { GROUPS, kindOf } from "./kinds";
import { useStudio } from "./studio";

/** A wire, in the color of what it comes from, with the picture on its way through it. */
export const Wire = (props: EdgeProps) => {
  const studio = useStudio();
  const path = createMemo(
    () =>
      getBezierPath({
        sourceX: props.sourceX,
        sourceY: props.sourceY,
        sourcePosition: props.sourcePosition,
        targetX: props.targetX,
        targetY: props.targetY,
        targetPosition: props.targetPosition,
        curvature: 0.35,
      })[0],
  );
  const color = () => {
    const kind = studio.kindOf(props.source);
    return kind && GROUPS[kindOf(kind).group].color;
  };

  return (
    <g class={["wire", { target: studio.target() === props.id }]} style={{ "--group": color() }}>
      <path class="wire-case" d={path()} />
      <BaseEdge path={path()} />
      <path class="wire-flow" d={path()} />
      {/* Take a wire by its end, to plug it in elsewhere or to pull it out. */}
      <EdgeReconnectAnchor
        type="target"
        position={{ x: props.targetX, y: props.targetY }}
        size={22}
      />
    </g>
  );
};
