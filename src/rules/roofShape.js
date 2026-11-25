// How sharply the eave sweep rises toward a corner: higher keeps the middle of each eave flat.
const UPTURN_POWER = 3;

const clamp01 = (value) => Math.min(1, Math.max(0, value));

/**
 * Height above the eave line of a Japanese hipped roof at (x, z), over a footprint
 * 2·halfWidth (along the ridge, x) by 2·halfDepth. The slope is concave (`sag` > 1: shallow by the eaves,
 * steep under the ridge), the eaves sweep up toward the corners by `upturn`, and `hip` > 1 steepens the
 * hipped ends so the ridge runs longer, close to the hip-and-gable (irimoya) look. A square footprint
 * gives a pyramid, as on pagoda tiers.
 * @param {{halfWidth:number, halfDepth:number, height:number, sag:number, upturn:number, hip:number}} shape
 */
export function roofHeightAt(x, z, { halfWidth, halfDepth, height, sag, upturn, hip }) {
  const acrossX = clamp01(Math.abs(x) / halfWidth);
  const acrossZ = clamp01(Math.abs(z) / halfDepth);
  const towardRidge = 1 - acrossZ;
  const towardEnd = (hip * (halfWidth - Math.abs(x))) / halfDepth;
  const rise = clamp01(Math.min(towardRidge, towardEnd));
  return height * rise ** sag + upturn * (acrossX * acrossZ) ** UPTURN_POWER;
}
