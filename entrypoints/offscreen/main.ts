/**
 * Runs inside the hidden offscreen document (chrome-extension:// origin).
 * Owns the single active SpeechRecognition session for the whole extension —
 * only one field, in one tab, can be dictated into at a time.
 *
 * IMPORTANT (confirmed empirically, not just from docs): calling `recognition.start()`
 * with no arguments fails with error "not-allowed" in an offscreen document, even though
 * the extension origin already has microphone permission granted (via the onboarding
 * page). SpeechRecognition negotiates its own mic access internally, and that
 * negotiation apparently requires a visible page — something an offscreen document by
 * definition never has.
 *
 * Fix: we capture the microphone ourselves with getUserMedia (which *is* documented and
 * supported inside offscreen documents via the "USER_MEDIA" reason) and hand the
 * resulting MediaStreamTrack to `recognition.start(audioTrack)`. Per spec, starting from
 * a track sets `requestMicrophonePermission = false`, so SpeechRecognition skips its own
 * negotiation entirely and just consumes the audio we're already legitimately capturing.
 * See docs/research-notes.md, section 1a.
 *
 * This listener only ever receives `target: 'offscreen'` *commands* relayed by
 * background — never a client's original `target: 'background'` request — see the
 * messaging contract's docs for why that distinction matters. See docs/research-notes.md,
 * section 1b, for the "double start" bug that taught us this.
 */

type RecognitionCtor = typeof SpeechRecognition;

const FATAL_ERRORS: ReadonlySet<RecognitionErrorCode> = new Set([
  'not-allowed',
  'audio-capture',
  'service-not-allowed',
  'language-not-supported',
]);

/**
 * Guards against a tight restart loop if the browser keeps ending the session immediately.
 * The budget is only meant to catch an *unproductive* loop, so `onresult` clears it — a long
 * dictation with many natural pauses restarts often and must never be shut down for it.
 */
const MAX_RESTARTS_IN_WINDOW = 5;
const RESTART_WINDOW_MS = 10_000;

/**
 * Chrome can hold one `continuous` segment open for a very long time, and text that is
 * still un-finalized inside it can be revised away — whole sentences went missing that way.
 * Shorter segments lose less. We force a segment boundary once one has run this long, but
 * ONLY while the microphone is actually quiet: stopping mid-word would clip audio during the
 * restart gap, which would be trading an occasional loss for a guaranteed one.
 */
const SEGMENT_SOFT_MAX_MS = 8_000;
const SILENCE_LEVEL = 0.045;
const SILENCE_HOLD_MS = 700;

/** Counters for one dictation, logged when it ends — enough to diagnose a session after the fact. */
interface SessionStats {
  resultEvents: number;
  finals: number;
  interims: number;
  restarts: number;
  errors: string[];
  /** Segment boundaries we forced during a silence, to keep segments short. */
  forcedSegments: number;
  /** Blank finals for a segment that had shown words; the shown words were kept. */
  blankFinals: number;
  /**
   * Times the engine took back a sizeable piece of what it had shown, and how much in all.
   * That loss happens upstream of us.
   */
  withdrawals: number;
  withdrawnChars: number;
}
const newStats = (): SessionStats => ({
  resultEvents: 0, finals: 0, interims: 0, restarts: 0, errors: [],
  forcedSegments: 0, blankFinals: 0, withdrawals: 0, withdrawnChars: 0,
});
let stats = newStats();
/** Smaller losses are the engine's ordinary second thoughts about a word. */
const WITHDRAWAL_CHARS = 10;

let recognition: SpeechRecognition | null = null;
let audioStream: MediaStream | null = null;
let currentSource: RecognitionSource | null = null;
/** Commits the running session's un-finalized words; for when it is cut off from outside. */
let flushCurrentSession: (() => void) | null = null;
/** Drops what the running session has not finalized and cuts the engine off. */
let abandonCurrentPhrase: (() => void) | null = null;
let shouldBeListening = false;
let lastErrorCode: RecognitionErrorCode | null = null;
let restartTimestamps: number[] = [];

