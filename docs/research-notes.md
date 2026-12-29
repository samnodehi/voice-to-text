# یادداشت‌های تحقیق فنی (Research Notes)

> این فایل یافته‌های تحقیقاتی مستندسازی‌شده (با منبع) درباره‌ی معماری صحیح یک اکستنشن کروم برای تبدیل گفتار به متن است. هدف: تصمیم‌گیری بر اساس واقعیت، نه حدس (طبق دستورالعمل عملیاتی #2 و #3).
>
> تاریخ تحقیق: ۲۰۲۶-۰۷-۰۷

---

## ۱) دسترسی به میکروفون در Manifest V3 — نکته‌ی حیاتی معماری

### یافته‌ی اصلی
`getUserMedia()` **مستقیماً داخل یک Offscreen Document کار نمی‌کند** اگر پیش از آن هیچ‌جا permission گرفته نشده باشد؛ در آن‌جا فقط request می‌فرستد ولی fail می‌شود (سند رسمی Chrome این نکته را صراحتاً توضیح نمی‌دهد ولی چند منبع مستقل از جمله بحث‌های خود تیم Chromium Extensions این را تأیید می‌کنند).

### چرا؟
- Service Worker (پس‌زمینه‌ی MV3): اصلاً DOM ندارد → نمی‌تواند `getUserMedia` صدا بزند.
- Content Script: در "isolated world" صفحه‌ی میزبان اجرا می‌شود؛ حتی اگر تئوریک بشود permission خواست، این permission به origin همان **وب‌سایت میزبان** گره می‌خورد نه به خود اکستنشن؛ یعنی کاربر باید در **هر سایتی که فیلد متنی دارد** دوباره اجازه بدهد (تجربه‌ی کاربری بد و غیرقابل قبول برای ابزاری که قرار است روی همه‌ی سایت‌ها کار کند).
- Offscreen Document: DOM کامل دارد و origin آن `chrome-extension://<id>/` است، اما نمایش prompt مجوز به یک ژست کاربر (user gesture) در یک صفحه‌ی **قابل مشاهده** نیاز دارد؛ Offscreen Document به‌طور پیش‌فرض هیچ‌وقت دیده نمی‌شود، پس دیالوگ اجازه در آن نمایش داده نمی‌شود / یا اصلاً اجازه دریافت نمی‌شود.

### راه‌حل استاندارد صنعت (تأییدشده در چند منبع)
۱. یک صفحه‌ی واقعی از خود اکستنشن (مثلاً `onboarding.html`) به‌صورت یک **تب کامل** باز می‌شود (نه popup، نه iframe — چون در popup/side panel هم درخواست permission با شکست مواجه می‌شود).
۲. کاربر روی دکمه‌ی «فعال‌سازی میکروفون» کلیک می‌کند (ژست کاربر لازم است) → `getUserMedia({audio:true})` صدا زده می‌شود → کروم دیالوگ استاندارد اجازه‌ی میکروفون را نشان می‌دهد.
۳. کاربر اجازه می‌دهد → این اجازه برای همیشه روی origin اکستنشن (`chrome-extension://<id>`) ذخیره می‌شود؛ از این نقطه به بعد، **هر context دیگری با همان origin (از جمله Offscreen Document)** بدون هیچ prompt دوباره‌ای می‌تواند از میکروفون استفاده کند.
۴. این permission را کاربر بعداً هم می‌تواند از مسیر Extension Details → Site Settings → Microphone مدیریت/لغو کند.

### نکته‌ی مهم دیگر
در Chrome **پرمیژن به‌نام "microphone" در manifest.json وجود ندارد** — دسترسی میکروفون کاملاً از طریق مدل استاندارد وب (`getUserMedia` + permission origin-based) کنترل می‌شود، نه از طریق `permissions` در مانیفست.

### معماری نهایی پیشنهادی برای این بخش
```
Content Script (روی هر صفحه)      Background Service Worker        Offscreen Document (chrome-extension://id)
──────────────────────────      ──────────────────────────        ──────────────────────────────────────────
تشخیص فوکوس روی فیلد متنی    →   دریافت پیام start/stop      →     getUserMedia + SpeechRecognition
نمایش آیکن میکروفون          ←   مسیردهی نتایج زنده          ←     ارسال interim/final transcript
نمایش پاپ‌آپ RTL زنده                (chrome.runtime.sendMessage)         (این‌جا اجرا می‌شود چون DOM دارد
                                                                          و origin آن از قبل اجازه گرفته)
```
اگر کاربر تا به حال یک‌بار هم صفحه‌ی onboarding را ندیده باشد (یعنی هنوز اجازه نگرفته‌ایم)، به‌جای نمایش خطا، باید هوشمندانه او را به آن صفحه هدایت کنیم.

منابع:
- https://developer.chrome.com/docs/extensions/reference/api/offscreen
- https://groups.google.com/a/chromium.org/g/chromium-extensions/c/V09VMCLzvWM
- https://github.com/GoogleChrome/chrome-extensions-samples/issues/821
- https://medium.com/@lynchee.owo/how-to-enable-microphone-access-in-chrome-extensions-by-code-924295170080
- https://www.freecodecamp.org/news/handling-mic-input-permissions-and-speech-recognition-in-chrome-extensions-ff7e3ca84cb0/
- https://voicewriter.io/blog/the-architecture-of-chrome-extension-permissions-a-deep-dive

---

## ۲) موتور تشخیص گفتار (STT Engine) — گزینه‌ها

### گزینه‌ی A: Web Speech API مرورگر (`webkitSpeechRecognition`)
- رایگان، بدون نیاز به API key، پشتیبانی built-in از حالت continuous + interim results (یعنی «زنده بودن» رایگان و بی‌دردسر است).
- **نکته‌ی مهم درباره‌ی حریم خصوصی که باید صادقانه به کاربر گفت:** طبق مستندات MDN، در کروم این API یک "server-based recognition engine" است — یعنی صدا برای پردازش به سرورهای گوگل فرستاده می‌شود. کاملاً آفلاین/on-device نیست (برخلاف تصور رایج). اکستنشن‌های مشابه مثل Voice In که ادعای "no audio sent to servers" دارند دقیقاً منظورشان «به سرورهای خودشان» است، نه اینکه گوگل هم صدا را نمی‌بیند.
- زبان `fa-IR` در فهرست زبان‌های پشتیبانی‌شده هست، اما **هیچ داده‌ی مستند و قابل‌اتکایی درباره‌ی دقت واقعی آن برای فارسی پیدا نشد.** این دقیقاً همان جایی است که طبق دستورالعمل #3 («حدس نزن، تست کن») باید با یک نمونه صدای واقعی فارسی تست شود، نه فرض گرفته شود.
- باید در Offscreen Document اجرا شود (نه content script) — دلیلش دقیقاً همان بحث permission بالاست.

### گزینه‌ی B: OpenAI `gpt-4o-transcribe` / `gpt-4o-mini-transcribe`
- جانشین مدرن‌تر Whisper با نرخ خطای کمتر و پشتیبانی چندزبانه‌ی بهتر از Whisper کلاسیک (طبق اعلام OpenAI).
- **از نسخه‌ی ۲۰۲۵ به بعد از `stream=true` پشتیبانی می‌کند** و رویدادهای `transcript.text.delta` را به‌صورت افزایشی می‌فرستد — یعنی می‌توان تجربه‌ی «زنده» نزدیک به Web Speech API ساخت (نه صرفاً یک درخواست batch کند).
- قیمت: حدود $0.006 به ازای هر دقیقه صوت (مدل کامل) یا $0.003 (نسخه‌ی mini، ارزان‌تر ولی کمی ضعیف‌تر). یعنی هر کاربر با API key خودش، هزینه‌ی بسیار ناچیزی می‌پردازد.
- نیازمند API key از طرف کاربر است (نمی‌شود key خود ما را داخل اکستنشن embed کرد — این یک ریسک امنیتی جدی است چون هر کسی می‌تواند اکستنشن را باز کند و key را استخراج کند). پس باید در صفحه‌ی تنظیمات، کاربر خودش key را وارد کند و به‌صورت local ذخیره شود.
- دقت فارسی Whisper/GPT-4o-transcribe به‌صورت رسمی و عددی پیدا نشد، ولی به‌صورت کیفی در منابع متعدد به‌عنوان یکی از بهترین گزینه‌های عمومی (غیر تخصصی) برای فارسی شناخته می‌شود.

### گزینه‌ی C: مدل‌های تخصصی فارسی (مثلاً fine-tune‌های Whisper روی دیتاست فارسی، یا سرویس‌های داخلی مثل نویسا/ای‌او‌تایپ)
- می‌تواند دقت بالاتری از یک مدل عمومی داشته باشد چون مخصوص فارسی fine-tune شده.
- نیازمند یک بک‌اند/سرور میانی است (این مدل‌ها API عمومی پایدار و مستند ندارند که مستقیماً از یک اکستنشن کلاینت-ساید صدا زده شوند) → پیچیدگی و هزینه‌ی زیرساخت اضافه می‌کند. **پیشنهاد: فاز ۲، نه MVP.**

### گزینه‌ی D (فاز آینده، صرفاً برای آگاهی): Whisper محلی در مرورگر (WASM/WebGPU، مثل Transformers.js)
- کاملاً آفلاین و خصوصی (هیچ صدایی از دستگاه خارج نمی‌شود).
- چالش‌ها: حجم دانلود مدل (چند ده تا صد+ مگابایت)، مصرف بالای CPU/GPU، و از همه مهم‌تر Whisper ذاتاً stream نیست (برای حس «زنده» باید با پنجره‌ی لغزان hack شود که می‌تواند لرزش/فلیکر در متن ایجاد کند). **مناسب یک تنظیم اختیاری «حالت کاملاً آفلاین» در فازهای بعدی، نه بخشی از MVP.**

منابع:
- https://developers.openai.com/api/docs/guides/speech-to-text
- https://developers.openai.com/api/docs/models/gpt-4o-transcribe
- https://openai.com/index/introducing-gpt-realtime/
- https://community.openai.com/t/implementing-gpt-realtime-and-gpt4-4o-transcribe-for-a-streaming-transcription/1356657
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API

### یافته‌ی جدید و مهم: حالت On-Device خودِ Web Speech API (از Chrome 139، اوت ۲۰۲۵)

هنگام بررسی type definition های بسته‌ی `@types/dom-speech-recognition`، مشخص شد که خودِ استاندارد `SpeechRecognition` (همان API که قبلاً «حتماً سرور-محور» توصیف شد) از Chrome 139 به بعد یک **حالت on-device واقعی** هم دارد:

```ts
SpeechRecognition.available({ langs: ['fa-IR'], processLocally: true })
// → 'available' | 'downloadable' | 'downloading' | 'unavailable'

SpeechRecognition.install({ langs: ['fa-IR'], processLocally: true })
// دانلود بسته‌ی زبان برای تشخیص کاملاً محلی/آفلاین
```

اگر `processLocally: true` روی خودِ instance ست شود و زبان موردنظر available باشد، **هیچ صدایی از دستگاه خارج نمی‌شود** — دقیقاً همان مزیت حریم خصوصیِ گزینه‌ی «Whisper محلی (WASM)» که در بخش ۲ به‌عنوان فاز آینده مطرح شده بود، ولی این‌بار با API استاندارد و بدون نیاز به دانلود/اجرای یک مدل چند صد مگابایتی توسط خودِ ما.

**خبر بد (بررسی‌شده از سند رسمی توضیحات API در مخزن WebAudio/web-speech-api):** لیست زبان‌های پشتیبانی‌شده‌ی فعلی این حالت on-device فقط ۱۷ زبان است: آلمانی، انگلیسی (US)، اسپانیایی، فرانسوی، هندی، اندونزیایی، ایتالیایی، ژاپنی، کره‌ای، لهستانی، پرتغالی (برزیل)، روسی، تایلندی، ترکی، ویتنامی، و دو گویش چینی. **فارسی جزو این لیست نیست.**

**تصمیم:** فعلاً برای فارسی نمی‌توان از حالت on-device استفاده کرد و پیش‌فرض «رایگان» همچنان همان SpeechRecognition سرور-محور (بخش ۲، گزینه‌ی A) باقی می‌ماند. اما چون این قابلیت به‌مرور می‌تواند به زبان‌های بیشتری گسترش پیدا کند، **در کد صرفاً همیشه ابتدا availability را برای زبان درخواستی چک می‌کنیم و در صورت `available` بودن، خودکار سراغ حالت on-device می‌رویم** — یعنی کد از روز اول برای این آینده آماده است، بدون هیچ هزینه‌ی اضافه در حال حاضر (چون برای `fa-IR` این چک همیشه `unavailable` برمی‌گرداند و مسیر سرور-محور فعلی طی می‌شود).

منابع:
- https://github.com/WebAudio/web-speech-api/blob/main/explainers/on-device-speech-recognition.md
- https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally
- https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/available_static

---

## ۳) پردازش متن فارسی پس از تشخیص گفتار

هیچ موتور STT (نه Google، نه OpenAI) خروجی فارسی «تمیز و استاندارد» تحویل نمی‌دهد — نیم‌فاصله (ZWNJ)، حروف عربی به‌جای فارسی (ي/ك به‌جای ی/ک)، اعداد لاتین/فارسی نامنظم، و فاصله‌گذاری اطراف علائم نگارشی معمولاً نیاز به یک لایه‌ی normalization دارند.

کتابخانه‌ی معرفی‌شده و **به‌روز و فعال** برای این کار:
- **`@persian-tools/persian-tools`** (TypeScript، کار می‌کند در Node/Bun/Browser) — شامل توابعی مثل `halfSpace` (درج نیم‌فاصله‌ی صحیح)، نرمال‌سازی اعداد، و ابزارهای دیگر. این مورد به‌عنوان گزینه‌ی اصلی پیشنهاد می‌شود چون به‌صورت فعال نگه‌داری می‌شود.
- جایگزین‌ها: `persian-normalizer`, `persian-preprocess`, `persianize` — قدیمی‌تر/کم‌فعالیت‌تر.

منبع: https://persian-tools.js.org/ · https://github.com/persian-tools/persian-tools

---

## ۴) تزریق UI در صفحات دیگر (Content Script) — نکات فنی

- Content Script باید با `all_frames: true` تنظیم شود تا داخل iframe های هم‌مبدأ (same-origin) هم کار کند (خیلی از فرم‌های پیچیده داخل iframe رندر می‌شوند).
- برای جلوگیری از تداخل CSS با استایل‌های صفحه‌ی میزبان (که در ابزارهای مشابه یک مشکل شناخته‌شده است)، باید UI (آیکن + پاپ‌آپ) داخل **Shadow DOM با `mode: "closed"` یا حداقل `"open"`** رندر شود، نه مستقیم در DOM اصلی صفحه.
- برای فیلدهای `contenteditable` (مثل Gmail، Notion، ادیتورهای rich-text)، بهترین روش شنیدن eventهای `focusin`/`focusout` به‌صورت delegated روی `document` است (نه querySelector یک‌باره)، چون این عناصر معمولاً به‌صورت پویا توسط فریم‌ورک‌هایی مثل React ساخته/حذف می‌شوند.
- محدودیت شناخته‌شده: **Google Docs** با contenteditable معمولی کار نمی‌کند (ادیتور آن روی canvas رندر می‌شود) — تزریق مستقیم متن در آن از روش‌های استاندارد ممکن نیست. باید به‌عنوان یک limitation شناخته‌شده مستند شود.

منابع:
- https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts
- https://dev.to/developertom01/solving-css-and-javascript-interference-in-chrome-extensions-a-guide-to-react-shadow-dom-and-best-practices-9l
- https://github.com/crxjs/chrome-extension-tools/discussions/810

---

## ۵) هوش مصنوعی built-in خود کروم (Gemini Nano)

بررسی شد که آیا کروم یک API رسمی on-device برای speech-to-text دارد (که می‌توانست جایگزین کاملاً آفلاین و رایگان باشد). **نتیجه: خیر.** APIهای built-in فعلی کروم (`Prompt API`/`LanguageModel`, `Summarizer`, `Translator`, `Writer`, `Rewriter`, `Proofreader`) هیچ‌کدام قابلیت ورودی صوتی ندارند؛ فقط متن. پس این گزینه فعلاً از دور خارج است (شاید در آینده).

منبع: https://developer.chrome.com/docs/ai/built-in · https://developer.chrome.com/docs/extensions/ai

---

## ۶) ابزار ساخت (Build Tooling) — انتخاب فریم‌ورک

مقایسه‌ی سه گزینه‌ی رایج برای ساخت اکستنشن با TypeScript روی Manifest V3:

| فریم‌ورک | وضعیت نگه‌داری (۲۰۲۶) | جمع‌بندی |
|---|---|---|
| **WXT** | فعال، به‌روز، رشد سریع، پشتیبانی چندمرورگری، TypeScript به‌صورت پیش‌فرض | **پیشنهاد اصلی** |
| CRXJS | کندشدن توسعه در ۲۰۲۵-۲۰۲۶، صرفاً یک Vite plugin نه فریم‌ورک کامل | مناسب پروژه‌ی خیلی ساده، نه انتخاب اول |
| Plasmo | انتزاع بیشتر، ولی نگرانی‌های نگه‌داری مشابه گزارش شده | گزینه‌ی سوم |

**نتیجه: `WXT` (wxt.dev)** انتخاب می‌شود — دارای конвенشن فایل‌محور برای content scripts/background/popup، پشتیبانی از Manifest V3، HMR سریع مبتنی بر Vite، و utilities آماده برای storage.

منبع: https://wxt.dev/ · https://dev.to/quangpl/plasmo-vs-crxjs-vs-wxt-which-chrome-extension-framework-should-you-use-in-2026-37o4

---

## جمع‌بندی ریسک‌های باز (باید قبل از تصمیم نهایی تست شوند)

1. ~~**دقت واقعی Web Speech API برای `fa-IR`**~~ — با تست دستی کاربر در فاز ۰ بررسی شد؛ نتیجه در بخش «۱ب» پایین همین فایل.
2. ~~**رفتار دقیق `SpeechRecognition` داخل Offscreen Document**~~ — **تست شد و مشکل واقعی پیدا شد + رفع شد.** جزئیات در بخش «۱ب» پایین.
3. **رفتار روی سایت‌های پرکاربرد فارسی/ایرانی و افزونه‌های رایج (مثل Gmail، سایت‌های خبری، پنل‌های ادمین با فریم‌ورک‌های مختلف)** — هنوز باید به‌صورت دستی تست شود (فاز ۴).

---

## ۱ب) یافته‌ی تجربی: چرا SpeechRecognition خام داخل Offscreen Document شکست می‌خورد

نتیجه‌ی تست واقعی (فاز ۰، ۱۴۰۵/۰۴/۱۶): فراخوانی `recognition.start()` بدون آرگومان، داخل Offscreen Document، با خطای
`not-allowed` شکست خورد — با اینکه چند لحظه قبل، مجوز میکروفون از صفحه‌ی onboarding با موفقیت گرفته شده بود (یعنی
origin اکستنشن قطعاً مجوز داشت).

**علت:** برخلاف `getUserMedia()` خام (که طبق مستندات رسمی Chrome و reason ای به‌نام `USER_MEDIA` صریحاً برای
Offscreen Document پشتیبانی می‌شود)، خودِ `SpeechRecognition` یک مکانیزم داخلی و جداگانه برای گرفتن دسترسی میکروفون
دارد که ظاهراً به یک صفحه‌ی *قابل‌مشاهده* نیاز دارد؛ Offscreen Document به تعریف هیچ‌وقت قابل‌مشاهده نیست، پس این
مذاکره‌ی داخلی شکست می‌خورد و خطای `not-allowed` برمی‌گردد — درست مثل اینکه کاربر مجوز را رد کرده باشد، با اینکه
اصلاً چنین چیزی نیست.

---

## ۱ج) یافته‌ی تجربی مهم‌تر: باگ «دوبار پردازش شدن هر پیام» در فاز ۱ (تست content script)

بعد از رفع مشکل بالا، فاز ۱ (تزریق آیکن در صفحات وب) یک باگ بسیار گمراه‌کننده داشت: کلیک روی آیکن باعث می‌شد پاپ‌آپ
باز شود، وضعیت به «در حال راه‌اندازی…» برود، و بعد **برای همیشه در همان حالت بماند** — نه خطایی، نه نتیجه‌ای. تشخیص
این باگ حدود یک ساعت طول کشید چون رفتار به‌شدت نامنظم به نظر می‌رسید (گاهی کار می‌کرد، گاهی نه) و چندین فرضیه‌ی
اشتباه (تب قدیمی بعد از رفرش، bfcache، دابل‌کلیک کاربر، تغییر ID اکستنشن) قبل از رسیدن به علت واقعی رد شدند —
هرکدام از این‌ها *هم* واقعی بودند و در برخی از تست‌ها واقعاً رخ دادند، ولی هیچ‌کدام علت اصلی نبودند.

**علت واقعی:** در طراحی اولیه، پیام‌هایی که کلاینت (content script یا onboarding) برای *درخواست* شروع/توقف
می‌فرستاد، همان `target: 'offscreen'` را داشت که Offscreen Document خودش هم برایش گوش می‌داد. چون
`browser.runtime.sendMessage` به **همه‌ی context های اکستنشن** broadcast می‌شود (نه فقط به background)، وقتی
Offscreen Document از قبل وجود داشت (یعنی بعد از اولین session)، پیام اصلی کلاینت **مستقیماً** هم به گوش
Offscreen Document می‌رسید (چون با فیلتر خودش مطابقت داشت) **و هم** نسخه‌ی relay شده‌ی background به آن می‌رسید —
یعنی هر start/stop **دوبار** پردازش می‌شد. دو listener (یکی async از background، یکی sync از خود offscreen) هر دو
سعی می‌کردند به همان پیام اصلی جواب بدهند، که باعث خطای شناخته‌شده‌ی کروم هم می‌شد:

```
Uncaught (in promise) Error: A listener indicated an asynchronous response by returning
true, but the message channel closed before a response was received
```

این خطا (که در کنسول خودِ صفحه‌ی وب ظاهر می‌شود، نه در offscreen یا background) دقیقاً سرنخی بود که مسیر را به علت
اصلی رساند.

**راه‌حل:** پیام‌های *درخواست* کلاینت و پیام‌های *دستور* relay‌شده‌ی background حالا `target` متفاوتی دارند:
- کلاینت (content script / onboarding) → `target: 'background'` (نوع‌های `StartRecognitionRequest` /
  `StopRecognitionRequest`)
- background → Offscreen Document → `target: 'offscreen'` (نوع‌های `StartRecognitionCommand` /
  `StopRecognitionCommand`)

چون این دو مقدار متفاوتند، Offscreen Document دیگر هرگز پیام اصلی کلاینت را مستقیم دریافت نمی‌کند — فقط نسخه‌ی
relay‌شده را. پیاده‌سازی در [utils/messaging.ts](../utils/messaging.ts)، [entrypoints/background.ts](../entrypoints/background.ts).

**درس کلی‌تر برای بقیه‌ی پروژه:** در معماری‌ای که پیام‌ها broadcast می‌شوند (نه point-to-point)، **هرگز نباید پیام
«درخواست از کلاینت» و پیام «دستور اجراشده توسط واسطه» یک `target` مشترک داشته باشند**، چون هر context جدیدی که بعداً
اضافه شود و به آن target گوش بدهد، می‌تواند به‌طور غیرمنتظره پیام خام کلاینت را هم دریافت کند.

---

## ۱د) علت اصلی و نهایی: `runtime.sendMessage` به content script نمی‌رسد (فقط `tabs.sendMessage`)

این بزرگ‌ترین اشتباه معماری در طراحی اولیه بود و توضیح می‌دهد چرا در تمام مدت، صفحه‌ی onboarding **همیشه** کار
می‌کرد ولی content script روی صفحات وب **هیچ‌وقت** نتیجه‌ای نشان نمی‌داد.

**علائم:** لاگ‌های Offscreen Document نشان می‌دادند که تشخیص گفتار فارسی کاملاً درست کار می‌کند (کلمات دقیق تشخیص
داده می‌شدند). content script هم `mySource` را درست دریافت کرده بود و مقدارش با source پیام‌های نتیجه یکی بود. اما
listener پیام در content script **هیچ‌وقت** رویداد `recognition:result`/`recognition:started` را دریافت نمی‌کرد —
نه به‌عنوان پیام مطابق، نه به‌عنوان پیام نامطابق. یعنی پیام‌ها اصلاً به content script **نمی‌رسیدند**.

**علت:** طبق مدل پیام‌رسانی کروم:
- `chrome.runtime.sendMessage()` پیام را به **صفحات خود اکستنشن** می‌رساند: background (service worker)، صفحات
  popup/options، صفحه‌ی onboarding ما، و Offscreen Document. **اما به content scriptها نمی‌رسد.**
- برای رسیدن پیام به یک content script که در یک تب تزریق شده، **حتماً** باید از
  `chrome.tabs.sendMessage(tabId, message)` استفاده کرد.

برای همین onboarding (که یک صفحه‌ی اکستنشن با origin ‏`chrome-extension://` است) پیام‌های broadcast‌شده‌ی offscreen
را مستقیم می‌گرفت، ولی content script (که در origin صفحه‌ی وب اجرا می‌شود) هرگز آن‌ها را نمی‌گرفت. جمله‌ی اشتباه در
همین سند (بخش معماری) که می‌گفت «هر client page مستقیماً پیام‌ها را دریافت می‌کند» فقط برای صفحات اکستنشن درست بود،
نه content scriptها.

**راه‌حل (پیاده‌سازی شد):**
- Offscreen Document همچنان نتایج را با `runtime.sendMessage` و `target: 'client'` می‌فرستد (چون به `chrome.tabs`
  دسترسی ندارد — تنها API پیام‌رسانی که Offscreen Document دارد `chrome.runtime` است).
- background این پیام‌های `target: 'client'` را دریافت می‌کند و برای هر پیامی که `source.kind === 'tab'` باشد، آن را
  با `browser.tabs.sendMessage(source.tabId, message)` به تب درست هدایت می‌کند. برای `source.kind === 'onboarding'`
  کاری نمی‌کند چون آن صفحه پیام را از قبل مستقیم گرفته است (وگرنه دوبار می‌شد).
- به `wxt.config.ts` هم `host_permissions: ['<all_urls>']` اضافه شد، چون `tabs.sendMessage` به یک تب دلخواه نیازمند
  دسترسی host به آن تب است.

پیاده‌سازی در [entrypoints/background.ts](../entrypoints/background.ts) و [wxt.config.ts](../wxt.config.ts).

منبع: https://developer.chrome.com/docs/extensions/develop/concepts/messaging (بخش «one-time messages»:
runtime.sendMessage برای content-script→extension، و tabs.sendMessage برای extension→content-script).

