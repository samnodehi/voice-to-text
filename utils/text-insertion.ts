import { deepActiveElement, type EditableField } from './field-detection.ts';
import { splitOverlap, wordsStillIn } from './phrase-overlap.ts';
import { joinChunk } from './spacing.ts';

/**
 * React (and other frameworks that wrap inputs as "controlled" components) override the
 * native `value` setter on input/textarea elements to intercept writes. Setting `.value`
 * directly is invisible to them and gets silently reverted. Calling the *native* setter
 * explicitly, then dispatching a real `input` event, is the standard workaround.
 */
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  nativeSetter?.call(el, value);
}

/**
 * Puts the caret at the end of `field`. Returns false when the editor is no longer in the
 * document: a React-driven editor can replace its nodes between our reading the DOM and our
 * writing to it, and addRange() throws "The given range isn't in document" for a range whose
 * boundaries have been detached. Seen in the wild on chatgpt.com.
 */
function collapseCaretToEnd(field: HTMLElement, selection: Selection): boolean {
  if (!field.isConnected) return false;
  try {
    const range = document.createRange();
    range.selectNodeContents(field);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  } catch {
    return false;
  }
}

/**
 * Has the user's typing moved somewhere else? Writing into a rich editor needs focus, and
 * taking it back from another box, frame or window pane would send their keystrokes into
 * this one. A click on the page background is not "somewhere else".
 */
function userIsElsewhere(field: HTMLElement): boolean {
  // An iframe editor's <body> stays its document's active element after the user leaves.
  if (field === document.body && !document.hasFocus()) return true;
  const active = deepActiveElement();
  if (!active || active === field) return false;
  if (active.matches('input, textarea, select, iframe')) return true;
  if (field.contains(active)) return false;
  if (active instanceof HTMLElement && active.isContentEditable) return !active.contains(field);
  return !document.hasFocus();
}

/**
 * The text on each side of the caret: two characters before it, because a straight quote
 * alone does not say whether it opens or closes, and one after. Chrome does the walking: it knows about line
 * breaks, block boundaries and filler nodes, which a hand-written DOM walk gets wrong.
 */
function neighbours(selection: Selection): { before: string; after: string } {
  const saved = selection.getRangeAt(0).cloneRange();
  const read = (direction: 'backward' | 'forward', characters: number) => {
    selection.removeAllRanges();
    selection.addRange(saved.cloneRange());
    selection.collapse(
      direction === 'backward' ? saved.startContainer : saved.endContainer,
      direction === 'backward' ? saved.startOffset : saved.endOffset,
    );
    for (let i = 0; i < characters; i++) selection.modify('extend', direction, 'character');
    return selection.toString();
  };
  try {
    return { before: read('backward', 2), after: read('forward', 1) };
  } catch {
    return { before: '', after: '' };
  } finally {
    selection.removeAllRanges();
    selection.addRange(saved);
  }
}

/** A caret as plain values: a live Range slides to the start when an editor redraws. */
interface Caret {
  node: Node;
  offset: number;
}

/** The caret, if it is inside `field`. */
function caretIn(field: HTMLElement): Caret | null {
  try {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return null;
    const range = selection.getRangeAt(0);
    if (!field.contains(range.commonAncestorContainer)) return null;
    return { node: range.endContainer, offset: range.endOffset };
  } catch {
    return null;
  }
}

/** The editor being dictated into, and where its caret last was. */
let tracked: { field: HTMLElement; caret: Caret | null } | null = null;
let watchingSelection = false;

/**
 * Follows the caret while the user moves it and types, so that writing can go on from there
 * after a click elsewhere has taken the selection out of the editor. One listener per frame.
 */
function trackCaret(field: HTMLElement) {
  // A restart in another language must not forget the caret of the same editor.
  tracked = { field, caret: caretIn(field) ?? (tracked?.field === field ? tracked.caret : null) };
  if (watchingSelection || typeof document === 'undefined') return;
  watchingSelection = true;
  document.addEventListener('selectionchange', () => {
    if (!tracked) return;
    tracked.caret = caretIn(tracked.field) ?? tracked.caret;
  });
}

/** True when the caret has nothing of `field`'s text before it, which is where focus() puts it. */
function caretAtStart(field: HTMLElement): boolean {
  const caret = caretIn(field);
  if (!caret) return true;
  try {
    const range = document.createRange();
    range.selectNodeContents(field);
    range.setEnd(caret.node, caret.offset);
    return range.toString() === '';
  } catch {
    return true;
  }
}

