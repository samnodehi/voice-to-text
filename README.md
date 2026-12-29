# Voice to Text

**Free voice dictation in any text field, on any website.** Click into a text box,
click the microphone that appears, and speak — your words are typed straight into the
field, with an optional live popup. 19 languages, no account, no API key.

Built for high-quality **Persian (فارسی)** dictation, with first-class support for
English and 17 other languages.

> **[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/aajdooennnkpdbkhfiandgpoaonidlom)** — or build it from source (below).

---

## Features

- **Click-to-dictate anywhere** — a mic icon appears at the corner of any focused text
  field (`input`, `textarea`, or `contenteditable`). No per-site setup.
- **Types straight into the field** — live, word by word in plain inputs, and by default
  with no popup in the way.
- **Optional popup** — live transcript and an audio-level meter, or popup-only mode where
  you copy the text yourself.
- **19 languages** — English (US and UK), Persian, Arabic, Turkish, German, French,
  Spanish, Italian, Russian, Portuguese, Hindi, Japanese, Korean, Chinese, Dutch, Polish,
  Indonesian, Swedish and Ukrainian.
- **Smart, per-language output** — numbers and punctuation are written the way the
  language expects, automatically: Persian → ۱۲۳ and نیم‌فاصله, Arabic → ٠١٢٣, everything
  else → Latin. No toggles to fiddle with.
- **Spoken punctuation commands** — in all of these languages. "comma" (ویرگول) works
  anywhere, and so does "semicolon" where the language has that command (not Japanese or
  Hindi); "period", "new line" and the rest (نقطه، خط جدید، …) work when you pause right after
  them, so the same words stay words in the middle of a sentence.
- **Fully translated UI** — pick the extension's own language independently of the
  language you speak. Right-to-left layouts for Persian and Arabic.
- **Keyboard shortcut** — `Ctrl+Shift+Y` (`⌘⇧Y` on macOS) starts/stops dictation on the
  focused field.
- **Per-site on/off** — switch off the mic icon and the shortcut on any site from the
  toolbar popup.
- **Light / dark / auto theme.**

## How it works

1. On first install, an onboarding page opens and asks for **one-time microphone access**.
2. Click into any text field on any page — a small mic icon appears just outside its
   top-right corner.
3. Click the icon (or press the shortcut). It turns into a stop button and your words
   appear in the field as you speak. In a plain input, if you click or type while a phrase
   is still being written, the words already there stay and only the following ones are
   written at the new cursor position.
4. Click stop to end. If you move to another field while dictating, the extension does not
   pull you back. Plain inputs keep receiving the text in the field you started in; rich
   editors hold it and write it when you return, or, if you stop first, offer it in the
   popup with a copy button.

## Install from source

