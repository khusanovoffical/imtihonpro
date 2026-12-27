const crypto = require("crypto");
const { sendJson, getBody, isAdminId, telegram, readDatabase, writeDatabase } = require("./_lib");
const { createBackup } = require("./_backup");

function appUrl(pathname = "") {
  const base = (process.env.WEBAPP_URL || "https://khusanovoffical.github.io/imtihonpro/").replace(/\/+$/, "");
  if (!/^https:\/\//i.test(base)) throw new Error("WEBAPP_URL must be an HTTPS URL");
  return `${base}/${pathname}`;
}

function launchUrl(startParam = "") {
  const url = new URL(appUrl());
  if (startParam.startsWith("ref_")) url.searchParams.set("ref", startParam.slice(4));
  else if (startParam.startsWith("duel_")) url.searchParams.set("duel", startParam.slice(5));
  else if (startParam.startsWith("verify_")) url.searchParams.set("verify", startParam.slice(7));
  return url.toString();
}

async function sendText(chatId, text, replyMarkup) {
  await telegram("sendMessage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, reply_markup: replyMarkup })
  });
}

module.exports = async function telegramWebhook(req, res) {
  if (req.method === "GET") return sendJson(res, 200, { ok: true });
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const secret = process.env.WEBHOOK_SECRET || "";
  if (!secret || req.headers["x-telegram-bot-api-secret-token"] !== secret) return sendJson(res, 403, { ok: false });
  const update = getBody(req);
  const message = update.message;
  if (!message || !message.from || !message.chat) return sendJson(res, 200, { ok: true });

  const text = String(message.text || "").trim();
  const command = text.split(/\s+/, 1)[0].split("@")[0].toLowerCase();
  const user = {
    id: message.from.id,
    first_name: message.from.first_name || "",
    last_name: message.from.last_name || "",
    username: message.from.username || ""
  };
  try {
    const database = await readDatabase();
    database.botUsers = database.botUsers || {};
    database.botUsers[String(user.id)] = {
      name: [user.first_name, user.last_name].filter(Boolean).join(" "),
      username: user.username
    };
    if (command === "/start" && text.split(/\s+/)[1] === "login") {
      const loginToken = crypto.randomBytes(24).toString("base64url");
      database.loginTokens[loginToken] = { user, expiresAt: Date.now() + 5 * 60 * 1000 };
      for (const [key, value] of Object.entries(database.loginTokens)) {
        if (value.expiresAt < Date.now()) delete database.loginTokens[key];
      }
      await writeDatabase(database);
      await sendText(message.chat.id, "Brauzer orqali kirish havolasi 5 daqiqa davomida amal qiladi.", {
        inline_keyboard: [
          [{ text: "Brauzer orqali kirish", url: `${appUrl()}?tg_auth=${encodeURIComponent(loginToken)}` }],
          [{ text: "Telegram Mini App", web_app: { url: appUrl() } }]
        ]
      });
    } else if (command === "/start") {
      await writeDatabase(database);
      const startParam = text.split(/\s+/)[1] || "";
      const url = launchUrl(startParam);
      await sendText(message.chat.id, "ImtihonPro'ga xush kelibsiz. Ilovani Telegram orqali oching.", {
        inline_keyboard: [[{ text: "Ilovani ochish", web_app: { url } }]]
      });
    } else if (command === "/admin" && isAdminId(user.id)) {
      await writeDatabase(database);
      await sendText(message.chat.id, "Admin hisobingiz tasdiqlandi.", {
        inline_keyboard: [[{ text: "Boshqaruvni ochish", web_app: { url: appUrl("admin.html") } }]]
      });
    } else if (command === "/admin") {
      await writeDatabase(database);
      await sendText(message.chat.id, "Admin paneli faqat administratorlar uchun mavjud.");
    } else if (command === "/backup" && isAdminId(user.id)) {
      await writeDatabase(database);
      const backup = await createBackup();
      await sendText(message.chat.id, `Zaxira nusxa saqlandi: ${backup.createdAt}`);
    } else {
      await writeDatabase(database);
    }
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("Telegram webhook failed:", error.message);
    return sendJson(res, 503, { ok: false });
  }
};