/** Puts the caret back where it was; false when that place no longer exists. */
function restoreCaret(field: HTMLElement, selection: Selection, caret: Caret | null): boolean {
  if (!caret?.node.isConnected || !field.contains(caret.node)) return false;
  try {
    selection.collapse(caret.node, caret.offset);
    return true;
  } catch {
    return false;
  }
}

/** True when `text` reached the editor (or there was nothing to write). */
function insertIntoContentEditable(field: HTMLElement, text: string): boolean {
  if (!field.isConnected || userIsElsewhere(field)) return false;
  // Read before focus(): focusing an editor the selection has left puts the caret at its start.
  const caretInField = caretIn(field) !== null;
  field.focus();
  // A hidden or inert editor ignores focus(), and execCommand would then type into whatever
  // really has it.
  const active = deepActiveElement();
  if (!active || !(field.contains(active) || active.contains(field))) return false;
  const selection = window.getSelection();
  if (!selection) return false;

  // An editor that redrew while the selection was away may have put its own caret back on
  // focus(); one left at the very start was not put there by anyone.
  const lastCaret = tracked?.field === field ? tracked.caret : null;
  if (!caretInField && !restoreCaret(field, selection, lastCaret) && caretAtStart(field)) {
    if (!collapseCaretToEnd(field, selection)) return false;
  }

  let piece: string;
  try {
    const { before, after } = neighbours(selection);
    piece = joinChunk(before, text, after);
  } catch {
    piece = joinChunk('', text);
  }
  if (!piece) return true;

  // Deprecated but still the most broadly-compatible way to *synthetically* insert text into
  // contenteditable so that rich editors (which listen for real input/beforeinput events, not
  // direct DOM mutation) notice it and undo history stays intact. Chrome has no removal plans.
  try {
    if (document.execCommand('insertText', false, piece)) {
      // Back over a space added to keep off the next word, so punctuation said next attaches.
      if (piece.endsWith(' ')) selection.modify('move', 'backward', 'character');
      return true;
    }
  } catch {
    // Fall through to the manual path below.
  }

  // Manual fallback. Every step can fail if the editor re-renders underneath us, so the whole
  // block is guarded: losing one insertion is acceptable, throwing out of the message handler
  // and taking the dictation session down with it is not.
  try {
    if (selection.rangeCount === 0) return false;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const node = document.createTextNode(piece);
    range.insertNode(node);
    // The editor may drop that node again immediately; only re-select it if it survived.
    if (node.isConnected) {
      range.setStart(node, piece.replace(/ $/, '').length);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: piece }));
    return true;
  } catch (error) {
    console.warn('[voice-to-text] editor rejected the insertion', error);
    return false;
  }
}

/**
 * Writes dictation into one field, keeping the still-revising tail live.
 *
 * Recognition arrives in two forms: an interim tail that keeps being rewritten as the
 * engine changes its mind, and committed text that never changes again. A writer keeps
 * track of where the interim tail currently sits so it can be replaced in place, which is
 * what makes words appear as they are spoken instead of only when a segment finalizes.
 */
export interface FieldWriter {
  /** Show `text` as the (replaceable) tail at the insertion point. */
  setInterim(text: string): void;
  /** Replace the current tail with `text` and make it permanent. */
  commit(text: string): void;
  /** Write anything still held back. Returns what could not be written ('' when nothing). */
  flush(): string;
  /** Drop what is held back: the user cleared or closed the transcript. */
  discardHeld(): void;
  /** True while words of the phrase being recognized are in the field and still replaceable. */
  showsPhrase(): boolean;
  /** Forget the tracked tail without touching the field (session ended). */
  reset(): void;
  /** What actually happened, for the end-of-session diagnostic line. */
  stats(): FieldWriterStats;
}

/**
 * Why this exists: the same recognition stream behaves very differently depending on the
 * field it lands in, and from the offscreen side every session looks identical. These
 * counters say whether live interim actually reached the page or quietly fell back.
 */
export interface FieldWriterStats {
  kind: 'input' | 'textarea' | 'contenteditable';
  /** setInterim calls received vs. writes actually performed (no-op repeats are skipped). */
  interimCalls: number;
  interimWrites: number;
  commits: number;
  /** Times the tail stopped being ours — the user typed/moved, or the page rewrote it. */
  reanchors: number;
  /** False once a rewriting host forced the commit-only fallback. */
  liveInterim: boolean;
}

