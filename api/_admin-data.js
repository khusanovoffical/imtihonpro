const { sendJson, requireAdmin, readDatabase } = require("./_lib");

module.exports = async function adminData(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  if (!await requireAdmin(req, res)) return;
  try {
    const database = await readDatabase();
    const users = Object.entries(database.users || {});
    const recentResults = [];
    const subjectTotals = {};
    let certificates = 0;
    for (const [id, record] of users) {
      certificates += Array.isArray(record.certificates) ? record.certificates.length : 0;
      (record.recentActivity || []).forEach((activity) => {
        const key = String(activity.subjectName || "Other");
        subjectTotals[key] = (subjectTotals[key] || 0) + 1;
      });
      (record.quizHistory || []).forEach((result) => {
        recentResults.push({ ...result, userId: id });
      });
    }
    recentResults.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    return sendJson(res, 200, {
      ok: true,
      users: users.length,
      certificates,
      subjects: subjectTotals,
      recentResults: recentResults.slice(0, 10),
      reports: (database.reports || []).slice(0, 100),
      antiCheatEvents: (database.antiCheatEvents || []).slice(0, 100),
      backups: (database.backups || []).map(({ id, createdAt }) => ({ id, createdAt }))
    });
  } catch (error) {
    console.error("Admin data load failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Admin data unavailable" });
  }
};
