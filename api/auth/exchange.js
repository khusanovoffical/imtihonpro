const { sendJson, getBody, signToken, readDatabase, writeDatabase } = require("../_lib");

module.exports = async function exchangeLoginToken(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const token = String(getBody(req).token || "");
  if (!token || token.length > 128) return sendJson(res, 401, { ok: false });
  try {
    const database = await readDatabase();
    const login = database.loginTokens[token];
    if (!login || login.expiresAt < Date.now()) return sendJson(res, 401, { ok: false });
    delete database.loginTokens[token];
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
