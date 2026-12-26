import { joinChunk } from './spacing.ts';

/**
 * Turns the Web Speech API's cumulative result list into a monotonic stream of
 * "newly committed text" + "current tail".
 *
 * Three properties matter here, and all were real defects:
 *
 * 1. **No duplication.** `event.results` is cumulative and the engine may revise and
 *    re-report earlier entries, so `event.resultIndex` can move backwards. Committing
 *    whatever the event points at duplicated text. We track our own counter, which only
 *    ever moves forward.
 * 2. **No loss.** A `continuous` session that ends (silence timeout, or the user stopping)
 *    throws away its un-finalized tail, and the restarted session starts from an empty
 *    list. `takePendingFinal()` lets the caller commit that tail before it disappears.
 * 3. **No erasure by a blank final.** Chrome sometimes closes a segment with an empty
 *    final although it had shown words for it (seen after `stop()`). Taking that literally
 *    deletes text from the page, so the words last shown are committed instead.
 */

/**
 * The slice of SpeechRecognitionResult we actually read. Declared structurally (index
 * signature, not a literal `0`) so the real DOM `SpeechRecognitionResultList` is assignable.
 */
export interface ResultLike {
  readonly isFinal: boolean;
  readonly [alternative: number]: { readonly transcript: string };
}

export interface RecognitionChunk {
  /** Newly finalized and normalized text, no surrounding spaces. '' if none this event. */
  finalText: string;
  /** The still-revising tail, raw. '' once it has been finalized. */
  interimText: string;
  /** `finalText` is the shown tail, kept because the engine's final for it was blank. */
  rescued: boolean;
  /** Characters of the previously shown tail that this event no longer carries at all. */
  withdrawn: number;
}

export interface RecognitionAccumulator {
  consume(results: ArrayLike<ResultLike>): RecognitionChunk;
  /**
   * Hand back the un-finalized tail as committed text, exactly once. Returns '' when the
   * engine already finalized it, so this can be called on every session end without risk
   * of committing the same words twice.
   */
  takePendingFinal(): string;
  /** A restarted session numbers its results from zero again. */
  resetSessionIndex(): void;
  /** Characters currently held un-finalized. 0 means the engine has nothing in flight. */
  pendingLength(): number;
}

export function createRecognitionAccumulator(
  normalizeFinal: (raw: string) => string,
): RecognitionAccumulator {
  let finalizedCount = 0;
  let pendingInterim = '';

  return {
    consume(results) {
      let finalText = '';
      let interimText = '';
      let rawFinalLength = 0;
      let closedSegment = false;
      for (let i = finalizedCount; i < results.length; i++) {
        const result = results[i];
        if (result === undefined) continue;
        // A final with no readable alternative must still advance the counter, or we would
        // re-walk it on every event forever. Missing text is treated as empty, not skipped.
        const raw = result[0]?.transcript ?? '';
        if (result.isFinal) {
          // Chrome emits blank finals during long sessions; joinChunk turns them into ''.
          // A line break on its own ("new line" said after a pause) is not blank.
          finalText += joinChunk(finalText, normalizeFinal(raw));
          rawFinalLength += raw.trim().length;
          closedSegment = true;
          finalizedCount = i + 1;
        } else {
          interimText += raw;
        }
      }
      const shown = pendingInterim.trim();
      // Only a blank final that is alone in its event: with other results beside it there is
      // no telling which of the shown words they already carry.
      const rescued = closedSegment && !finalText && !interimText && shown !== '';
      if (rescued) finalText = joinChunk('', normalizeFinal(shown));
      const withdrawn = rescued
        ? 0
        : Math.max(0, shown.length - rawFinalLength - interimText.trim().length);
      pendingInterim = interimText;
      return { finalText, interimText, rescued, withdrawn };
    },

    takePendingFinal() {
      const tail = pendingInterim;
      pendingInterim = '';
      return tail.trim() ? joinChunk('', normalizeFinal(tail)) : '';
    },

    resetSessionIndex() {
      finalizedCount = 0;
    },

    pendingLength() {
      return pendingInterim.length;
    },
  };
}
