/**
 * Camera distance at which a circle of `radius` around the focus fits the smaller
 * screen dimension, for a perspective camera with vertical field of view `verticalFov` (radians).
 */
export function distanceToFit(radius, verticalFov, aspect) {
  return radius / (Math.tan(verticalFov / 2) * Math.min(1, aspect));
}
