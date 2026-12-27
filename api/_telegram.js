const crypto = require("crypto");
const { sendJson, getBody, isAdminId, hashOneTimeCode, telegram, readDatabase, writeDatabase, webAppBaseUrl } = require("./_lib");
const { createBackup } = require("./_backup");
const { processQueue: processBroadcastQueue } = require("./_broadcast");
const botFeatures = require("./_bot-features");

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

function acknowledgeWebhook(res, value = { ok: true }) {
  if (res.writableEnded) return;
  return sendJson(res, 200, value);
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
  const message =
    "🔐 <b>ImtihonPro hisobingizga kirish</b>\n\n" +
    `Sizning bir martalik kodingiz: <code>${loginCode}</code>\n` +
    "Kod <b>10 daqiqa</b> amal qiladi. Uni istalgan telefon yoki brauzerda kiriting.\n" +
    "<i>Kod aynan shu Telegram hisobiga tegishli. Profilingiz va natijalaringiz saqlanadi.</i>";
  const keyboard = (withCopy) => ({
    inline_keyboard: [
      ...(withCopy ? [[{ text: "📋 Kodni nusxalash", copy_text: { text: loginCode } }]] : []),
      [{ text: "🌐 Brauzerda kod bilan kirish", url: `${appUrl()}?auth_code=${loginCode}` }],
      [{ text: "📱 Telegram Mini App", web_app: { url: appUrl() } }]
    ]
  });
  try {
    await sendText(chatId, message, keyboard(true));
  } catch (error) {
    if (!/copy[_ ]text|BUTTON_TYPE_INVALID|button type/i.test(error.message)) throw error;
    await sendText(chatId, message, keyboard(false));
  }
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
  acknowledgeWebhook(res);
  try {
    if (update.callback_query) {
      if (await botFeatures.handleCallback(update.callback_query)) return acknowledgeWebhook(res);
      await handleCallback(update.callback_query);
      return acknowledgeWebhook(res);
    }

    const message = update.message;
    if (!message || !message.from || !message.chat) return acknowledgeWebhook(res);
    const text = String(message.text || "").trim();
    const command = text.split(/\s+/, 1)[0].split("@")[0].toLowerCase();
    const args = text.split(/\s+/).slice(1);
    const user = {
      id: Number(message.from.id),
      first_name: message.from.first_name || "",
      last_name: message.from.last_name || "",
      username: message.from.username || ""
    };

    if (message.new_chat_members || message.chat.type !== "private" &&
        ["/startgame", "/groupsettings", "/start"].includes(command)) {
      await botFeatures.handleWebhookMessage(message, command, args, user);
      return acknowledgeWebhook(res);
    } else if (message.chat.type === "private" &&
        ["/start", "/login", "/profile", "/stats", "/top", "/certs", "/ref", "/duel", "/daily", "/settings", "/help", "/feedback", "/story", "/admin"].includes(command)) {
      await botFeatures.handleWebhookMessage(message, command, args, user);
      return acknowledgeWebhook(res);
    } else if (message.photo || message.video) {
      if (message.chat.type !== "private") return acknowledgeWebhook(res);
      const database = await readDatabase();
      if (!isAdminId(user.id, database.adminIds)) {
        await sendText(message.chat.id, "⛔ Media file_id faqat administratorlarga ko'rsatiladi.");
        return acknowledgeWebhook(res);
      }
      const fileId = message.photo
        ? message.photo[message.photo.length - 1].file_id
        : message.video.file_id;
      const mediaType = message.video ? "video" : "photo";
      const text = `📎 ${mediaType === "video" ? "Video" : "Rasm"} file_id:\n<code>${escapeHtml(fileId)}</code>`;
      try {
        await sendText(message.chat.id, text, {
          inline_keyboard: [[{ text: "📋 file_id nusxalash", copy_text: { text: fileId } }]]
        });
      } catch (error) {
        if (!/copy[_ ]text|BUTTON_TYPE_INVALID|button type/i.test(error.message)) throw error;
        await sendText(message.chat.id, text);
      }
      return acknowledgeWebhook(res);
    } else if (command === "/start" && (args[0] === "login" || args[0] && args[0].startsWith("auth_"))) {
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
    } else if (command === "/admin") {
      const database = await readDatabase();
      if (!isAdminId(user.id, database.adminIds)) {
        await sendText(message.chat.id,
          "⛔ <b>Kirish mumkin emas</b>\n\nAdmin paneli faqat tasdiqlangan administratorlar uchun.");
        return acknowledgeWebhook(res);
      }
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
    } else if (command === "/broadcast" && message.chat.type === "private") {
      const database = await readDatabase();
      if (!isAdminId(user.id, database.adminIds)) {
        await sendText(message.chat.id, "⛔ Bu buyruq faqat administratorlar uchun.");
        return acknowledgeWebhook(res);
      }
      const [title = "", body = "", buttonText = "", redirectUrl = "", channelPostUrl = "", mediaFileId = "", mediaType = "photo"] =
        text.replace(/^\/broadcast(?:@\w+)?/i, "").trim().split("|").map((part) => part.trim());
      const validHttps = (value) => {
        try { return !value || new URL(value).protocol === "https:"; } catch { return false; }
      };
      if ((!title && !body && !channelPostUrl && !mediaFileId) ||
          !validHttps(redirectUrl) || !validHttps(channelPostUrl) ||
          redirectUrl.length > 2048 || channelPostUrl.length > 2048 || mediaFileId.length > 512) {
        await sendText(message.chat.id,
          "⚠️ Buyruq formati:\n<code>/broadcast sarlavha | matn | tugma | https://redirect | https://t.me/kanal/123 | file_id | photo</code>");
        return acknowledgeWebhook(res);
      }
      const recipients = Object.keys(database.users || {});
      database.broadcasts = Array.isArray(database.broadcasts) ? database.broadcasts : [];
      const campaign = {
        id: `broadcast-${crypto.randomBytes(12).toString("hex")}`,
        title, text: body, buttonText, redirectUrl, channelPostUrl, mediaFileId,
        mediaType: mediaType === "video" ? "video" : "photo",
        pendingUserIds: recipients,
        sent: 0, failed: 0, createdAt: new Date().toISOString(),
        status: recipients.length ? "queued" : "complete"
      };
      database.broadcasts.unshift(campaign);
      database.broadcasts = database.broadcasts.slice(0, 50);
      await writeDatabase(database);
      const firstBatch = await processBroadcastQueue(campaign.id);
      await sendText(message.chat.id,
        `✅ Xabar yuborish navbatga qo'yildi.\nYuborildi: <b>${firstBatch.sent || 0}</b> · Navbatda: <b>${firstBatch.pending || 0}</b> · Xato: <b>${firstBatch.failed || 0}</b>\n<i>Qolgan qismini admin paneldagi “Davom ettirish” orqali yuboring.</i>`);
    } else if (command === "/help") {
      await sendText(message.chat.id,
        "ℹ️ <b>ImtihonPro yordam</b>\n\n" +
        "1️⃣ <code>/start</code> — ilovani ochish va holatingizni ko'rish\n" +
        "2️⃣ <code>/start login</code> — brauzer uchun 10 daqiqalik bir martalik kod\n" +
        "3️⃣ <code>/admin</code> — administratorlar uchun boshqaruv paneli\n\n" +
        "<i>Hisob Telegram ID raqamingizga bog'langan.</i>");
    } else if (command === "/backup" && message.chat.type === "private") {
      const database = await readDatabase();
      if (!isAdminId(user.id, database.adminIds)) {
        await sendText(message.chat.id, "⛔ Bu buyruq faqat administratorlar uchun.");
        return acknowledgeWebhook(res);
      }
      const backup = await createBackup();
      await sendText(message.chat.id, `💾 <b>Zaxira nusxa saqlandi</b>\n\n<code>${escapeHtml(backup.createdAt)}</code>`);
    }
    return acknowledgeWebhook(res);
  } catch (error) {
    console.error("Telegram webhook failed:", error.message);
    const failedChatId = update.message && update.message.chat && update.message.chat.id ||
      update.callback_query && update.callback_query.message && update.callback_query.message.chat.id;
    if (failedChatId) {
      try {
        await sendText(failedChatId, "⚠️ Buyruqni bajarishda xatolik yuz berdi. Birozdan so'ng qayta urinib ko'ring.");
      } catch (notificationError) {
        console.error("Could not notify Telegram chat about webhook failure:", notificationError.message);
      }
    }
    return acknowledgeWebhook(res, { ok: false });
  }
};
