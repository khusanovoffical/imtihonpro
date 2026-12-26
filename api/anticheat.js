const { sendJson, getBody, authenticateRequest, readDatabase, writeDatabase } = require("./_lib");

module.exports = async function recordAntiCheat(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  const body = getBody(req);
  if (!body.reason || String(body.reason).length > 200) return sendJson(res, 400, { ok: false });
  try {
    const database = await readDatabase();
    database.antiCheatEvents = Array.isArray(database.antiCheatEvents) ? database.antiCheatEvents : [];
    database.antiCheatEvents.unshift({
      userId: identity.id,
      subject: String(body.subject || "").slice(0, 80),
      reason: String(body.reason).slice(0, 200),
      createdAt: new Date().toISOString()
    });
    database.antiCheatEvents = database.antiCheatEvents.slice(0, 1000);
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("Anti-cheat event save failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Event storage unavailable" });
  }
};
