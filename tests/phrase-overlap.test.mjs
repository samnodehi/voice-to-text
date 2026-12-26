import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitOverlap } from '../utils/phrase-overlap.ts';

const rest = (shown, text) => splitOverlap(shown, text).rest;

test('only the words that follow the shown ones are new', () => {
  assert.equal(rest('امروز هوا خوب', 'امروز هوا خوب است'), 'است');
  assert.equal(rest('امروز هوا خوب', 'امروز هوا خوب'), '');
  assert.equal(rest('Hello there', 'hello there, friend'), ', friend');
});

test('a word revised along the way is not written again', () => {
  assert.equal(rest('سلام من خوبم', 'سلام ما خوبم دیگه'), 'دیگه');
});

test('a last word that changed or grew is written again rather than lost', () => {
  assert.equal(rest('امروز هوا خوب', 'امروز هوا خوبه است'), 'خوبه است');
  assert.equal(rest('دیروز یک کتا', 'دیروز یک کتابخانه دیدم'), 'کتابخانه دیدم');
  assert.equal(rest('می خواهم به', 'می\u200cخواهم که بروم'), 'که بروم');
  assert.equal(rest('ساعت ۲۰', 'ساعت ۲۵'), '۲۵');
  assert.equal(rest('امروز هوا خوب', 'امروز هوا گرم است'), 'گرم است');
});

test('words joined by a zero-width non-joiner line up', () => {
  assert.equal(rest('من می', 'من می\u200cخواهم بروم'), 'خواهم بروم');
  assert.equal(rest('من می\u200cروم', 'من می روم خانه'), 'خانه');
});

test('a spoken command that became punctuation does not cost the next word', () => {
  assert.equal(rest('خرابی ویرگول', 'خرابی، راه'), 'راه');
  assert.equal(rest('خرابی ویرگول راه', 'خرابی، راه افتاد'), 'افتاد');
});

test('marks of a word left behind are not written by themselves', () => {
  assert.equal(rest('است نقطه', 'است.'), '');
  assert.equal(rest('hello there.', 'hello there.'), '');
  assert.equal(rest('I like C++', 'I like C++ a lot'), 'a lot');
});

test('scripts written without spaces are compared by character', () => {
  assert.equal(rest('我们今天', '我们今天去公园'), '去公园');
  assert.equal(rest('今日はいい', '今日はいい天気です'), '天気です');
});

test('words that differ only in vowel signs are different words', () => {
  assert.equal(rest('का', 'की किताब'), 'की किताब');
});

test('Persian and Latin digits compare equal', () => {
  assert.equal(rest('ساعت 12', 'ساعت ۱۲ ظهر'), 'ظهر');
});

test('a repeated word is matched once per occurrence', () => {
  assert.equal(rest('خیلی', 'خیلی خیلی خوب'), 'خیلی خوب');
  assert.equal(rest('تا شاخه شاخه', 'تا شاخه شاخه را'), 'را');
});

test('a final for part of the phrase leaves the other shown words pending', () => {
  assert.deepEqual(splitOverlap('امروز هوا خوب است', 'امروز هوا'), { rest: '', unreached: 'خوب است' });
});

test('unrelated text is new as a whole', () => {
  assert.deepEqual(splitOverlap('امروز هوا', 'فردا'), { rest: 'فردا', unreached: '' });
  assert.equal(rest('امروز هوا', '\n'), '\n');
});

test('a shown word that the final replaced is not carried into the next phrase', () => {
  assert.equal(splitOverlap('من رفتم خانه', 'من رفتم خونمون').unreached, '');
});

test('a command that became a mark is not awaited again', () => {
  assert.equal(splitOverlap('سلام خط جدید', 'سلام\n').unreached, '');
  assert.equal(splitOverlap('are you there question mark', 'are you there?').unreached, '');
});

test('a mark said after the split is written', () => {
  assert.equal(rest('سلام', 'سلام.'), '.');
  assert.equal(rest('سلام', 'سلام، خوبی'), '، خوبی');
});

test('line breaks after the shown words survive', () => {
  assert.equal(rest('سلام', 'سلام\nدنیا'), '\nدنیا');
});