**راه‌حل (پیاده‌سازی و تست شد، کار می‌کند):** به‌جای گذاشتن مسئولیت گرفتن میکروفون به‌عهده‌ی خودِ SpeechRecognition،
خودمان با `getUserMedia()` (که در Offscreen Document کار می‌کند) یک `MediaStreamTrack` می‌گیریم و آن را مستقیم به
overload جدیدتر متد start می‌دهیم:

```ts
const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
const track = stream.getAudioTracks()[0];
recognition.start(track); // نه recognition.start() بدون آرگومان
```

طبق مشخصات فنی (Web Speech API spec)، وقتی `start()` با یک `MediaStreamTrack` صدا زده شود، پرچم داخلی
`requestMicrophonePermission` روی `false` تنظیم می‌شود — یعنی SpeechRecognition اصلاً وارد آن مذاکره‌ی داخلی
مشکل‌دار نمی‌شود و فقط از صدایی که خودمان already-legitimately می‌گیریم استفاده می‌کند. کد نهایی در
[entrypoints/offscreen/main.ts](../entrypoints/offscreen/main.ts).

منبع: https://github.com/w3c/speech-api/issues/66 (بحث طراحی همین قابلیت) · تست تجربی مستقیم در همین پروژه.

## ۱ج) نتیجه‌ی اولین تست کیفیت فارسی (غیررسمی، یک جمله، خوانده‌شده به‌صورت «شل»/غیردقیق)

