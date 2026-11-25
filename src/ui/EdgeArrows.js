import * as THREE from 'three';
import { edgeArrowPlacement } from './edgeArrowPlacement.js';

const MAX_ARROWS = 12;
const EDGE_MARGIN = 0.06;
const AIM_HEIGHT = 1;

/** Small arrows at the screen edge pointing at enemies that are still outside the view. */
export class EdgeArrows {
  #root;
  #camera;
  #arrows = [];
  #placement = { visible: false, x: 0, y: 0, angle: 0 };
  #projected = new THREE.Vector3();

  constructor(root, camera) {
    this.#root = root;
    this.#camera = camera;
    for (let i = 0; i < MAX_ARROWS; i++) {
      const arrow = document.createElement('div');
      arrow.className = 'edge-arrow';
      arrow.textContent = '▲';
      arrow.hidden = true;
      root.append(arrow);
      this.#arrows.push(arrow);
    }
  }

  update(enemies) {
    const width = this.#root.clientWidth;
    const height = this.#root.clientHeight;
    let used = 0;
    for (const enemy of enemies) {
      if (used === MAX_ARROWS) break;
      if (!enemy.isAlive) continue;
      const point = this.#projected.copy(enemy.position);
      point.y = AIM_HEIGHT;
      point.project(this.#camera);
      const placement = edgeArrowPlacement(point, point.z > 1, EDGE_MARGIN, this.#placement);
      if (!placement.visible) continue;

      const arrow = this.#arrows[used++];
      const left = ((placement.x + 1) / 2) * width;
      const top = ((1 - placement.y) / 2) * height;
      // The glyph points up; screen angle 0 means "right", so rotate by 90deg minus the angle.
      const degrees = 90 - THREE.MathUtils.radToDeg(placement.angle);
      arrow.style.transform = `translate(${left}px, ${top}px) translate(-50%, -50%) rotate(${degrees}deg)`;
      arrow.hidden = false;
    }
    for (let i = used; i < MAX_ARROWS; i++) this.#arrows[i].hidden = true;
  }

  hideAll() {
    for (const arrow of this.#arrows) arrow.hidden = true;
  }
}
