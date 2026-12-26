import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecognitionAccumulator } from '../utils/recognition-accumulator.ts';
import { processFinalTranscript } from '../utils/text-processing.ts';

const final = (transcript) => Object.assign([{ transcript }], { isFinal: true });
const interim = (transcript) => Object.assign([{ transcript }], { isFinal: false });
const accumulator = (lang = 'en-US') =>
  createRecognitionAccumulator((raw) => processFinalTranscript(raw, { lang, punctuationCommands: true }));

test('commits each final once and carries no surrounding spaces', () => {
  const acc = accumulator();
  const results = [final(' hello there ')];
  assert.equal(acc.consume(results).finalText, 'hello there');
  assert.equal(acc.consume(results).finalText, '');
});

test('keeps a line break said on its own and drops blank finals', () => {
  const acc = accumulator('fa-IR');
  const results = [final('سلام')];
  assert.equal(acc.consume(results).finalText, 'سلام');
  results.push(final('  '));
  assert.equal(acc.consume(results).finalText, '');
  results.push(final('خط جدید'));
  assert.equal(acc.consume(results).finalText, '\n');
});

test('joins several finals from one event', () => {
  const acc = accumulator();
  assert.equal(acc.consume([final('one'), final(' period'), final(' two')]).finalText, 'one. two');
});

test('hands back the unfinished tail once', () => {
  const acc = accumulator();
  acc.consume([interim('still talking')]);
  assert.equal(acc.takePendingFinal(), 'still talking');
  assert.equal(acc.takePendingFinal(), '');
});

test('keeps the shown words when the engine closes a segment with a blank final', () => {
  const acc = accumulator('fa-IR');
  acc.consume([interim('امروز من به'), interim(' بازار')]);
  const chunk = acc.consume([final(' ')]);
  assert.equal(chunk.finalText, 'امروز من به بازار');
  assert.equal(chunk.rescued, true);
  assert.equal(chunk.withdrawn, 0);
  assert.equal(acc.takePendingFinal(), '');
});

test('does not rescue a tail that the engine is still showing', () => {
  const acc = accumulator();
  acc.consume([interim('one two')]);
  const chunk = acc.consume([final(''), interim(' two')]);
  assert.equal(chunk.finalText, '');
  assert.equal(chunk.rescued, false);
});

test('does not rescue after a tail that was withdrawn without a final', () => {
  const acc = accumulator();
  acc.consume([interim('noise')]);
  assert.equal(acc.consume([]).withdrawn, 5);
  assert.equal(acc.consume([final('')]).finalText, '');
});

test('counts what a shorter final leaves out', () => {
  const acc = accumulator();
  acc.consume([interim('one two three')]);
  const chunk = acc.consume([final('one two')]);
  assert.equal(chunk.finalText, 'one two');
  assert.equal(chunk.withdrawn, 6);
});