جمله‌ی هدف: «بر اساس جواب شما، فاز ۱ را شروع می‌کنم و اگر **دقت** رایگان ناامیدکننده بود، همان‌جا مسیر را
به‌سمت فعال‌سازی پیش‌فرض موتور ابری تنظیم می‌کنیم.»

خروجی خام Web Speech API: «بر اساس جواب شما فاز یک را شروع می‌کنم و اگر رایگان ناامید کننده بود همانجا مسیر را
به سمت فعال سازی پیش فرض موتور ابری تنظیم می‌کنیم»

مشاهدات:
- کلمات به‌درستی تشخیص داده شدند (بدون جایگزینی غلط) — سطح کیفیت پایه‌ی تشخیص قابل قبول به نظر می‌رسد.
- **هیچ نیم‌فاصله‌ای (ZWNJ) درج نمی‌شود** — «ناامیدکننده»→«ناامید کننده»، «فعال‌سازی»→«فعال سازی»،
  «پیش‌فرض»→«پیش فرض». این دقیقاً همان چیزی است که در بخش ۳ همین سند پیش‌بینی شده بود؛ راه‌حلش (کتابخانه‌ی
  `persian-tools`) از قبل در فاز ۲ پلن قرار دارد، نه یک مشکل جدید و غیرمنتظره.
- **هیچ علامت نگارشی خودکاری درج نمی‌شود** (نه ویرگول، نه نقطه) — محدودیت شناخته‌شده‌ی Web Speech API، یکی از
  دلایلی که موتور ابری اختیاری (gpt-4o-transcribe) در پلن گنجانده شده.
- کلمه‌ی «دقت» در خروجی نیست — چون کاربر جمله را «شل» (غیردقیق/سرسری) خوانده، معلوم نیست این حذف واقعی توسط
  تشخیص گفتار بوده یا خودِ کاربر آن را نگفته؛ برای قضاوت قطعی به تست‌های بیشتر با خواندن طبیعی نیاز است (نه معیار
  قابل‌اتکا برای این یک مورد).

**نتیجه‌گیری موقت:** سطح دقت رایگان برای یک MVP قابل‌قبول به نظر می‌رسد، به‌شرط اضافه‌شدن پایپ‌لاین نرمال‌سازی
فارسی (فاز ۲) که از قبل برنامه‌ریزی شده بود. تصمیم قطعی درباره‌ی پیش‌فرض بودن رایگان/ابری با کاربر در میان گذاشته شد.

---

## ۵) تحقیق فاز ۲ — مدل‌های ابری به‌روز (تا ۲۰۲۶-۰۷-۰۸) و نکات فنی

### الف) مدل‌های STT اوپن‌ای‌آی (OpenAI)
Endpoint: `POST https://api.openai.com/v1/audio/transcriptions` (multipart/form-data، فیلد `file` + `model`).
پشتیبانی از `stream: true` برای استریم پاسخ (رویدادهای `transcript.text.delta`).

| مدل | کیفیت/هزینه | توضیح |
|---|---|---|
| `gpt-4o-mini-transcribe` | ~$0.003/دقیقه | **پیش‌فرض پیشنهادی** — ارزان، کیفیت خوب |
| `gpt-4o-transcribe` | ~$0.006/دقیقه | کیفیت بالاتر |
| `whisper-1` | legacy | فقط برای سازگاری قدیمی |

فرمت‌های صوتی پذیرفته‌شده: mp3, mp4, mpeg, mpga, m4a, wav, **webm** ✅ (پس خروجی مستقیم MediaRecorder کروم کار می‌کند).

