// Teleports (spawning, respawning) must not read as a burst of speed.
const MAX_SPEED = 10;
const MAX_TURN_RATE = 12;

const clamp = (value, limit) => Math.min(limit, Math.max(-limit, value));
const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * Measures how a figure actually moved since the last frame, in its own frame
 * (forward along its facing, sideways to its left), so cloth and lean react to real motion.
 */
export class MotionSensor {
  #motion = { forward: 0, sideways: 0, turnRate: 0 };
  #lastX = 0;
  #lastZ = 0;
  #lastFacing = 0;
  #primed = false;

  /** @param {{x:number, z:number}} position  @param {number} facing radians, 0 faces +z */
  update(dt, position, facing) {
    if (this.#primed && dt > 0) {
      const worldX = (position.x - this.#lastX) / dt;
      const worldZ = (position.z - this.#lastZ) / dt;
      const sin = Math.sin(facing);
      const cos = Math.cos(facing);
      this.#motion.forward = clamp(worldX * sin + worldZ * cos, MAX_SPEED);
      this.#motion.sideways = clamp(worldX * cos - worldZ * sin, MAX_SPEED);
      this.#motion.turnRate = clamp(wrapAngle(facing - this.#lastFacing) / dt, MAX_TURN_RATE);
    }
    this.#primed = true;
    this.#lastX = position.x;
    this.#lastZ = position.z;
    this.#lastFacing = facing;
    return this.#motion;
  }
}
