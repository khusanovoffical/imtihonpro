const { sendJson, getBody, authenticateRequest, readDatabase, writeDatabase } = require("../_lib");

function mergeRecords(previous, incoming) {
  const seen = new Set();
  return [...(Array.isArray(previous) ? previous : []), ...(Array.isArray(incoming) ? incoming : [])]
    .filter((record) => {
      const key = JSON.stringify(record);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function mergeStats(previous = {}, incoming = {}) {
  const stats = { ...previous, ...incoming };
  for (const key of ["xp", "completedTests", "totalAnswered", "totalCorrect"]) {
    const oldValue = Number(previous[key]);
    const newValue = Number(incoming[key]);
    if (Number.isFinite(oldValue) || Number.isFinite(newValue)) {
      stats[key] = Math.max(Number.isFinite(oldValue) ? oldValue : 0, Number.isFinite(newValue) ? newValue : 0);
    }
  }
  if (Number(previous.streak) > 0 && Number(incoming.streak) === 0) stats.streak = previous.streak;
  return stats;
}

module.exports = async function syncUser(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  const input = getBody(req);
  if (!input.profile || typeof input.profile !== "object" || Array.isArray(input.profile) ||
      !input.stats || typeof input.stats !== "object" || Array.isArray(input.stats) ||
      JSON.stringify(input).length > 1000000) {
    return sendJson(res, 400, { ok: false, error: "Invalid user data" });
  }
  const telegramId = Number(identity.id);
  if (!Number.isSafeInteger(telegramId) || telegramId <= 0) {
    return sendJson(res, 401, { ok: false });
  }
  const databaseKey = String(telegramId);
  try {
    const database = await readDatabase();
    const existing = database.users[databaseKey] || {};
    const profile = { ...(existing.profile || {}), ...input.profile };
    const grade = Number(profile.grade);
    const language = profile.language;
    if (!Number.isInteger(grade) || grade < 5 || grade > 11) {
      return sendJson(res, 400, { ok: false, error: "Grade must be between 5 and 11" });
    }
    if (!["uz", "ru", "en"].includes(language)) {
      return sendJson(res, 400, { ok: false, error: "Invalid profile language" });
    }
    const incomingCompletedTests = Number(input.completedTests);
    const existingCompletedTests = Number(existing.completedTests);
    database.users[databaseKey] = {
      ...existing,
      ...input,
      telegram_id: telegramId,
      onboarded: Boolean(input.onboarded || existing.onboarded),
      profile: { ...profile, id: databaseKey, telegram_id: telegramId, grade, photoDataUrl: "" },
      stats: mergeStats(existing.stats, input.stats),
      completedTests: Number.isFinite(incomingCompletedTests) || Number.isFinite(existingCompletedTests)
        ? Math.max(Number.isFinite(incomingCompletedTests) ? incomingCompletedTests : 0,
          Number.isFinite(existingCompletedTests) ? existingCompletedTests : 0)
        : existing.completedTests,
      settings: { ...(existing.settings || {}), ...(input.settings || {}) },
      badges: mergeRecords(existing.badges, input.badges),
      recentActivity: mergeRecords(existing.recentActivity, input.recentActivity),
      certificates: mergeRecords(existing.certificates, input.certificates),
      invitedFriends: mergeRecords(existing.invitedFriends, input.invitedFriends),
      quizHistory: mergeRecords(existing.quizHistory, input.quizHistory),
      usedPromos: mergeRecords(existing.usedPromos, input.usedPromos),
      subjectProgress: { ...(existing.subjectProgress || {}), ...(input.subjectProgress || {}) },
      schemaVersion: 3,
      updatedAt: new Date().toISOString()
    };
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("User state sync failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "User storage unavailable" });
  }
};
