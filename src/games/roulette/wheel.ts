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

// Math.sin/cos can differ in the last bit between Node (SSR) and the browser,
// so SVG coordinates are rounded to keep hydration stable.
function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function polar(r: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [round3(r * Math.sin(rad)), round3(-r * Math.cos(rad))];
}

/** SVG path of pocket `i` (wheel order) as a ring segment between radii `rIn` and `rOut`. */
export function wedgePath(i: number, rOut: number, rIn: number): string {
  const a0 = (i - 0.5) * POCKET_DEGREES;
  const a1 = (i + 0.5) * POCKET_DEGREES;
  const [x0, y0] = polar(rOut, a0);
  const [x1, y1] = polar(rOut, a1);
  const [x2, y2] = polar(rIn, a1);
  const [x3, y3] = polar(rIn, a0);
  return `M${x0} ${y0}A${rOut} ${rOut} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${rIn} ${rIn} 0 0 0 ${x3} ${y3}Z`;
}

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
