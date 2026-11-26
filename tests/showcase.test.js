import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Showcase } from '../src/game/Showcase.js';

function setup() {
  const made = [];
  const createModel = (kind) => {
    const position = { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } };
    const model = { kind, root: { position }, visible: false, warning: 0, actions: new Set(),
      setVisible(v) { this.visible = v; }, setFacing() {}, setWarning(w) { this.warning = w; },
      animate(dt, speed, action) { this.actions.add(action); } };
    made.push(model);
    return model;
  };
  const basis = () => ({ forward: { x: 0, z: -1 }, right: { x: 1, z: 0 } });
  const scene = { added: [], add(object) { this.added.push(object); } };
  return { made, scene, showcase: new Showcase({ createModel, basis, scene }) };
}
const AT = { x: 0, z: 0 };

test('it shows only the chosen enemy, made once, to the right of the ninja on screen', () => {
  const { made, showcase } = setup();
  showcase.update(0.1, 'troll', AT);
  showcase.update(0.1, 'goblin', AT);
  showcase.update(0.1, 'troll', AT);
  assert.deepEqual(made.map((m) => m.kind), ['troll', 'goblin']);
  const [troll, goblin] = made;
  assert.equal(troll.visible, true);
  assert.equal(goblin.visible, false);
  assert.ok(troll.root.position.x > 1, `at ${troll.root.position.x}`);
});

test('each model is put in the scene once, so it is drawn', () => {
  const { made, scene, showcase } = setup();
  showcase.update(0.1, 'goblin', AT);
  showcase.update(0.1, null, AT);
  showcase.update(0.1, 'goblin', AT);
  assert.deepEqual(scene.added, [made[0].root]);
});

test('every enemy stands centred on the same spot, so switching big and small ones does not shift it', () => {
  const { made, showcase } = setup();
  for (const kind of ['goblin', 'troll', 'archer', 'boss']) showcase.update(0.1, kind, AT);
  const spots = made.map((m) => m.root.position.x);
  assert.ok(spots.every((x) => x === spots[0]), `at ${spots}`);
});

test('nothing chosen hides them all', () => {
  const { made, showcase } = setup();
  showcase.update(0.1, 'archer', AT);
  showcase.update(0.1, null, AT);
  assert.equal(made[0].visible, false);
});

test('it rests, then winds up glowing red and strikes, over and over', () => {
  const { made, showcase } = setup();
  let reddest = 0;
  for (let t = 0; t < 5; t += 0.05) {
    showcase.update(0.05, 'goblin', AT);
    reddest = Math.max(reddest, made[0].warning);
  }
  assert.ok(reddest > 0.8, `warning up to ${reddest}`);
  assert.ok(made[0].actions.has('windup') && made[0].actions.has('strike') && made[0].actions.has('none'));
});

test('the boss shows its own club swipe', () => {
  const { made, showcase } = setup();
  for (let t = 0; t < 5; t += 0.05) showcase.update(0.05, 'boss', AT);
  assert.ok(made[0].actions.has('swipeWindup') && made[0].actions.has('swipe'));
});
