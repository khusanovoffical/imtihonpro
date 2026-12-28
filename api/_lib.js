const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const EMPTY_DB = {
  users: {}, config: {}, loginTokens: {}, loginAttempts: {}, adminLoginTokens: {}, aiKeys: {},
  questionOverrides: {}, deletedQuestions: [], backups: [], reports: [],
  antiCheatEvents: [], duels: {}, adminIds: [], xpLogs: [], events: [],
  adViews: {}, broadcasts: [], groupGames: {}, dailyChallenges: {}, stories: []
};
const BOT_TOKEN = process.env.BOT_TOKEN || "";
const STORAGE_CHAT_ID = process.env.STORAGE_CHAT_ID || "";
const TELEGRAM_TIMEOUT_MS = 8000;
const STORAGE_METADATA_TTL_MS = 1000;
let storageMetadata = null;
let cachedStaticConfig = null;
let staticConfigExpiresAt = 0;
let loginTokenQueue = Promise.resolve();

function webAppBaseUrl() {
  const base = (process.env.WEBAPP_URL || "https://khusanovoffical.github.io/imtihonpro").replace(/\/+$/, "");
  if (!/^https:\/\//i.test(base)) throw new Error("WEBAPP_URL must be an HTTPS URL");
  return base;
}

function sendJson(res, status, value) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(value));
}

function getBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return {};
}