### ب) مدل‌های Gemini (گوگل)
تبدیل گفتار به متن در Gemini از طریق endpoint عمومی `generateContent` با ورودی صوتی انجام می‌شود (نه یک endpoint اختصاصی STT).
مدل‌های فعلی مناسب (از ارزان به گران):

| مدل | توضیح |
|---|---|
| `gemini-2.5-flash-lite` | **پیش‌فرض پیشنهادی** — سریع‌ترین و مقرون‌به‌صرفه‌ترین |
| `gemini-2.5-flash` | بهترین تعادل قیمت/کیفیت |
| `gemini-3.1-flash-lite` | نسل جدیدتر، frontier-class ارزان |
| `gemini-3.5-flash` | جدیدترین و باکیفیت‌ترین flash |

قیمت صوت روی `gemini-2.5-flash`: هر ثانیه صوت = ۳۲ توکن ورودی؛ ورودی صوتی ~$1.00/1M توکن.

**⚠️ نکته‌ی حیاتی فنی:** فرمت‌های صوتی پذیرفته‌شده‌ی Gemini: `wav, mp3, aiff, aac, ogg, flac` — **webm پشتیبانی نمی‌شود!**
چون MediaRecorder کروم به‌طور پیش‌فرض `audio/webm;codecs=opus` تولید می‌کند، برای Gemini نمی‌توان خروجی خام MediaRecorder را
مستقیم فرستاد.

**تصمیم معماری برای موتور ابری:** به‌جای MediaRecorder، صوت را با `AudioContext` + `AudioWorklet` به‌صورت PCM خام
می‌گیریم و خودمان به **WAV (16kHz mono)** انکد می‌کنیم. WAV هم توسط OpenAI و هم Gemini پشتیبانی می‌شود، پس یک مسیر
واحد برای هر دو ارائه‌دهنده کار می‌کند و از مشکلات فرمت MediaRecorder کاملاً جلوگیری می‌شود.

### پ) کلیدهای API — امنیت
کلید API نباید داخل کد اکستنشن embed شود (هر کسی می‌تواند اکستنشن را باز کند و استخراج کند). کاربر باید کلید خودش را در
صفحه‌ی تنظیمات وارد کند و به‌صورت **`storage.local`** (نه `storage.sync`) ذخیره شود تا بین دستگاه‌ها sync نشود.
درخواست‌ها مستقیماً از offscreen document (client-side) به API ارائه‌دهنده می‌روند — هیچ سرور واسط از طرف ما نیست.

منابع:
- https://developers.openai.com/api/docs/guides/speech-to-text
- https://ai.google.dev/gemini-api/docs/audio
- https://ai.google.dev/gemini-api/docs/models

### ت) باگ فیلدهای داخل Shadow DOM (یوتیوب، گوگل‌ترنسلیت) — علت و رفع
**علائم:** آیکن میکروفون روی فیلد جستجوی یوتیوب و ورودی گوگل‌ترنسلیت ظاهر نمی‌شد.
**علت:** این فیلدها داخل web componentهایی با shadow root هستند (مثل `<ytd-searchbox>`). وقتی رویداد `focusin` از داخل
shadow root به `document` می‌رسد، مرورگر `event.target` را به **shadow host** «بازهدف‌گذاری» (retarget) می‌کند، نه input
واقعی. کد ما `isEditableField(event.target)` را چک می‌کرد که روی host (که editable نیست) رد می‌شد.
**رفع:** استفاده از `event.composedPath()[0]` که همیشه عنصر واقعیِ منشأ رویداد را (قبل از retargeting) می‌دهد.
منبع: https://javascript.info/shadow-dom-events · https://pm.dartus.fr/posts/2021/shadow-dom-and-event-propagation/

---

## ۶) نکته‌ی حیاتی: Offscreen Document فقط `chrome.runtime` دارد — نه `chrome.storage`

**علامت (باگ فاز ۲):** بعد از افزودن نرمال‌سازی، کلیک روی آیکن باعث می‌شد وضعیت روی «در حال راه‌اندازی…» **برای همیشه
گیر کند**، بدون هیچ خطا و بدون هیچ نتیجه‌ای — دقیقاً شبیه باگ فاز ۱، ولی با علت کاملاً متفاوت.

**علت:** برای خواندن تنظیمات (punctuationCommands / persianDigits)، یک `getSettings()` (که `chrome.storage.local`
می‌خواند) در `startRecognition` داخل Offscreen Document اضافه شده بود. اما طبق طراحی عمدی کروم، **تنها API افزونه‌ای
که در Offscreen Document در دسترس است `chrome.runtime` است** — `chrome.storage` **در دسترس نیست** (تا توسعه‌دهنده‌ها
از offscreen به‌جای service worker سوءاستفاده نکنند). پس `getSettings()` در offscreen throw می‌کرد، کل
`startRecognition` قبل از `getUserMedia` می‌مرد، و چون با `void startRecognition(...)` صدا زده می‌شد، این rejection
هیچ‌جا هندل نمی‌شد و هیچ پیام error/ended به کلاینت نمی‌رفت → گیر ابدی.

**رفع:**
1. **معماری:** offscreen حق خواندن storage ندارد. background (که service worker است و storage دارد) تنظیمات لازم را
   می‌خواند و در **همان پیام `recognition:start`** به‌صورت یک آبجکت `config` به offscreen پاس می‌دهد
   (`OffscreenRunConfig` در [utils/messaging.ts](../utils/messaging.ts)). این الگو برای فاز ۲E (کلید API و مدل موتور
   ابری) هم استفاده می‌شود — offscreen هر چیزی از تنظیمات که لازم دارد را از background می‌گیرد، نه از storage.
2. **مقاوم‌سازی (دفاع در برابر تکرار):** کل بدنه‌ی `startRecognition` حالا در try/catch است؛ **هر** throw غیرمنتظره
   به یک `recognition:error` + `recognition:ended` تمیز تبدیل می‌شود. این تضمین می‌کند هیچ باگ آینده‌ای دیگر نمی‌تواند
   کلاینت را در حالت «راه‌اندازی» بی‌صدا گیر بیندازد — همیشه یا نتیجه یا خطای مشخص برمی‌گردد.

**درس کلی:** Offscreen Document یک محیط شدیداً محدود است (فقط `chrome.runtime`). هر داده‌ای که لازم دارد باید از طریق
پیام‌رسانی از service worker به آن برسد. `IndexedDB` و DOM APIها (مثل getUserMedia، AudioContext) در دسترس‌اند، ولی
`chrome.storage`, `chrome.tabs`, و بقیه‌ی APIهای افزونه‌ای نه.

منبع: https://developer.chrome.com/docs/extensions/reference/api/offscreen ·
https://groups.google.com/a/chromium.org/g/chromium-extensions/c/99aUpv85-8A

---

## ۷) باگ فوکوس: `Node.contains()` از مرز Shadow DOM رد نمی‌شود

**علامت:** کلیک روی آیکن باعث می‌شد «همه‌چیز ناپدید شود».
**علت:** در فاز ۲، `onFocusOut` با کمک `deepActiveElement()` عنصر واقعیِ فوکوس‌شده را (که هنگام کلیک روی آیکن، خودِ
دکمه‌ی آیکن داخل shadow root ماست) پیدا می‌کرد، بعد `ui.shadowHost.contains(active)` را چک می‌کرد. اما
`Node.contains()` **وارد shadow tree نمی‌شود** — پس برای دکمه‌ای که داخل shadow root است `false` برمی‌گرداند، و کد
اشتباهاً نتیجه می‌گرفت «فوکوس از UI ما خارج شده» و کل UI را پاک می‌کرد.
**رفع:** به‌جای `ui.shadowHost.contains(active)` از `ui.shadow.contains(active)` استفاده شد (خودِ ShadowRoot، که
عناصر داخل خودش را شامل می‌شود). منبع: https://developer.mozilla.org/en-US/docs/Web/API/Node/contains

---

## ۸) محدودیت‌های ذاتی مرورگر (نه باگ ما) — کجاها آیکن ظاهر نمی‌شود

اکستنشن‌ها به‌دلیل امنیت، **مجاز نیستند** روی این صفحات content script تزریق کنند؛ پس آیکن میکروفون آن‌جا ظاهر نمی‌شود
و این قابل‌رفع نیست:
- صفحات `chrome://` و `edge://` (از جمله **صفحه‌ی New Tab پیش‌فرض کروم** و کادر جستجوی آن).
- صفحه‌ی Chrome Web Store و برخی صفحات ویژه‌ی گوگل.
- فایل‌های `view-source:` و صفحات خطای مرورگر.
- `chrome-extension://` صفحات اکستنشن‌های دیگر.

**نکته:** روی `google.com` واقعی (یک صفحه‌ی وب عادی) آیکن کار می‌کند؛ فقط صفحه‌ی **New Tab** (که یک صفحه‌ی
`chrome://` است) استثناست. این را باید در توضیحات Chrome Web Store و راهنمای کاربر شفاف نوشت.
منبع: https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns (بخش محدودیت‌های تزریق)

---

## ۹) بازبینی وضعیت Web Speech API — سنجش تجربی روی Chrome 152 (۱۰ سپتامبر ۲۰۲۶)

به‌جای اتکا به مستندات، سطح API مستقیماً در یک مرورگر Chrome 152 اندازه‌گیری شد
(`SpeechRecognition.available({langs:[…], processLocally:true})` و بررسی وجود propertyها):

| مورد | نتیجهٔ سنجش |
|---|---|
| `SpeechRecognition.available()` / `install()` | **موجود** (و در `@types/dom-speech-recognition@0.0.12` هم تایپ شده) |
| `processLocally` | موجود (همین حالا استفاده می‌کنیم) |
| **`phrases`** (contextual biasing) | **موجود** + سازندهٔ `SpeechRecognitionPhrase` موجود |
| **`unspokenPunctuation`** | **موجود** — علائم نگارشی را از روی مکث/آهنگ کلام خودکار اضافه می‌کند |
| `SpeechRecognitionPhraseList` | موجود **نیست** (آرایهٔ ساده‌ای از `SpeechRecognitionPhrase` است) |
| on-device برای en-US / fa-IR / ar-SA / de-DE / ja-JP | همه **`unavailable`** در آن پروفایل (SODA نصب نبود) |
| ابری (cloud) برای en-US و fa-IR | هر دو **`available`** |

### نتیجه‌گیری‌های عملی

- **contextual biasing برای فارسی به درد ما نمی‌خورد.** طبق explainer رسمی:
  «Some user agents (e.g. Chrome) might only support **on-device** contextual biasing.» و
  **فارسی در فهرست زبان‌های SODA کروم نیست**؛ پس مسیر on-device (و در نتیجه biasing) برای
  زبان اصلی این پروژه فعلاً بسته است. کد فعلی از قبل با `available()` این را probe می‌کند و
  بی‌صدا به موتور ابری برمی‌گردد — یعنی چیزی برای تغییر نیست.
