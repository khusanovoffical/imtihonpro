const { sendJson } = require("./_lib");
const { createBackup } = require("./_backup");

module.exports = async function dailyBackup(req, res) {
  const expected = process.env.CRON_SECRET;
  const supplied = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!expected || supplied !== expected) return sendJson(res, 401, { ok: false });
  try {
    const backup = await createBackup();
    return sendJson(res, 200, { ok: true, id: backup.id, createdAt: backup.createdAt });
  } catch (error) {
    console.error("Daily backup failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Backup failed" });
  }
};
