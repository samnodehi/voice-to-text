# Upgrade review — 2026-12-25

Reviewed state: `main` at `30bd69b` (version 0.1.3, not uploaded; 0.1.2 is live with 265 users and
one 5/5 rating; no GitHub issues). Five independent finders (code, UX, platform, market,
engineering), each followed by an adversarial verifier. Nothing in the code was changed.

Labels: **reproduced** = run against the current code; **code** = read from the code, not run in
the installed extension; **source** = taken from the linked external page; **inference** = not
proven. Nothing here was checked by live dictation.

**Update, same day:** the 0.1.3 checks in §0 item 1 passed (automated, see research-notes §19;
0.1.3 was not uploaded on its own). All ten defects in §1 are fixed as 0.1.4 (branch
`release/0.1.4`; submitted for store review on 27 December 2026 and published since). wxt, vite and sharp were also updated; `npm audit` now lists five findings,
none in shipped code. The text below is the review as it was written.

## 0. Before anything new

1. Run the two manual tests in `NOTES.md` and upload 0.1.3.
2. Review the dashboard Privacy tab. From January 2027, after a four-week transition, every
   submission must tick "I do not collect any user data" or a data category (including the new
   "Other user data" for data sent off-device) and have a privacy policy URL
   ([announcement, 2026-12-16](https://developer.chrome.com/blog/cws-updates-dec-2026)).

## 1. Candidates for 0.1.4 — defects a user can hit (all small)

| # | Defect | Evidence | Fix |
|---|---|---|---|
| 1 | Spoken punctuation (on by default) deletes or replaces ordinary words: `فاصله` vanishes, `نقطه ضعف` → `. ضعف`, `تیم اینتر میلان` → newline, `trial period ends` → `trial. ends`; also `دو نقطه`, `علامت سوال`, French `point de vue`, English `colon` | reproduced, `utils/text-processing.ts:41-68, 354-377` | Drop `فاصله` and `اینتر`; make the other ambiguous words act only at the end of a segment (owner decides strictness); table-driven test |
| 2 | "New line" said after a pause is lost; punctuation said after a pause gets a space before it | reproduced, `utils/recognition-accumulator.ts:65-66` (that Chrome finalises a paused command separately is inference) | Keep newline-only results; decide the separator when the next segment arrives (never delete already-written text) |
| 3 | Popup-only mode: popup hides 1.5 s after stop and the next start erases the transcript; switching language mid-dictation also erases it | code, `entrypoints/content.ts:317, 431, 658-666` | Keep the popup while it holds uncopied text |
| 4 | "Disabled on this site" does not stop Ctrl+Shift+Y; cross-origin iframes on a disabled site still show the icon | code, `content.ts:52, 572-582` | Check in `toggleDictation`; use `location.ancestorOrigins` for frames (no new permission) |
| 5 | A denied or never-granted microphone is reported as "problem capturing audio" with no route to fix it | code, `entrypoints/offscreen/main.ts:310-316`; intended redirect in research-notes § 1 was never built | Map `NotAllowedError`, offer microphone setup plus site-settings instructions |
| 6 | On/off switches look off when they are on (knob left in LTR) | seen in `store-assets/final/toolbar.png`; `assets/settings-form.css:78-105` | CSS |
| 7 | In rich editors every committed phrase pulls focus back to the first field, so typing elsewhere lands in the composer | code, `utils/text-insertion.ts:37` | Do not steal focus from another editable element; hold the text |
| 8 | Dictating after typed text glues words (`Helloworld`) | code, `utils/text-insertion.ts:177-179` | Leading separator when needed (not for email/URL fields) |
| 9 | No icon on a field already focused at page load | code plus browser check of `focusin` | Inspect the active element after attaching listeners |
| 10 | "Automatic punctuation" never reaches Chrome's cloud engine, so it does nothing for Persian; the `'on'` log line in `NOTES.md` would be a false positive | [Chromium source](https://github.com/chromium/chromium/tree/main/content/browser/speech), main branch; stable behaviour is inference | Remove the toggle or label it on-device only |

Alongside: update `wxt` 0.21.5, `vite` 8.4.6, `sharp` 0.35.6. `npm audit` reports 9 findings, all
in development tooling (`npm audit --omit=dev` = 0). Three high ones (`linkedom` → `htmlparser2` →
`domutils`) cannot be fixed in range. `README.md` and `PLAN.md` still claim the audit is zero.

## 2. Store listing and documentation

- **False or stale claims.** "20+ languages" (there are 20 picker entries, 19 languages);
  "18 other languages" (17); words shown live (rich editors get whole phrases); an audio meter
  "so you know it's listening" (hidden in the default field-only mode); "runs in your browser"
  (audio goes to Google, as `PRIVACY.md` says); README describes a popup that is off by default.
- **Persian listing.** `public/_locales/fa/messages.json` has `extName` "Voice to Text", not
  «تبدیل صدا به متن»; there is no Persian long description or screenshot. Absent from the first
  search page for five Persian queries (one day, logged out); demand is unknown.
- **Screenshots** show popup mode (not the default), a narrow cut-off settings view and one site.
- **Feedback path.** No rate or report link anywhere in the extension.
- Ask for dashboard data (impressions, installs, uninstalls, countries) before changing the
  listing, otherwise the effect cannot be measured.

## 3. Strategic

- **Chrome's own "Talk to Type"** (Gemini dictation, Ctrl+Space on Windows) is rolling out on
  desktop: sign-in and opt-in required, not in Incognito
  ([help](https://support.google.com/chrome/answer/18479367)). Persian support and availability in
  the owner's country are **unknown**; check both before repositioning.
- **Offline Persian.** Chrome still has no Persian on-device pack. A small competitor ("AVA Negar")
  claims offline Persian through sherpa-onnx WASM; it needs a model download and its quality is
  unknown. Worth a measured experiment, not a feature yet.
- Chrome's built-in AI APIs do not officially support Persian.

## 4. Later / low priority

Screen-reader announcements and reduced motion; a level ring on the icon for chat editors; icon
repositioning when a composer grows; icon inside native modal dialogs; visible speech-language
picker above the onboarding test (keeps the English default); Persian digits in phone fields and
`GPT-۴` (narrows a recorded decision); over-joining half-space (`من تر شدم`); popup off-screen near
the left edge; GitHub Actions compile check; release tags; TypeScript 7 (needs a
`dom-speech-recognition` type reference first); outdated platform claims in code comments and
research-notes; listings in more languages.

Checked and dropped: choosing an on-device quality level (the premise did not hold in Chromium).
