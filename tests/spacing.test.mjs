import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinChunk } from '../utils/spacing.ts';

test('separates words and nothing else', () => {
  assert.equal(joinChunk('', 'hello'), 'hello');
  assert.equal(joinChunk('Hello', 'world'), ' world');
  assert.equal(joinChunk('Hello ', 'world'), 'world');
  assert.equal(joinChunk('Hello', ' world '), ' world');
  assert.equal(joinChunk('line\n', 'next'), 'next');
  assert.equal(joinChunk('سلام', 'دنیا'), ' دنیا');
});

test('punctuation and line breaks attach to the previous word', () => {
  assert.equal(joinChunk('سلام', '.'), '.');
  assert.equal(joinChunk('سلام', '؟'), '؟');
  assert.equal(joinChunk('hello', '\n'), '\n');
  assert.equal(joinChunk('hello', '\n\n'), '\n\n');
  assert.equal(joinChunk('hello.', 'next'), ' next');
});

test('nothing in, nothing out', () => {
  assert.equal(joinChunk('hello', ''), '');
  assert.equal(joinChunk('hello', '  '), '');
});

test('opening brackets, quotes and invisible characters need no space', () => {
  assert.equal(joinChunk('(', 'hello'), 'hello');
  assert.equal(joinChunk('he said "', 'hello'), 'hello');
  assert.equal(joinChunk('می\u200c', 'روم'), 'روم');
  assert.equal(joinChunk('\u200b', 'hello'), 'hello');
  assert.equal(joinChunk('the "end"', 'now'), ' now');
});

test('a straight quote is opening or closing by what precedes it', () => {
  assert.equal(joinChunk('"', 'hello'), 'hello');
  assert.equal(joinChunk(' "', 'hello'), 'hello');
  assert.equal(joinChunk('("', 'hello'), 'hello');
  assert.equal(joinChunk('o"', 'world'), ' world');
  assert.equal(joinChunk(".'", 'world'), ' world');
  for (const before of [':"', '—"', '-"', '="', '/"', '\'"', '\u200f"', '他说"']) {
    assert.equal(joinChunk(before, 'world'), 'world', JSON.stringify(before));
  }
});

test('text after the caret is kept apart', () => {
  assert.equal(joinChunk('', 'hello', 'world'), 'hello ');
  assert.equal(joinChunk('a ', 'b', ' c'), 'b');
  assert.equal(joinChunk('a', 'b', '.'), ' b');
});

test('Chinese and Japanese are not spaced, Korean is', () => {
  assert.equal(joinChunk('今日は', '晴れ'), '晴れ');
  assert.equal(joinChunk('コーヒー', 'です'), 'です');
  assert.equal(joinChunk('好。', '今天'), '今天');
  assert.equal(joinChunk('안녕', '하세요'), ' 하세요');
});
