const { sendJson, getBody, requireAdmin, readDatabase, writeDatabase } = require("./_lib");

const SUBJECTS = new Set([
  "matematika", "ona_tili", "ingliz_tili", "informatika", "biologiya",
  "tarix", "geografiya", "kimyo", "fizika"
]);

module.exports = async function adminImport(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  if (!await requireAdmin(req, res)) return;
  const body = getBody(req);
  const imported = [];
  const source = Array.isArray(body) ? body : body.questions;
  if (Array.isArray(source)) imported.push(...source);
  else if (body.subjects && typeof body.subjects === "object") {
    Object.entries(body.subjects).forEach(([subjectId, questions]) => {
      if (Array.isArray(questions)) questions.forEach((question) => imported.push({ ...question, subjectId }));
    });
  }
  if (!imported.length || imported.length > 500 || imported.some((question) =>
    !question || !SUBJECTS.has(question.subjectId) || typeof question.question !== "string" ||
    !Array.isArray(question.options) || question.options.length !== 4 ||
    !Number.isInteger(question.answer) || question.answer < 0 || question.answer > 3)) {
    return sendJson(res, 400, { ok: false, error: "JSON must contain 1-500 valid subject-tagged questions" });
  }
  try {
    const database = await readDatabase();
    database.generatedQuestions = Array.isArray(database.generatedQuestions) ? database.generatedQuestions : [];
    database.generatedQuestions.push(...imported.map((question, index) => ({
      ...question, id: `upload-${Date.now()}-${index}`,
      grade: Array.isArray(question.grade) ? question.grade : [Number(question.grade) || 9],
      difficulty: ["easy", "medium", "hard"].includes(question.difficulty) ? question.difficulty : "medium"
    })));
    database.generatedQuestions = database.generatedQuestions.slice(-5000);
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true, count: imported.length });
  } catch (error) {
    console.error("Admin question import failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Question import storage unavailable" });
  }
};
