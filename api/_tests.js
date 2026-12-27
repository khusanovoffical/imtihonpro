const fs = require("fs");
const path = require("path");
const { sendJson, readDatabase } = require("./_lib");

module.exports = async function tests(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  try {
    const bank = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "tests.json"), "utf8"));
    if (process.env.BOT_TOKEN && process.env.STORAGE_CHAT_ID) {
      const database = await readDatabase();
      const deleted = new Set(database.deletedQuestions || []);
      const disabledSubjects = new Set(database.config && database.config.disabledSubjects || []);
      const base = Object.entries(bank.subjects).flatMap(([subjectId, items]) =>
        items.map((question) => ({ ...question, subjectId })));
      bank.subjects = {};
      base.filter((question) => !deleted.has(question.id))
        .filter((question) => !disabledSubjects.has(question.subjectId))
        .map((question) => database.questionOverrides[question.id] || question)
        .filter((question) => question.status !== "draft")
        .forEach((question) => {
          if (!bank.subjects[question.subjectId]) bank.subjects[question.subjectId] = [];
          bank.subjects[question.subjectId].push(question);
        });
      (Array.isArray(database.generatedQuestions) ? database.generatedQuestions : [])
        .filter((question) => question.status !== "draft" && !deleted.has(question.id) && !disabledSubjects.has(question.subjectId))
        .forEach((question) => {
          if (!bank.subjects[question.subjectId]) bank.subjects[question.subjectId] = [];
          bank.subjects[question.subjectId].push(question);
        });
    }
    res.setHeader("Cache-Control", "no-store");
    return sendJson(res, 200, bank);
  } catch (error) {
    console.error("Could not read test bank:", error.message);
    return sendJson(res, 503, { error: "Test bank unavailable" });
  }
};
