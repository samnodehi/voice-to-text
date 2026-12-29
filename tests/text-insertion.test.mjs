import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFieldWriter } from '../utils/text-insertion.ts';

/** Just enough of a textarea for the writer. */
class FakeTextArea {
  #value = '';
  selectionStart = 0;
  selectionEnd = 0;
  isConnected = true;
  get value() {
    return this.#value;
  }
  set value(next) {
    this.#value = next;
    this.selectionStart = this.selectionEnd = next.length;
  }
  setSelectionRange(start, end) {
    this.selectionStart = start;
    this.selectionEnd = end;
  }
  dispatchEvent() {
    return true;
  }
  click(position) {
    this.setSelectionRange(position, position);
  }
}
globalThis.HTMLTextAreaElement = FakeTextArea;
globalThis.HTMLInputElement = class {};

const start = () => {
  const field = new FakeTextArea();
  const writer = createFieldWriter(field);
  writer.commit('سلام دوستان');
  writer.setInterim('امروز هوا خوب');
  return { field, writer };
};

test('a click during dictation does not repeat the words being dictated', () => {
  const { field, writer } = start();
  field.click(0);
  writer.setInterim('امروز هوا خوب است');
  writer.commit('امروز هوا خوب است');
  assert.equal(field.value, 'است سلام دوستان امروز هوا خوب');
});

test('the same interim re-sent after a click writes nothing', () => {
  const { field, writer } = start();
  field.click(0);
  writer.setInterim('امروز هوا خوب');
  writer.setInterim('امروز هوا خوب');
  assert.equal(field.value, 'سلام دوستان امروز هوا خوب');
  assert.equal(writer.stats().reanchors, 1);
});

test('typing during dictation keeps the typed text and adds only new words', () => {
  const { field, writer } = start();
  field.value += ' X';
  writer.setInterim('امروز هوا خوب است');
  writer.commit('امروز هوا خوب است');
  assert.equal(field.value, 'سلام دوستان امروز هوا خوب X است');
});

test('two clicks in one phrase still repeat nothing', () => {
  const { field, writer } = start();
  field.click(0);
  writer.setInterim('امروز هوا خوب است و');
  field.click(field.value.length);
  writer.setInterim('امروز هوا خوب است و آفتابی');
  writer.commit('امروز هوا خوب است و آفتابی');
  assert.equal(field.value, 'است و سلام دوستان امروز هوا خوب آفتابی');
});

test('the next phrase is written in full', () => {
  const { field, writer } = start();
  field.click(0);
  writer.commit('امروز هوا خوب');
  writer.setInterim('');
  writer.setInterim('امروز هوا');
  writer.commit('امروز هوا');
  assert.equal(field.value, 'امروز هوا سلام دوستان امروز هوا خوب');
});

test('a phrase finalized in two parts after a click', () => {
  const { field, writer } = start();
  field.click(0);
  writer.commit('امروز هوا');
  writer.setInterim('خوب است');
  writer.commit('خوب است');
  assert.equal(field.value, 'است سلام دوستان امروز هوا خوب');
});

test('a page that rewrites the text later does not make it pile up', () => {
  const field = new FakeTextArea();
  const writer = createFieldWriter(field);
  const words = 'یک دو سه چهار پنج';
  words.split(' ').forEach((_, count) => {
    writer.setInterim(words.split(' ').slice(0, count + 1).join(' '));
    field.value = field.value.replaceAll(' ', '  ');
  });
  writer.commit(words);
  assert.deepEqual(field.value.split(/\s+/), words.split(' '));
});

test('a chat box emptied by sending does not get the sent words again', () => {
  const { field, writer } = start();
  field.value = '';
  writer.setInterim('امروز هوا خوب است');
  writer.commit('امروز هوا خوب است');
  assert.equal(field.value, 'است');
});

test('words a page took back out are written again', () => {
  const { field, writer } = start();
  field.value = 'سلام دوستان';
  writer.commit('امروز هوا خوب');
  assert.equal(field.value, 'سلام دوستان امروز هوا خوب');
});

