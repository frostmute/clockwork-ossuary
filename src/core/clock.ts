const TICKS_PER_SECOND = 20;
export const FIXED_DT = 1 / TICKS_PER_SECOND;

/** Store durations in seconds for display, but advance them in whole ticks. */
export function tickTimer(seconds: number): number {
  const ticks = Math.ceil(seconds * TICKS_PER_SECOND - 1e-9);
  return Math.max(0, ticks - 1) / TICKS_PER_SECOND;
}