function timingSafeEqualText(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function verifyTelegramInitData(initData) {
  if (!BOT_TOKEN || typeof initData !== "string" || !initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  const authDate = Number(params.get("auth_date"));
  if (!hash || !Number.isFinite(authDate) || Date.now() / 1000 - authDate > 86400 || authDate > Date.now() / 1000 + 60) return null;
  params.delete("hash");
  const checkString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const expected = crypto.createHmac("sha256", secret).update(checkString).digest("hex");
  if (!timingSafeEqualText(expected, hash)) return null;
  try {
    const user = JSON.parse(params.get("user") || "null");
    return user && user.id ? user : null;
  } catch {
    return null;
  }
}

function signToken(payload) {
  const key = BOT_TOKEN;
  if (!key) throw new Error("BOT_TOKEN is not configured");
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", key).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

function hashOneTimeCode(code) {
  if (!BOT_TOKEN) throw new Error("BOT_TOKEN is not configured");
  return crypto.createHmac("sha256", BOT_TOKEN).update(String(code)).digest("hex");
}

async function withLoginTokenLock(operation) {
  let release;
  const turn = new Promise((resolve) => { release = resolve; });
  const previous = loginTokenQueue;
  loginTokenQueue = previous.then(() => turn);
  await previous;
  try {
    return await operation();
  } finally {
    release();
  }
}

async function issueLoginCode(user) {
  const telegramId = Number(user && user.id);
  if (!Number.isSafeInteger(telegramId) || telegramId <= 0) throw new Error("Invalid Telegram user ID");
  return withLoginTokenLock(async () => {
    const database = await readDatabase();
    database.loginTokens = database.loginTokens || {};
    database.users = database.users || {};
    const now = Date.now();
    const retention = 24 * 60 * 60 * 1000;
    for (const [key, record] of Object.entries(database.loginTokens)) {
      if (!record || !record.code_hash || !Number.isFinite(Number(record.expires_at)) ||
          Number(record.expires_at) < now - retention) delete database.loginTokens[key];
    }

    let code = "";
    let codeHash = "";
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      code = String(crypto.randomInt(10000, 100000));
      codeHash = hashOneTimeCode(code);
      if (!database.loginTokens[codeHash]) break;
      code = "";
    }
    if (!code) throw new Error("Could not reserve a unique login code");

    const id = String(telegramId);
    const account = database.users[id] || { profile: {}, stats: { xp: 0 } };
    account.profile = account.profile || {};
    const telegramUser = {
      id: telegramId,
      first_name: String(user.first_name || account.profile.name || "O'quvchi"),
      last_name: String(user.last_name || ""),
      username: String(user.username || account.profile.username || "")
    };
    account.telegramUser = telegramUser;
    database.users[id] = account;
    database.loginTokens[codeHash] = {
      code_hash: codeHash,
      telegram_id: id,
      created_at: new Date(now).toISOString(),
      expires_at: now + 10 * 60 * 1000,
      used: false,
      attempts: 0
    };
    await writeDatabase(database);
    return code;
  });
}

function verifyToken(token) {
  if (!BOT_TOKEN || typeof token !== "string") return null;
  const [encoded, supplied] = token.split(".");
  if (!encoded || !supplied) return null;
  const expected = crypto.createHmac("sha256", BOT_TOKEN).update(encoded).digest("base64url");
  if (!timingSafeEqualText(expected, supplied)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return payload.exp > Date.now() / 1000 ? payload : null;
  } catch {
    return null;
  }
}

function bearerToken(req) {
  const value = req.headers.authorization || "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
}

function isAdminId(id, additionalIds = []) {
  const ids = (process.env.ADMIN_IDS || "").split(",").map((value) => value.trim()).filter(Boolean);
  if (Array.isArray(additionalIds)) ids.push(...additionalIds.map(String));
  return ids.includes(String(id));
}

function authenticateRequest(req) {
  const token = verifyToken(bearerToken(req));
  if (token) return { id: String(token.id), admin: Boolean(token.admin) };
  const user = verifyTelegramInitData(req.headers["x-telegram-init-data"] || "");
  return user ? { id: String(user.id), user, admin: isAdminId(user.id) } : null;
}

async function telegram(method, payload) {
  if (!BOT_TOKEN) throw new Error("BOT_TOKEN is not configured");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TELEGRAM_TIMEOUT_MS);
  try {
    const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, { ...payload, signal: controller.signal });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(`Telegram ${method} failed: ${result.description || response.status}`);
    return result.result;
  } catch (error) {
    if (error.name === "AbortError") throw new Error(`Telegram ${method} timed out`);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function downloadFile(fileId) {
  const file = await telegram("getFile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ file_id: fileId }) });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TELEGRAM_TIMEOUT_MS);
  try {
    const response = await fetch(`https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`, { signal: controller.signal });
    if (!response.ok) throw new Error(`Telegram file download failed: ${response.status}`);
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Telegram file download timed out");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function uploadDocument(document, caption) {
  if (!STORAGE_CHAT_ID) throw new Error("STORAGE_CHAT_ID is not configured");
  const form = new FormData();
  form.append("chat_id", STORAGE_CHAT_ID);
  form.append("caption", caption);
  form.append("document", new Blob([JSON.stringify(document)], { type: "application/json" }), "imtihonpro-data.json");
  return telegram("sendDocument", { method: "POST", body: form });
}

async function getStorageMetadata(force = false) {
  if (!STORAGE_CHAT_ID) throw new Error("STORAGE_CHAT_ID is not configured");
  if (!force && storageMetadata && storageMetadata.expiresAt > Date.now()) return storageMetadata;
  const chat = await telegram("getChat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: STORAGE_CHAT_ID })
  });
  storageMetadata = {
    expiresAt: Date.now() + STORAGE_METADATA_TTL_MS,
    pinnedMessage: chat.pinned_message || null
  };
  return storageMetadata;
}

async function readDatabase() {
  const { pinnedMessage: pinned } = await getStorageMetadata();
  if (!pinned || !pinned.document) return JSON.parse(JSON.stringify(EMPTY_DB));
  const saved = await downloadFile(pinned.document.file_id);
  return {
    ...JSON.parse(JSON.stringify(EMPTY_DB)),
    ...saved,
    users: saved.users || {},
    config: saved.config || {},
    loginTokens: saved.loginTokens || {},
    loginAttempts: saved.loginAttempts || {},
    adminLoginTokens: saved.adminLoginTokens || {},
    aiKeys: saved.aiKeys || {},
    questionOverrides: saved.questionOverrides || {},
    deletedQuestions: saved.deletedQuestions || [],
    backups: saved.backups || [],
    reports: saved.reports || [],
    antiCheatEvents: saved.antiCheatEvents || [],
    duels: saved.duels || {},
    adminIds: saved.adminIds || [],
    xpLogs: saved.xpLogs || [],
    events: saved.events || [],
    adViews: saved.adViews || {},
    broadcasts: saved.broadcasts || [],
    groupGames: saved.groupGames || {},
    dailyChallenges: saved.dailyChallenges || {},
    stories: saved.stories || []
  };
}

async function writeDatabase(database) {
  if (!STORAGE_CHAT_ID) throw new Error("STORAGE_CHAT_ID is not configured");
  const { pinnedMessage: previousMessage } = await getStorageMetadata(true);
  const previous = previousMessage && previousMessage.message_id;
  const message = await uploadDocument(database, "imtihonpro:active-json");
  await telegram("pinChatMessage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: STORAGE_CHAT_ID, message_id: message.message_id, disable_notification: true })
  });
  storageMetadata = { expiresAt: Date.now() + STORAGE_METADATA_TTL_MS, pinnedMessage: message };
  if (previous && previous !== message.message_id) {
    try {
      await telegram("unpinChatMessage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: STORAGE_CHAT_ID, message_id: previous }) });
    } catch (error) {
      console.warn("Could not unpin previous database snapshot:", error.message);
    }
  }
}

async function requireAdmin(req, res) {
  const identity = authenticateRequest(req);
  const token = verifyToken(bearerToken(req));
  const telegramUser = verifyTelegramInitData(req.headers["x-telegram-init-data"] || "");
  if (!identity || !(token && token.admin || telegramUser)) {
    sendJson(res, 403, { ok: false });
    return null;
  }
  try {
    const database = await readDatabase();
    if (!isAdminId(identity.id, database.adminIds)) {
      sendJson(res, 403, { ok: false });
      return null;
    }
    return identity;
  } catch (error) {
    console.error("Could not verify admin membership:", error.message);
    sendJson(res, 503, { ok: false, error: "Admin authorization unavailable" });
    return null;
  }
}

function staticConfig() {
  if (cachedStaticConfig && staticConfigExpiresAt > Date.now()) return cachedStaticConfig;
  try {
    cachedStaticConfig = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "config.json"), "utf8"));
    staticConfigExpiresAt = Date.now() + 30000;
    return cachedStaticConfig;
  } catch (error) {
    console.error("Could not read data/config.json:", error.message);
    cachedStaticConfig = {};
    staticConfigExpiresAt = Date.now() + 30000;
    return cachedStaticConfig;
  }
}

module.exports = {
  EMPTY_DB, sendJson, getBody, verifyTelegramInitData, signToken, verifyToken,
  hashOneTimeCode, withLoginTokenLock, issueLoginCode, bearerToken, isAdminId, authenticateRequest, telegram, readDatabase,
  writeDatabase, uploadDocument, downloadFile, requireAdmin, staticConfig, webAppBaseUrl
};
