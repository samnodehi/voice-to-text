import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processFinalTranscript } from '../utils/text-processing.ts';

const run = (lang, text, punctuationCommands = true) =>
  processFinalTranscript(text, { lang, punctuationCommands });

test('ordinary words that double as commands survive mid-segment', () => {
  const unchanged = [
    ['fa-IR', 'فاصله خانه تا مدرسه زیاد است'],
    ['fa-IR', 'این نقطه ضعف ماست'],
    ['fa-IR', 'تیم اینتر میلان برد'],
    ['fa-IR', 'فاصله بین دو نقطه را حساب کن'],
    ['fa-IR', 'او یک علامت سوال بزرگ است'],
    ['fa-IR', 'خط بعدی مترو شلوغ است'],
    ['en-US', 'the trial period ends on Monday'],
    ['en-US', 'colon cancer screening is important'],
    ['fr-FR', 'le point de vue est clair'],
  ];
  for (const [lang, text] of unchanged) assert.equal(run(lang, text), text);
});

test('a command acts when the speaker pauses after it', () => {
  assert.equal(run('en-US', 'hello period'), 'hello.');
  assert.equal(run('en-US', 'how are you question mark'), 'how are you?');
  assert.equal(run('en-US', 'first line period new line'), 'first line.\n');
  assert.equal(run('fa-IR', 'سلام نقطه'), 'سلام.');
  assert.equal(run('fa-IR', 'حال شما خوب است علامت سوال'), 'حال شما خوب است؟');
  assert.equal(run('fr-FR', 'bonjour deux points'), 'bonjour:');
});

test('a command said on its own is kept', () => {
  assert.equal(run('en-US', 'period'), '.');
  assert.equal(run('en-US', 'new line'), '\n');
  assert.equal(run('fa-IR', 'خط جدید'), '\n');
  assert.equal(run('fa-IR', 'پاراگراف جدید'), '\n\n');
});

test('commas act anywhere', () => {
  assert.equal(run('en-US', 'hello comma world'), 'hello, world');
  assert.equal(run('fa-IR', 'سلام ویرگول خوبی'), 'سلام، خوبی');
  assert.equal(run('fa-IR', 'اول نقطه ویرگول دوم'), 'اول؛ دوم');
});

test('switching commands off leaves every word alone', () => {
  assert.equal(run('en-US', 'hello period', false), 'hello period');
});