- **`install()`** هم به همین دلیل برای فارسی بی‌فایده است (بستهٔ زبانی وجود ندارد).
- **`unspokenPunctuation` تنها قابلیت جدیدِ واقعاً کاندید است**؛ ولی MDN جدول سازگاری‌اش خالی
  است و مشخص نیست ابری هم کار می‌کند یا فقط on-device. اگر اضافه شود باید **feature-detect**
  شود و با دستورهای نگارشی گفتاری تداخل نکند (وگرنه «نقطه» دوبار درج می‌شود).
- `phrases` و `unspokenPunctuation` در `@types/dom-speech-recognition@0.0.12` تایپ نشده‌اند و
  به یک declaration merging کوچک نیاز دارند.

## ۱۰) بازبینی `@persian-tools/persian-tools` v4.0.4 — چه چیزی استفاده نمی‌کنیم

توابع موجود ولی استفاده‌نشده آزمایش شدند (نه حدس — اجرای واقعی):

- **`wordsToNumber`** — وسوسه‌انگیز است («بیست و سه» → ۲۳) ولی روی جمله **مخرب** است:
  `wordsToNumber('ساعت سه قرار داریم')` نتیجه می‌دهد `3` و **بقیهٔ جمله را دور می‌ریزد**.
  برای دیکته فقط با توکن‌سازیِ خودمان (پیداکردن فقط دنبالهٔ کلمات عددی) قابل استفاده است.
- **`cleanText`** — هم فاصله‌های اضافی را جمع می‌کند، هم ي/ك عربی را فارسی می‌کند، هم اعداد را
  فارسی می‌کند و **نیم‌فاصله را حفظ می‌کند** (بهتر از `normalizeText` که ZWNJ را حذف می‌کند).
  ولی مثل `halfSpace` **`\n` را هم می‌خورد**، پس جایگزینِ بی‌دردسر زنجیرهٔ فعلی نیست.
- `addCommas`, `digitsArToFa`, … : جانبی. بقیهٔ توابع کتابخانه (کد ملی، شبا، پلاک، تلفن) بی‌ربط‌اند.

## ۱۱) باگ پیداشده در همین بازبینی: خوردنِ «خط جدید» در فارسی

`processFinalTranscript` اول `applyPunctuationCommands` را می‌زند (که برای «خط جدید» یک `\n`
درج می‌کند) و بعد `localizeOutput`. برای فارسی `localizeOutput` تابع `halfSpace()` را روی کل
رشته اجرا می‌کرد و `halfSpace` **هر رشته‌ای از whitespace از جمله `\n` را به یک فاصله تبدیل
می‌کند** → دستور «خط جدید» بی‌صدا از بین می‌رفت. سنجش واقعی:

```
fa-IR "سلام خط جدید دنیا"  ->  "سلام دنیا"        (قبل از رفع — شکسته)
ar-SA "مرحبا خط جديد عالم" ->  "مرحبا\nعالم"      (سالم؛ عربی به halfSpace نمی‌رسد)
en-US "hello new line world" -> "hello\nworld"    (سالم)
```

رفع: `halfSpace` حالا **خط‌به‌خط** اعمال می‌شود. همچنین مشخص شد `<input>` تک‌خطی مقدارِ حاوی
`\n` را **حذف** می‌کند (`'a\nb'` → `'ab'`، سنجش‌شده در کروم) که هم متن را می‌بُرد و هم
حسابداری دنبالهٔ `FieldWriter` را از هماهنگی خارج می‌کرد؛ حالا در فیلدهای تک‌خطی `\n` به فاصله
تبدیل می‌شود و `<textarea>` دست‌نخورده می‌ماند.

## ۱۲) باگ «گیج‌زدن» در گوگل‌ترنسلیت و ChatGPT — میزبانی که متن ما را بازنویسی می‌کند

گزارش کاربر: «یکم داره گیج میزنه، مخصوصاً در چت‌جی‌پی‌تی و ترنسلیت گوگل». با یک harness در مرورگر
**بازتولید شد** (نه حدس): یک `<textarea>` که روی هر رویداد `input` محتوا را بازنویسی می‌کند.

```
setInterim('ab') → setInterim('abc') → setInterim('abcd')
انتظار: "ABCD"        نتیجهٔ واقعی: "ABABCABCD"   ← تکرار افسارگسیخته
```

**علت ریشه‌ای**: `FieldWriter` دنبالهٔ interim را با تطبیق متن در anchor «مال خودش» می‌شناسد. ویرایشگرهایی
مثل گوگل‌ترنسلیت (که ترنسلیتریشن خودش را می‌نویسد) و ProseMirror/ChatGPT (که محتوا را نرمال‌سازی می‌کند)
متن ما را عوض می‌کنند؛ دفعهٔ بعد دنباله پیدا نمی‌شود، پس به‌جای **جایگزینی**، interimِ روبه‌رشد دوباره
**الحاق** می‌شود و متن می‌ترکد.

نکتهٔ ظریف: میزبانی که فقط **مکان‌نما** را جابه‌جا می‌کند مشکلی ایجاد نمی‌کرد (تست شد و پاس شد) — فقط
**بازنویسی محتوا** خراب‌کننده است.

**رفع**: بعد از هر نوشتنِ interim، همان‌جا readback می‌کنیم. اگر میزبان چیزی را که نوشتیم نگه نداشته
بود، قطعهٔ خودمان را برمی‌داریم و برای آن فیلد **interim زنده را خاموش می‌کنیم** و فقط finalها را commit
می‌کنیم — یعنی همان رفتار امنِ قبل از ۰.۱.۱ روی میزبان‌های سرکش، به‌جای متنِ به‌هم‌ریخته. commitها
دست‌نخورده کار می‌کنند (میزبان آن‌ها را هم تبدیل می‌کند، ولی آن دیگر متنِ کاربر است).

## ۱۳) اندازه‌گیری قطعی: چرا «گیر می‌کرد» — و اینکه دو سایت دو مشکل جدا داشتند

با افزودن آمار سمت content script، دو جلسهٔ واقعی روی همان متن:

```
translate.google.com  kind: textarea         interimCalls: 129  interimWrites: 79  commits: 2  reanchors: 0  liveInterim: true
chatgpt.com           kind: contenteditable  interimCalls: 137  interimWrites:  0  commits: 7  reanchors: 0  liveInterim: false
```

این اعداد سه چیز را **ثابت** کردند:

1. **گوگل‌ترنسلیت سالم بود.** `reanchors: 0` و `liveInterim: true` یعنی مالکیت دنباله هیچ‌وقت از دست نرفت و
   نوشتن زنده کار می‌کرد. علاوه بر این، کدِ واقعی نویسنده را روی **خودِ صفحهٔ ترنسلیت** اجرا کردیم: متن دقیقاً
   درست درآمد، میزبان نه محتوا را بازنویسی می‌کرد نه مکان‌نما را جابه‌جا، و هر نوشتن ~۲.۴ms طول می‌کشید.
   یعنی فرضیهٔ «میزبانِ بازنویسی‌کننده» برای ترنسلیت **غلط** بود.
2. **ChatGPT یک مشکل کاملاً متفاوت داشت**: `contenteditable` است و نویسندهٔ ما برای این نوع فیلد عمداً
   interim را خاموش می‌کرد → `interimWrites: 0`. متن فقط در ۷ نوبت (پایان هر segment) ظاهر می‌شد و همین
   حسِ «گیر کردن» را می‌داد. **باگ نبود، طراحی بود** — ولی طراحی بدی بود.
3. **کم‌بودن `commits`** (۲ و ۷ در یک دیکتهٔ طولانی) یعنی کروم segmentهای بسیار بلندی نگه می‌دارد. متنی که
   وسطِ یک segment بلند گم می‌شود، اصلاً به ما نمی‌رسد؛ این محدودیت موتور است نه خط لولهٔ ما.

**رفع مورد ۲**: ویرایشگرهای غنی (ProseMirror/ChatGPT، Gmail) مدل سند خودشان را دارند و دست‌کاری مستقیم
DOM را برمی‌گردانند؛ ولی **انتخاب واقعی + `execCommand('insertText')`** را می‌فهمند. پس دنبالهٔ interim را
با `selection.modify('extend','backward','character')` انتخاب می‌کنیم و **فقط بعد از تأیید اینکه محتوای
انتخاب‌شده دقیقاً دنبالهٔ خودمان است** بازنویسی می‌کنیم؛ در غیر این صورت انتخاب را جمع می‌کنیم و interim
زنده را برای آن فیلد خاموش می‌کنیم. هرگز چیزی را که تأیید نکرده‌ایم حذف نمی‌کنیم.

نکتهٔ ظریفی که تست گرفت: contenteditable فاصلهٔ کنار مکان‌نما را به `U+00A0` تبدیل می‌کند، پس مقایسهٔ خام
رشته‌ها روی اولین دنبالهٔ دارای فاصله شکست می‌خورد و interim را برای همیشه خاموش می‌کرد. مقایسه حالا نسبت
به nbsp بی‌تفاوت است.

## ۱۴) «فقط فاصله می‌ذاشت به ازای هر جمله» — finalهای خالی

گزارش کاربر روی ChatGPT: اول کلمه‌به‌کلمه می‌نوشت، بعد جمله‌به‌جمله شد، و در آخر **فقط یک فاصله** به ازای
هر جمله می‌گذاشت. آمار همان جلسه: `interimWrites: 45` (پس اول واقعاً زنده کار می‌کرد) و `liveInterim: false`
(پس وسط کار به fallback افتاد).

علتِ فاصله‌ها با اجرای مستقیم accumulator پیدا شد — حدس نبود:

```
blank final   -> {finalText: " ",    interimText: ""}
spaces final  -> {finalText: "    ", interimText: ""}
normal final  -> {finalText: "hello ", interimText: ""}
```

کروم در جلسه‌های طولانی **finalهای خالی** هم می‌فرستد، و ما برای هرکدام `'' + ' '` را commit می‌کردیم؛
یعنی وفادارانه یک فاصله در فیلد کاربر تایپ می‌کردیم. حالا finalهایی که بعد از نرمال‌سازی خالی‌اند نادیده
گرفته می‌شوند (ولی شمارنده جلو می‌رود تا دوباره پردازش نشوند).

## ۱۵) تصمیم: در ویرایشگرهای غنی، interim زنده را رها کردیم

سه بار برای ProseMirror/ChatGPT تلاش شد و هر بار به شکل تازه‌ای شکست: (۱) اصلاً ننوشتن، (۲) انتخابِ
تأییدنشده، (۳) تأیید nbsp-محور که باز هم وسط کار از کار افتاد و **قطعهٔ یتیم** وسط جملهٔ کاربر جا گذاشت.

