# Privacy Policy — Voice to Text

_Last updated: 1 November 2026_

Voice to Text is a browser extension that turns speech into text in the field you're
typing in. This policy explains exactly what it does and does not do with your data.

## Short version

- **No account, no sign-in, no servers of our own.**
- **No analytics, no tracking, no advertising.**
- **We do not collect, store, sell, or share any personal information.**
- Your settings stay **on your device**.
- The microphone is only used **while you are actively dictating**.
- Transcription is done by **your browser's own speech engine** — in Chrome that engine
  sends your audio to Google, which is part of Chrome, not of this extension (details
  below).

## What the extension stores

The extension saves your **settings** (spoken language, interface language, theme,
text-insertion mode, spoken-punctuation on/off, automatic-punctuation on/off, and the list
of sites where you've turned the mic icon off), plus a single yes/no flag recording that
you have already granted microphone access, so the welcome page doesn't ask again. That is
everything it stores — **no transcripts and no audio are ever saved**. All of it lives in
your browser's local extension storage (`chrome.storage.local`) **on your own device**, is
never transmitted to us or anyone else, and is removed when you uninstall the extension.

## Microphone and speech recognition

- The microphone is activated **only when you start dictation** and is released as soon as
  you stop.
- The extension does **not** record, save, or upload audio files, and **never writes what
  you dictate to storage** — there is no history to look back at. The live popup holds the
  current session's text in memory only, so you can read and copy it; it is replaced the
  next time you dictate, cleared by the Clear button, and gone when you leave the page.
- Your dictated text is delivered into the field exactly as if you had typed it, which
  means the website you are typing on sees it the same way it sees anything you type.
- Transcription is performed by your **browser's built-in Web Speech API**, not by us.
  **Important, in the interest of full transparency:** in Google Chrome this built-in
  engine sends your microphone audio to Google's speech-recognition service to convert it
  to text. That processing is part of Chrome itself and is governed by
  [Google's Privacy Policy](https://policies.google.com/privacy) — it is not something this
  extension adds, controls, or has access to. The extension merely receives the text result
  and puts it in your field. On other Chromium browsers (Edge, Brave and the like) the
  built-in engine — and therefore where the audio goes — is that browser's, not ours, and
  is governed by that browser's own privacy policy. When a browser can transcribe entirely
  on the device, the extension asks it to do so, and then no audio leaves your machine at
  all.

## Permissions and why they exist

The extension requests **no host permissions**. Its manifest asks for exactly three
extension permissions, plus the microphone:

- **Microphone** — to hear your speech while dictating (requested once, the first time).
- **`storage`** — to save your settings locally, as described above.
- **`offscreen`** — to run the microphone and the browser's speech engine in a hidden
  document that belongs to the extension itself. This is the only place a Manifest V3
  extension is allowed to keep a live audio stream; it is not a web page, and nothing from
  the site you are on is sent to it.
- **`activeTab`** — so the toolbar popup can read the address of the tab you are currently
  on, and nothing more. That is what lets you switch the mic icon off for one particular
  site. It is granted only at the moment you invoke the extension yourself — opening that
  popup or pressing the keyboard shortcut — and never in the background.

Even so, Chrome shows **"Read and change all your data on all websites"** when you install
it, and **"Site access: On all sites"** on its details page. That is not a host permission:
it is what Chrome says about the extension's *content script*, which has to be declared for
all sites because the whole point of the product is dictating into any field on any website.

To be exact about what that script does on a page, it:

- reads the site's address, so it can honour the per-site off switch;
- watches which element you focus, so it knows when you are in a text field;
- reads that field's position on screen, so it can put the mic icon next to it;
- while you dictate, reads the text already in **that one field** — it has to, to add your
  next words in the right place without disturbing what you typed yourself.

That is all. It does not look at the rest of the page, and nothing it reads is collected,
stored, or sent anywhere — not to us, and not to anyone else.

## Data sharing

The extension shares **no data** with the developer or any third party. The only outbound
data flow that occurs is the audio that **Chrome's own** speech engine sends to Google, as
described above — the same thing that happens for any website that uses the Web Speech API.

## Children's privacy

The extension does not knowingly collect any information from anyone, including children.

## Changes to this policy

If this policy changes, the "Last updated" date above will change and the new version will
be published in the project's repository.

## Contact

Questions about this policy can be raised via the project's GitHub repository issue tracker.

<!--
NOTE FOR SAM: The repo is public, so the Web Store can link this file directly:
https://github.com/samnodehi/voice-to-text/blob/main/PRIVACY.md
Chrome Web Store also requires a contact email in your Developer Dashboard (separate from
this file). If you'd like a public contact address in this policy itself, add it above.
-->
