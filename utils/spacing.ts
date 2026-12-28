/**
 * Where a space belongs between text that is already there and a piece of dictation.
 *
 * Dictated segments carry no spaces of their own: only the place a segment lands in knows
 * whether one is needed. Deciding it there means "period" said after a pause attaches to the
 * previous word, dictating after typed text does not glue two words together, and nothing
 * already written ever has to be taken back.
 */

/** Characters that already separate, or that open something the next word belongs to. */
const NO_SPACE_AFTER = /[\s\u200B-\u200D\uFEFF([{«“‘]$/u;
const STRAIGHT_QUOTE = /["']$/u;
/** A straight quote after a word or the end of a phrase closes; anywhere else it opens. */
const CLOSING_QUOTE = /[\p{L}\p{M}\p{N}.,!?…،؛؟%)\]}»”’]["']$/u;
/** Punctuation and line breaks that attach to what precedes them. */
const NO_SPACE_BEFORE = /^[\n.,;:!?،؛؟。、？！：；।)\]}»”’]/u;
/** Scripts written without spaces between words. Korean is deliberately not one of them. */
const UNSPACED = /[\p{Script=Han}\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}\u3000-\u303F\uFF00-\uFF60]/u;
const WORD_START = /^[\p{L}\p{N}]/u;

const firstChar = (text: string) => String.fromCodePoint(text.codePointAt(0) ?? 0);
const lastChar = (text: string) => Array.from(text.slice(-2)).at(-1) ?? '';
const unspacedJoin = (left: string, right: string) =>
  UNSPACED.test(lastChar(left)) && UNSPACED.test(firstChar(right));
// Chinese and Japanese put no space before a quote, so a letter of theirs says nothing.
const opensQuote = (before: string) =>
  STRAIGHT_QUOTE.test(before) &&
  (!CLOSING_QUOTE.test(before) || UNSPACED.test(lastChar(before.slice(0, -1))));

/**
 * `chunk` with the spaces it needs to sit between `before` and `after`. Line breaks are kept;
 * the engine's own leading and trailing spaces are not.
 */
export function joinChunk(before: string, chunk: string, after = ''): string {
  const text = chunk.replace(/^[ \t]+|[ \t]+$/g, '');
  if (!text) return '';

  const lead =
    before !== '' &&
    !NO_SPACE_AFTER.test(before) &&
    !opensQuote(before) &&
    !NO_SPACE_BEFORE.test(text) &&
    !unspacedJoin(before, text);
  const trail = WORD_START.test(after) && !text.endsWith('\n') && !unspacedJoin(text, after);

  return `${lead ? ' ' : ''}${text}${trail ? ' ' : ''}`;
}
