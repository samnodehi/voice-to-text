const OFFSCREEN_PATH = '/offscreen.html';
const ONBOARDING_PATH = '/onboarding.html';

/**
 * The background service worker is the only context allowed to own the
 * offscreen document's lifecycle. It lazily creates it on the first
 * recognition request and relays `target: 'background'` client requests to
 * offscreen as `target: 'offscreen'` commands.
 *
 * These are deliberately different `target` values, not just different message
 * `type`s: sendMessage broadcasts to every context, so if a client's original
 * request also carried `target: 'offscreen'`, the offscreen document (once it
 * existed) would pick it up *directly* — in addition to background's relay —
 * and every start/stop got processed twice. See docs/research-notes.md.
 *
 * `target: 'client'` messages (recognition results/errors/etc.) are broadcast by
 * the offscreen document via runtime.sendMessage. That reaches other *extension pages*
 * (like the onboarding page) directly — but crucially it does NOT reach content scripts
 * injected in web-page tabs. Delivery to a content script requires
 * chrome.tabs.sendMessage(tabId, …), which only background can call (offscreen documents
 * have no tabs API). So background forwards every tab-addressed client message to the
 * right tab. See docs/research-notes.md, section 1d — this was the single biggest wrong
 * assumption in the original design.
 */
export default defineBackground(() => {
  browser.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
      browser.tabs.create({ url: browser.runtime.getURL(ONBOARDING_PATH) });
    }
    if (details.reason === 'update') {
      removeRetiredValues().catch((error) => console.warn('[voice-to-text/background] cleanup failed', error));
    }
  });

  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (!isExtensionMessage(message)) return undefined;

    if (message.target === 'client') {
      trackActiveSource(message);
      // Onboarding (an extension page) already got this via the runtime broadcast; only
      // content-script tabs need an explicit hand-off, since runtime.sendMessage never
      // reaches them.
      if (message.source.kind === 'tab') {
        browser.tabs.sendMessage(message.source.tabId, message).catch((error) => {
          // Usually the tab closed or navigated mid-session. But this is also the one place
          // a recognition result can vanish between the engine and the page, so a dropped
          // result must leave a trace rather than looking like the engine mis-heard.
          if (message.type !== 'recognition:level') {
            console.warn('[voice-to-text/background] result not delivered to tab', message.type, error);
          }
        });
      }
      return undefined;
    }

    if (message.target !== 'background') return undefined;

    if (message.type === 'open-options') {
      browser.runtime.openOptionsPage().catch(() => {});
      return undefined;
    }

    if (message.type === 'open-onboarding') {
      browser.tabs.create({ url: browser.runtime.getURL(ONBOARDING_PATH) }).catch(() => {});
      return undefined;
    }

    const source = deriveSource(sender);
    if (!source) return undefined; // message didn't come from a context we can identify/trust

    // Answered through sendResponse: a returned promise only reaches the sender in Chrome
    // 148+, and not yet in every one of those.
    relayToOffscreen(message, source).then(sendResponse, (error) => {
      console.warn('[voice-to-text/background] relay to offscreen failed', message.type, error);
      sendResponse(undefined);
    });
    return true;
  });

  // Safety net: if the tab that owns the active session closes outright, the offscreen
  // document would otherwise keep listening to a mic no one can see or stop.
  browser.tabs.onRemoved.addListener((tabId) => {
    if (activeSource?.kind === 'tab' && activeSource.tabId === tabId) {
      const stopCommand: StopRecognitionCommand = {
        target: 'offscreen',
        type: 'recognition:stop',
        source: activeSource,
      };
      browser.runtime.sendMessage(stopCommand).catch(() => {});
    }
  });

  // Keyboard shortcut → tell the active tab's content script to toggle dictation on its
  // focused field. (Content scripts can't register global shortcuts themselves.)
  browser.commands.onCommand.addListener((command, tab) => {
    if (command !== 'toggle-dictation' || tab?.id === undefined) return;
    const toggle: ToggleDictationCommand = { target: 'command', type: 'toggle-dictation' };
    browser.tabs.sendMessage(tab.id, toggle).catch(() => {});
  });
});

