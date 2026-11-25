/**
 * Where to pin an off-screen indicator for a point already projected to normalized device
 * coordinates (-1..1). Points behind the camera project mirrored, so their direction is flipped.
 * Pass `out` to reuse one result object per arrow instead of allocating every frame.
 */
export function edgeArrowPlacement(ndc, behindCamera, margin, out = { visible: false, x: 0, y: 0, angle: 0 }) {
  let x = behindCamera ? -ndc.x : ndc.x;
  let y = behindCamera ? -ndc.y : ndc.y;

  out.visible = behindCamera || Math.abs(x) > 1 || Math.abs(y) > 1;
  if (!out.visible) return out;

  if (x === 0 && y === 0) y = -1;
  const scale = (1 - margin) / Math.max(Math.abs(x), Math.abs(y));
  x *= scale;
  y *= scale;
  out.x = x;
  out.y = y;
  out.angle = Math.atan2(y, x);
  return out;
}
