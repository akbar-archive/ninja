// Waypoints sit this far outside each obstacle's corners, beyond the walker's own clearance.
const CORNER_OFFSET = 0.35;
// Sight lines may graze an obstacle by this much, so a walker pressed against a wall can still see past it.
const GRAZE = 0.05;
// A goal moved out of an obstacle lands this far past its edge, clear of the sight test.
const EDGE_MARGIN = 0.01;

/**
 * Finds the way round obstacles for walkers that would otherwise push straight at their target.
 * Waypoints are generated at the corners of every obstacle; which waypoints can see each other is
 * worked out once, so a query only checks sight from its two end points and runs a small shortest-path search.
 */
export class Navigator {
  #sightBoxes;
  #nodes = [];
  #links = [];
  // Scratch arrays reused by every query.
  #distance;
  #previous;
  #done;
  #fromSees;
  #toSees;
  #goal = { x: 0, z: 0 };

  /**
   * @param {{obstacles:{minX:number,maxX:number,minZ:number,maxZ:number}[], bounds:object, clearance:number}} options
   *   clearance is the walker's radius
   */
  constructor({ obstacles, bounds, clearance }) {
    this.#sightBoxes = obstacles.map((box) => inflate(box, clearance - GRAZE));
    const keepOut = obstacles.map((box) => inflate(box, clearance));
    for (const box of obstacles) {
      for (const point of corners(inflate(box, clearance + CORNER_OFFSET))) {
        const inBounds = point.x > bounds.minX + clearance && point.x < bounds.maxX - clearance
          && point.z > bounds.minZ + clearance && point.z < bounds.maxZ - clearance;
        if (inBounds && !keepOut.some((other) => contains(other, point))) this.#nodes.push(point);
      }
    }
    const count = this.#nodes.length;
    for (let i = 0; i < count; i++) {
      this.#links.push([]);
      for (let j = 0; j < i; j++) {
        if (!this.canSee(this.#nodes[i], this.#nodes[j])) continue;
        const length = distance(this.#nodes[i], this.#nodes[j]);
        this.#links[i].push({ to: j, length });
        this.#links[j].push({ to: i, length });
      }
    }
    this.#distance = new Float64Array(count);
    this.#previous = new Int32Array(count);
    this.#done = new Uint8Array(count);
    this.#fromSees = new Uint8Array(count);
    this.#toSees = new Uint8Array(count);
  }

  /**
   * Writes into `out` the point to walk toward next: the target itself when in sight,
   * otherwise the first waypoint of the shortest route. With no route, the target (walk straight).
   */
  nextStep(from, to, out) {
    const goal = this.#standableNear(to);
    if (this.canSee(from, goal)) return setPoint(out, goal);
    const first = this.#firstWaypoint(from, goal);
    return setPoint(out, first === -1 ? goal : this.#nodes[first]);
  }

  /**
   * The target, or, when it stands nearer an obstacle than this walker's clearance (the slim ninja at the water's
   * edge, a troll after him), the closest point beside it this walker fits. No waypoint could see the target itself,
   * so the walker used to head straight at it and stand stuck on the far bank.
   */
  #standableNear(to) {
    const goal = setPoint(this.#goal, to);
    for (const box of this.#sightBoxes) if (contains(box, goal)) pushToNearestEdge(goal, box);
    return goal;
  }

  /** Dijkstra from `from` over the waypoint graph; returns the first waypoint on the way to `to`, or -1. */
  #firstWaypoint(from, to) {
    const count = this.#nodes.length;
    const dist = this.#distance;
    for (let i = 0; i < count; i++) {
      this.#fromSees[i] = this.canSee(from, this.#nodes[i]) ? 1 : 0;
      this.#toSees[i] = this.canSee(this.#nodes[i], to) ? 1 : 0;
      dist[i] = this.#fromSees[i] ? distance(from, this.#nodes[i]) : Infinity;
      this.#previous[i] = -1;
      this.#done[i] = 0;
    }
    let best = -1;
    let bestTotal = Infinity;
    for (;;) {
      const current = this.#closestOpen();
      if (current === -1 || dist[current] >= bestTotal) break;
      this.#done[current] = 1;
      if (this.#toSees[current]) {
        const total = dist[current] + distance(this.#nodes[current], to);
        if (total < bestTotal) { bestTotal = total; best = current; }
      }
      for (const { to: next, length } of this.#links[current]) {
        if (this.#done[next] || dist[current] + length >= dist[next]) continue;
        dist[next] = dist[current] + length;
        this.#previous[next] = current;
      }
    }
    if (best === -1) return -1;
    while (this.#previous[best] !== -1) best = this.#previous[best];
    return best;
  }

  #closestOpen() {
    let closest = -1;
    for (let i = 0; i < this.#nodes.length; i++) {
      if (this.#done[i] || this.#distance[i] === Infinity) continue;
      if (closest === -1 || this.#distance[i] < this.#distance[closest]) closest = i;
    }
    return closest;
  }

  /** Whether a walker of this clearance standing at `a` sees `b` (no obstacle between). */
  canSee(a, b) {
    for (const box of this.#sightBoxes) if (segmentHitsBox(a, b, box)) return false;
    return true;
  }
}

const inflate = (box, by) => ({ minX: box.minX - by, maxX: box.maxX + by, minZ: box.minZ - by, maxZ: box.maxZ + by });
const corners = ({ minX, maxX, minZ, maxZ }) =>
  [{ x: minX, z: minZ }, { x: maxX, z: minZ }, { x: minX, z: maxZ }, { x: maxX, z: maxZ }];
const contains = (box, { x, z }) => x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function setPoint(out, { x, z }) {
  out.x = x;
  out.z = z;
  return out;
}

/** Moves a point inside `box` just past its nearest edge. */
function pushToNearestEdge(point, box) {
  const toEdge = [point.x - box.minX, box.maxX - point.x, point.z - box.minZ, box.maxZ - point.z];
  const nearest = toEdge.indexOf(Math.min(...toEdge));
  if (nearest === 0) point.x = box.minX - EDGE_MARGIN;
  else if (nearest === 1) point.x = box.maxX + EDGE_MARGIN;
  else if (nearest === 2) point.z = box.minZ - EDGE_MARGIN;
  else point.z = box.maxZ + EDGE_MARGIN;
}

/** Slab test: does the segment a→b pass through the box's interior? */
function segmentHitsBox(a, b, box) {
  let enter = 0;
  let exit = 1;
  for (const [start, delta, min, max] of [[a.x, b.x - a.x, box.minX, box.maxX], [a.z, b.z - a.z, box.minZ, box.maxZ]]) {
    if (Math.abs(delta) < 1e-9) {
      if (start <= min || start >= max) return false;
      continue;
    }
    let t0 = (min - start) / delta;
    let t1 = (max - start) / delta;
    if (t0 > t1) [t0, t1] = [t1, t0];
    enter = Math.max(enter, t0);
    exit = Math.min(exit, t1);
    if (enter >= exit) return false;
  }
  return true;
}
