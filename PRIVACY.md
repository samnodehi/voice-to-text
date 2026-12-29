# Privacy Policy — Voice to Text

_Last updated: 29 December 2026_

Voice to Text is a browser extension that turns speech into text in the field you're
typing in. This policy explains exactly what it does and does not do with your data.
Where something depends on the version you have installed, it says so.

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
text-insertion mode, spoken-punctuation on/off, and the list of sites where you've turned
the mic icon off). That is
everything it stores — **no transcripts and no audio are ever saved**. All of it lives in
your browser's local extension storage (`chrome.storage.local`) **on your own device**, is
never transmitted to us or anyone else, and is removed when you uninstall the extension.

## Microphone and speech recognition

- The microphone is activated **only when you start dictation** and is released as soon as
  you stop.
- The extension does **not** record, save, or upload audio files, and **never writes what
  you dictate to storage** — there is no history to look back at. The live popup holds
  dictated text in memory only, so you can read and copy it. Text that exists nowhere else
  (popup-only mode, or text that could not be typed into the field) is kept until you copy
  it, clear it, close the popup or switch the extension off for that site. If you change the
  text-insertion mode away from popup-only, uncopied popup-only text is replaced by your next
  dictation. Other text is replaced the next time you dictate on that page. All of it is gone
  once the page is reloaded or its tab is closed. If you navigate away and come back with
  Back or Forward, the browser may restore the page with that text still in it. In version
  0.1.4 and earlier, words you had already said can still be typed after you press Clear,
  close the popup or switch the extension off for the site while dictation is running, and
  after Clear they can also reappear in the popup. From version 0.1.5, all three discard
  them. Words already showing in a field belong to that page: they stay there and, unless you
  have typed or moved the cursor since, are given their final form, which can include a last
  word you had already said.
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
  is governed by that browser's own privacy policy. When your browser reports that
  on-device recognition is already installed and available for your language, the
  extension asks it to use that, and then no audio leaves your machine. The extension does
  not download the on-device language itself.

## Permissions and why they exist

The extension requests **no host permissions**. Its manifest asks for exactly three
extension permissions. Microphone access is not one of them: your browser asks you for it
separately.

- **Microphone** — to hear your speech while dictating (requested once, the first time).
- **`storage`** — to save your settings locally, as described above.
- **`offscreen`** — to run the microphone and the browser's speech engine in a hidden
  document that belongs to the extension itself. The
  extension's background worker cannot hold a live audio stream, so this hidden document
  holds it while you dictate on a web page. It is not a web page, and nothing from the site
  you are on is sent to it.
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

The mic icon is not offered on password fields. (If a page's "show password" control turns
the box into an ordinary text box, the extension treats it as one.)

From version 0.1.5, dictation also stays off payment-card fields, and off every field of an
Iranian bank gateway page (`shaparak.ir`; content that another site embeds in such a page is
not covered): neither the mic icon nor the keyboard shortcut starts it there. Moving into a
password field, or into a card field you type in (not a drop-down or month picker), also
ends a dictation that is already running, including one in another frame or tab; what you
said before moving is still transcribed. To recognise a card field, the script reads the
`autocomplete`, `name` and `id` of the field you focus, on your device only, and nothing of
them is stored or sent.

This is a safeguard, not a guarantee. A card field is recognised only when the page marks it
with a standard card `autocomplete` value or gives it one of the common card-number, expiry
or security-code names; any other one (for example one called just `pan`, or described only
by its on-screen label) is treated as an ordinary field. The extension also does not notice
you moving into a field inside a closed shadow root, a blank (`about:blank` / `srcdoc`) or
`data:` / `blob:` frame, the browser's own pages, the Web Store, or a tab that was already
open when the extension was installed or updated (until you reload it).

That is all. It does not look at the rest of the page, and nothing it reads is collected,
stored, or sent anywhere — not to us, and not to anyone else.

## Data sharing

The extension shares **no data** with the developer. Apart from the text typed into the
website you are using (which that site receives, including words still being revised), the
only outbound data flow is the audio that your browser's speech engine sends to its
provider (Google, in Chrome), as described above — the same thing that happens for any
website that uses the Web Speech API.

One exception: where the browser does not allow direct clipboard access (for example on a
page without HTTPS), the popup's Copy button briefly places the text in a hidden box on the
page in order to copy it, and that site could read it at that moment.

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
