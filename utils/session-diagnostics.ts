/**
 * Numbers about one dictation that tell its failures apart afterwards: an engine that went
 * quiet while the user kept talking, a level meter that heard nothing, or a meter timer the
 * browser slowed down. Counts and durations only, never any dictated text.
 */

/** A longer gap between two meter ticks says nothing about what was heard in it. */
const MAX_TICK_CREDIT_MS = 1000;

export interface SpeechClock {
  /** One level-meter reading. */
  tick(now: number, level: number): void;
  /** The engine's transcript changed. */
  heard(now: number): void;
  snapshot(now: number): SpeechClockReport;
}

export interface SpeechClockReport {
  /** Longest stretch of speech-level audio, in ms, during which the transcript did not change. */
  longestUnansweredSpeechMs: number;
  /** How long before the end the transcript last changed; null if it never did. */
  sinceLastTextMs: number | null;
  maxLevel: number;
  maxTickMs: number;
}

export function createSpeechClock(speechLevel: number): SpeechClock {
  let lastTick: number | null = null;
  let lastText: number | null = null;
  let unanswered = 0;
  let longest = 0;
  let maxLevel = 0;
  let maxTick = 0;

  return {
    tick(now, level) {
      const elapsed = lastTick === null ? 0 : now - lastTick;
      lastTick = now;
      maxTick = Math.max(maxTick, elapsed);
      maxLevel = Math.max(maxLevel, level);
      if (level < speechLevel) return;
      unanswered += Math.min(elapsed, MAX_TICK_CREDIT_MS);
      longest = Math.max(longest, unanswered);
    },
    heard(now) {
      lastText = now;
      unanswered = 0;
    },
    snapshot(now) {
      return {
        longestUnansweredSpeechMs: Math.round(longest),
        sinceLastTextMs: lastText === null ? null : now - lastText,
        maxLevel: Math.round(maxLevel * 1000) / 1000,
        maxTickMs: maxTick,
      };
    },
  };
}
