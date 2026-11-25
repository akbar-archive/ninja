import * as THREE from 'three';

// The slash arc covers the yaw range the sword arm sweeps through, right side (-x) to left. Its outer radius
// matches the slash reach (tuning PLAYER.reach), so what you see is what you hit.
const SLASH = Object.freeze({ yawFrom: -1.9, yawTo: 1.7, innerRadius: 0.7, outerRadius: 2.6, segments: 32 });
// The whirlwind: one full turn, as wide as its reach (tuning PLAYER.whirl.reach).
const WHIRL = Object.freeze({ yawFrom: 0, yawTo: Math.PI * 2, innerRadius: 0.6, outerRadius: 3.2, segments: 64 });
const HEIGHT = 1.2;
// How much of the arc stays lit behind the blade, as a share of the whole sweep.
const TAIL = 0.45;
const OPACITY = 1;
const MIN_FADE = 0.06;
// The cutting edge burns white just behind the blade and along the outer rim.
const HOT = Object.freeze({ length: 0.12, rim: 0.82, boost: 1.6 });
// After the swing the whole crescent hangs in the air for a moment, then fades.
const LINGER = Object.freeze({ seconds: 0.16, brightness: 0.55 });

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
  uniform float linger;
  varying float vSweep;
  varying float vEdge;
  void main() {
    // Bright right behind the blade, fading back along the arc and toward the inner edge.
    // The fade dims the colour rather than the alpha: the figure grid keeps only opaque cells,
    // so a dimmer cell reads as a lighter letter and the arc thins out glyph by glyph.
    float behind = head - vSweep;
    if (behind < 0.0) discard;
    float fade = (1.0 - smoothstep(0.0, ${TAIL.toFixed(2)}, behind)) * vEdge * opacity;
    // The afterimage: the full crescent at once, brightest at its outer rim.
    fade = max(fade, linger * vEdge * vEdge);
    if (fade < ${MIN_FADE.toFixed(2)}) discard;
    float hot = (1.0 - smoothstep(0.0, ${HOT.length.toFixed(2)}, behind)) * smoothstep(${HOT.rim.toFixed(2)}, 1.0, vEdge) * opacity;
    vec3 shade = mix(color * fade, vec3(${HOT.boost.toFixed(2)}), hot);
    gl_FragColor = vec4(shade, 1.0);
  }
`;

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/**
 * The white arc a slash leaves in the air: it chases the blade with a white-hot edge, fades out behind it,
 * and when the swing ends the whole crescent lingers for a moment.
 */
export class SlashTrail {
  #mesh;
  #lingerLeft = 0;
  #wasSwinging = false;

  /** Geometry shared by every slash trail: a flat arc with `sweep` (0..1 along it) and `edge` (0 inner, 1 outer). */
  static createGeometry() {
    return createArc(SLASH);
  }

  /** The same, as a full circle around the figure, for the whirlwind. */
  static createWhirlGeometry() {
    return createArc(WHIRL);
  }


  /** @param {THREE.Object3D} parent the figure's root (unrotated by lean or fall) */
  constructor(parent, geometry, color) {
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        color: { value: new THREE.Color(color) }, head: { value: 0 }, opacity: { value: 0 }, linger: { value: 0 },
      },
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
  show(progress, dt) {
    const { uniforms } = this.#mesh.material;
    const swinging = progress !== null;
    if (this.#wasSwinging && !swinging) this.#lingerLeft = LINGER.seconds;
    this.#wasSwinging = swinging;
    this.#lingerLeft = swinging ? 0 : Math.max(0, this.#lingerLeft - dt);
    this.#mesh.visible = swinging || this.#lingerLeft > 0;
    if (!this.#mesh.visible) return;

    if (swinging) {
      // The head follows the same easing as the arm, so the arc stays attached to the blade.
      uniforms.head.value = easeOutCubic(progress);
      uniforms.opacity.value = OPACITY * (1 - progress * progress);
      uniforms.linger.value = 0;
      return;
    }
    uniforms.head.value = 1;
    uniforms.opacity.value = 0;
    uniforms.linger.value = LINGER.brightness * (this.#lingerLeft / LINGER.seconds);
  }
}

/** A flat ring segment from yawFrom to yawTo, with `sweep` and `edge` attributes for the trail shader. */
function createArc({ yawFrom, yawTo, innerRadius, outerRadius, segments }) {
  const positions = [];
  const sweeps = [];
  const edges = [];
  for (let i = 0; i <= segments; i++) {
    const sweep = i / segments;
    const yaw = THREE.MathUtils.lerp(yawFrom, yawTo, sweep);
    for (const [radius, edge] of [[innerRadius, 0], [outerRadius, 1]]) {
      positions.push(Math.sin(yaw) * radius, 0, Math.cos(yaw) * radius);
      sweeps.push(sweep);
      edges.push(edge);
    }
  }
  const indices = [];
  for (let i = 0; i < segments; i++) {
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
