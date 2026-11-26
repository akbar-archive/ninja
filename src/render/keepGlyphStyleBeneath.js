import * as THREE from 'three';

/**
 * For see-through effects laid over the world (stains, impact rings): they blend their colour as before
 * but leave alpha alone, so the surface beneath keeps its glyph style while they fade.
 */
export function keepGlyphStyleBeneath(material) {
  const additive = material.blending === THREE.AdditiveBlending;
  return Object.assign(material, {
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}
