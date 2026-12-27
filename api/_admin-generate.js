const { sendJson, getBody, requireAdmin, readDatabase, writeDatabase } = require("./_lib");

const SUBJECTS = new Set([
  "matematika", "ona_tili", "ingliz_tili", "informatika", "biologiya",
  "tarix", "geografiya", "kimyo", "fizika"
]);
const PROVIDERS = {
  gemini: { key: "GEMINI_API_KEY", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent" },
  groq: { key: "GROQ_API_KEY", keys: "GROQ_API_KEYS", url: "https://api.groq.com/openai/v1/chat/completions", model: "llama-3.3-70b-versatile" },
  openrouter: { key: "OPENROUTER_API_KEY", url: "https://openrouter.ai/api/v1/chat/completions", model: "openai/gpt-4o-mini" },
  openai: { key: "OPENAI_API_KEY", url: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini" },
  anthropic: { key: "ANTHROPIC_API_KEY", url: "https://api.anthropic.com/v1/messages", model: "claude-3-5-haiku-latest" },
  mistral: { key: "MISTRAL_API_KEY", url: "https://api.mistral.ai/v1/chat/completions", model: "mistral-small-latest" },
  deepseek: { key: "DEEPSEEK_API_KEY", url: "https://api.deepseek.com/chat/completions", model: "deepseek-chat" }
};
const keyPositions = {};

function extractText(provider, result) {
  if (provider === "gemini") return result.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || "";
  if (provider === "anthropic") return (result.content || []).map((part) => part.text || "").join("");
  return result.choices?.[0]?.message?.content || "";
}

function parseKeys(value) {
  if (Array.isArray(value)) return value.map((key) => String(key).trim()).filter(Boolean).slice(0, 10);
  return String(value || "").split(",").map((key) => key.trim()).filter(Boolean).slice(0, 10);
}

function providerKeys(name, database) {
  const config = PROVIDERS[name];
  const env = [
    ...(config.keys ? parseKeys(process.env[config.keys]) : []),
    ...parseKeys(process.env[config.key])
  ];
  const stored = parseKeys((database.aiKeys || {})[name]);
  return [...new Set([...env, ...stored])];
}

function providerStatus(database) {
  return Object.fromEntries(Object.keys(PROVIDERS).map((name) => {
    const keys = providerKeys(name, database);
    return [name, { enabled: keys.length > 0, keyCount: keys.length }];
  }));
}

function rotateKeys(provider, keys) {
  const start = keyPositions[provider] || 0;
  keyPositions[provider] = (start + 1) % keys.length;
  return [...keys.slice(start), ...keys.slice(0, start)];
}

async function providerRequest(provider, config, apiKey, prompt) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  const endpoint = provider === "gemini" ? `${config.url}?key=${encodeURIComponent(apiKey)}` : config.url;
  const headers = { "Content-Type": "application/json" };
  let payload;
  if (provider === "gemini") {
    payload = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 8192 }
    };
  } else if (provider === "anthropic") {
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
    payload = { model: config.model, max_tokens: 8192, messages: [{ role: "user", content: prompt }] };
  } else {
    headers.Authorization = `Bearer ${apiKey}`;
    payload = {
      model: config.model,
      response_format: { type: "json_object" },
      max_tokens: 8192,
      messages: [{ role: "user", content: `${prompt} Natijani {"questions":[...]} shaklida bering.` }]
    };
  }
  try {
    return await fetch(endpoint, { method: "POST", headers, body: JSON.stringify(payload), signal: controller.signal });
  } catch (error) {
    if (error.name === "AbortError") throw new Error(`${provider} request timed out after 30 seconds`);
    throw new Error(`${provider} request could not connect: ${error.message}`);
  } finally {
    clearTimeout(timeout);
  }
}

