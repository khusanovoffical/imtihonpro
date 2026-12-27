const { sendJson, getBody, signToken, hashOneTimeCode, readDatabase, writeDatabase } = require("../_lib");

const attemptsByIp = new Map();
const consumedCodes = new Map();
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

function requestIp(req) {
  const forwarded = req.headers["x-real-ip"] || req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"] || "";
  return String(forwarded).split(",")[0].trim() || "unknown";
}

module.exports = async function exchangeLoginToken(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const code = String(getBody(req).code || "");
  const legacyToken = String(getBody(req).token || "");
  if ((!/^\d{5}$/.test(code) && !legacyToken) || legacyToken.length > 128) {
    return sendJson(res, 400, { ok: false, error: "Enter the 5-digit Telegram login code" });
  }
  const ip = requestIp(req);
  const attempt = attemptsByIp.get(ip);
  if (/^\d{5}$/.test(code) && attempt && attempt.expiresAt > Date.now() && attempt.count >= MAX_CODE_ATTEMPTS) {
    return sendJson(res, 429, { ok: false, error: "Too many code attempts. Try again in 10 minutes." });
  }
  try {
    const database = await readDatabase();
    const key = code ? hashOneTimeCode(code) : legacyToken;
    const login = database.loginTokens[key];
    if (code && consumedCodes.has(key)) {
      if (consumedCodes.get(key) > Date.now()) return sendJson(res, 401, { ok: false, error: "Code has already been used" });
      consumedCodes.delete(key);
    }
    if (!login || login.expiresAt < Date.now()) {
      if (login) {
        delete database.loginTokens[key];
        await writeDatabase(database);
      }
      if (/^\d{5}$/.test(code)) {
        const current = attemptsByIp.get(ip);
        const next = current && current.expiresAt > Date.now() ? current : { count: 0, expiresAt: Date.now() + ATTEMPT_WINDOW_MS };
        attemptsByIp.set(ip, { ...next, count: next.count + 1 });
        if (attemptsByIp.size > 5000) {
          for (const [key, value] of attemptsByIp) {
            if (value.expiresAt <= Date.now()) attemptsByIp.delete(key);
          }
        }
      }
      return sendJson(res, 401, { ok: false, error: "Code is invalid or expired. Request a new code from the bot." });
    }
    if (/^\d{5}$/.test(code)) attemptsByIp.delete(ip);
    if (code) {
      consumedCodes.set(key, login.expiresAt);
      if (consumedCodes.size > 5000) {
        for (const [hash, expiresAt] of consumedCodes) {
          if (expiresAt <= Date.now()) consumedCodes.delete(hash);
        }
      }
    }
    delete database.loginTokens[key];
    await writeDatabase(database);
    return sendJson(res, 200, {
      ok: true,
      user: login.user,
      serverState: database.users[String(login.user.id)] || null,
      sessionToken: signToken({ id: String(login.user.id), exp: Math.floor(Date.now() / 1000) + 86400 })
    });
  } catch (error) {
    console.error("Login token exchange failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Login service unavailable" });
  }
};
