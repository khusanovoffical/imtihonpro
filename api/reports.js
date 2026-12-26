const { sendJson, getBody, authenticateRequest, readDatabase, writeDatabase } = require("./_lib");

module.exports = async function reportQuestion(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  const body = getBody(req);
  if (!body.questionId || !body.note || String(body.note).length > 400) {
    return sendJson(res, 400, { ok: false, error: "Invalid report" });
  }
  try {
    const database = await readDatabase();
    database.reports = Array.isArray(database.reports) ? database.reports : [];
    database.reports.unshift({
      id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      userId: identity.id,
      questionId: String(body.questionId).slice(0, 100),
      question: String(body.question || "").slice(0, 2000),
      subject: String(body.subject || "").slice(0, 80),
      note: String(body.note).trim(),
      status: "open",
      createdAt: new Date().toISOString()
    });
    database.reports = database.reports.slice(0, 1000);
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("Question report save failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Report storage unavailable" });
  }
};
