import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EchoSlash } from '../src/rules/EchoSlash.js';

const create = () => new EchoSlash({ delaySeconds: 0.1, slashSeconds: 0.3, strikeWindow: [0.2, 0.7] });
const run = (echo, seconds, step = 0.01) => { for (let t = 0; t < seconds - 1e-9; t += step) echo.update(step); };

test('idle until started', () => {
  const echo = create();
  assert.equal(echo.progress, null);
  assert.equal(echo.isLive, false);
});

test('waits out its delay before swinging', () => {
  const echo = create();
  echo.start();
  run(echo, 0.05);
  assert.equal(echo.progress, null);
  assert.equal(echo.isLive, false);
});

test('cuts inside the strike window of its own swing', () => {
  const echo = create();
  echo.start();
  run(echo, 0.1 + 0.3 * 0.5);
  assert.ok(Math.abs(echo.progress - 0.5) < 0.05);
  assert.equal(echo.isLive, true);
});

test('goes idle once its swing is over', () => {
  const echo = create();
  echo.start();
  run(echo, 0.45);
  assert.equal(echo.progress, null);
  assert.equal(echo.isLive, false);
});

test('a new start restarts it, and cancel stops it', () => {
  const echo = create();
  echo.start();
  run(echo, 0.2);
  echo.start();
  assert.equal(echo.progress, null);
  run(echo, 0.2);
  assert.notEqual(echo.progress, null);
  echo.cancel();
  assert.equal(echo.progress, null);
});
