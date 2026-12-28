const crypto = require("crypto");
const {
  sendJson, getBody, signToken, hashOneTimeCode,
  withLoginTokenLock, readDatabase, writeDatabase
} = require("../_lib");

const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

function requestIp(req) {
  const raw = req.headers["x-vercel-forwarded-for"] ||
    req.socket && req.socket.remoteAddress ||
    req.headers["x-real-ip"] ||
    req.headers["x-forwarded-for"] ||
    "unknown";
  const parts = String(raw).split(",").map((part) => part.trim()).filter(Boolean);
  return parts[parts.length - 1] || "unknown";
}

function attemptKey(ip) {
  return crypto.createHash("sha256").update(ip).digest("hex");
}

function failedAttempt(database, key, now) {
  const previous = database.loginAttempts[key];
  const active = previous && Number(previous.expires_at) > now;
  const attempt = {
    count: (active ? Number(previous.count) || 0 : 0) + 1,
    expires_at: active ? Number(previous.expires_at) : now + ATTEMPT_WINDOW_MS
  };
  database.loginAttempts[key] = attempt;
  return attempt;
}

module.exports = async function exchangeLoginToken(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const body = getBody(req);
  if (typeof body.code !== "string" || !/^\d{5}$/.test(body.code)) {
    return sendJson(res, 401, { ok: false, error: "Invalid or expired code" });
  }

  const key = hashOneTimeCode(body.code);
  const clientAttemptKey = attemptKey(requestIp(req));
  try {
    const result = await withLoginTokenLock(async () => {
      const database = await readDatabase(true);
      database.loginTokens = database.loginTokens || {};
      database.loginAttempts = database.loginAttempts || {};
      const now = Date.now();
      for (const [ipKey, attempt] of Object.entries(database.loginAttempts)) {
        if (!attempt || Number(attempt.expires_at) <= now) delete database.loginAttempts[ipKey];
      }

      const currentAttempt = database.loginAttempts[clientAttemptKey];
      if (currentAttempt && Number(currentAttempt.expires_at) > now &&
          Number(currentAttempt.count) >= MAX_CODE_ATTEMPTS) {
        return { status: 429, body: { ok: false, error: "Too many code attempts. Try again in 10 minutes." } };
      }

      const login = database.loginTokens[key];
      const telegramId = login && String(login.telegram_id || "");
      const expiresAt = login && Number(login.expires_at);
      const matchesActiveCode = Boolean(
        login &&
        login.code_hash === key &&
        /^\d{1,20}$/.test(telegramId) &&
        Number.isSafeInteger(Number(telegramId)) &&
        Number(telegramId) > 0 &&
        login.used === false &&
        Number.isFinite(expiresAt) &&
        now <= expiresAt
      );

      if (!matchesActiveCode) {
        if (login && login.code_hash === key) login.attempts = (Number(login.attempts) || 0) + 1;
        failedAttempt(database, clientAttemptKey, now);
        await writeDatabase(database);
        return { status: 401, body: { ok: false, error: "Invalid or expired code" } };
      }

      login.used = true;
      login.attempts = (Number(login.attempts) || 0) + 1;
      await writeDatabase(database);

      const account = database.users[telegramId];
      const user = account && account.telegramUser;
      if (!user || String(user.id) !== telegramId) {
        return { status: 401, body: { ok: false, error: "Invalid or expired code" } };
      }

      return {
        status: 200,
        body: {
          ok: true,
          user,
          serverState: account,
          sessionToken: signToken({ id: telegramId, exp: Math.floor(Date.now() / 1000) + 86400 })
        }
      };
    });
    return sendJson(res, result.status, result.body);
  } catch (error) {
    console.error("Login token exchange failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Login service unavailable" });
  }
};