async function generateChunk(provider, config, keys, prompt) {
  let lastError = `${provider} request failed`;
  for (const apiKey of keys) {
    const response = await providerRequest(provider, config, apiKey, prompt);
    if (!response.ok) {
      const body = await response.text();
      let detail = body;
      try {
        const parsed = JSON.parse(body);
        detail = parsed.error?.message || parsed.message || body;
      } catch {}
      detail = String(detail).replace(apiKey, "[redacted]").replace(/\s+/g, " ").slice(0, 350);
      lastError = `${provider} returned ${response.status}: ${detail}`;
      if (![401, 403, 429, 500, 502, 503].includes(response.status)) break;
      continue;
    }
    const result = await response.json();
    const text = extractText(provider, result).trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
    let parsed;
    try { parsed = JSON.parse(text); } catch { throw new Error(`${provider} returned invalid JSON: ${text.slice(0, 160)}`); }
    const questions = Array.isArray(parsed) ? parsed : parsed.questions;
    if (!Array.isArray(questions) || questions.some((question) =>
      !question || typeof question.question !== "string" ||
      !Array.isArray(question.options) || question.options.length !== 4 ||
      question.options.some((option) => typeof option !== "string") ||
      !Number.isInteger(question.answer) || question.answer < 0 || question.answer > 3)) {
      throw new Error(`${provider} returned questions that do not match the required schema`);
    }
    return questions;
  }
  throw new Error(lastError);
}

module.exports = async function adminGenerate(req, res) {
  if (!await requireAdmin(req, res)) return;
  try {
    const database = await readDatabase();
    if (req.method === "GET") {
      return sendJson(res, 200, { providers: providerStatus(database) });
    }
    if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
    const body = getBody(req);
    if (body.action === "save-keys") {
      if (!body.keys || typeof body.keys !== "object" || Array.isArray(body.keys)) {
        return sendJson(res, 400, { ok: false, error: "API key list is invalid" });
      }
      database.aiKeys = database.aiKeys || {};
      for (const [name, value] of Object.entries(body.keys)) {
        if (!PROVIDERS[name] || typeof value !== "string" || value.length > 4096) {
          return sendJson(res, 400, { ok: false, error: "API key entry is invalid" });
        }
        const keys = parseKeys(value);
        if (keys.some((key) => key.length > 512)) {
          return sendJson(res, 400, { ok: false, error: "API key is too long" });
        }
        database.aiKeys[name] = keys;
      }
      await writeDatabase(database);
      return sendJson(res, 200, { ok: true, providers: providerStatus(database) });
    }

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
    const keys = providerKeys(provider, database);
    if (!keys.length) return sendJson(res, 503, { ok: false, error: `${provider} provider is not configured` });
    const questions = [];
    for (let offset = 0; offset < count; offset += 10) {
      const chunkCount = Math.min(10, count - offset);
      const prompt = `O'zbek tilida ${grade}-sinf, ${subjectId} fani, ${difficulty} darajadagi aynan ${chunkCount} ta test savoli tuzing. Har birida question (string), options (4 ta string), answer (0-3 indeks), explanation (string) bo'lsin. Takroriy savol bermang. Faqat {"questions":[...]} JSON qaytaring.`;
      const chunk = await generateChunk(provider, config, rotateKeys(provider, keys), prompt);
      if (chunk.length !== chunkCount) {
        throw new Error(`${provider} returned ${chunk.length} questions; expected ${chunkCount}. Retry generation.`);
      }
      questions.push(...chunk);
    }
    if (questions.length !== count) throw new Error(`Generated ${questions.length} of ${count} requested questions`);
    database.generatedQuestions = Array.isArray(database.generatedQuestions) ? database.generatedQuestions : [];
    const saved = questions.map((question, index) => ({
      ...question, id: `ai-${Date.now()}-${index}`, subjectId, grade: [grade], difficulty, status: "draft"
    }));
    database.generatedQuestions.push(...saved);
    database.generatedQuestions = database.generatedQuestions.slice(-5000);
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true, count: saved.length });
  } catch (error) {
    console.error("Admin test generation failed:", error.message);
    return sendJson(res, 502, { ok: false, error: error.message || "AI generation failed" });
  }
};
