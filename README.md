# مشروع Teardown — منصة سيمولاتورات ثلاثية الأبعاد

مشروع جاهز ومسقّم لبناء سيمولاتورات تفاعلية ديال آلات حقيقية (محركات، ترس هبوط، ميكانيزمات...)
باستعمال **teardown skill** المثبت دائماً فـ OpenCode.

## فين كلشي مثبت؟

| الحاجة | البلاصة |
|---|---|
| الـ Skill (دائم) | `C:\Users\Administrator\.config\opencode\skills\teardown\` |
| هاد المشروع | `C:\Users\Administrator\teardown-project\` |
| Node.js | v26 (≥ 20 ✓) |
| Python | 3.12 ✓ |
| ffmpeg | 9.1 (ثبّتو winget، Gyan.FFmpeg) |
| Chromium | تنزيل Playwright كيتعلّق فالاستخراج فهاد الجهاز (جُرّب مرتين) — البديل الخدام: Chrome ديال النظام، `verify.mjs` كيلقاه أوتوماتيكياً، و`capture.mjs` عبر `$env:CHROMIUM` |

> ملاحظة: إلا بغيتي تشوف الـ skill فـ قائمة OpenCode ديال الجلسة الجديدة،
> عاود إطلاق OpenCode مرة وحدة. الملفات موجودة فبلاصتها على أي حال.

## تشغيل الموقع

افتح `index.html` مباشرة من المتصفح (دبل كليك)، أو شغّل خادم محلي:

```
npx serve .
```

الموقع كيحتوي على 5 سيمولاتورات فـ `dist/`:
`v8-live.html` (محرك V8)، `cessna-live.html` (ترس هبوط Cessna 337)،
`strandbeest-live.html` (آلة Jansen)، `agv.html` (روبوت AGV متنقل —
المصدر ديالو فـ `machines\agv\`: حركيات تفاضلية، دورة تحميل/شحن/تفريغ،
وضع يدوي، LiDAR، X-Ray)، و`emo.html` (روبوت EMO المكتبي —
المصدر ديالو فـ `machines\emo\`: وجه رقمي حي، رقص ومشي، تفكيك كامل،
نقاط استكشاف). كلها HTML وحدة، offline، بلا إنترنت.

## إعادة البناء (من الـ skill)

```
.\scripts\build.ps1
```

كيبني الأمثلة الثلاثة من السكيل ويحطّهم فـ `dist/`.
الناتج الخام كيكون فـ `teardown-out\dist\` (نفس المجلد اللي كتجي منّو الأوامر).

## التحقق (ضروري قبل ما تقول «صافي»)

```
node scripts\verify.mjs
```

كيفتح كل صفحة فـ Chromium بلا واجهة، كيجمع الأخطاء، وكيحفظ لقطات فـ `screenshots/`.

## نصنع سيمولاتور جديد؟

قول ليا غير شنو الآلة (مثلاً: «محرك 4-trokes ديال موطو»، «ساعة ميكانيكية»، «مضخة هيدروليكية»...)
وغادي يتبنّى بنفس الهيكل:

- الموديل الرياضي بالأبعاد الحقيقية (ملف وحدة تحكم وحدة)
- الهندسة بـ three.js + لوحات قياس كتقرا من نفس الموديل
- أزرار لكل نظام فرعي + Cutaway / X-ray
- جولة تلقائية إلا ما تلمست والو
- إمكانية تسجيل فيديو 60fps مع صوت متزامن

## أوامر مفيدة من الـ skill

```
:: بناء مثال واحد
node "$SKILL\sims\build.mjs" v8-live

:: تصوير لقطات مراجعة للفيلم
node "$SKILL\sims\capture.mjs" v8-film --stills beats --cols 4 --out teardown-out\v8-beats.png

:: فيديو صامت ثم إضافة الصوت
node "$SKILL\sims\capture.mjs" v8-film --size 1600x900 --dpr 1.2 --out teardown-out\v8-silent.mp4
python "$SKILL\run_sfx.py" "$SKILL\sims\v8-shared\score.py"
ffmpeg -y -i teardown-out\v8-silent.mp4 -i teardown-out\v8-score.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest -movflags +faststart teardown-out\v8.mp4
```

حيث `$SKILL` = `C:\Users\Administrator\.config\opencode\skills\teardown`.
القواعد الكاملة كاينة فـ `SKILL.md` داخل مجلد الـ skill.
