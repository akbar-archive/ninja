// While a special move is recharging the blade is dull; when both are ready it flares once, then shines.
const COOLING_LEVEL = 0.3;
const READY_FLASH = Object.freeze({ seconds: 0.35, level: 3 });

/** The samurai's sword shows whether the special moves are ready, so no on-screen timer is needed. */
export class BladeGlow {
  #entries = [];
  #ready = true;
  #flashLeft = 0;

  /** @param {import('three').Object3D} sword its materials must belong to this sword alone */
  constructor(sword) {
    const seen = new Set();
    sword.traverse((object) => {
      const { material } = object;
      if (!object.isMesh || !material?.emissive || seen.has(material)) return;
      seen.add(material);
      this.#entries.push({ material, emissive: material.emissive.clone() });
    });
  }

  setReady(ready) {
    if (ready && !this.#ready) this.#flashLeft = READY_FLASH.seconds;
    this.#ready = ready;
  }

  update(dt) {
    this.#flashLeft = Math.max(0, this.#flashLeft - dt);
    let level = this.#ready ? 1 : COOLING_LEVEL;
    if (this.#flashLeft > 0) level = 1 + (READY_FLASH.level - 1) * (this.#flashLeft / READY_FLASH.seconds);
    for (const { material, emissive } of this.#entries) material.emissive.copy(emissive).multiplyScalar(level);
  }
}
