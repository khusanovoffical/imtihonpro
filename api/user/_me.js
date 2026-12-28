const { sendJson, authenticateRequest, bearerToken, signToken, readDatabase } = require("../_lib");

module.exports = async function currentUser(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  try {
    const database = await readDatabase();
    const state = database.users[identity.id] || null;
    if (state && state.banned) return sendJson(res, 403, { ok: false, error: "Account is restricted" });
    const savedUser = state && state.telegramUser;
    let user = null;
    if (savedUser && String(savedUser.id) === identity.id) user = savedUser;
    else if (identity.user && String(identity.user.id) === identity.id) user = identity.user;
    if (!user || !state) return sendJson(res, 401, { ok: false });
    const sessionToken = bearerToken(req) ||
      signToken({ id: identity.id, exp: Math.floor(Date.now() / 1000) + 86400 });
    return sendJson(res, 200, { ok: true, user, serverState: state, sessionToken });
  } catch (error) {
    console.error("User state load failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "User storage unavailable" });
  }
};