// Live mic-level metering (for the popup waveform). Taps the same stream SpeechRecognition
// uses, via an AnalyserNode, and emits a smoothed 0–1 level a few times per second.
let levelContext: AudioContext | null = null;
let levelTimer: ReturnType<typeof setInterval> | undefined;

function startLevelMeter(stream: MediaStream, source: RecognitionSource, onLevel?: (level: number) => void) {
  stopLevelMeter();
  try {
    const ctx = new AudioContext();
    levelContext = ctx;
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    let smoothed = 0;
    levelTimer = setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const sample of buf) sum += sample * sample;
      const level = Math.min(1, Math.sqrt(sum / buf.length) * 4); // scale RMS into a lively 0–1
      smoothed = smoothed * 0.6 + level * 0.4; // ease so the meter doesn't jitter
      emit({ target: 'client', type: 'recognition:level', source, level: smoothed });
      onLevel?.(smoothed);
    }, 90);
  } catch {
    // Metering is a nicety; never let it break recognition.
    stopLevelMeter();
  }
}

function stopLevelMeter() {
  if (levelTimer) clearInterval(levelTimer);
  levelTimer = undefined;
  levelContext?.close().catch(() => {});
  levelContext = null;
}

/**
 * Bumped by every start/stop call. `startRecognition` awaits microphone capture and
 * on-device availability before it actually calls `.start()`; if a newer start/stop
 * request arrives during that gap, the generation check lets the stale call abandon
 * itself (and release whatever track it already grabbed) instead of starting a second,
 * uncontrolled session.
 */
let setupGeneration = 0;

/** Set by stopRecognition() right before it calls .stop(), consumed by the resulting onend. */
let pendingStopReason: 'user-stopped' | 'sensitive-field' | undefined;

function getRecognitionCtor(): RecognitionCtor | undefined {
  return window.SpeechRecognition ?? window.webkitSpeechRecognition;
}