الگو روشن است: ویرایشگری که مدل سند خودش را دارد، دیر یا زود متن ما را بازچینی می‌کند و آن‌وقت دنباله
نه قابل تأیید است نه قابل حذف. **نوشتن کلمه‌به‌کلمه یک خوش‌آیندی است؛ خراب‌کردن پیامی که کاربر می‌خواهد
بفرستد نیست.** پس ویرایشگرهای غنی فقط متنِ نهایی می‌گیرند (عبارت‌به‌عبارت) و فیلدهای ساده
(`input`/`textarea`) کلمه‌به‌کلمه. هیچ متنی گم نمی‌شود؛ فقط دیرتر می‌رسد.

## ۱۶) گم‌شدنِ جمله‌های کامل — بالادستِ ما، و راه کاهشش

بعد از رفع فاصله‌ها، هنوز دو جملهٔ کامل از یک دیکتهٔ چندجمله‌ای گم شد. آمار همان جلسه:
`commits: 3` برای چهار جمله. یعنی کروم یک segment را خیلی طولانی باز نگه داشته بود.

مکانیزم: تا وقتی segment نهایی نشده، موتور آزاد است متن را بازنگری کند و بخشی از آنچه در interim
نشان داده بود را **دور بریزد**. آن متن اصلاً به ما نمی‌رسد که بنویسیمش — پس نه writer مقصر است نه
accumulator. شاهد جانبی: در همان آزمایش‌ها هرجا `commits` بیشتر بود (segmentهای کوتاه‌تر) متن
کامل‌تر درمی‌آمد.

**کاهش (نه رفع کامل)**: segmentها را کوتاه نگه می‌داریم. اگر یک segment بیش از ۸ ثانیه باز مانده باشد،
آن را می‌بندیم تا موتور مجبور شود همان‌جا commit کند. اما **فقط وقتی میکروفون واقعاً ساکت است**
(سطح صدا زیر آستانه برای ۷۰۰ms) — چون `stop()` وسط کلمه، در فاصلهٔ چند صد میلی‌ثانیه‌ایِ restart صدا را
می‌بُرد و یک «افت گاه‌به‌گاه» را به یک «افت قطعی» تبدیل می‌کرد. نشانگر سطح صدا از قبل وجود داشت و
همان را به‌کار گرفتیم.

برای اینکه بعداً هم بشود قضاوت کرد، خلاصهٔ جلسه دو عدد تازه دارد:
- `forcedSegments`: چند بار در سکوت segment را بستیم.
- `droppedChars`: مجموع کاراکترهایی که interim نشان داده بود ولی final نگه نداشت — معیار مستقیم
  افتِ سمتِ موتور. اگر این عدد بزرگ بماند، مشکل بالادستی است و از دست ما خارج.

## ۱۷) تصحیح § ۱د — `host_permissions` هیچ‌وقت لازم نبود

بخش ۱د نتیجه گرفته بود که چون `runtime.sendMessage` به content script نمی‌رسد و باید از
`tabs.sendMessage` استفاده کرد، پس `host_permissions: ['<all_urls>']` لازم است. **نیمهٔ اول درست
بود، نیمهٔ دوم نه.** آن مجوز هم‌زمان با راه‌حل واقعی اضافه شده بود و کسی جدا آزمایشش نکرده بود.

مستندات کروم هیچ‌جا نمی‌گویند `tabs.sendMessage` به host permission نیاز دارد. یک بیلد آزمایشی
بدون آن ساخته شد و **دیکته کاملاً کار کرد** (یوتیوب، جلسه‌ای با `errors: []` و `droppedChars: 0`).
منطقش هم روشن است: content script از طریق `content_scripts.matches` تزریق می‌شود و همان خودش
مجوزِ حضور است؛ پیام‌دادن به اسکریپتِ خودمان مجوز جداگانه نمی‌خواهد.

تنها جایی که واقعاً دسترسی می‌خواست، خواندن `tab.url` در پاپ‌آپ تولبار برای کلید پر-سایت بود.
با **`activeTab`** پوشش داده شد: دقیقاً موقع صدازدنِ افزونه توسط کاربر (یعنی همان لحظهٔ بازشدن
پاپ‌آپ) داده می‌شود و هشدار نصب اضافه نمی‌کند. مجوز `tabs` عمداً انتخاب **نشد** چون هشدارش
(«خواندن تاریخچهٔ مرور») از host_permissions هم بدتر است.

### اندازه‌گیریِ آنچه واقعاً عوض شد (مهم، تا انتظار اشتباه نسازیم)

بعد از حذف، صفحهٔ Details کروم همچنان می‌گوید **Site access: On all sites**، و بخش Permissions
خالی است (`offscreen`/`storage`/`activeTab` هیچ‌کدام هشدار کاربر تولید نمی‌کنند).

یعنی: **هشدار نصبِ کاربر عوض نشد** — آن را `content_scripts.matches: ['<all_urls>']` تولید می‌کند
که ذاتیِ محصول است و نمی‌رود. سودِ واقعی این تغییر:
- پرچمِ «Broad Host Permissions» در ارسال به فروشگاه برداشته می‌شود،
- و سطح دسترسیِ واقعی کوچک‌تر می‌شود (که فارغ از هشدار، از نظر امنیتی درست است).


---

## ۱۸) نشتِ میکروفون، و بهایی که بستنِ shadow root دارد (۰.۱.۳)

منشأ: بازبینی خط‌به‌خطِ ادعاهای PRIVACY.md در برابر کد در ۱ نوامبر ۲۰۲۶ — نه یک گزارش باگ. سیاست
می‌نوشت میکروفون «به‌محض توقف» آزاد می‌شود. سه مسیر این را نقض می‌کردند.

### الف) ترکِ صفحه وسط دیکته

**علت:** تنها `tabs.onRemoved` سشن را می‌بست. navigate و reload تب را حذف نمی‌کنند، پس content script
می‌مُرد ولی offscreen — که مستقل از تب است — با `shouldBeListening = true` به کارش ادامه می‌داد و روی
همان ترکِ زندهٔ میکروفون restart می‌کرد. نتیجه‌ها به تبی می‌رفتند که دیگر صاحبشان نبود و فقط `warn` می‌شدند.

**رفعی که انتخاب شد:** شنوندهٔ `pagehide` در خودِ content script، با شرط `isListening` — پس در صفحه‌ای با
`allFrames: true` فقط فریمِ صاحبِ سشن حرف می‌زند و iframeهای بی‌ربط سیل stop نمی‌فرستند. وضعیت محلی هم
همان‌جا ریست می‌شود، چون `pagehide` برای back/forward cache هم شلیک می‌شود و صفحهٔ برگشته نباید «در حال
ضبط» نشان بدهد.

صفحهٔ onboarding هم همین شنونده را گرفت: دیکتهٔ آزمایشیِ آن `source` از نوع `onboarding` دارد، نه `tab`، پس
شبکهٔ `tabs.onRemoved` هیچ‌وقت پوششش نمی‌داد و بستن یا رفرش کردنش وسط آزمایش میکروفون را باز می‌گذاشت.

**چیزی که همچنان پوشش ندارد:** کرشِ رندرر و kill شدن تب — هیچ‌کدام نه `pagehide` می‌دهند و نه `onRemoved`.
و خودِ تحویلِ `sendMessage` در لحظهٔ unload تضمینِ مستند ندارد؛ تا تستِ دستی انجام نشود این مسیر
«اصلاح‌شدهٔ تأییدنشده» است، نه «تأییدشده».

**رفعی که انتخاب نشد و چرا:** شبکهٔ دوم از سمت background با `tabs.onUpdated` و شرط
`changeInfo.status === 'loading'`. دو ایراد: (۱) وضعیتِ `status` تب‌سطحی است و شاهدِ قابل‌اتکایی پیدا نشد که
بارگذاریِ یک iframe (ویجت چت، تبلیغ، reCAPTCHA) آن را به `loading` نمی‌بَرد — اگر ببرد، سشنِ سالم کاربر را
می‌کشد، یعنی دقیقاً همان شکایتی که داشتیم؛ (۲) آن مسیر به `activeSource` در service worker تکیه دارد که با
ری‌استارت SW از دست می‌رود. تا وقتی مسیر `pagehide` عملاً تست نشده، machinery بیشتر نمی‌سازیم.
Port با `onDisconnect` هم بررسی و رد شد: portهای MV3 خودشان بعد از چند دقیقه قطع می‌شوند، و یک دیکتهٔ
طولانی را به‌اشتباه تمام می‌کردند.

### ب) دو مسیر شکست در offscreen

- پرتابِ **همزمانِ** `instance.start(track)` فقط `console.error` می‌شد: استریم باز، `shouldBeListening`
  روشن، و هیچ `ended`ای برای کلاینت. حالا عمداً بی‌محافظ است تا به catch خودِ `startRecognition` برسد،
  که از قبل teardown کامل را انجام می‌دهد.
- تلاش مجددِ restart بعد از ۲۵۰ms، در صورت شکست، «بی‌صدا تسلیم» می‌شد — همان نشت. حالا `finishSession()`
  اجرا می‌شود (بستن استریم + یک `error` + یک `ended`).
- `withTimeout` فقط *انتظار* را قطع می‌کند؛ `getUserMedia`ای که بعدش resolve شود میکروفون را برای همیشه
  باز نگه می‌داشت. ترک‌های آن استریمِ دیرهنگام حالا بسته می‌شوند.

همچنین `recognition:stop` حالا `source` دارد و offscreen stopی را که از صاحبِ سشن نیامده نادیده می‌گیرد؛
و relayهای background ترتیبی شدند تا یک stop نتواند از startِ خودش جلو بزند (هر دو شاخه `await` دارند).
دانه‌بندیِ این مالکیت **تب** است نه فریم و نه document، چون `RecognitionSource` از این ریزتر نمی‌شود.

**درسی که همین اصلاح خودش داد:** اولین نسخهٔ تایمرِ ۲۵۰ms با `myGeneration !== setupGeneration` محافظت شده
بود. ولی `stopRecognition` **هم** generation را بالا می‌برد و **هم** `shouldBeListening` را false می‌کند — پس
شاخهٔ پاکسازی هیچ‌وقت اجرا نمی‌شد و دقیقاً همان نشتی که این تایمر برای بستنش بود باقی می‌ماند. چکِ درست
**هویتِ instance** است (`recognition !== instance`): چیزی که نباید دست بزنیم، سشنِ *جدید* است، و آن سشن
`recognition` را با instance خودش عوض کرده. تمایز generation و identity اینجا یکی نیست.

### ج) `mode: 'closed'` — و رگرسیونی که همراهش می‌آید

