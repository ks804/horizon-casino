// European single-zero wheel, clockwise from the zero pocket.
export const WHEEL_ORDER: readonly number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

export const POCKET_COUNT = WHEEL_ORDER.length;
export const POCKET_DEGREES = 360 / POCKET_COUNT;

// Pocket colours.
export const POCKET_COLORS = {
  red: "#8e2b22",
  black: "#141210",
  green: "#2f5a3a",
} as const;

/** Centre angle (degrees, clockwise from the top) of a pocket on an unrotated wheel. */
export function angleFor(result: number): number {
  return (WHEEL_ORDER.indexOf(result) * 360) / POCKET_COUNT;
}

/**
 * Next absolute wheel rotation (degrees). The pointer is fixed at the top, so
 * the wheel must turn by -angleFor(result) (mod 360). Always strictly forward
 * of `current` by at least `spins` full turns.
 */
export function nextRotation(
  current: number,
  result: number,
  spins = 5,
): number {
  const target = -angleFor(result);
  const base = current + spins * 360;
  const k = Math.ceil((base - target) / 360);
  return target + k * 360;
}
