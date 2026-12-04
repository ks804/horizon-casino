export const DROP_MS = 2000;

/**
 * Where the ball is after each row. `col` counts the right-hand bounces so far;
 * the on-screen x is proportional to `col - row / 2`.
 */
export function plinkoWaypoints(
  path: readonly number[],
): { row: number; col: number }[] {
  const points = [{ row: 0, col: 0 }];
  let col = 0;
  path.forEach((step, i) => {
    col += step;
    points.push({ row: i + 1, col });
  });
  return points;
}
