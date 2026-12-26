# ImtihonPro

100% bepul, yengil va ultra-tez ta'lim veb-ilovasi va Telegram Mini App.
**Zero build step** — sof Vanilla HTML + CSS + JavaScript (GitHub Pages'ga to'g'ridan-to'g'ri joylanadi).

- **Live URL (GitHub Pages):** https://khusanovoffical.github.io/imtihonpro/
- **Admin Panel:** https://khusanovoffical.github.io/imtihonpro/admin.html
- **Repository:** https://github.com/khusanovoffical/imtihonpro.git

## Xususiyatlar
1. **3 til (`js/i18n.js`):** O'zbekcha (lotin), Ruscha, Inglizcha.
2. **Onboarding:** Maktab o'quvchisi (5–11 sinf), Abituriyent (DTM), Sertifikatga tayyorlanuvchi.
3. **9 fan + Test tizimi (`data/tests.json` + `js/quiz.js`):** Vaqtli imtihon & Izohli mashq, auto-save, `A+/A/B+/B/C` daraja, XP, streak, xatolar tahlili, anti-cheat.
4. **Sertifikat generatori (`js/cert.js`):** Pure HTML5 Canvas — 3 shablon (`Rasmiy Klassik`, `Zamonaviy Minimalist`, `Premium Oltin`), A4 Landscape & 9:16 Story, rasm yoki monogramma, QR tekshirish (`?verify=ID`), muhr va admin imzosi.
5. **1v1 Duel & Referal (`js/duel.js`):** `Kod berish` / `Kod terish` (5 xonali kod), taklif havolasi, XP bonus, reyting jadvali.
6. **Admin Panel (`admin.html`) & Telegram Bot (`bot/bot.py`):** Savollar CRUD, xato shikoyatlari, reklama tarqatish, imzo PNG, QR revoke, Maintenance Mode, media `file_id` orqali private kanalda (`STORAGE_CHAT_ID`) saqlash.
7. **Bulutda avto-test (`.github/workflows/auto_tests.yml`):** Har hafta Gemini API free tier (`GEMINI_API_KEY` secret) orqali 9 fan uchun yangi savollar yaratib `data/tests.json` ga qo'shadi.

## Tez sozlash (GitHub Pages)
1. GitHub repo → **Settings → Pages → Build and deployment → Source: Deploy from a branch (`main` / `/root`)**.
2. Avto-test uchun: **Settings → Secrets and variables → Actions → `GEMINI_API_KEY`**.
3. Telegram Bot uchun: `bot/.env.example` dan `.env` yarating va minimal paketni o'rnating:
   ```bash
   pip install -r bot/requirements.txt
   python bot/bot.py
   ```