function createInputWriter(field: HTMLInputElement | HTMLTextAreaElement): FieldWriter {
  // input[type=email] reports a null selectionStart and throws on setSelectionRange, so
  // those fields track the tail as a plain suffix instead of by caret offset.
  const caretAware = (() => {
    try {
      return field.selectionStart !== null;
    } catch {
      return false;
    }
  })();

  // A single-line <input> silently strips newlines from its value (verified in Chrome), so
  // a spoken "new line" would both vanish and desync our tail bookkeeping — what we think we
  // wrote would no longer match what the field holds. Write a space there instead.
  const singleLine = field instanceof HTMLInputElement;
  // Addresses have no spaces in them, so none is ever added there.
  const isAddress = field instanceof HTMLInputElement && (field.type === 'email' || field.type === 'url');
  const sanitize = (text: string) => (singleLine ? text.replace(/[\r\n]+/g, ' ') : text);

  let anchor: number | null = null;
  let tail = '';
  /** The words `tail` holds, without the spacing added around them. */
  let tailWords = '';
  /** The text on each side of the tail when it was written. */
  let tailHead = '';
  let tailRest = '';
  /** Words of the current phrase left behind when the field was taken over. */
  let left = '';
  /** The last interim asked for, before spacing; lets repeats be skipped. */
  let lastInterim = '';
  let caretAfterWrite = -1;
  let interimCalls = 0;
  let interimWrites = 0;
  let commits = 0;
  let reanchors = 0;
  /** Final text for a field the page has since replaced or removed. */
  let held = '';
  /**
   * Some editors rewrite the field's content on every `input` — Google Translate inserts its
   * own transliteration, ProseMirror-style editors normalise. Our tail is then no longer
   * there to replace, so the next interim gets appended instead, and the text runs away
   * ("ab" → "abab" → "ababc"…). Verified reproducible. When that is detected we stop writing
   * interim into this field and fall back to committing finals only, which such editors
   * handle fine.
   */
  let liveInterim = true;

  /**
   * Whether the tail we last wrote is still ours to replace.
   *
   * Matching the tail text at the anchor is not sufficient on its own: if the user keeps
   * typing after us, the old tail is still sitting there and we would happily overwrite it
   * at the wrong position, eating their text. The caret is the decisive signal — it stays
   * exactly where we left it while we are the only writer, and moves the moment the user
   * takes over.
   */
  const owned = () => {
    if (anchor === null || anchor + tail.length > field.value.length) return false;
    if (field.value.substr(anchor, tail.length) !== tail) return false;
    if (!caretAware) return anchor + tail.length === field.value.length;
    return field.selectionStart === caretAfterWrite && field.selectionEnd === caretAfterWrite;
  };

  /** What of the tail is still on the page now that the field has been taken over. */
  const survivors = () => {
    const value = field.value;
    // Emptied by sending a message or deleting everything: those words have had their turn.
    if (!value.trim()) return tailWords;
    // Look only where the tail was: the same words may well occur earlier in the field.
    let from = 0;
    while (from < tailHead.length && value[from] === tailHead[from]) from++;
    const to = tailRest && value.endsWith(tailRest) ? value.length - tailRest.length : value.length;
    return wordsStillIn(tailWords, value.slice(from, Math.max(from, to)));
  };

  const write = (text: string, commit: boolean) => {
    // Writing into a detached element succeeds silently and the words are never seen again.
    if (!field.isConnected) {
      if (commit) held += joinChunk(held, text);
      return;
    }
    if (!owned()) {
      // The user moved or typed — start a fresh tail where they are, and leave whatever we
      // wrote before alone; it is their text now.
      if (anchor !== null) reanchors++;
      // Words a page has taken back out are not left behind, and will be written again.
      const kept = tail ? survivors() : '';
      if (kept) left = left ? `${left} ${kept}` : kept;
      anchor = caretAware ? (field.selectionStart ?? field.value.length) : field.value.length;
      tail = '';
    }
    // The engine sends the whole phrase again; the words left behind are not written twice.
    let fresh = text;
    if (left) {
      const overlap = splitOverlap(left, text);
      fresh = overlap.rest;
      if (commit) left = overlap.unreached;
    }
    if (commit) commits++;
    const start = anchor as number;
    if (!fresh && !tail) {
      caretAfterWrite = caretAware ? (field.selectionStart ?? start) : start;
      return;
    }
    if (!commit) interimWrites++;
    const before = field.value;
    const head = before.slice(0, start);
    const rest = before.slice(start + tail.length);
    const piece = isAddress ? fresh.trim() : joinChunk(head, fresh, rest);
    setNativeValue(field, head + piece + rest);
    // Before a space added to keep off the next word, so punctuation said next attaches.
    const caret = start + piece.replace(/ $/, '').length;
    if (caretAware) {
      try {
        field.setSelectionRange(caret, caret);
      } catch {
        // Some hosts reject programmatic selection; position tracking degrades, not breaks.
      }
    }
    field.dispatchEvent(new Event('input', { bubbles: true }));

    // Did the page keep what we just wrote? Checked for interim only: a commit that the host
    // transforms is still the user's text, but an interim we cannot replace next time is the
    // start of runaway duplication.
    if (!commit && field.value.substr(start, piece.length) !== piece) {
      liveInterim = false;
      // Take our now-unmanageable fragment back out, along with the previous tail it
      // replaced: the final for this segment repeats those words.
      setNativeValue(field, head + rest);
      if (caretAware) {
        try {
          field.setSelectionRange(start, start);
        } catch {
          // As above.
        }
      }
      field.dispatchEvent(new Event('input', { bubbles: true }));
      anchor = null;
      tail = '';
      caretAfterWrite = -1;
      return;
    }
    // Record where the caret actually ended up: a controlled component may reposition it in
    // its input handler, and believing our intended value would make us disown the tail.
    caretAfterWrite = caretAware ? (field.selectionStart ?? caret) : caret;
    if (commit) {
      anchor = caretAfterWrite;
      tail = '';
    } else {
      tail = piece;
      tailWords = fresh;
      tailHead = head;
      tailRest = rest;
    }
  };

  return {
    // Skip no-op rewrites: every write re-fires `input` on the host page, and during
    // dictation that would run the site's own handlers dozens of times per second.
    setInterim: (text) => {
      interimCalls++;
      if (!liveInterim) {
        if (text === '') left = '';
        return;
      }
      const next = sanitize(text);
      // Skipped when there is nothing shown and nothing to show.
      if ((next !== '' || tail !== '') && (next !== lastInterim || !owned())) {
        lastInterim = next;
        write(next, false);
      }
      // The phrase is over; nothing of it will be sent again.
      if (next === '') left = '';
    },
    commit: (text) => {
      lastInterim = '';
      write(sanitize(text), true);
    },
    flush: () => held,
    discardHeld: () => {
      held = '';
    },
    showsPhrase: () => tail !== '' && field.isConnected && owned(),
    reset: () => {
      anchor = null;
      tail = '';
      left = '';
      held = '';
      lastInterim = '';
      caretAfterWrite = -1;
      liveInterim = true;
    },
    stats: () => ({
      kind: singleLine ? 'input' : 'textarea',
      interimCalls,
      interimWrites,
      commits,
      reanchors,
      liveInterim,
    }),
  };
}

