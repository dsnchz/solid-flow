/** Whether the visitor asked for less motion. */
export const STILL = matchMedia("(prefers-reduced-motion: reduce)").matches;

let stop: (() => void) | undefined;

/** Calls `step` with 0 to 1 over the time given, eased. A new glide ends the one before. */
export const glide = (milliseconds: number, step: (at: number) => void): void => {
  stop?.();
  stop = undefined;
  if (STILL) return step(1);
  const start = performance.now();
  let request = 0;
  const frame = (now: number) => {
    const at = Math.min(Math.max((now - start) / milliseconds, 0), 1);
    step(1 - (1 - at) ** 3);
    if (at < 1) request = requestAnimationFrame(frame);
  };
  request = requestAnimationFrame(frame);
  stop = () => cancelAnimationFrame(request);
};
