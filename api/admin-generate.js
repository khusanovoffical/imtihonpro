const { sendJson, getBody, requireAdmin, readDatabase, writeDatabase } = require("./_lib");

const SUBJECTS = new Set([
  "matematika", "ona_tili", "ingliz_tili", "informatika", "biologiya",
  "tarix", "geografiya", "kimyo", "fizika"
]);
const PROVIDERS = {
  gemini: { key: "GEMINI_API_KEY", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent" },
  groq: { key: "GROQ_API_KEY", url: "https://api.groq.com/openai/v1/chat/completions", model: "llama-3.3-70b-versatile" },
  openrouter: { key: "OPENROUTER_API_KEY", url: "https://openrouter.ai/api/v1/chat/completions", model: "openai/gpt-4o-mini" },
  openai: { key: "OPENAI_API_KEY", url: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini" },
  anthropic: { key: "ANTHROPIC_API_KEY", url: "https://api.anthropic.com/v1/messages", model: "claude-3-5-haiku-latest" },
  mistral: { key: "MISTRAL_API_KEY", url: "https://api.mistral.ai/v1/chat/completions", model: "mistral-small-latest" },
  deepseek: { key: "DEEPSEEK_API_KEY", url: "https://api.deepseek.com/chat/completions", model: "deepseek-chat" }
};

function extractText(provider, result) {
  if (provider === "gemini") return result.candidates && result.candidates[0] && result.candidates[0].content.parts.map((part) => part.text || "").join("");
  if (provider === "anthropic") return (result.content || []).map((part) => part.text || "").join("");
  return result.choices && result.choices[0] && result.choices[0].message.content;
}

module.exports = async function adminGenerate(req, res) {
  if (!await requireAdmin(req, res)) return;
  if (req.method === "GET") {
    return sendJson(res, 200, {
      providers: Object.fromEntries(Object.entries(PROVIDERS).map(([name, value]) => [name, Boolean(process.env[value.key])]))
    });
  }
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const body = getBody(req);
  const subjectId = String(body.subjectId || "");
  const grade = Number(body.grade);
  const count = Number(body.count);
  const difficulty = String(body.difficulty || "");
  const provider = String(body.provider || "");
  if (!SUBJECTS.has(subjectId) || !Number.isInteger(grade) || grade < 5 || grade > 11 ||
      !Number.isInteger(count) || count < 1 || count > 50 ||
      !["easy", "medium", "hard"].includes(difficulty) || !PROVIDERS[provider]) {
    return sendJson(res, 400, { ok: false, error: "Invalid generation options" });
  }
  const config = PROVIDERS[provider];
  const apiKey = process.env[config.key];
  if (!apiKey) return sendJson(res, 503, { ok: false, error: `${provider} provider is not configured` });
  const prompt = `O'zbek tilida ${grade}-sinf, ${subjectId} fani, ${difficulty} darajadagi aynan ${count} ta test savoli tuzing. Faqat JSON massiv qaytaring; har elementda question (string), options (4 ta string), answer (0-3 indeks), explanation (string) bo'lsin.`;
  try {
    let response;
    if (provider === "gemini") {
      const endpoint = `${config.url}?key=${encodeURIComponent(apiKey)}`;
      response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json" } })
      });
    } else if (provider === "anthropic") {
      response = await fetch(config.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: config.model, max_tokens: 12000, messages: [{ role: "user", content: prompt }] })
      });
    } else {
      response = await fetch(config.url, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: config.model, response_format: { type: "json_object" }, messages: [{ role: "user", content: `${prompt} Natijani {"questions":[...]} shaklida bering.` }] })
      });
    }
    if (!response.ok) {
      console.error(`${provider} generation failed:`, response.status, await response.text());
      return sendJson(res, 502, { ok: false, error: "AI provider request failed" });
    }
    const result = await response.json();
    const text = extractText(provider, result);
    let parsed;
    try { parsed = JSON.parse(text); } catch { return sendJson(res, 502, { ok: false, error: "AI returned invalid JSON" }); }
    const questions = Array.isArray(parsed) ? parsed : parsed.questions;
    if (!Array.isArray(questions) || questions.length !== count || questions.some((question) =>
      typeof question.question !== "string" || !Array.isArray(question.options) || question.options.length !== 4 ||
      !Number.isInteger(question.answer) || question.answer < 0 || question.answer > 3)) {
      return sendJson(res, 502, { ok: false, error: "AI response did not match the question schema" });
    }
    const database = await readDatabase();
    database.generatedQuestions = Array.isArray(database.generatedQuestions) ? database.generatedQuestions : [];
    const saved = questions.map((question, index) => ({
      ...question, id: `ai-${Date.now()}-${index}`, subjectId, grade: [grade], difficulty
    }));
    database.generatedQuestions.push(...saved);
    database.generatedQuestions = database.generatedQuestions.slice(-5000);
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true, count: saved.length });
  } catch (error) {
    console.error("Admin test generation failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Question generation unavailable" });
  }
};
