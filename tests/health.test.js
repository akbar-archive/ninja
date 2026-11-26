import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Health } from '../src/rules/Health.js';

test('a hit removes one point and grants invulnerability', () => {
  const h = new Health(5, 1);
  assert.equal(h.hit(), true);
  assert.equal(h.current, 4);
  assert.equal(h.isInvulnerable, true);
  assert.equal(h.hit(), false);
  assert.equal(h.current, 4);
});

test('invulnerability wears off', () => {
  const h = new Health(5, 1);
  h.hit();
  h.update(1.01);
  assert.equal(h.hit(), true);
  assert.equal(h.current, 3);
});

test('zero invulnerability allows consecutive hits', () => {
  const h = new Health(2, 0);
  h.hit();
  assert.equal(h.hit(), true);
  assert.equal(h.isDead, true);
});

test('heal is capped and ignored when dead', () => {
  const h = new Health(5, 0);
  h.hit();
  h.heal(3);
  assert.equal(h.current, 5);
  const d = new Health(1, 0);
  d.hit();
  d.heal(1);
  assert.equal(d.current, 0);
});

test('dead health rejects hits; reset restores', () => {
  const h = new Health(1, 0);
  h.hit();
  assert.equal(h.hit(), false);
  h.reset();
  assert.equal(h.current, 1);
  assert.equal(h.isDead, false);
});

test('raising the max fills the new hearts', () => {
  const h = new Health(3, 0);
  h.hit();
  h.setMax(4);
  assert.equal(h.max, 4);
  assert.equal(h.current, 3);
});

test('lowering the max keeps current within it', () => {
  const h = new Health(5, 0);
  h.setMax(3);
  assert.equal(h.max, 3);
  assert.equal(h.current, 3);
});

test('rejects a max below one', () => {
  assert.throws(() => new Health(3, 0).setMax(0), /max health/);
});

test('a heavy blow takes several points at once, never below zero', () => {
  const health = new Health(10, 0);
  assert.equal(health.hit(8), true);
  assert.equal(health.current, 2);
  health.hit(8);
  assert.equal(health.current, 0);
  assert.equal(health.isDead, true);
});
