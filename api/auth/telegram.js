const { sendJson, getBody, verifyTelegramInitData, signToken, readDatabase } = require("../_lib");

module.exports = async function authenticateTelegram(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const user = verifyTelegramInitData(getBody(req).initData);
  if (!user) return sendJson(res, 401, { ok: false });
  try {
    const database = await readDatabase();
    const serverState = database.users[String(user.id)] || null;
    return sendJson(res, 200, {
      ok: true,
      user,
      serverState,
      sessionToken: signToken({ id: String(user.id), exp: Math.floor(Date.now() / 1000) + 86400 })
    });
  } catch (error) {
    console.error("Telegram authentication storage error:", error.message);
    return sendJson(res, 503, { ok: false, error: "User storage unavailable" });
  }
};
