const { sendJson, getBody, verifyTelegramInitData, isAdminId, signToken, verifyToken, bearerToken, hashOneTimeCode, authenticateRequest, readDatabase, writeDatabase } = require("./_lib");

module.exports = async function adminAuth(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const body = getBody(req);
  const code = String(body.code || "");
  if (code) {
    try {
      const entry = verifyToken(code);
      if (entry && entry.adminEntry === true && entry.admin === true && entry.id) {
        if (isAdminId(entry.id)) {
          return sendJson(res, 200, {
            ok: true,
            token: signToken({ id: String(entry.id), admin: true, exp: Math.floor(Date.now() / 1000) + 300 })
          });
        }
        const database = await readDatabase();
        if (!isAdminId(entry.id, database.adminIds)) return sendJson(res, 403, { ok: false });
        return sendJson(res, 200, {
          ok: true,
          token: signToken({ id: String(entry.id), admin: true, exp: Math.floor(Date.now() / 1000) + 300 })
        });
      }
      const database = await readDatabase(true);
      const login = database.adminLoginTokens && database.adminLoginTokens[hashOneTimeCode(code)];
      if (!login || login.expiresAt < Date.now() || !isAdminId(login.id, database.adminIds)) {
        return sendJson(res, 403, { ok: false, error: "Admin link is invalid or expired" });
      }
      const token = signToken({ id: String(login.id), admin: true, exp: Math.floor(Date.now() / 1000) + 300 });
      delete database.adminLoginTokens[hashOneTimeCode(code)];
      await writeDatabase(database);
      return sendJson(res, 200, { ok: true, token });
    } catch (error) {
      console.error("One-time admin login failed:", error.message);
      return sendJson(res, 503, { ok: false, error: "Admin login service unavailable" });
    }
  }
  const user = verifyTelegramInitData(body.initData);
  const session = authenticateRequest(req);
  const bearer = verifyToken(bearerToken(req));
  const id = user && user.id || (session && session.admin && session.id);
  try {
    const database = await readDatabase();
    if (!id || !isAdminId(id, database.adminIds)) return sendJson(res, 403, { ok: false });
    const token = signToken({
      id: String(id), admin: true, pinVerified: Boolean(bearer && bearer.pinVerified === true),
      exp: Math.floor(Date.now() / 1000) + 15 * 60
    });
    return sendJson(res, 200, { ok: true, token });
  } catch (error) {
    console.error("Admin token creation failed:", error.message);
    return sendJson(res, 503, { ok: false });
  }
};
