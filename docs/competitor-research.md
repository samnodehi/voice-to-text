# Competitor and feature research (25 December 2026)

Method: public pages only. No competing product was installed or tried. **(V)** marks a
vendor or developer claim that was not independently checked. The search was not
exhaustive. Status: research input for a decision, nothing here is committed to.

## 1. Comparison

| Product | Price, account, reach | Persian | Strengths | Limits |
|---|---|---|---|---|
| **[Voice to Text](https://chromewebstore.google.com/detail/aajdooennnkpdbkhfiandgpoaonidlom)** (ours) | Free, no account; 265 users, one 5/5 rating | Yes | Mic on the field, spoken punctuation, Persian digits, partial half-space | No replacements or edit commands; no Google Docs; audio goes to Google |
| [Voice In](https://chromewebstore.google.com/detail/pjnefijmagpdjfhhkpljicbbpicelgko) | 600K users, 4.3. [Free: 60 min/day, limited sites, stops after 60 s idle. $9.99/month, $59.99/year, or $149.99 lifetime offered until 30 December](https://dictanote.co/voicein/plus/) (V) | Yes, [built-in commands](https://cdn.dictanote.co/media/voicein/js/voice-commands.js?v=11) | Right-click start, claims Google Docs; custom commands, delete and undo in the paid tier | No half-space, quote or bracket command in its table. [Collects](https://dictanote.co/voicein/privacy/) account data, settings and custom commands, the domain it is used on and usage; dictated audio and text are not sent to it (V) |
| [Chrome Talk to Type](https://support.google.com/chrome/answer/18479367) | Built into Chrome; sign-in, opt-in, not in Incognito | Unknown | AI cleanup, spoken edits | Collects voice, typed words and page details |
| [Google Docs voice typing](https://support.google.com/docs/answer/4492226?hl=en) | Part of Docs | Yes (Farsi) | Already covers Docs | Voice commands in English only |
| [Windows voice typing](https://support.microsoft.com/en-us/windows/use-voice-typing-to-talk-instead-of-type-on-your-pc-fec94565-c4bd-329d-e59a-af033fa5689f) / [Apple Dictation](https://www.apple.com/macos/feature-availability/) | Built in | Not listed | Edit commands (Windows) | No Persian in the official lists |
| [Farsi Voice Typer](https://chromewebstore.google.com/detail/cflnjpcombgkodpmnllclkahiejbdbkm) | 18 users, 5.0 (3) | Persian-focused | English technical terms, personal dictionary, silence auto-stop (V) | Very small; engine not confirmed |
| [Easy Speech](https://github.com/Moomad0373/easy-speech) | Source public, no licence; 2 stars | Persian first | Quotes, brackets, dash, replacements, language shortcut (V) | No half-space command mentioned |
| [Arya Voice](https://github.com/arya-baktash/arya-voice) | Source public, no licence; manual install | Yes | Half-space, punctuation, Enter to send, Esc to cancel (V) | Not installable from a store |
| [AVA Negar](https://chromewebstore.google.com/detail/mnofgaomjnnadjpkkkebpfkfnjmfablf) | 3 users | Yes | On-device, half-space clean-up (V; [repo](https://github.com/www1saeed/ava-negar)); learned corrections are in its web app, not the add-on | Model download; text only after stop |

[Wispr Flow](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages)
and [SpeechTexter](https://www.speechtexter.com/) (V) also offer Persian. Do not claim to
be "the only" Persian dictation, and do not promise "unlimited": Google runs the engine.

## 2. Where we are behind

- **Corrections:** no "heard X, write Y" list, no delete-last-phrase, no Esc to cancel.
- **Persian symbols:** no quote, parenthesis or dash commands.
- **Half-space** (measured on our own `processFinalTranscript`): «کتاب های من», «کتاب هایش»,
  «چیز هایی», «بزرگ تری», «خسته ام» and «خانه ای» stay unjoined, and «می ناب» is wrongly
  joined. How often Google actually returns these unjoined is **not measured**.
- **Google Docs:** the editor is drawn on a canvas. The mic icon needs an editable field and
  the toolbar popup cannot dictate, so there is no way to dictate on a Docs page itself.
  Not tried on Docs.
- **Silence:** the engine is restarted after every silent end with no idle limit (read in
  `entrypoints/offscreen/main.ts`), so the microphone stays on until stopped.
- **Diagnostics:** network errors are generic and the active microphone is not named.
  Brave has a [long-standing report](https://github.com/brave/brave-browser/issues/2802) of
  speech recognition failing, while `PRIVACY.md` mentions Brave as if it works. Not tried.
- **Smaller:** no right-click start (`contextMenus`
  [adds no install warning](https://developer.chrome.com/docs/extensions/reference/permissions-list))
  and no language-switch shortcut.

## 3. Where we could be distinctive

- **Persian writing quality backed by tests:** half-space, digits, punctuation and symbols,
  with a regression table built from real engine output.
- **Free local corrections:** custom commands are a paid feature in Voice In.
- **Free Persian editing commands:** Voice In has a built-in Persian delete-word command
  («پاک کن») in its paid tier only; no free one was found.
- **Published Persian measurements:** no dictation extension found publishing its own.
- **Trust:** free, no account, no developer server.

Accuracy context: a
[third-party leaderboard](https://huggingface.co/spaces/Reza2kn/PersianASR-TrippleThreat)
includes Chrome `fa-IR` on read speech. Its word error rate moved from 7% to 4% (9% to 7%
on a second set) as scoring became more lenient. It says nothing about half-space,
punctuation or spontaneous speech. Its author also publishes some of the models ranked on it,
and Chrome was fed through a virtual audio device.

## 4. Ranked roadmap

| # | Item | Value | Effort | Main risk | Owner decision needed | Cheapest validation |
|---|---|---|---|---|---|---|
| 1 | Persian baseline: fixed sentence set, raw engine output and field output recorded | Gates items 2–5 and 8 | Small | Small sample; test audio goes to Google | Records 20–50 sentences | Read the set into ours and into Talk to Type, Voice In and Docs |
| 2 | Better automatic half-space, table-tested | High | Small | Over-joining | No | New rules over item 1 output plus counter-examples |
| 3 | Local replacement list with import/export | High: names, English terms | Medium | Partial-word matches; stored text may be personal | `PRIVACY.md` and storage justification change | Do the same errors recur in item 1? |
| 4 | Delete last phrase, Esc to cancel | Medium (demand not shown) | Medium | Deleting user text; rich editors | Command words | Say each candidate 10 times; plain fields first |
| 5 | Quotes, parentheses, dash, spoken half-space, «علامت درصد» | Medium | Small | Replacing ordinary words | Phrases | Log what `fa-IR` returns for each |
| 6 | Mic check, cause-specific errors, Brave note | Medium | Small–medium | Wrong diagnosis | No | Brave and Edge, offline, blocked mic |
| 7 | Silence auto-stop | Privacy, battery | Small | Cutting off slow speakers | Default and duration | Stay silent 10 minutes |
| 8 | Offline Persian experiment, outside the extension | Audio stays local; accuracy gain unproven | Small–medium (feature: large) | Model size; licences differ: some are [GPL-3.0](https://huggingface.co/Reza2kn/Shenava-Rizeh-v1.6), some exports are [non-commercial](https://huggingface.co/mah92/sherpa-onnx-nemo-ctc-fa-shenava-koochik-v1.0-non-streaming-int8-2026-06-26) | Downloads | Run [an Apache-2.0 candidate](https://huggingface.co/Reza2kn/Shenava-Koochik-v1.0-ONNX-fp16) on item 1 audio |

For repeatable runs of item 1, recorded audio can be fed through
[`start(audioTrack)`](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/start)
(the 0.1.3/0.1.4 end-to-end checks did this with synthesized English audio supplied as a
fake microphone, research-notes §19).

**Not recommended now:** AI rewrite (needs a model, server or keys;
[Chrome's built-in AI lists no Persian](https://developer.chrome.com/docs/ai/prompt-api));
audio-file transcription (contradicts the `PRIVACY.md` statement about audio files);
dictation history (nothing dictated is stored today); typing into Google Docs (large,
feasibility unknown, and Docs already dictates Farsi).

## 5. Unknown

- Whether Talk to Type handles Persian or is available to the owner.
- Real accuracy on colloquial Persian dictation.
- Whether `fa-IR` returns English terms in Latin script or a spoken «نیم‌فاصله».
- Whether any competitor handles Persian better: none was tried.
- Real Persian user demand: almost no direct feedback was found.

## Note on the removed "automatic punctuation" option

Some third-party pages say Chrome's automatic punctuation works for English. For our path it
does not: an A/B in Chrome 159 (cloud engine, synthesized English, two runs each) gave
identical output with the flag on and off, and the Chromium source agrees — the flag is
[forwarded to the on-device engine only](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/content/browser/speech/soda_speech_recognition_engine_impl.cc),
and the
[network engine sends no punctuation parameter](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/content/browser/speech/network_speech_recognition_engine_impl.cc).
The extension does ask for on-device recognition when Chrome reports the language pack as
installed (`processLocally`, `entrypoints/offscreen/main.ts`), so on such a machine the
removed option may have had an effect for that language. Chrome offers no Persian pack, so
it could not for Persian.