root باز یعنی اسکریپتِ صفحه می‌تواند `.vtt-icon` را پیدا کند و `.click()` بزند (اجازهٔ میکروفون از قبل برای
origin افزونه داده شده) و متن را از پاپ‌آپ ما بخواند. بستنِ root این را می‌بندد.

**ولی بستنِ root چکِ فوکوس را می‌شکند** — همان باگی که § ۷ شرح می‌دهد، از راه دیگر. این **اندازه‌گیری** است
نه استنباط: یک صفحهٔ یک‌بارمصرف در مرورگر واقعی، که دو shadow root (یکی open و یکی closed) می‌سازد، یک دکمه
داخل هرکدام می‌گذارد، `focus()` را روی دکمه می‌زند و بعد همان `deepActiveElement()` و همان چکِ
`ui.shadow.contains()` را اجرا می‌کند:

| حالت root | صفحه می‌تواند وارد شود | `deepActiveElement()` | `shadow.contains(active)` | `active === host \|\| contains` |
|---|---|---|---|---|
| open | ✅ بله | خودِ دکمه | ✅ true | ✅ true |
| closed | ❌ نه | **host** | ❌ **false** | ✅ true |

یعنی با root بسته، `deepActiveElement()` نمی‌تواند از host پایین‌تر برود، چکِ قبلی رد می‌شد،
`clearActiveField()` اجرا می‌شد و UI **پیش از رسیدن mouseup پاک می‌شد** — کلیک روی آیکن میکروفون هیچ‌وقت
نمی‌نشست. درس: بستنِ shadow root یک تغییرِ یک‌خطی نیست؛ هر چکِ «آیا فوکوس داخل UI ماست» باید host را هم
بپذیرد.

`isTrusted` روی کلیک اضافه **نشد**: با rootِ بسته اسکریپتِ صفحه به آن دکمه دسترسی ندارد، پس محافظی
می‌شد روی مسیری که دیگر قابلِ رسیدن نیست — و کلیک‌جکینگ (جاگذاری آیکن زیر یک دکمهٔ طعمه) را هم نمی‌گیرد،
چون آن کلیک واقعاً trusted است.

### د) فیلد `password`

`'password'` از `TEXT_INPUT_TYPES` برداشته شد. علاوه بر آن `onIconClick` نوعِ فیلد را دوباره چک می‌کند،
چون صفحه می‌تواند `type` را بعد از جاگذاری آیکن عوض کند. این یک heuristic است نه تضمین: فیلدی که با
دکمهٔ چشم به `text` برگردد آیکن می‌گیرد، و PIN/کارت اعتباری از اول `text` یا `tel` هستند.

## ۱۹) ۰.۱.۴ و روش تست سرتاسری (۲۵ دسامبر ۲۰۲۶)

**دیکتهٔ واقعی از محیط ایجنت ممکن است.** Chrome نصب‌شده (۱۵۹) با پروفایل دورریز و
`--remote-debugging-pipe --enable-unsafe-extension-debugging` اجرا می‌شود، افزونه با CDP
(`Extensions.loadUnpacked`) بار می‌شود و `--use-file-for-fake-audio-capture` یک WAV را جای میکروفون می‌گذارد
(صدا با TTS ویندوز ساخته شد). تشخیص گفتار واقعی گوگل کار می‌کند، حتی با `--headless=new`. محدودیت: صدای
مصنوعی و فقط انگلیسی (صدای فارسی روی سیستم نیست).

نتیجه (۲۵ دسامبر): روی بستهٔ ۰.۱.۳، آزادشدن میکروفون با reload، رفتن و بستن تب و در صفحهٔ onboarding، و کلیک‌ها
با shadow root بسته گذشت. تست سرتاسری ۰.۱.۴ هم گذشت. دیده نشد: نقطهٔ قرمز ضبط، میکروفون واقعی، سایت واقعی.
اسکریپت‌های این تست در پوشهٔ موقت نشست بودند و در مخزن نگه داشته نشده‌اند.

**`unspokenPunctuation` روی موتور ابری اثری ندارد.** A/B با en-US، دو بار برای هر حالت: خروجی یکسان و بدون
علامت. کد Chromium هم همین را می‌گوید: پرچم فقط به موتور روی‌دستگاه (SODA) می‌رسد و موتور شبکه پارامتری برای
آن نمی‌فرستد. بستهٔ روی‌دستگاه فارسی وجود ندارد (`available` → `unavailable`). گزینه حذف شد. استثنا: روی دستگاهی که
بستهٔ انگلیسی روی‌دستگاه نصب است (افزونه آن‌وقت `processLocally` می‌خواهد) گزینه می‌توانست اثر داشته باشد.

**دو تصمیم طراحی:**
- دستور نگارشی مبهم فقط در انتهای تکه عمل می‌کند. بها: «نقطه» وسط جمله‌ای که بدون مکث گفته شود، کلمه می‌ماند.
- وقتی کاربر جای دیگری است، متن ویرایشگر غنی نگه داشته می‌شود، نه اینکه فوکوس برگردانده شود. بها: متن تا
  بازگشت کاربر دیده نمی‌شود.

## ۲۰) متن وسط کلمهٔ انگلیسی قطع می‌شود (گزارش کاربر، ۲۵ دسامبر ۲۰۲۶) — علت هنوز اثبات نشده

**گزارش:** کاربر جمله‌ای فارسی با عبارت انگلیسی «Talk to Type» خواند؛ فقط متنِ پیش از آن عبارت در فیلد ماند و بقیهٔ
جمله هم ننشست.

**تلاش دومِ کاربر (همان روز، صدای واقعی، Google Translate):** کل جمله نوشته شد و واژه‌های انگلیسی با حروف فارسی
آمدند («تاک تو تایپ»). پس قطع‌شدن همیشگی نیست، و نتیجهٔ آزمایشگاهیِ «انگلیسی زیر `fa-IR` هیچ متنی نمی‌دهد»
**دربارهٔ گویندهٔ واقعی درست نیست**؛ ویژگیِ صدای مصنوعی بود.

**خودِ صفحهٔ Google Translate (۲۵ دسامبر، موتور ساختگی):** در ۳۹ اجرا با واژه‌های لاتین، حروف فارسی، interim بلند و
تشخیص خودکار زبان، روی بستهٔ فعلی و ۰.۱.۳، صفحه نه فیلد را عوض کرد و نه متن را بازنویسی؛ هر ۳۹ اجرا با متن کامل
تمام شد. پس بعید است واکنش خودِ Translate علت بوده باشد (استنباط).

**آزمایش (Chrome 159، `fa-IR`، صدای مصنوعی):** صدای فارسی روی سیستم نیست؛ صدای انگلیسیِ David با تلفظ IPA به کار رفت
که تقریب ضعیفی است (جملهٔ خود کاربر ساخته نشد). پس این‌ها دربارهٔ گویندهٔ واقعی چیزی را اثبات نمی‌کنند:
- گفتار انگلیسی زیر `fa-IR` هیچ متنی نمی‌دهد (۰ از ۳؛ همان صدا زیر `en-US` سه از سه).
- عبارت فارسیِ بلافاصله بعد از انگلیسی ۶ از ۶ گم شد؛ با عبارت فارسی در همان جا ۶ از ۶ ماند. با ترتیبی دیگر ۳ از ۴ ماند.
- موتور بی‌صدا می‌شود: نه خطا، نه `end`. `stop()` و شروع دوباره عبارت‌های بعدی را برگرداند (۳ از ۳).
- **ولی** سکوتِ هم‌طول هم همان متن را انداخت و همین آزمایشگاه بدون انگلیسی هم گاهی گیر می‌کند.
- مسیر پردازش و نوشتنِ خودمان با بازپخشِ ساختگیِ رویدادها روی فیلدهای معمولی چیزی نینداخت.

**ایرادهای خودمان که در همین بررسی پیدا و اصلاح شد:**
- finalِ خالی، متنِ نشان‌داده‌شده را از فیلد پاک می‌کرد (از خود افزونه در ۲ از ۳ اجرای فارسیِ بدون انگلیسی؛ بیشتر
  بعد از `stop()`ِ مرز اجباریِ خودمان). حالا همان متنِ نشان‌داده‌شده ثبت می‌شود. بها: اگر موتور عمداً نویز را پس گرفته
  باشد، آن کلمه می‌ماند.
- در `input`/`textarea` وقتی صفحه متن موقت را بازنویسی می‌کرد، دنبالهٔ قبلی می‌ماند و final تکرارش می‌کرد.
- وقتی صفحه فیلد را وسط دیکته عوض می‌کرد، متن در فیلدِ جداشده گم می‌شد؛ حالا در پاپ‌آپ برای کپی می‌آید.

- وقتی دیکتهٔ تازه‌ای (در تب دیگر) جلسه را قطع می‌کرد، کلمه‌های نهایی‌نشده دور ریخته می‌شدند؛ حالا اول تحویل
  صاحبشان می‌شوند. (در ویرایشگر غنی‌ای که دیکته‌اش با کلیک روی آیکن شروع شده و هنوز متنِ نهایی نداشته، این کلمه‌ها
  به‌جای خودِ ویرایشگر در پاپ‌آپ می‌آیند، چون تب دیگر فعال است.)

finalِ خالی فقط وقتی نجات داده می‌شود که تنها نتیجهٔ آن رویداد باشد (همهٔ موارد دیده‌شده همین‌طور بودند).

**عمداً انجام نشده تا دادهٔ صدای واقعی برسد:** بازراه‌اندازی خودکار وقتی موتور ساکت می‌ماند (watchdog) و مهلت برای
`stop()`ِ بی‌پاسخ. watchdog کلمه‌های گفته‌شده در زمان گیرکردن را برنمی‌گرداند، روی صدای سالمِ آزمایشگاه هم ۳ از ۳
شلیک می‌کرد، و هیچ `stop()`ِ بی‌پاسخی دیده نشده است (حداکثر ۳۶۱ms). کوتاه‌شدن یا جایگزین‌شدنِ متن توسط خود موتور هم
پوشش داده نشده است.

**دیده‌شده با موتور واقعی و اصلاح‌نشده:** در ۲۴ اجرای فارسیِ مصنوعی فیلد دیگر خالی نشد و ۱۰ finalِ خالی نجات پیدا
کرد، ولی ۴ بار متنِ نشان‌داده‌شده وسط جلسه در خودِ interim کوتاه شد و ۲ بار برنگشت. این می‌تواند همان چیزی باشد که
کاربر دیده؛ سیاستِ «نگه‌داشتن بلندترین interim» می‌تواند کلمه‌هایی را که موتور عمداً تصحیح کرده برگرداند، پس منتظر
دادهٔ واقعی است.

