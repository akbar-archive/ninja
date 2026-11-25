/**
 * How much of each locomotion clip to play at a given ground speed: idle when still,
 * walk up to walkSpeed, then a linear fade into run that is complete at runSpeed.
 * @returns {{idle:number, walk:number, run:number}} weights summing to 1
 */
export function gaitWeights(speed, { walkSpeed, runSpeed }) {
  if (runSpeed <= walkSpeed) throw new Error(`runSpeed (${runSpeed}) must exceed walkSpeed (${walkSpeed})`);
  if (speed <= 0) return { idle: 1, walk: 0, run: 0 };
  const run = Math.min(1, Math.max(0, (speed - walkSpeed) / (runSpeed - walkSpeed)));
  return { idle: 0, walk: 1 - run, run };
}
