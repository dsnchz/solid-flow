import type { StoreSetter } from "solid-js";

const setters = new WeakMap<object, unknown>();

/**
 * Remembers the setter that came with a store. Since Solid 2.0.5 an optimistic
 * store takes writes from its own setter only (any other setter's are ignored
 * without a word), and the flow is handed the store alone.
 */
export const keepOwnSetter = <Made extends readonly [store: object, setter: unknown]>(
  made: Made,
): Made => {
  setters.set(made[0], made[1]);
  return made;
};

export const ownSetterOf = <T extends object>(store: T): StoreSetter<T> | undefined =>
  setters.get(store) as StoreSetter<T> | undefined;