let activeSource: RecognitionSource | null = null;

function trackActiveSource(
  message:
    | RecognitionStartedMessage
    | RecognitionResultMessage
    | RecognitionLevelMessage
    | RecognitionErrorMessage
    | RecognitionEndedMessage
    | RecognitionDiscardedMessage,
) {
  if (message.type === 'recognition:started') {
    activeSource = message.source;
  } else if (message.type === 'recognition:ended' && activeSource && sourcesEqual(activeSource, message.source)) {
    activeSource = null;
  }
}

/**
 * Background is the trust boundary: it decides who a message "is" from the
 * runtime.MessageSender rather than believing whatever `source` the sender put in the
 * message body. The onboarding page is a real tab too, so it's told apart from a
 * content-script tab by its extension-page URL, not by tab presence.
 */
function deriveSource(sender: Browser.runtime.MessageSender): RecognitionSource | null {
  if (sender.url === browser.runtime.getURL(ONBOARDING_PATH)) {
    return { kind: 'onboarding' };
  }
  if (sender.tab?.id !== undefined) {
    return { kind: 'tab', tabId: sender.tab.id };
  }
  return null;
}

/**
 * Relays reach offscreen in the order they were requested. `deliverToOffscreen` awaits
 * (document creation, plus a settings read on start), so without this queue a stop issued
 * moments after a start could overtake it — and offscreen would then open a session for a
 * page that had already asked to end it, with nothing left to close the microphone.
 */
let relayQueue: Promise<unknown> = Promise.resolve();

async function relayToOffscreen(
  message: StartRecognitionRequest | StopRecognitionRequest | DiscardPhraseRequest,
  source: RecognitionSource,
): Promise<RecognitionSource> {
  const mine = relayQueue.then(
    () => deliverToOffscreen(message, source),
    () => deliverToOffscreen(message, source),
  );
  // Keep the chain alive whatever this relay does, so one failure can't wedge the next.
  relayQueue = mine.catch(() => {});
  return mine;
}

async function deliverToOffscreen(
  message: StartRecognitionRequest | StopRecognitionRequest | DiscardPhraseRequest,
  source: RecognitionSource,
): Promise<RecognitionSource> {
  // Without the offscreen document there is no session, so a stop must not create one:
  // every visit to a password field asks for a stop.
  if (message.type !== 'recognition:start' && !(await hasOffscreenDocument())) return source;
  await ensureOffscreenDocument();
  let command: StartRecognitionCommand | StopRecognitionCommand | DiscardPhraseCommand;
  if (message.type === 'recognition:start') {
    // Offscreen can't read chrome.storage; hand it the settings it needs here.
    const settings = await getSettings();
    command = {
      target: 'offscreen',
      type: 'recognition:start',
      lang: message.lang,
      source,
      config: { punctuationCommands: settings.punctuationCommands },
    };
  } else if (message.type === 'recognition:discard') {
    command = { target: 'offscreen', type: 'recognition:discard', source };
  } else {
    const { anySession, discard } = message;
    command = { target: 'offscreen', type: 'recognition:stop', source, anySession, discard };
  }
  await browser.runtime.sendMessage(command);
  return source;
}

async function hasOffscreenDocument(): Promise<boolean> {
  const contexts = await browser.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [browser.runtime.getURL(OFFSCREEN_PATH)],
  });
  return contexts.length > 0;
}

async function ensureOffscreenDocument(): Promise<void> {
  if (await hasOffscreenDocument()) return;

  try {
    await browser.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: ['USER_MEDIA'],
      justification:
        'Capture microphone audio and run live Web Speech API recognition for voice dictation.',
    });
  } catch (error) {
    // Two near-simultaneous start requests can both fail the hasOffscreenDocument() check
    // before either creates the document. Only re-throw if the document truly doesn't exist.
    if (!(await hasOffscreenDocument())) throw error;
  }
}
