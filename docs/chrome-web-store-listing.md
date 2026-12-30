# Chrome Web Store — listing & submission pack

Everything needed to fill in the Chrome Web Store (CWS) Developer Dashboard for
**Voice to Text**. Copy the text blocks straight into the form.

---

## Store listing

**Item name**

```
Voice to Text
```

**Summary** (max 132 chars; this one is 111; the store takes it from `public/_locales/en/messages.json`)

```
Free voice dictation in any text field, on any website. 19 languages, including Persian. No account or API key.
```

**Category:** Accessibility  *(what the live listing uses)*
**Language:** English

**Detailed description**

```
Voice to Text turns your speech into text right where you're typing. Click into any
text box on any website, click the microphone that appears, and start talking — your
words are typed straight into the field.

No account. No API key. No setup beyond a one-time microphone permission.

FEATURES
• Works in any text field on any site — input boxes, comment fields, rich editors.
• Types into the field as you speak (rich editors receive whole phrases).
• Optional popup with a live transcript and an audio meter, or popup-only mode where you
  copy the text yourself.
• 19 languages: English, Persian, Arabic, Turkish, German, French, Spanish, Italian,
  Russian, Portuguese, Hindi, Japanese, Korean, Chinese, Dutch, Polish, Indonesian,
  Swedish and Ukrainian.
• Smart output: numbers and punctuation are written the way each language expects
  (Persian ۱۲۳, Arabic ٠١٢٣) — automatically.
• Spoken punctuation: say "comma" any time, or "period" / "new line" followed by a short
  pause (or the equivalent in your language).
• Fully translated interface with right-to-left support for Persian and Arabic.
• Keyboard shortcut (Ctrl+Shift+Y / Cmd+Shift+Y).
• Turn dictation off on any site you like.
• Stays off on password and payment-card fields, and on Iranian bank gateway pages.
• Light, dark, and automatic themes.

PRIVACY
The extension has no servers, no account, and no analytics. Your settings stay on your
device. Transcription uses your browser's built-in speech engine; note that in Chrome
that engine sends audio to Google's speech service to convert it to text (that's part
of Chrome, not something this extension adds). See the privacy policy for details.

Great for writing in Persian and other languages where typing is slower than speaking.
```

---

## Privacy practices tab

- **Single purpose** (paste into the "single purpose" field):

  ```
  Voice to Text lets the user dictate text by voice into any editable field on a web
  page: it shows a microphone control on focused text fields, transcribes the user's
  speech using the browser's Web Speech API, and inserts the resulting text into the
  field.
  ```

- **Permission justifications** (one per prompt in the dashboard):

  | Permission | Justification to paste |
  | --- | --- |
  | `offscreen` | Manifest V3 service workers cannot hold a live microphone stream. The extension uses an offscreen document to run `getUserMedia` and the Web Speech API for the duration of dictation. |
  | `storage` | Saves the user's own preferences (languages, theme, insertion mode, punctuation option, per-site on/off), locally with `chrome.storage.local`. No transcripts, no audio, and no data leaving the device. |
  | `activeTab` | The toolbar popup reads the active tab's hostname so the user can switch dictation off for that site. Granted only on user invocation, which is when that popup opens. |
  | Host permission justification (the content script on `<all_urls>`) | The extension's whole purpose is dictating into any text field on any site, so its content script must be declared for all sites. It requests **no host permissions**. The script checks the focused field's attributes (type, name, id, autocomplete) and the site's address, so it can leave password and payment-card fields alone, and reads the text of the one field being dictated into so it can insert at the caret. All of this happens locally; nothing is collected, stored, or transmitted by the extension. |
  | Microphone (`getUserMedia`) | Required to capture the user's speech for transcription. Requested once during onboarding; the mic is active only while dictating. |

- **Data usage disclosures:** The extension itself collects **no** user data — check "does
  not collect" for every category, and confirm the three required certifications (no
  selling data, no unrelated use, no creditworthiness use).

  > ⚠️ 0.1.0 was submitted with `host_permissions: ['<all_urls>']` and drew the "Broad Host
  > Permissions" warning at submission. That permission has since been removed entirely — it
  > turned out never to have been needed (see research-notes § 17) — so the flag should not
  > reappear. The content script is still declared for all sites, which is inherent to the
  > product; if a reviewer asks, point at the privacy policy: what is read is the field the
  > user is dictating into and the attributes of the focused field, and none of it is transmitted. The only audio leaving the machine is what **Chrome's own**
  > Web Speech API sends to Google, exactly as for any website using that API.

- **Privacy policy URL** (repo is public — paste this):

  ```
  https://github.com/samnodehi/voice-to-text/blob/main/PRIVACY.md
  ```

---

## Graphics (already uploaded; reused by every update)

- **Screenshots** — at least 1, up to 5, at **1280×800** or 640×400 PNG/JPEG. Suggested set:
  1. Mic icon on a focused text field on a normal website.
  2. The live popup mid-dictation (audio meter + transcript visible).
  3. Persian dictation showing ۱۲۳ digits + RTL text.
  4. The toolbar popup (per-site toggle + Settings/Mic buttons).
  5. The settings/onboarding page.
- **Store icon** — 128×128 (already in the build at `icon/128.png`).
- **Small promo tile** (optional) — 440×280.

---

## Submission checklist

Released so far: **0.1.0** on 10 July 2026, **0.1.1** on 12 September 2026, **0.1.2** on
13 September 2026, **0.1.4** (which includes 0.1.3) and **0.1.5** in December 2026. The developer account, screenshots, promo tiles and privacy policy are
all in place and are reused by every update.

For each update, in order:

- [ ] `npm run zip` → `.output/voice-to-text-extension-<version>-chrome.zip`
- [ ] If the permission set changed, refresh the justification table above **and the
      "Permissions and why they exist" section of [PRIVACY.md](../PRIVACY.md)** — the store
      links that file, so a stale permission list there is a published inaccuracy.
- [ ] Dashboard → the item → **Package** → *Upload new package* → **Submit for review**

> Uploading and submitting are yours to do — I can prepare the package and the copy, but not
> publish on your behalf. Note Chrome refuses a new package while a previous one is still
> under review.
