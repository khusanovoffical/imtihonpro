const fs = require("fs");
const path = require("path");
const { sendJson, getBody, requireAdmin, readDatabase, writeDatabase } = require("./_lib");

const SUBJECTS = new Set([
  "matematika", "ona_tili", "ingliz_tili", "informatika", "biologiya",
  "tarix", "geografiya", "kimyo", "fizika"
]);

function validQuestion(question) {
  return question && SUBJECTS.has(question.subjectId) && typeof question.question === "string" &&
    Array.isArray(question.options) && question.options.length === 4 &&
    question.options.every((option) => typeof option === "string") &&
    Number.isInteger(question.answer) && question.answer >= 0 && question.answer <= 3;
}

function readStaticBank() {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "tests.json"), "utf8"));
}

module.exports = async function adminImport(req, res) {
  if (!await requireAdmin(req, res)) return;
  try {
    if (req.method === "GET") {
      const database = await readDatabase();
      const deleted = new Set(database.deletedQuestions || []);
      const bank = readStaticBank();
      const questions = [];
      Object.entries(bank.subjects || {}).forEach(([subjectId, items]) => {
        items.forEach((question) => {
          if (deleted.has(question.id)) return;
          const current = database.questionOverrides[question.id] || question;
          questions.push({
            ...question,
            ...current,
            subjectId: current.subjectId || subjectId,
            source: "base"
          });
        });
      });
      (database.generatedQuestions || []).forEach((question) => {
        if (!deleted.has(question.id)) questions.push({ ...question, source: "generated" });
      });
      return sendJson(res, 200, { ok: true, questions });
    }
    if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
    const body = getBody(req);
    const database = await readDatabase();
    database.questionOverrides = database.questionOverrides || {};
    database.deletedQuestions = Array.isArray(database.deletedQuestions) ? database.deletedQuestions : [];
    database.generatedQuestions = Array.isArray(database.generatedQuestions) ? database.generatedQuestions : [];

    if (body.action === "update") {
      const question = body.question;
      const id = String(question && question.id || "");
      const source = String(body.source || "");
      const status = String(body.status || "published");
      if (!id || id.length > 200 || !["base", "generated"].includes(source) ||
          !["draft", "published"].includes(status) || !validQuestion(question)) {
        return sendJson(res, 400, { ok: false, error: "Question data is invalid" });
      }
      const questionData = { ...question };
      delete questionData.source;
      const updated = {
        ...questionData,
        id,
        subjectId: String(question.subjectId),
        grade: Array.isArray(question.grade) ? question.grade.map(Number).filter((grade) => Number.isInteger(grade) && grade >= 5 && grade <= 11) : [Number(question.grade) || 9],
        difficulty: ["easy", "medium", "hard"].includes(question.difficulty) ? question.difficulty : "medium",
        status
      };
      if (source === "base") {
        const found = Object.values(readStaticBank().subjects || {}).some((items) => items.some((item) => item.id === id));
        if (!found) return sendJson(res, 404, { ok: false, error: "Published question not found" });
        database.questionOverrides[id] = updated;
      } else {
        const index = database.generatedQuestions.findIndex((item) => item.id === id);
        if (index < 0) return sendJson(res, 404, { ok: false, error: "Draft or published question not found" });
        database.generatedQuestions[index] = updated;
      }
      database.deletedQuestions = database.deletedQuestions.filter((deletedId) => deletedId !== id);
      await writeDatabase(database);
      return sendJson(res, 200, { ok: true });
    }

    if (body.action === "delete") {
      const id = String(body.id || "");
      const source = String(body.source || "");
      if (!id || !["base", "generated"].includes(source)) {
        return sendJson(res, 400, { ok: false, error: "Question reference is invalid" });
      }
      if (source === "base") {
        const found = Object.values(readStaticBank().subjects || {}).some((items) => items.some((item) => item.id === id));
        if (!found) return sendJson(res, 404, { ok: false, error: "Published question not found" });
        if (!database.deletedQuestions.includes(id)) database.deletedQuestions.push(id);
        delete database.questionOverrides[id];
      } else {
        const oldLength = database.generatedQuestions.length;
        database.generatedQuestions = database.generatedQuestions.filter((question) => question.id !== id);
        if (database.generatedQuestions.length === oldLength) {
          return sendJson(res, 404, { ok: false, error: "Question not found" });
        }
      }
      await writeDatabase(database);
      return sendJson(res, 200, { ok: true });
    }

    const imported = [];
    const sourceQuestions = Array.isArray(body) ? body : body.questions;
    if (Array.isArray(sourceQuestions)) imported.push(...sourceQuestions);
    else if (body.subjects && typeof body.subjects === "object") {
      Object.entries(body.subjects).forEach(([subjectId, questions]) => {
        if (Array.isArray(questions)) questions.forEach((question) => imported.push({ ...question, subjectId }));
      });
    }
    if (!imported.length || imported.length > 500 || imported.some((question) => !validQuestion(question))) {
      return sendJson(res, 400, { ok: false, error: "JSON must contain 1-500 valid subject-tagged questions" });
    }
    database.generatedQuestions.push(...imported.map((question, index) => ({
      ...question,
      id: `upload-${Date.now()}-${index}`,
      grade: Array.isArray(question.grade) ? question.grade : [Number(question.grade) || 9],
      difficulty: ["easy", "medium", "hard"].includes(question.difficulty) ? question.difficulty : "medium",
      status: question.status === "draft" ? "draft" : "published"
    })));
    database.generatedQuestions = database.generatedQuestions.slice(-5000);
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true, count: imported.length });
  } catch (error) {
    console.error("Admin question management failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Question management storage unavailable" });
  }
};