/**
 * Rich editors (ChatGPT/ProseMirror, Gmail, Slack) keep their own document model and
 * re-render from it. Maintaining a live interim tail here was tried three times against the
 * real ChatGPT composer and failed each time in a new way: the editor eventually reformats,
 * the tail can no longer be verified, and what is left behind is an orphan fragment in the
 * middle of the user's own sentence. Live word-by-word is a nicety; corrupting the message
 * someone is about to send is not an acceptable price for it.
 *
 * So rich editors get committed text only. Stopping loses nothing — the engine flushes its
 * un-finalized tail before the session ends — it just arrives a phrase at a time.
 */
function createContentEditableWriter(field: HTMLElement): FieldWriter {
  let commits = 0;
  let interimCalls = 0;
  /** Text that arrived while the user was typing somewhere else. */
  let held = '';
  trackCaret(field);
  const flush = () => {
    if (held && insertIntoContentEditable(field, held)) {
      held = '';
      // Where the caret cannot be read back (some shadow-root editors), no older position
      // may be kept: going back to it would put each phrase before the one before.
      if (tracked?.field === field) tracked.caret = caretIn(field);
    }
    return held;
  };
  return {
    setInterim: () => {
      interimCalls++;
    },
    commit: (text) => {
      commits++;
      held += joinChunk(held, text);
      flush();
    },
    flush,
    discardHeld: () => {
      held = '';
    },
    showsPhrase: () => false,
    reset: () => {
      held = '';
    },
    stats: () => ({
      kind: 'contenteditable',
      interimCalls,
      interimWrites: 0,
      commits,
      reanchors: 0,
      liveInterim: false,
    }),
  };
}

export function createFieldWriter(field: EditableField): FieldWriter {
  return field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
    ? createInputWriter(field)
    : createContentEditableWriter(field);
}
