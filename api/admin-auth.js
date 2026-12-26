const { sendJson, getBody, verifyTelegramInitData, isAdminId, signToken, authenticateRequest } = require("./_lib");

module.exports = async function adminAuth(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const user = verifyTelegramInitData(getBody(req).initData);
  const session = authenticateRequest(req);
  const id = user && user.id || (session && session.admin && session.id);
  if (!id || !isAdminId(id)) return sendJson(res, 403, { ok: false });
  try {
    const token = signToken({ id: String(id), admin: true, exp: Math.floor(Date.now() / 1000) + 3600 });
    return sendJson(res, 200, { ok: true, token });
  } catch (error) {
    console.error("Admin token creation failed:", error.message);
    return sendJson(res, 503, { ok: false });
  }
};
