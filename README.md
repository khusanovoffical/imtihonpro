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
5. **10 kishilik Duel (`js/duel.js`):** 5 xonali xona kodi, jonli kutish ro'yxati, bir xil savollar va serverda hisoblangan yakuniy reyting. Faqat haqiqiy foydalanuvchilar qatnashadi; podium XP mukofotlari saqlanadi.
6. **Referal:** Har profil uchun `@imtihonproXbot` havolasi. Server `referred_by` qiymatini `STORAGE_CHAT_ID` bazasida bir marta yozadi; takliflar va XP qayta foydalanib bo'lmaydi.
7. **OTP kirish:** 5 alohida raqam katagi, avtomatik o'tish/yuborish, clipboard paste va Telegram'da bir bosishda kod nusxalash.
8. **Boshqaruv:** `admin.html` tasdiqlangan Telegram adminlari uchun bir martalik `/admin` havolasi yoki Mini App `initData` bilan ochiladi. Admin XP o'zgarishlari izoh bilan qayd qilinadi; qo'shimcha admin ID'lari, turnirlar va bayram tadbirlari bazada saqlanadi.
9. **Broadcast va reklama:** Admin reklamani kanal posti havolasi yoki Telegram media `file_id` bilan yuborishi, HTTPS yo'naltirish tugmasi qo'shishi mumkin. Hammaga yuborish kichik, davom ettiriladigan Telegram-limit xavfsiz navbatlarda bajariladi; reklama ko'rishlari serverda qayd qilinadi.
10. **Webhook va saqlash:** Vercel Functions (`api/`) Telegram webhook, foydalanuvchi REST API, private Telegram kanalidagi JSON saqlash va kundalik backup/restore'ni bajaradi. API yo'llari bitta catch-all function orqali xizmat qiladi.
11. **AI test yaratish:** Admin panel Gemini, Groq va boshqa providerlar bilan savollar yaratadi. Gemini so'rovlari bo'laklarga bo'linadi; yaratilgan savollar avval qoralama bo'lib, admin tasdiqlagach nashr qilinadi. `GROQ_API_KEYS` vergul bilan ajratilgan kalitlar ro'yxatini, `GROQ_API_KEY` esa bitta kalitni qabul qiladi.
12. **Bir martalik kirish:** Botdagi `/start login` 10 daqiqalik 5 xonali kod va to'g'ridan-to'g'ri kirish havolasini yuboradi. Kod istalgan brauzerda Telegram hisobiga bog'langan mavjud profilni ochadi.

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
