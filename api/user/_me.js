const { sendJson, authenticateRequest, readDatabase } = require("../_lib");

module.exports = async function currentUser(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  try {
    const database = await readDatabase();
    const state = database.users[identity.id] || null;
    if (state && state.banned) return sendJson(res, 403, { ok: false, error: "Account is restricted" });
    return sendJson(res, 200, { ok: true, serverState: state });
  } catch (error) {
    console.error("User state load failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "User storage unavailable" });
  }
};