**دادهٔ لازم:** بعد از یک دیکتهٔ ناموفق، در `chrome://extensions` → افزونه → `offscreen.html` → Console خط
`session ended {...}` (شمارندهٔ قدیمی `droppedChars` برداشته شد: متنِ خام را با متنِ پردازش‌شده مقایسه می‌کرد و
دستور «خط جدید» را هم افت می‌شمرد؛ `withdrawnChars` جای آن است). `longestUnansweredSpeechMs` بزرگ یعنی موتور ساکت مانده؛ `blankFinals`/`withdrawals` یعنی متن را
پس گرفته؛ `maxLevel` نزدیک صفر یعنی سنج صدا چیزی نشنیده؛ `errors` خطای موتور.

## ۲۱) تکرار کلمه‌ها با کلیک یا تایپ وسط عبارت (۲۶ دسامبر ۲۰۲۶)

**علت:** موتور تا نهایی‌شدن، کل عبارت را دوباره می‌فرستد و نویسندهٔ `input`/`textarea` پس از جابه‌جاشدن مکان‌نما دنبالهٔ
تازه‌ای با همان کل عبارت می‌ساخت. ایراد از نسخه‌های قبل است. ویرایشگر غنی فقط متن نهایی می‌گیرد و این مشکل را ندارد.

**رفع (`utils/phrase-overlap.ts`):** متن تازه کلمه‌به‌کلمه با کلمه‌های جامانده تطبیق داده می‌شود و فقط ادامه نوشته
می‌شود. قاعده: **تکرار بر حذف ترجیح دارد**. برش همیشه بعد از کلمه‌ای است که در دو طرف یکسان است، پس آخرین کلمه‌ای که
عوض شده یا کامل‌تر شده («کتا» ← «کتابخانه») دوباره نوشته می‌شود. نیم‌فاصله مرز کلمه است، چون متن نهایی «می خواهم» را
«می‌خواهم» می‌کند؛ چینی و ژاپنی حرف‌به‌حرف مقایسه می‌شوند. فقط کلمه‌هایی «جامانده» حساب می‌شوند که هنوز در همان جای کادر
خوانده می‌شوند (یا کادر کلاً خالی شده)؛ کلمه‌ای که صفحه برگردانده دوباره نوشته می‌شود.

**بهاها:** اصلاح بعدی موتور روی کلمه‌های پیش از برش اعمال نمی‌شود، حتی کلمه‌ای که وسط آن‌ها اضافه شده (`not`). علامتِ
دستور نگارشیِ کلمه‌ای که جا مانده نوشته نمی‌شود و خودِ کلمهٔ دستور سر جایش می‌ماند. دو کلیک وسط **یک کلمهٔ در حال
کامل‌شدن**، یا وسط دو کلمهٔ یکسانِ پشت‌سرهم («شاخه شاخه»)، در آزمایش تصادفی به‌ندرت یکی را حذف کرد (مثلاً ۲ از ۶۴۸۹
حالت). همچنین اگر صفحه‌ای مقدار قدیمی را برگرداند و هم‌زمان متنِ قبل‌تر کادر را هم تغییر دهد، ممکن است کلمه‌ای حذف
شود. هر دو فقط با DOM ساختگی دیده شدند و رفع نشده‌اند.

**سه دور بازبینی** (مرورگر و حملهٔ تصادفی) ایرادهای حذف کلمه پیدا کرد (چینی/ژاپنی؛ عبارت بعدی؛ صفحه‌ای که
نوشتن را برمی‌گرداند؛ علامتِ گفته‌شده پس از کلیک) که رفع و با تست واحد پوشش داده شدند. بدون کلیک یا تایپ، خروجی
نسبت به قبل یکسان است (۱۴۴٬۰۰۰ دنبالهٔ تصادفی، سنجش دور دوم). سنجش: تست واحد در node و Chrome واقعی با موتور ساختگی؛ میکروفون واقعی نه.

## ۲۲) کنار گذاشتن کادرهای کارت بانکی (۲۷ دسامبر ۲۰۲۶)

**چرا:** متن دیکته‌شده به سرویس گفتار گوگل می‌رود؛ کادر رمز کنار گذاشته می‌شد ولی کادر کارت نه.

**قاعده‌ها** (`utils/field-detection.ts`):
1. `*.shaparak.ir`: هیچ کادری دیکته‌پذیر نیست. در درگاه‌های ایرانی شماره کارت، رمز دوم و تاریخ انقضا `input` معمولی‌اند و
   چند درگاه نام گویایی ندارند (`CardNoPart1`، `pan1`، `card1`، `field-0`).
2. `autocomplete="cc-*"`.
3. نام و `id` بعد از یکسان‌سازی (`card[number]` و `CardNumber` هر دو `card_number`).

**منبعِ نشانه‌گذاری‌ها:** کد عمومی در گیت‌هاب، نه بازدید از صفحهٔ پرداخت؛ از جمله
[better-psp](https://github.com/amirparsadd/better-psp) (انتخابگرهای نُه درگاه، همه زیر `shaparak.ir`)،
[نسخهٔ کپی‌شدهٔ صفحهٔ سداد](https://github.com/UrmiaCTF/UCTF-2024/blob/9608be57691c1a704611b142bfb0f8ed7d9c1234/flag-seller/src/main/resources/templates/pay.html)
و [آینهٔ صفحهٔ سامان](https://github.com/laravelclass/bank-fake-page/blob/35494955db5b966dda1bffe386fc6dc4ec33064c/src/resources/views/shaparak.blade.php).
اینکه همهٔ درگاه‌ها زیر همین دامنه‌اند استنباط است.

**توقف دیکته:** فوکوسِ کادر رمز یا کارت (یا هر `input`/`textarea` در درگاه) `recognition:stop` با `anySession` می‌فرستد،
چون کادر کارتِ خیلی از فروشگاه‌ها در قابِ جداست و آن قاب صاحبِ دیکته نیست. offscreen دلیلِ `sensitive-field` را با
`recognition:ended` برمی‌گرداند تا قابِ صاحبِ دیکته آیکنش را بردارد و دوباره شروع نکند (حدس زدن از روی فوکوسِ خودِ آن
قاب جواب نمی‌داد: قابِ معمولی را هم حساس می‌گرفت). کادرِ `number` با نشانهٔ کارت هم دیکته را متوقف می‌کند. فقط سندی که کاربر در آن است
(`document.hasFocus()`) می‌فرستد و بدون سند offscreen ساخته نمی‌شود. برای جابه‌جایی داخل یک shadow root روی خودِ root هم
گوش داده می‌شود. پوشش داده نمی‌شود: قاب‌های `about:blank`/`srcdoc`، shadow rootِ بسته، و رمزی که با «نمایش رمز» به
`type=text` تبدیل شده.

**پوشش داده نمی‌شود:** کادری که فقط برچسب یا placeholder آن «شماره کارت» است؛ نام‌های خاص افزونه‌ها (Gravity Forms
`input_1.1`، Paid Memberships Pro `AccountNumber`، Spree `verification_value`). **رفتارِ ناخواستهٔ پذیرفته‌شده:** نام‌هایی
مثل `loyaltyCardNumber`، `discard_number`، `gift_card_code` یا `security_code` (که ممکن است کادر کد تأیید باشد) هم
آیکن ندارند.

## ۲۳) Clear وسط یک عبارت (۲۸ دسامبر ۲۰۲۶)

کنارگذاشتنِ عبارتِ نهایی‌نشده با `abort()` انجام می‌شود؛ متنِ نشان‌داده‌شده در فیلدِ `input`/`textarea` با پیام
`recognition:discarded` شکلِ نهایی می‌گیرد. **رد شد:** حذف با تطبیق کلمه‌ها در content script؛ متنِ final (نشانهٔ
گفتاری، رقم) با interim یکی نیست و کلمه‌های گفته‌شده بعد از Clear یا عبارتِ بعدی گم می‌شدند.

**دام:** در Blink وقتی `stop()` صدا زده شده (مرز اجباریِ segment، یا Stop کاربر) `abort()` بی‌اثر است و final همان عبارت
هنوز می‌رسد (بررسی `speech_recognition.cc` در Chromium 159؛ با موتور واقعی دیده نشده). پس بعد از کنارگذاشتن، همهٔ
`result`های همان اجرا نادیده گرفته می‌شوند. موتورِ ساختگیِ تست باید همین حالتِ «در حال توقف» را داشته باشد؛ موتوری که
با `stop()`/`abort()` فوراً ساکت شود این خطا را نشان نمی‌دهد.

**تکمیل (۲۹ دسامبر):** `abort` حتی وقتی چیزی در انتظار نیست اجرا می‌شود و شمارندهٔ حلقهٔ restart را صفر می‌کند؛
`resume()` پرچمِ کنارگذاشتن را برمی‌دارد تا `abort` روی موتورِ خاموش آن را روشن نگذارد. content script تا رسیدن
`recognition:discarded` (حداکثر ۲ ثانیه) نتیجه‌ها را تایپ نمی‌کند، مگر برای شکل نهاییِ کلمه‌هایی که همان لحظه در فیلدند.

**دام‌های `contenteditable` (در کروم واقعی دیده شد):** `focus()` روی ادیتوری که selection از آن بیرون رفته caret را به
ابتدای متن می‌برد، پس «caret داخل ادیتور است؟» باید پیش از `focus()` پرسیده شود. `Range` زنده با بازسازیِ DOM به ابتدا
می‌لغزد، پس caret به‌صورت (node, offset) و با `selectionchange` نگه داشته می‌شود.

**روش آزمون با موتور واقعی بدون میکروفون:** در سند offscreen، `getUserMedia` با یک `MediaStreamDestination` جایگزین
می‌شود که WAVِ ساختهٔ `System.Speech` را پخش می‌کند؛ موتور گوگل آن را مثل صدای میکروفون تشخیص می‌دهد (Chrome 159
headless).

---

## ۲۴) پاسخ `background` به content script نباید به Promise تکیه کند (۲۹ دسامبر ۲۰۲۶)

مستندات کروم ([Message passing](https://developer.chrome.com/docs/extensions/develop/concepts/messaging)): برگرداندنِ Promise
از `runtime.onMessage` از Chrome 148 پشتیبانی می‌شود و «به‌تدریج» عرضه می‌شود. تا ۰.۱.۴ پاسخِ درخواستِ شروع همین‌طور
فرستاده می‌شد؛ جایی که پشتیبانی نشود content script منبع نشست را نمی‌گیرد و همهٔ نتیجه‌ها را دور می‌ریزد. حالا
`sendResponse` و `return true` استفاده می‌شود. کروم قدیمی در دسترس نبود: با یک `chrome` ساختگی که Promise برگشتی را
نادیده می‌گیرد، ساختِ ۰.۱.۴ پاسخی نداد و ساختِ تازه منبع نشست را برگرداند.
