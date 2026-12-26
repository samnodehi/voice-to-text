/**
 * The engine keeps re-sending a whole phrase until it is final. When the user (or the page)
 * takes over the field in the middle of one, the words already written stay where they are,
 * so only what follows them may be written again. This finds where that starts.
 *
 * Repeating a word is always preferred to losing one.
 */

export interface PhraseOverlap {
  /** The part of `text` that is not on the page yet. */
  rest: string;
  /** Words of `shown` that `text` does not reach (a final that ends only part of the phrase). */
  unreached: string;
}

interface Word {
  /** Letters and digits only, in one spelling, so that the two sides can be compared. */
  key: string;
  /** Where those letters end in the original string. */
  end: number;
  /** Punctuation written after them. */
  trailing: string;
  raw: string;
}

/**
 * A character of a script written without spaces, or a run of anything else. A zero-width
 * non-joiner separates too: final text joins Persian words that interim text keeps apart.
 */
const WORD =
  /[\p{sc=Han}\p{scx=Hira}\p{scx=Kana}\p{sc=Thai}]\p{M}*|[^\s\u200C\p{sc=Han}\p{scx=Hira}\p{scx=Kana}\p{sc=Thai}]+/gu;
const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
/** Marks that belong to the word before them, which in this case stayed behind. */
const LEADING_MARKS = /^[.,;:!?،؛؟。、？！：；।]+[ \t]*/;

const keyOf = (word: string) =>
  word
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(ARABIC_DIGITS, (digit) => String(digit.charCodeAt(0) & 0xf))
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '');

function wordsOf(text: string): Word[] {
  const words: Word[] = [];
  for (const match of text.matchAll(WORD)) {
    const raw = match[0];
    const key = keyOf(raw);
    if (!key) continue;
    const trailing = /[^\p{L}\p{M}\p{N}]*$/u.exec(raw)?.[0] ?? '';
    words.push({ key, raw, trailing, end: match.index + raw.length - trailing.length });
  }
  return words;
}

/**
 * How far into `words` the page still reads: everything up to the last of them that can be
 * found in `text`, in order, however it was reformatted. A word missing before that point was
 * edited in place; words missing after it were taken back and have to be written again.
 */
export function wordsStillIn(words: string, text: string): string {
  const a = wordsOf(words);
  const b = wordsOf(text);
  // common[i][j]: most words shared, in order, by a from i on and b from j on.
  const common = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i]![j] =
        a[i]!.key === b[j]!.key ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
    }
  }
  let reached = 0;
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i]!.key === b[j]!.key) {
      reached = ++i;
      j++;
    } else if (common[i + 1]![j]! >= common[i]![j + 1]!) i++;
    else j++;
  }
  return a.slice(0, reached).map((word) => word.raw).join(' ');
}

/**
 * Splits `text`, the engine's latest version of a phrase, against `shown`, what was written
 * of it. The two are aligned word by word, which tolerates words revised, dropped or added
 * along the way and spoken commands that have since become punctuation. The split always
 * follows a word that is the same on both sides: a last word that changed, or has grown since
 * it was written, is written again.
 */
export function splitOverlap(shown: string, text: string): PhraseOverlap {
  const a = wordsOf(shown);
  const b = wordsOf(text);
  const m = a.length;
  const n = b.length;
  // total[i][j]: fewest edits between the first i words of `a` and the first j of `b`.
  const total = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  // Nothing in common: all of `text` is new.
  let best = { cost: n > 0 ? m : 0, i: 0, j: 0 };

  for (let i = 0; i <= m; i++) {
    for (let j = 0; j <= n; j++) {
      if (i === 0 || j === 0) {
        total[i]![j] = i + j;
        continue;
      }
      const same = a[i - 1]!.key === b[j - 1]!.key;
      const diagonal = total[i - 1]![j - 1]! + (same ? 0 : 1);
      total[i]![j] = Math.min(diagonal, total[i - 1]![j]! + 1, total[i]![j - 1]! + 1);
      if (!same) continue;
      // Shown words beyond the split have vanished if `text` goes on, and are merely not
      // reached yet if `text` ends here.
      const cost = diagonal + (j < n ? m - i : 0);
      if (cost < best.cost || (cost === best.cost && j < best.j)) best = { cost, i, j };
    }
  }

  if (best.j === 0) return { rest: text, unreached: '' };
  const last = b[best.j - 1]!;
  let rest = text.slice(last.end);
  const written = a[best.i - 1]!.trailing;
  if (written && rest.startsWith(written)) rest = rest.slice(written.length);
  // Marks or line breaks after the split are what shown command words have turned into, so
  // those words will not be sent again.
  const over = best.j < n || /[^ \t]/.test(rest);
  rest = rest.replace(/^[ \t\u200C]+/, '');
  return {
    // A mark whose command word stayed behind is dropped; one said since then is written.
    rest: best.i < m ? rest.replace(LEADING_MARKS, '') : rest,
    unreached: over ? '' : a.slice(best.i).map((word) => word.raw).join(' '),
  };
}