test('a correction typed inside the phrase does not bring the whole phrase back', () => {
  const { field, writer } = start();
  field.value = field.value.replace('هوا', 'هوای');
  writer.commit('امروز هوا خوب است');
  assert.equal(field.value, 'سلام دوستان امروز هوای خوب است');
});

test('words left behind do not leak into the next phrase when live writing is off', () => {
  const field = new FakeTextArea();
  const writer = createFieldWriter(field);
  writer.setInterim('alpha beta');
  field.click(0);
  field.dispatchEvent = () => {
    field.value = field.value.toUpperCase();
    return true;
  };
  writer.setInterim('alpha beta gamma');
  field.dispatchEvent = () => true;
  writer.commit('alpha');
  writer.setInterim('');
  writer.commit('beta version');
  assert.match(field.value, /beta version/);
});

test('words are written again when a page restores what the field held before', () => {
  const { field, writer } = start();
  const before = field.value;
  writer.setInterim('امروز هوا خوب است');
  field.value = before;
  writer.commit('امروز هوا خوب است');
  assert.equal(field.value, 'سلام دوستان امروز هوا خوب است');
});

test('the same words earlier in the field do not count as still written', () => {
  const field = new FakeTextArea();
  const writer = createFieldWriter(field);
  field.value = 'I told you to go. ';
  writer.setInterim('I want to go');
  field.value = 'I told you to go. ';
  writer.commit('I want to go');
  assert.equal(field.value, 'I told you to go. I want to go');
});

test('held text that was discarded is not written or returned later', () => {
  for (const field of [new FakeTextArea(), {}]) {
    field.isConnected = false;
    const writer = createFieldWriter(field);
    writer.commit('سلام');
    assert.equal(writer.flush(), 'سلام');
    writer.discardHeld();
    assert.equal(writer.flush(), '');
    writer.commit('دوستان');
    assert.equal(writer.flush(), 'دوستان');
  }
});

test('only a tail that is still ours counts as showing the phrase', () => {
  const { field, writer } = start();
  assert.equal(writer.showsPhrase(), true);
  field.click(0);
  assert.equal(writer.showsPhrase(), false);
  assert.equal(createFieldWriter({}).showsPhrase(), false);
});

test('reset in the middle of a phrase keeps its words and appends what follows', () => {
  const { field, writer } = start();
  writer.reset();
  writer.setInterim('فردا');
  writer.commit('فردا');
  assert.equal(field.value, 'سلام دوستان امروز هوا خوب فردا');
});

test('a rich editor whose caret cannot be read back keeps its phrases in order', () => {
  // As in a shadow root: the caret is readable until the first insertion, then no longer.
  const words = [];
  let readable = true;
  let at = 0;
  const field = {
    isConnected: true,
    isContentEditable: true,
    matches: () => false,
    contains: (node) => node === field,
    focus: () => {},
  };
  const range = () => ({
    commonAncestorContainer: readable ? field : {},
    endContainer: field,
    endOffset: at,
    cloneRange: () => range(),
    startContainer: field,
    startOffset: at,
  });
  const selection = {
    rangeCount: 1,
    getRangeAt: () => range(),
    collapse: (_node, offset) => { at = offset; },
    removeAllRanges: () => {},
    addRange: (added) => { at = added.endOffset ?? words.length; },
    modify: () => {},
    toString: () => '',
  };
  globalThis.window = { getSelection: () => selection };
  globalThis.document = {
    body: {},
    activeElement: field,
    hasFocus: () => true,
    addEventListener: () => {},
    createRange: () => ({ selectNodeContents() {}, collapse() {}, setEnd() {}, toString: () => '' }),
    execCommand: (_command, _ui, text) => {
      words.splice(at, 0, text.trim());
      at += 1;
      readable = false;
      return true;
    },
  };
  globalThis.HTMLElement = class {};
  try {
    const writer = createFieldWriter(field);
    for (const word of ['one', 'two', 'three']) writer.commit(word);
    assert.deepEqual(words, ['one', 'two', 'three']);
  } finally {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.HTMLElement;
  }
});