Requires [Node.js](https://nodejs.org) 22.18+ (WXT 0.21 needs 22, and `npm test` runs TypeScript files directly).

```bash
npm install
npm run build
```

Then load it into Chrome:

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select the `.output/chrome-mv3` folder.

For live-reload development instead of a one-off build:

```bash
npm run dev
```

## Settings

Open the settings from the toolbar popup (⚙️) or the onboarding page. Everything
auto-saves:

| Setting | What it does |
| --- | --- |
| **Speech language** | The language you speak. Drives recognition, digits, and punctuation. |
| **Extension language** | The language of the UI itself (independent of speech). |
| **Theme** | Auto (match system), light, or dark. |
| **Text insertion** | Type into the field only, no popup (default) · type into the field + live popup · popup-only. |
| **Spoken punctuation** | Turn "period"/"نقطه"/… into real punctuation. |
| **Per-site** | Disable dictation on the current site (toolbar popup). |

## Privacy

- The extension has **no servers, no account, and no analytics**. Your settings live only
  in your browser's local storage.
- Recognition is powered by the browser's built-in **Web Speech API**. Be aware that in
  Chrome this engine currently streams audio to Google's speech service for processing —
  that is Chrome's implementation, not something this extension adds. No audio is sent
  anywhere by the extension itself, and nothing is stored.
- The microphone is only active while you are dictating.

## Permissions

| Permission | Why it's needed |
| --- | --- |
| `offscreen` | Runs the speech-recognition engine in an offscreen document (the only place an extension can hold a live microphone stream in Manifest V3). |
| `storage` | Saves your settings locally. |
| `activeTab` | Lets the toolbar popup read the current tab's hostname for the per-site on/off switch. Granted only when you invoke the extension, and it adds no warning of its own. |

The extension requests **no host permissions**. Its content script is declared for all sites
(that is what "read and change all your data on websites you visit" refers to at install) —
that is inherent to dictating into any field on any page, and it is the only broad access
here. Microphone access is not a manifest permission either; it uses the standard
`getUserMedia` origin-permission model, granted once during onboarding.

## Known limitations

- **Google Docs** — the Docs editor draws text on a `<canvas>` rather than into a real
  editable element, so dictation can't attach to it. Dictate into any normal field and
  paste, or use Docs' own voice typing.
- **Password and payment-card fields** — the mic icon is not offered on a password field.
  From version 0.1.5, neither the icon nor the keyboard shortcut will dictate into a
  password or payment-card field, and on Iranian bank gateways (`shaparak.ir`) they stay off
  for the whole page (version 0.1.4 and earlier do not do this for card fields or gateways).
  Dictating a password or a card number would send it to the browser's speech
  engine, which is not a trade anyone should make by accident. Elsewhere card fields are
  recognised by their `autocomplete="cc-…"` mark or their name, so a page that labels one
  only in visible text will still show the icon. Moving into a password field, or a card field
  you type in, stops a dictation that is already running, also one in another frame or tab. This is a safeguard, not a
  guarantee: a password switched to visible text counts as an ordinary field, and fields
  inside closed shadow roots or blank (`about:blank` / `srcdoc`) frames are not noticed.
- **Navigating or reloading ends the session.** Dictation belongs to the page it started
  on, so leaving that page stops it and releases the microphone rather than carrying on
  invisibly.
- **`chrome://` pages, the New Tab page, and the Chrome Web Store** — browsers forbid
  extensions from running on these pages, so the mic icon won't appear there (including
  Chrome's default new-tab search box).
- **Closed shadow DOM** — fields inside a site's *closed* shadow root are invisible to any
  extension and can't get an icon. Open shadow DOM (the common case — YouTube, Google
  Translate, most web components) works fine.
- **Rich editors get whole phrases, not live words.** In plain fields (`input`, `textarea`)
  each word appears as you say it. Inside rich `contenteditable` editors (Gmail, Slack, …)
  text is inserted when the engine finalizes a phrase instead, because continuously
  rewriting a live tail in an editor that reformats as you type risks destroying your own
  text. Stopping dictation loses nothing: the un-finalized tail is committed before the
  session ends. From version 0.1.5, **Clear** drops what has not been written yet; it does
  not delete text already in the field.
- **Recognition accuracy** depends on the browser's built-in speech engine, your
  microphone, and background noise — it varies by language and accent.

## Tech stack

- [WXT](https://wxt.dev) + TypeScript, Manifest V3
- Chrome Offscreen Documents for the mic + `webkitSpeechRecognition` engine
- Shadow DOM for the on-page UI (isolated from host-page styles)
- [@persian-tools/persian-tools](https://github.com/persian-tools/persian-tools) for
  Persian normalization
- [Vazirmatn](https://github.com/rastikerdar/vazirmatn) font (embedded) for Persian/Arabic UI

## Development

```bash
npm run dev        # dev build + live reload (Chrome)
npm run build      # production build → .output/chrome-mv3
npm run compile    # type-check only (tsc --noEmit)
npm test           # unit tests for punctuation, spacing, results, writing into fields and skipped fields
npm run zip        # package for distribution
```

### A note on `npm audit`

`npm audit --omit=dev` reports **0 vulnerabilities**: nothing that ships in the extension
is affected. The full `npm audit` currently lists five advisories (one moderate, four high)
in build-time dependencies (`linkedom` and its HTML parsing chain, pulled in by WXT) as of
25 December 2026.

## Contributing

Translations especially are welcome. UI strings for the widely-spoken languages are
hand-written; the less common ones are best-effort. They live in
[`utils/i18n-messages.ts`](utils/i18n-messages.ts) — each language must provide every key
(TypeScript enforces this), so corrections and improvements are easy to spot and PR.

## License

[MIT](LICENSE) © 2026 Sam Nodehi.

Bundled third-party components (Vazirmatn font, persian-tools) retain their own licenses —
see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
