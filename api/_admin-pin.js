const crypto = require("crypto");
const {
  sendJson, getBody, bearerToken, verifyToken, isAdminId, signToken,
  withLoginTokenLock, readDatabase, writeDatabase
} = require("./_lib");

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function requestIp(req) {
  const raw = req.headers["x-vercel-forwarded-for"] ||
    req.socket && req.socket.remoteAddress ||
    req.headers["x-real-ip"] ||
    req.headers["x-forwarded-for"] ||
    "unknown";
  return String(raw).split(",").map((part) => part.trim()).filter(Boolean).pop() || "unknown";
}

function samePin(candidate, expected) {
  const supplied = Buffer.from(candidate, "ascii");
  const configured = Buffer.from(expected, "ascii");
  return supplied.length === configured.length && crypto.timingSafeEqual(supplied, configured);
}

module.exports = async function verifyAdminPin(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { ok: false });
  const token = verifyToken(bearerToken(req));
  if (!token || token.admin !== true || !token.id) return sendJson(res, 403, { ok: false });

  const expected = process.env.ADMIN_PIN || "";
  if (!/^\d{4}$/.test(expected)) {
    console.error("ADMIN_PIN must be configured as exactly four ASCII digits");
    return sendJson(res, 503, { ok: false, error: "Admin PIN is unavailable" });
  }

  const body = getBody(req);
  const pin = typeof body.pin === "string" ? body.pin : "";
  const ipKey = crypto.createHash("sha256").update(requestIp(req)).digest("hex");
  try {
    const result = await withLoginTokenLock(async () => {
      const database = await readDatabase(true);
      database.adminPinAttempts = database.adminPinAttempts || {};
      if (!isAdminId(token.id, database.adminIds)) {
        return { status: 403, body: { ok: false } };
      }

      const now = Date.now();
      for (const [key, attempt] of Object.entries(database.adminPinAttempts)) {
        if (!attempt || Number(attempt.expires_at) <= now) delete database.adminPinAttempts[key];
      }
      const current = database.adminPinAttempts[ipKey];
      if (current && Number(current.expires_at) > now && Number(current.count) >= MAX_ATTEMPTS) {
        return { status: 429, body: { ok: false, error: "PIN kod noto'g'ri. 10 daqiqadan so'ng qayta urinib ko'ring." } };
      }

      if (!/^\d{4}$/.test(pin) || !samePin(pin, expected)) {
        const active = current && Number(current.expires_at) > now;
        database.adminPinAttempts[ipKey] = {
          count: (active ? Number(current.count) || 0 : 0) + 1,
          expires_at: active ? Number(current.expires_at) : now + WINDOW_MS
        };
        await writeDatabase(database);
        return { status: 401, body: { ok: false, error: "PIN kod noto'g'ri" } };
      }

      delete database.adminPinAttempts[ipKey];
      await writeDatabase(database);
      return {
        status: 200,
        body: {
          ok: true,
          sessionToken: signToken({
            id: String(token.id),
            admin: true,
            pinVerified: true,
            exp: Math.floor(now / 1000) + 15 * 60
          })
        }
      };
    });
    return sendJson(res, result.status, result.body);
  } catch (error) {
    console.error("Admin PIN verification failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Admin PIN service unavailable" });
  }
};
