import { For, onSettled, Show, untrack } from "solid-js";

import { Handle, type NodeProps, NodeToolbar } from "@/index";

import { GROUPS, type KindId, kindOf, PALETTES, type Param } from "./kinds";
import { useStudio } from "./studio";

export type PictureData = {
  readonly kind: KindId;
  readonly values: Record<string, number>;
};

const show = (param: Param, value: number) => value.toFixed(param.step === 1 ? 0 : 2);

const Setting = (props: { node: string; param: Param; value: number }) => {
  const studio = useStudio();
  const set = (value: number) => studio.set(props.node, props.param.id, value);
  return (
    <Show
      when={props.param.choices}
      fallback={
        <label class="setting">
          <span>{props.param.label}</span>
          <input
            type="range"
            class="nodrag"
            min={props.param.min}
            max={props.param.max}
            step={props.param.step ?? 0.01}
            value={props.value}
            onInput={(event) => set(event.currentTarget.valueAsNumber)}
            style={{
              "--at": `${((props.value - props.param.min) / (props.param.max - props.param.min)) * 100}%`,
            }}
          />
          <output>{show(props.param, props.value)}</output>
        </label>
      }
    >
      {(choices) => (
        <Show
          when={props.param.id === "colors"}
          fallback={
            <label class="setting">
              <span>{props.param.label}</span>
              <select
                class="nodrag"
                value={String(props.value)}
                onChange={(event) => set(Number(event.currentTarget.value))}
              >
                <For each={choices()}>
                  {(name, i) => <option value={String(i())}>{name}</option>}
                </For>
              </select>
            </label>
          }
        >
          <div class="swatches" role="group" aria-label={props.param.label}>
            <For each={PALETTES}>
              {(colors, i) => (
                <button
                  type="button"
                  class="nodrag"
                  aria-label={`Colors ${i() + 1}`}
                  aria-pressed={props.value === i() ? "true" : "false"}
                  style={{ background: `linear-gradient(135deg, ${colors.join(", ")})` }}
                  onClick={() => set(i())}
                />
              )}
            </For>
          </div>
        </Show>
      )}
    </Show>
  );
};

/** A node: its name, what it makes at this moment, its inputs and its settings. */
export const PictureNode = (props: NodeProps<PictureData, "picture">) => {
  let canvas!: HTMLCanvasElement;
  const studio = useStudio();
  const kind = () => kindOf(props.data.kind);

  studio.ran(untrack(() => props.id));
  // The painter draws into every canvas that is in the map.
  onSettled(() => {
    const { id } = props;
    studio.previews.set(id, canvas);
    return () => {
      if (studio.previews.get(id) === canvas) studio.previews.delete(id);
    };
  });

  return (
    <article class="picture" style={{ "--group": GROUPS[kind().group].color }}>
      <NodeToolbar position="top" offset={10}>
        <div class="node-tools">
          <Show when={props.data.kind !== "screen"}>
            <button type="button" onClick={() => studio.toScreen(props.id)}>
              Show on screen
            </button>
            <button type="button" onClick={() => studio.duplicate(props.id)}>
              Duplicate
            </button>
          </Show>
          <button type="button" onClick={() => studio.remove(props.id)}>
            Delete
          </button>
        </div>
      </NodeToolbar>

      <h2>{kind().label}</h2>
      <div class="preview">
        <canvas ref={(el) => (canvas = el)} aria-hidden="true" />
        <Show when={props.data.kind !== "screen"}>
          <Handle type="source" position="right" />
        </Show>
      </div>
      <Show when={kind().inputs.length > 0}>
        <ul class="inputs">
          <For each={kind().inputs}>
            {(input) => (
              <li class={{ wired: studio.isWired(props.id, input.id) }}>
                <Handle type="target" position="left" id={input.id} />
                {input.label}
              </li>
            )}
          </For>
        </ul>
      </Show>
      <For each={kind().params}>
        {(param) => (
          <Setting
            node={props.id}
            param={param}
            value={props.data.values[param.id] ?? param.value}
          />
        )}
      </For>
    </article>
  );
};
