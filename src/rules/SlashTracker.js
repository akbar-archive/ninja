/** Remembers who a swing already hit, so one swing damages each target at most once. */
export class SlashTracker {
  #struck = new Set();
  #swinging = false;

  begin() {
    this.#struck.clear();
    this.#swinging = true;
  }

  tryHit(target) {
    if (!this.#swinging || this.#struck.has(target)) return false;
    this.#struck.add(target);
    return true;
  }
}
