import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSpeechClock } from '../utils/session-diagnostics.ts';

/** Feed one reading every `step` ms from `from` to `to`. */
const run = (clock, from, to, level, step = 100) => {
  for (let t = from; t <= to; t += step) clock.tick(t, level);
};

test('measures speech that brought no text', () => {
  const clock = createSpeechClock(0.05);
  run(clock, 0, 2000, 0.5);
  clock.heard(2000);
  run(clock, 2100, 7000, 0.5);
  const report = clock.snapshot(7000);
  assert.equal(report.longestUnansweredSpeechMs, 5000);
  assert.equal(report.sinceLastTextMs, 5000);
});

test('does not count silence', () => {
  const clock = createSpeechClock(0.05);
  run(clock, 0, 5000, 0.01);
  const report = clock.snapshot(5000);
  assert.equal(report.longestUnansweredSpeechMs, 0);
  assert.equal(report.sinceLastTextMs, null);
  assert.equal(report.maxLevel, 0.01);
});

test('caps a throttled tick and reports how long it was', () => {
  const clock = createSpeechClock(0.05);
  clock.tick(0, 0.5);
  clock.tick(10_000, 0.5);
  const report = clock.snapshot(10_000);
  assert.equal(report.longestUnansweredSpeechMs, 1000);
  assert.equal(report.maxTickMs, 10_000);
});
