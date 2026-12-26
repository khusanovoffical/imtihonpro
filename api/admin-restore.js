const { sendJson, getBody, requireAdmin } = require("./_lib");
const { restoreBackup } = require("./_backup");

module.exports = async function adminRestore(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  if (!await requireAdmin(req, res)) return;
  try {
    const body = getBody(req);
    if (!body.backupId) return sendJson(res, 400, { ok: false, error: "Backup ID required" });
    const backup = await restoreBackup(String(body.backupId));
    return sendJson(res, 200, { ok: true, restoredAt: backup.createdAt });
  } catch (error) {
    console.error("Admin restore failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Restore failed" });
  }
};
