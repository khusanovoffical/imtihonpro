const crypto = require("crypto");
const { sendJson, getBody, isAdminId, hashOneTimeCode, telegram, readDatabase, writeDatabase, webAppBaseUrl } = require("./_lib");
const { createBackup } = require("./_backup");

function appUrl(pathname = "") {
  const path = String(pathname).replace(/^\/+/, "");
  return `${webAppBaseUrl()}/${path}`;
}

function launchUrl(startParam = "") {
  const url = new URL(appUrl());
  if (startParam.startsWith("ref_")) url.searchParams.set("ref", startParam.slice(4));
  else if (startParam.startsWith("duel_")) url.searchParams.set("duel", startParam.slice(5));
  else if (startParam.startsWith("verify_")) url.searchParams.set("verify", startParam.slice(7));
  return url.toString();
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"]/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;"
  })[char]);
}

async function sendText(chatId, text, replyMarkup) {
  await telegram("sendMessage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: replyMarkup
    })
  });
}

async function sendLoginOptions(chatId, user) {
  const database = await readDatabase();
  database.loginTokens = database.loginTokens || {};
  const now = Date.now();
  for (const [key, value] of Object.entries(database.loginTokens)) {
    if (!value || value.expiresAt < now) delete database.loginTokens[key];
  }
  let loginCode;
  do {
    loginCode = String(crypto.randomInt(10000, 100000));
  } while (database.loginTokens[hashOneTimeCode(loginCode)]);
  database.loginTokens[hashOneTimeCode(loginCode)] = { user, expiresAt: now + 10 * 60 * 1000 };
  await writeDatabase(database);
  await sendText(chatId,
    "🔐 <b>ImtihonPro hisobingizga kirish</b>\n\n" +
    `Sizning bir martalik kodingiz: <code>${loginCode}</code>\n` +
    "Kod <b>10 daqiqa</b> amal qiladi. Uni istalgan telefon yoki brauzerda kiriting.\n" +
    "<i>Kod aynan shu Telegram hisobiga tegishli. Profilingiz va natijalaringiz saqlanadi.</i>",
    {
      inline_keyboard: [
        [{ text: "🌐 Brauzerda kod bilan kirish", url: `${appUrl()}?auth_code=${loginCode}` }],
        [{ text: "📱 Telegram Mini App", web_app: { url: appUrl() } }]
      ]
    });
}

async function handleCallback(callback) {
  if (!callback || !callback.message || !callback.from || callback.data !== "my_status") return;
  await telegram("answerCallbackQuery", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ callback_query_id: callback.id })
  });
  const database = await readDatabase();
  const state = database.users[String(callback.from.id)] || {};
  const stats = state.stats || {};
  const certificates = Array.isArray(state.certificates) ? state.certificates.length : 0;
  await sendText(callback.message.chat.id,
    `📊 <b>Mening holatim</b>\n\n⭐ XP: <b>${Number(stats.xp) || 0}</b>\n` +
    `✅ Yechilgan testlar: <b>${Number(stats.completedTests) || 0}</b>\n` +
    `🎓 Sertifikatlar: <b>${certificates}</b>\n\n` +
    "<i>Yangilangan ma'lumotlar shu Telegram hisobingiz bilan bog'langan.</i>");
}

module.exports = async function telegramWebhook(req, res) {
  if (req.method === "GET") return sendJson(res, 200, { ok: true });
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const secret = process.env.WEBHOOK_SECRET || "";
  if (!secret || req.headers["x-telegram-bot-api-secret-token"] !== secret) return sendJson(res, 403, { ok: false });

  const update = getBody(req);
  try {
    if (update.callback_query) {
      await handleCallback(update.callback_query);
      return sendJson(res, 200, { ok: true });
    }

    const message = update.message;
    if (!message || !message.from || !message.chat) return sendJson(res, 200, { ok: true });
    const text = String(message.text || "").trim();
    const command = text.split(/\s+/, 1)[0].split("@")[0].toLowerCase();
    const args = text.split(/\s+/).slice(1);
    const user = {
      id: Number(message.from.id),
      first_name: message.from.first_name || "",
      last_name: message.from.last_name || "",
      username: message.from.username || ""
    };

    if (command === "/start" && (args[0] === "login" || args[0] && args[0].startsWith("auth_"))) {
      await sendLoginOptions(message.chat.id, user);
    } else if (command === "/start") {
      const startParam = args[0] || "";
      const name = escapeHtml([user.first_name, user.last_name].filter(Boolean).join(" "));
      await sendText(message.chat.id,
        `👋 <b>${name ? `${name}, ` : ""}ImtihonProX'ga xush kelibsiz!</b>\n\n` +
        "📚 9 ta fan bo'yicha testlar\n🤖 AI va bepul testlar\n🎓 QR-sertifikatlar\n💙 <b>100% bepul</b>\n\n" +
        "<i>O'qishni boshlash yoki saqlangan natijalaringizni ko'rish uchun tanlang.</i>",
        {
          inline_keyboard: [
            [{ text: "🚀 Ilovani ochish", web_app: { url: launchUrl(startParam) } }],
            [{ text: "📊 Mening holatim", callback_data: "my_status" }]
          ]
        });
    } else if (command === "/admin" && isAdminId(user.id)) {
      const database = await readDatabase();
      database.adminLoginTokens = database.adminLoginTokens || {};
      const now = Date.now();
      for (const [key, value] of Object.entries(database.adminLoginTokens)) {
        if (!value || value.expiresAt < now) delete database.adminLoginTokens[key];
      }
      const code = crypto.randomBytes(24).toString("base64url");
      database.adminLoginTokens[hashOneTimeCode(code)] = { id: String(user.id), expiresAt: now + 5 * 60 * 1000 };
      await writeDatabase(database);
      await sendText(message.chat.id,
        "🛡️ <b>ImtihonPro Admin Dashboard</b>\n\n" +
        "✅ Admin uchun bir martalik, 5 daqiqalik havola yaratildi.\n" +
        "<i>Havola faqat bir marta ishlaydi va admin hisobi bilan tasdiqlanadi.</i>",
        {
          inline_keyboard: [[{
            text: "🛡️ Admin Panelni ochish",
            url: `${appUrl("admin.html")}?admin_token=${encodeURIComponent(code)}`
          }]]
        });
    } else if (command === "/admin") {
      await sendText(message.chat.id,
        "⛔ <b>Kirish mumkin emas</b>\n\nAdmin paneli faqat tasdiqlangan administratorlar uchun.");
    } else if (command === "/help") {
      await sendText(message.chat.id,
        "ℹ️ <b>ImtihonPro yordam</b>\n\n" +
        "1️⃣ <code>/start</code> — ilovani ochish va holatingizni ko'rish\n" +
        "2️⃣ <code>/start login</code> — brauzer uchun 10 daqiqalik bir martalik kod\n" +
        "3️⃣ <code>/admin</code> — administratorlar uchun boshqaruv paneli\n\n" +
        "<i>Hisob Telegram ID raqamingizga bog'langan.</i>");
    } else if (command === "/backup" && isAdminId(user.id)) {
      const backup = await createBackup();
      await sendText(message.chat.id, `💾 <b>Zaxira nusxa saqlandi</b>\n\n<code>${escapeHtml(backup.createdAt)}</code>`);
    }
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("Telegram webhook failed:", error.message);
    return sendJson(res, 200, { ok: false });
  }
};