/**
 * Browser APIs are not guaranteed to settle in bounded time, and offscreen documents in
 * particular have already shown one undocumented quirk (see the file header) — never let
 * a single await here be able to hang the whole session indefinitely.
 */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out after ${ms}ms: ${label}`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * Chrome 139+ can run recognition fully on-device for a growing list of languages
 * (see docs/research-notes.md). We always ask; today `fa-IR` reports "unavailable"
 * so this simply falls through to the normal server-based engine, but the moment
 * Google adds a language to that list, dictation becomes private with zero code changes.
 */
async function supportsOnDevice(ctor: RecognitionCtor, lang: string): Promise<boolean> {
  if (typeof ctor.available !== 'function') return false;
  try {
    const status = await withTimeout(
      ctor.available({ langs: [lang], processLocally: true }),
      3000,
      'SpeechRecognition.available()',
    );
    return status === 'available';
  } catch {
    return false;
  }
}

function tooManyRestarts(): boolean {
  const now = Date.now();
  restartTimestamps = restartTimestamps.filter((t) => now - t < RESTART_WINDOW_MS);
  restartTimestamps.push(now);
  return restartTimestamps.length > MAX_RESTARTS_IN_WINDOW;
}

function emit(
  message:
    | RecognitionStartedMessage
    | RecognitionResultMessage
    | RecognitionLevelMessage
    | RecognitionErrorMessage
    | RecognitionEndedMessage
    | RecognitionDiscardedMessage,
) {
  browser.runtime.sendMessage(message).catch((error) => {
    // Usually benign (the client tab closed mid-session), but a failure here means a
    // recognition result was silently dropped — never swallow it without a trace.
    console.warn('[voice-to-text/offscreen] failed to deliver', message.type, error);
  });
}

function stopAudioStream() {
  stopLevelMeter();
  audioStream?.getTracks().forEach((track) => track.stop());
  audioStream = null;
}

function teardownCurrentRecognition() {
  if (recognition) {
    const supersededSource = currentSource;
    // abort() drops whatever is still un-finalized, so hand it to its owner first.
    flushCurrentSession?.();
    recognition.onstart = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try {
      recognition.abort();
    } catch {
      // already stopped
    }
    recognition = null;
    // Only one session can run at a time; a new start() pre-empting an old one is the
    // only current caller of this path. Tell the pre-empted tab so its UI resets instead
    // of showing "recording" forever.
    if (supersededSource) {
      emit({ target: 'client', type: 'recognition:ended', source: supersededSource, reason: 'superseded' });
    }
  }
  stopAudioStream();
}

async function startRecognition(lang: string, source: RecognitionSource, config: OffscreenRunConfig) {
  // Bulletproofing: a start request that never resolves in an 'ended' leaves the client
  // UI stuck at "starting" forever with no error — which is exactly how a bug where this
  // function threw before emitting anything (offscreen has no chrome.storage access) hid
  // itself. Any unexpected throw now surfaces as a clean error + ended. See NOTES.md.
  const myGeneration = ++setupGeneration;
  try {
    await startRecognitionInner(myGeneration, lang, source, config);
  } catch (error) {
    console.error('[voice-to-text/offscreen] startRecognition threw', error);
    if (myGeneration !== setupGeneration) return; // a newer start/stop owns the state now
    shouldBeListening = false;
    recognition = null;
    currentSource = null;
    stopAudioStream();
    emit({ target: 'client', type: 'recognition:error', source, error: 'unknown', message: String(error) });
    emit({ target: 'client', type: 'recognition:ended', source });
  }
}

async function startRecognitionInner(
  myGeneration: number,
  lang: string,
  source: RecognitionSource,
  config: OffscreenRunConfig,
) {
  teardownCurrentRecognition();

  const Ctor = getRecognitionCtor();
  if (!Ctor) {
    // Every start request must eventually resolve in exactly one 'ended', regardless of
    // how it failed, so clients have a single reliable "the session is definitely over"
    // signal instead of needing to guess based on which error occurred where.
    emit({
      target: 'client',
      type: 'recognition:error',
      source,
      error: 'unknown',
      message: 'SpeechRecognition is not supported in this browser.',
    });
    emit({ target: 'client', type: 'recognition:ended', source });
    return;
  }

  shouldBeListening = true;
  currentSource = source;
  lastErrorCode = null;
  pendingStopReason = undefined; // a stop that never produced an onend must not label this session
  restartTimestamps = [];
  stats = newStats();

  // Text-processing prefs are passed in by background — offscreen documents can't read
  // chrome.storage themselves (only chrome.runtime is available here).
  const processing: ProcessingOptions = {
    lang,
    punctuationCommands: config.punctuationCommands,
  };
  // Per-session, so a new dictation always starts from a clean result index.
  const accumulator = createRecognitionAccumulator((raw) => processFinalTranscript(raw, processing));

  let stream: MediaStream;
  const capture = navigator.mediaDevices.getUserMedia({ audio: true });
  try {
    stream = await withTimeout(capture, 8000, 'getUserMedia()');
  } catch (error) {
    // withTimeout only stops *waiting*; the request itself may still succeed afterwards,
    // and nothing else holds a reference to that stream. Release it when it lands.
    capture.then((late) => late.getTracks().forEach((t) => t.stop()), () => {});
    console.error('[voice-to-text/offscreen] getUserMedia failed', error);
    if (myGeneration !== setupGeneration) return abandonSetup(source);
    shouldBeListening = false;
    currentSource = null;
    // A permission the user can grant is a different problem from a broken or missing
    // microphone, and only the first has a page that fixes it. When the operating system is
    // what refuses, Chrome says "by system" and that page would not help.
    const reason = error instanceof DOMException ? error.message : String(error);
    const notGranted =
      error instanceof DOMException &&
      (error.name === 'NotAllowedError' || error.name === 'SecurityError') &&
      !/by system/i.test(reason);
    emit({
      target: 'client',
      type: 'recognition:error',
      source,
      error: notGranted ? 'not-allowed' : 'audio-capture',
      message: reason,
    });
    emit({ target: 'client', type: 'recognition:ended', source });
    return;
  }

  if (myGeneration !== setupGeneration) {
    // Superseded while awaiting getUserMedia; release the track we just grabbed and bail.
    stream.getTracks().forEach((track) => track.stop());
    return abandonSetup(source);
  }
  audioStream = stream;
  const track = stream.getAudioTracks()[0];
  if (!track) {
    // getUserMedia resolved without an audio track (device yanked mid-negotiation). Every
    // start must still resolve in exactly one 'ended', so report and bail cleanly.
    stopAudioStream();
    shouldBeListening = false;
    currentSource = null;
    emit({
      target: 'client',
      type: 'recognition:error',
      source,
      error: 'audio-capture',
      message: 'The microphone stream had no audio track.',
    });
    emit({ target: 'client', type: 'recognition:ended', source });
    return;
  }

  /** When the currently open (un-finalized) segment began, and how long it ever got. */
  let segmentStartedAt: number | null = null;
  let silenceSince: number | null = null;
  const speechClock = createSpeechClock(SILENCE_LEVEL);
  let lastTranscript = '';
  /** The open phrase was thrown away: nothing more of this run is wanted. */
  let phraseAbandoned = false;

  const instance = new Ctor();
  instance.lang = lang;
  instance.continuous = true;
  instance.interimResults = true;
  instance.maxAlternatives = 1;
  if (await supportsOnDevice(Ctor, lang)) {
    instance.processLocally = true;
  }
  if (myGeneration !== setupGeneration) {
    // Superseded while awaiting on-device availability. Release *our* track by hand:
    // stopAudioStream() closes whatever `audioStream` now points at and stops the level
    // meter, which by this point may belong to the session that replaced us.
    stream.getTracks().forEach((t) => t.stop());
    return abandonSetup(source);
  }

  instance.onstart = () => {
    emit({ target: 'client', type: 'recognition:started', source });
  };

  instance.onresult = (event: SpeechRecognitionEvent) => {
    // abort() does nothing to an engine that is already stopping, which goes on to report
    // the phrase; and a result can be on its way when it does take effect.
    if (phraseAbandoned) return;
    lastErrorCode = null;
    // A result means this session is productive. Clearing the restart budget here is the
    // difference between "guard against a broken loop" and "shut the user up mid-dictation
    // because they paused six times" — the latter is what actually happened.
    restartTimestamps = [];
    const { finalText, interimText, rescued, withdrawn } = accumulator.consume(event.results);
    stats.resultEvents++;
    if (rescued) stats.blankFinals++;
    if (withdrawn >= WITHDRAWAL_CHARS) {
      stats.withdrawals++;
      stats.withdrawnChars += withdrawn;
    }
    // A stalled engine can keep re-reporting the same words, which is not an answer.
    if (finalText || interimText !== lastTranscript) speechClock.heard(Date.now());
    lastTranscript = interimText;
    if (finalText) stats.finals++;
    if (interimText) stats.interims++;
    if (finalText) segmentStartedAt = null;
    if (interimText && segmentStartedAt === null) segmentStartedAt = Date.now();
    // Always emit: the event only fires when something changed, and an interim that shrank
    // back to '' still has to reach the client so it can clear the stale tail.
    emit({ target: 'client', type: 'recognition:result', source, finalText, interimText });
  };

  instance.onerror = (event: SpeechRecognitionErrorEvent) => {
    if (phraseAbandoned && event.error === 'aborted') return;
    lastErrorCode = (event.error as RecognitionErrorCode) || 'unknown';
    stats.errors.push(lastErrorCode);
    // 'no-speech' fires on every natural pause and 'aborted' on a normal stop; logging those
    // as errors buries the real ones in noise. They still show up in the session summary.
    if (lastErrorCode !== 'no-speech' && lastErrorCode !== 'aborted') {
      console.error('[voice-to-text/offscreen] recognition error:', lastErrorCode, event.message);
    }
    emit({ target: 'client', type: 'recognition:error', source, error: lastErrorCode, message: event.message || undefined });
  };

  /**
   * Commit whatever the engine was still revising. A session that ends — whether the user
   * stopped it or Chrome timed it out on silence — throws away its un-finalized tail, and
   * the restarted session begins from an empty result list, so anything not committed here
   * is gone for good. If Chrome did finalize the tail first, onresult already cleared
   * pendingInterim and this is a no-op, so it can never double-commit.
   */
  const flushPendingInterim = () => {
    const finalText = accumulator.takePendingFinal();
    if (!finalText) return;
    emit({ target: 'client', type: 'recognition:result', source, finalText, interimText: '' });
  };

  /**
   * The user cleared or closed the transcript. Only cutting the engine off keeps the phrase
   * from coming back: its later text cannot be told apart from what is said afterwards. It is
   * cut off even with nothing reported yet, because words already spoken may still be on the way.
   */
  const abandonPhrase = () => {
    const finalText = accumulator.takePendingFinal();
    emit({ target: 'client', type: 'recognition:discarded', source, finalText });
    lastTranscript = '';
    phraseAbandoned = true;
    // A cut the user asked for is no sign of an engine that cannot stay up.
    restartTimestamps = [];
    instance.abort();
  };

  /**
   * The one place a session's life ends: release the microphone, record what happened, and
   * tell the client exactly once. Reached from `onend` normally, and directly when the
   * engine refuses to restart — in which case no `onend` is ever coming.
   */
  const finishSession = () => {
    shouldBeListening = false;
    recognition = null;
    currentSource = null;
    stopAudioStream();
    // One string, so the line can be copied out of the console whole.
    const summary = { reason: pendingStopReason ?? 'engine', ...stats, ...speechClock.snapshot(Date.now()) };
    console.info(`[voice-to-text/offscreen] session ended ${JSON.stringify(summary)}`);
    emit({ target: 'client', type: 'recognition:ended', source, reason: pendingStopReason });
    pendingStopReason = undefined;
  };

  /** Resume the same engine on the same track; false if it refused. */
  const resume = () => {
    // After a cut that found the engine already down, no onend comes to lift this.
    phraseAbandoned = false;
    try {
      instance.start(track);
      return true;
    } catch {
      return false;
    }
  };

  instance.onend = () => {
    // A superseded instance owns nothing any more: letting its late onend run would stop
    // the live session's microphone and send a second 'ended' for it.
    if (recognition !== instance) return;
    phraseAbandoned = false;
    const isFatal = lastErrorCode !== null && FATAL_ERRORS.has(lastErrorCode);
    const trackStillLive = track.readyState === 'live';
    flushPendingInterim();

    if (shouldBeListening && !isFatal && trackStillLive) {
      if (tooManyRestarts()) {
        // Genuinely stuck (restarting with nothing to show for it). Ending quietly here is
        // what made dictation "just stop writing" with no explanation, so say so.
        console.warn('[voice-to-text/offscreen] restart loop detected; stopping', stats);
        emit({
          target: 'client',
          type: 'recognition:error',
          source,
          error: 'unknown',
          message: 'Recognition kept restarting without producing results; stopped.',
        });
      } else {
        // Chrome auto-stops `continuous` recognition after periods of silence; restart
        // transparently, reusing the same track, so dictation feels uninterrupted.
        // The new session reports results from index 0 again, so reset our own counter.
        stats.restarts++;
        accumulator.resetSessionIndex();
        segmentStartedAt = null;
        silenceSince = null;
        if (!resume()) {
          setTimeout(() => {
            // Identity, not generation: a stop bumps `setupGeneration` as well, so a
            // generation check here would skip the very cleanup this timer exists for. A
            // newer *session* is what must be left alone, and that one has replaced
            // `recognition` with its own instance.
            if (recognition !== instance) return;
            // Giving up silently here was the other way the microphone stayed open with
            // nothing left to close it: no restart, no onend, and no 'ended' for anyone.
            if (!shouldBeListening) return finishSession();
            if (resume()) return;
            console.warn('[voice-to-text/offscreen] recognition would not restart; ending session', stats);
            emit({
              target: 'client',
              type: 'recognition:error',
              source,
              error: 'unknown',
              message: 'Recognition could not be restarted.',
            });
            finishSession();
          }, 250);
        }
        return;
      }
    }

    finishSession();
  };

  startLevelMeter(stream, source, (level) => {
    const now = Date.now();
    speechClock.tick(now, level);
    if (level < SILENCE_LEVEL) silenceSince ??= now;
    else silenceSince = null;
    const segmentOpen = segmentStartedAt !== null && accumulator.pendingLength() > 0;
    if (
      shouldBeListening &&
      segmentOpen &&
      now - (segmentStartedAt as number) > SEGMENT_SOFT_MAX_MS &&
      silenceSince !== null &&
      now - silenceSince > SILENCE_HOLD_MS
    ) {
      // Quiet, and this segment has been open too long: close it here so the engine commits
      // what it has instead of holding (and possibly revising away) more and more text.
      silenceSince = null;
      segmentStartedAt = null;
      stats.forcedSegments++;
      try {
        instance.stop();
      } catch {
        // Already stopping; onend will take it from here.
      }
    }
  });

  recognition = instance;
  flushCurrentSession = flushPendingInterim;
  abandonCurrentPhrase = abandonPhrase;
  // Deliberately unguarded: a synchronous throw propagates to startRecognition's catch,
  // which stops the stream and emits the error + 'ended' this session still owes its
  // client. Swallowing it here left the microphone open and the UI stuck on "starting".
  instance.start(track);
}

/**
 * A start that was abandoned between its awaits. Only a *stop* needs reporting: it leaves
 * no session at all, so a client still showing "starting…" would wait for an end that
 * never comes. A newer *start* emits its own started/ended pair for the same source, and
 * must not be pre-empted by an end belonging to the request it replaced.
 */
function abandonSetup(source: RecognitionSource) {
  if (shouldBeListening) return;
  emit({ target: 'client', type: 'recognition:ended', source, reason: pendingStopReason ?? 'user-stopped' });
}

function discardPhrase(requester: RecognitionSource) {
  if (currentSource && !sourcesEqual(requester, currentSource)) return;
  if (recognition) abandonCurrentPhrase?.();
  else emit({ target: 'client', type: 'recognition:discarded', source: requester, finalText: '' });
}

function stopRecognition(requester?: RecognitionSource, anySession?: boolean, discard?: boolean) {
  // Only the tab (or the onboarding page) that owns the session may end it. Without this,
  // a stop sent by a page as it unloads could land on a session started in its place. The
  // grain is the tab, not the frame or the document, which is as fine as `RecognitionSource`
  // gets: two sessions from the same tab are indistinguishable here.
  // `anySession` is the user going into a password or card field, wherever that is.
  if (!anySession && requester && currentSource && !sourcesEqual(requester, currentSource)) return;
  setupGeneration++;
  shouldBeListening = false;
  // The owning frame may not be the one the user moved in, so the reason has to travel with
  // the 'ended'. A later plain stop must not overwrite it.
  if (anySession) pendingStopReason = 'sensitive-field';
  // Let the real onend handler fire so a single, consistent 'recognition:ended' + stream
  // cleanup happens in one place. If nothing is actually running, there's nothing to stop.
  if (recognition) {
    pendingStopReason ??= 'user-stopped';
    // stop() lets the engine finish what it has heard; a discard wants none of it.
    if (discard) abandonCurrentPhrase?.();
    else recognition.stop();
  }
}

browser.runtime.onMessage.addListener((message: unknown) => {
  if (!isExtensionMessage(message) || message.target !== 'offscreen') return undefined;

  if (message.type === 'recognition:start') {
    void startRecognition(message.lang, message.source, message.config);
  } else if (message.type === 'recognition:stop') {
    stopRecognition(message.source, message.anySession, message.discard);
  } else if (message.type === 'recognition:discard') {
    discardPhrase(message.source);
  }
  return undefined;
});
