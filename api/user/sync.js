const { sendJson, getBody, authenticateRequest, readDatabase, writeDatabase } = require("../_lib");

module.exports = async function syncUser(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  const input = getBody(req);
  if (!input.profile || !input.stats || JSON.stringify(input).length > 1000000) {
    return sendJson(res, 400, { ok: false, error: "Invalid user data" });
  }
  const grade = Number(input.profile.grade);
  if (!Number.isInteger(grade) || grade < 5 || grade > 11) {
    return sendJson(res, 400, { ok: false, error: "Grade must be between 5 and 11" });
  }
  if (!["uz", "ru", "en"].includes(input.profile.language)) {
    return sendJson(res, 400, { ok: false, error: "Invalid profile language" });
  }
  try {
    const database = await readDatabase();
    const existing = database.users[identity.id] || {};
    database.users[identity.id] = {
      ...existing,
      onboarded: Boolean(input.onboarded),
      profile: { ...input.profile, id: identity.id, grade, photoDataUrl: "" },
      stats: input.stats,
      subjectProgress: input.subjectProgress || {},
      recentActivity: Array.isArray(input.recentActivity) ? input.recentActivity.slice(0, 20) : [],
      certificates: Array.isArray(input.certificates) ? input.certificates : [],
      invitedFriends: Array.isArray(input.invitedFriends) ? input.invitedFriends : [],
      quizHistory: Array.isArray(input.quizHistory) ? input.quizHistory.slice(0, 30) : [],
      usedPromos: Array.isArray(input.usedPromos) ? input.usedPromos : [],
      schemaVersion: 2,
      updatedAt: new Date().toISOString()
    };
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("User state sync failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "User storage unavailable" });
  }
};
