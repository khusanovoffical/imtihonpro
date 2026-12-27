"""
ImtihonPro — Minimal, Lightweight Telegram Bot
Zero heavy dependencies (only python-telegram-bot).
Stores all media (videos, images, ads, founder signature PNG) inside a private
Telegram channel (STORAGE_CHAT_ID) using file_id — NOT in Git or local disk.
"""
import json
import logging
import os
from pathlib import Path
from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update, WebAppInfo
from telegram.ext import (
    Application,
    CommandHandler,
    ContextTypes,
    MessageHandler,
    filters,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("imtihonpro-bot")

BOT_TOKEN = os.getenv("BOT_TOKEN", "")
STORAGE_CHAT_ID = os.getenv("STORAGE_CHAT_ID", "")  # Private channel ID, e.g. -1001234567890
WEBAPP_URL = os.getenv("WEBAPP_URL", "https://khusanovoffical.github.io/imtihonpro/")
ADMIN_IDS = {int(x.strip()) for x in os.getenv("ADMIN_IDS", "").split(",") if x.strip().isdigit()}

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
USERS_FILE = Path(__file__).resolve().parent / "users.json"


def is_admin(user_id: int) -> bool:
    return user_id in ADMIN_IDS


def load_users() -> dict:
    if USERS_FILE.exists():
        try:
            return json.loads(USERS_FILE.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {}


def save_user(user) -> None:
    users = load_users()
    users[str(user.id)] = {"name": user.full_name, "username": user.username or ""}
    USERS_FILE.write_text(json.dumps(users, ensure_ascii=False, indent=2), encoding="utf-8")


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    user = update.effective_user
    save_user(user)

    args = context.args[0] if context.args else ""
    url = WEBAPP_URL
    if args.startswith("ref_"):
        url = f"{WEBAPP_URL}?ref={args[4:]}"
    elif args.startswith("duel_"):
        url = f"{WEBAPP_URL}?duel={args[5:]}"
    elif args.startswith("verify_"):
        url = f"{WEBAPP_URL}?verify={args[7:]}"

    kb = InlineKeyboardMarkup([
        [InlineKeyboardButton("🚀 ImtihonPro ni ochish", web_app=WebAppInfo(url=url))],
        [InlineKeyboardButton("🌐 Web versiya", url=url)],
    ])
    await update.message.reply_text(
        f"Assalomu alaykum, {user.first_name}! 👋\n\n"
        "ImtihonPro — 9 ta fan bo'yicha 100% bepul testlar, 10 kishilik Duel va QR sertifikatlar platformasi.\n"
        "Boshlash uchun quyidagi tugmani bosing:",
        reply_markup=kb,
    )


async def handle_webapp_data(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    raw = update.effective_message.web_app_data.data
    try:
        payload = json.loads(raw)
    except Exception:
        return

    kind = payload.get("type")
    if kind == "quiz_result":
        await update.message.reply_text(
            f"📊 Test natijangiz saqlandi!\n"
            f"Fan: {payload.get('subject')}\n"
            f"Natija: {payload.get('percent')}% (Daraja: {payload.get('grade')})\n"
            f"Bonus: +{payload.get('xp')} XP ⚡"
        )
    elif kind == "certificate":
        verify_url = f"{WEBAPP_URL}?verify={payload.get('id')}"
        await update.message.reply_text(
            f"🎓 Sertifikatingiz tayyor!\n\n"
            f"Ism: {payload.get('name')}\n"
            f"Fan: {payload.get('subject')}\n"
            f"Natija: {payload.get('percent')}% ({payload.get('grade')})\n"
            f"ID: {payload.get('id')}\n"
            f"Shablon: {payload.get('template')} ({payload.get('layout')})\n\n"
            f"QR tekshirish: {verify_url}"
        )


async def store_media(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Admin uploads photo/video/document -> forwarded to STORAGE_CHAT_ID -> returns file_id."""
    if not is_admin(update.effective_user.id):
        return
    if not STORAGE_CHAT_ID:
        await update.message.reply_text("⚠️ STORAGE_CHAT_ID sozlanmagan (.env).")
        return

    msg = update.effective_message
    forwarded = await context.bot.forward_message(
        chat_id=STORAGE_CHAT_ID, from_chat_id=msg.chat_id, message_id=msg.message_id
    )
    file_id = ""
    if forwarded.photo:
        file_id = forwarded.photo[-1].file_id
    elif forwarded.video:
        file_id = forwarded.video.file_id
    elif forwarded.document:
        file_id = forwarded.document.file_id

    await msg.reply_text(
        f"✅ Media private kanalga saqlandi (Git repo toza!).\n\n`file_id`:\n`{file_id}`",
        parse_mode="Markdown",
    )


async def stats_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not is_admin(update.effective_user.id):
        return
    users = load_users()
    tests_path = DATA_DIR / "tests.json"
    q_count = 0
    if tests_path.exists():
        data = json.loads(tests_path.read_text(encoding="utf-8"))
        q_count = sum(len(v) for v in data.get("subjects", {}).values())
    await update.message.reply_text(
        f"📊 ImtihonPro statistika:\n"
        f"• Bot foydalanuvchilari: {len(users)}\n"
        f"• Jami test savollari: {q_count}\n"
        f"• Web App: {WEBAPP_URL}"
    )


async def broadcast_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Usage: /broadcast Title | Text | Button Text | URL"""
    if not is_admin(update.effective_user.id):
        return
    raw = " ".join(context.args)
    parts = [p.strip() for p in raw.split("|")]
    if len(parts) < 2:
        await update.message.reply_text("Format: /broadcast Sarlavha | Matn | Tugma | URL")
        return

    title, text = parts[0], parts[1]
    btn_text = parts[2] if len(parts) > 2 else ""
    btn_url = parts[3] if len(parts) > 3 else ""
    kb = InlineKeyboardMarkup([[InlineKeyboardButton(btn_text, url=btn_url)]]) if btn_text and btn_url else None

    users = load_users()
    sent = 0
    for uid in list(users.keys()):
        try:
            await context.bot.send_message(
                chat_id=int(uid),
                text=f"*{title}*\n\n{text}",
                parse_mode="Markdown",
                reply_markup=kb,
            )
            sent += 1
        except Exception:
            pass
    await update.message.reply_text(f"✅ {sent} ta foydalanuvchiga yuborildi!")


async def revoke_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not is_admin(update.effective_user.id):
        return
    if not context.args:
        await update.message.reply_text("Format: /revoke IP-2026-84921")
        return
    cert_id = context.args[0].strip()
    cfg_path = DATA_DIR / "config.json"
    if cfg_path.exists():
        cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
        revoked = cfg.setdefault("revokedCerts", [])
        if cert_id not in revoked:
            revoked.append(cert_id)
            cfg_path.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    await update.message.reply_text(f"⛔ {cert_id} bekor qilinganlar ro'yxatiga qo'shildi.")


def main() -> None:
    if not BOT_TOKEN:
        raise SystemExit("BOT_TOKEN environment variable is required.")
    app = Application.builder().token(BOT_TOKEN).build()
    app.add_handler(CommandHandler("start", start))
    app.add_handler(CommandHandler("stats", stats_cmd))
    app.add_handler(CommandHandler("broadcast", broadcast_cmd))
    app.add_handler(CommandHandler("revoke", revoke_cmd))
    app.add_handler(MessageHandler(filters.StatusUpdate.WEB_APP_DATA, handle_webapp_data))
    app.add_handler(MessageHandler(filters.PHOTO | filters.VIDEO | filters.Document.ALL, store_media))
    logger.info("ImtihonPro bot started...")
    app.run_polling()


if __name__ == "__main__":
    main()
