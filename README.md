# ImtihonPro

100% bepul, yengil va ultra-tez ta'lim veb-ilovasi va Telegram Mini App.
**Zero build step** — sof Vanilla HTML + CSS + JavaScript. Sayt va minimal webhook/serverless API Vercel'da ishlaydi; kompyuterga Node.js, bundler yoki Docker o'rnatish talab qilinmaydi.

- **Live URL:** Vercel deploy URL (deploymentdan keyin)
- **Repository:** https://github.com/khusanovoffical/imtihonpro.git

## Xususiyatlar
1. **3 til (`js/i18n.js`):** O'zbekcha (lotin), Ruscha, Inglizcha.
2. **Onboarding:** Maktab o'quvchisi (5–11 sinf), Abituriyent (DTM), Sertifikatga tayyorlanuvchi.
3. **9 fan + Test tizimi (`data/tests.json` + `js/quiz.js`):** Vaqtli imtihon & Izohli mashq, auto-save, `A+/A/B+/B/C` daraja, XP, streak, xatolar tahlili, anti-cheat.
4. **Sertifikat generatori (`js/cert.js`):** Pure HTML5 Canvas — 3 shablon (`Rasmiy Klassik`, `Zamonaviy Minimalist`, `Premium Oltin`), A4 Landscape & 9:16 Story, rasm yoki monogramma, QR tekshirish (`?verify=ID`), muhr va admin imzosi.
5. **1v1 Duel & Referal (`js/duel.js`):** `Kod berish` / `Kod terish` (5 xonali kod), taklif havolasi, XP bonus, reyting jadvali.
6. **Boshqaruv:** `admin.html` admin Telegram ID'si tekshiriladigan `/admin` bot buyrug'i orqali olinadigan bir martalik havola yoki tekshirilgan Mini App `initData` bilan ochiladi. Admin panelda nashr qilingan va qoralama testlarni tahrirlash, nashr qilish va o'chirish mumkin.
7. **Webhook va saqlash:** Vercel Functions (`api/`) Telegram webhook, foydalanuvchi REST API, private Telegram kanalidagi JSON saqlash va kundalik backup/restore'ni bajaradi.
8. **AI test yaratish:** Admin panel Gemini, Groq va boshqa providerlar bilan savollar yaratadi. Gemini so'rovlari bo'laklarga bo'linadi; yaratilgan savollar avval qoralama bo'lib, admin tasdiqlagach nashr qilinadi. `GROQ_API_KEYS` vergul bilan ajratilgan kalitlar ro'yxatini, `GROQ_API_KEY` esa bitta kalitni qabul qiladi.
9. **Bir martalik kirish:** Botdagi `/start login` 10 daqiqalik 5 xonali kod va to'g'ridan-to'g'ri kirish havolasini yuboradi. Kod istalgan brauzerda Telegram hisobiga bog'langan mavjud profilni ochadi.

## Vercel sozlash
Repository'ni Vercel'ga import qiling (Root Directory: repository root; Build Command va Output Directory bo'sh qolsin). Quyidagi Environment Variables'ni Vercel Project Settings'da sozlang:

| Variable | Talab | Izoh |
|---|---|---|
| `BOT_TOKEN` | Majburiy, maxfiy | BotFather bergan bot tokeni. Faqat Vercel server muhitida saqlang. |
| `ADMIN_IDS` | Majburiy | Admin Telegram user ID'lari, vergul bilan ajratiladi. |
| `STORAGE_CHAT_ID` | Majburiy | Botga post qilish va pinlash huquqi berilgan private kanal ID'si. |
| `WEBAPP_URL` | Majburiy | `https://khusanovoffical.github.io/imtihonpro/` |
| `WEBHOOK_SECRET` | Majburiy, maxfiy | Telegram webhook `secret_token` tekshiruvi uchun tasodifiy qiymat. |
| `CRON_SECRET` | Majburiy, maxfiy | Kundalik backup endpoint'ini himoyalovchi tasodifiy qiymat. |
| `GEMINI_API_KEY` | Ixtiyoriy | Gemini AI savol yaratish uchun. Admin panel orqali ham server-side kalit kiritish mumkin. |
| `GROQ_API_KEY` | Ixtiyoriy | Groq uchun bitta API kaliti. |
| `GROQ_API_KEYS` | Ixtiyoriy | Groq kalitlarini vergul bilan ajratilgan ro'yxati; limit yoki xato bo'lganda navbatdagi kalit sinab ko'riladi. |

Deploydan so'ng BotFather'da Vercel domenini Mini App domeni sifatida ruxsat bering. Telegram Bot API `setWebhook` orqali webhook URL'ini `https://<deploy-domain>/api/webhook` qilib, `WEBHOOK_SECRET` qiymatini `secret_token` sifatida o'rnating. Private storage kanalida botga xabar yuborish va xabarni pinlash huquqlari kerak. Kundalik backup Vercel Cron orqali har kuni 02:00 UTC'da bajariladi. Admin bot ichida `/admin` yuboradi; boshqaruv HTML'i va admin API'lari server tokeni bilan himoyalangan.

Vercel uchun `api/` ichidagi kod faqat Node.js built-in API'lardan foydalanadi; dependency o'rnatish yoki frontend build yo'q. `bot/bot.py` — avvalgi, ixtiyoriy polling bot; Vercel webhook deploy'i uni ishga tushirishni talab qilmaydi.

AI kalitlarini admin paneldagi **AI Avto-test** bo'limida boshqarish mumkin. Kalitlar browserga qaytarilmaydi va `STORAGE_CHAT_ID` ichidagi server ma'lumotlarida saqlanadi; muhit o'zgaruvchilari ham qo'llab-quvvatlanadi.
