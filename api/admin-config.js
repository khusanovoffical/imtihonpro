const { sendJson, getBody, requireAdmin, readDatabase, writeDatabase } = require("./_lib");

module.exports = async function adminConfig(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  if (!await requireAdmin(req, res)) return;
  const config = getBody(req);
  if (!config || typeof config !== "object" || JSON.stringify(config).length > 200000) {
    return sendJson(res, 400, { ok: false, error: "Invalid config" });
  }
  try {
    const database = await readDatabase();
    database.config = config;
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("Admin config save failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Configuration storage unavailable" });
  }
};
