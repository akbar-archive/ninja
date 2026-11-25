import * as THREE from 'three';

// The arc covers the same yaw range the sword arm sweeps through, right side (-x) to left.
const YAW_FROM = -1.9;
const YAW_TO = 1.7;
const INNER_RADIUS = 0.8;
const OUTER_RADIUS = 2.3;
const SEGMENTS = 32;
const HEIGHT = 1.2;
// How much of the arc stays lit behind the blade, as a share of the whole sweep.
const TAIL = 0.45;
const OPACITY = 0.9;
const MIN_FADE = 0.06;

const vertexShader = /* glsl */ `
  attribute float sweep;
  attribute float edge;
  varying float vSweep;
  varying float vEdge;
  void main() {
    vSweep = sweep;
    vEdge = edge;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 color;
  uniform float head;
  uniform float opacity;
  varying float vSweep;
  varying float vEdge;
  void main() {
    // Bright right behind the blade, fading back along the arc and toward the inner edge.
    // The fade dims the colour rather than the alpha: the figure grid keeps only opaque cells,
    // so a dimmer cell reads as a lighter letter and the arc thins out glyph by glyph.
    float behind = head - vSweep;
    float fade = (1.0 - smoothstep(0.0, ${TAIL.toFixed(2)}, behind)) * vEdge * opacity;
    if (behind < 0.0 || fade < ${MIN_FADE.toFixed(2)}) discard;
    gl_FragColor = vec4(color * fade, 1.0);
  }
`;

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/** The white arc a slash leaves in the air: it chases the blade and fades out behind it. */
export class SlashTrail {
  #mesh;

  /** Geometry shared by every trail: a flat arc with `sweep` (0..1 along it) and `edge` (0 inner, 1 outer). */
  static createGeometry() {
    const positions = [];
    const sweeps = [];
    const edges = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const sweep = i / SEGMENTS;
      const yaw = THREE.MathUtils.lerp(YAW_FROM, YAW_TO, sweep);
      for (const [radius, edge] of [[INNER_RADIUS, 0], [OUTER_RADIUS, 1]]) {
        positions.push(Math.sin(yaw) * radius, 0, Math.cos(yaw) * radius);
        sweeps.push(sweep);
        edges.push(edge);
      }
    }
    const indices = [];
    for (let i = 0; i < SEGMENTS; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('sweep', new THREE.Float32BufferAttribute(sweeps, 1));
    geometry.setAttribute('edge', new THREE.Float32BufferAttribute(edges, 1));
    geometry.setIndex(indices);
    return geometry;
  }

  /** @param {THREE.Object3D} parent the figure's root (unrotated by lean or fall) */
  constructor(parent, geometry, color) {
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { color: { value: new THREE.Color(color) }, head: { value: 0 }, opacity: { value: 0 } },
      // Transparent so it never writes depth and hides the figure behind the arc; it outputs full alpha.
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.#mesh = new THREE.Mesh(geometry, material);
    this.#mesh.position.y = HEIGHT;
    this.#mesh.visible = false;
    parent.add(this.#mesh);
  }

  /** @param {number|null} progress 0..1 through the swing, or null when not swinging */
  show(progress) {
    this.#mesh.visible = progress !== null;
    if (progress === null) return;
    const { uniforms } = this.#mesh.material;
    // The head follows the same easing as the arm, so the arc stays attached to the blade.
    uniforms.head.value = easeOutCubic(progress);
    uniforms.opacity.value = OPACITY * (1 - progress * progress);
  }
}
