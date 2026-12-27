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

function mergeInvitedFriends(previous, incoming) {
  const friends = new Map();
  [...(Array.isArray(previous) ? previous : []), ...(Array.isArray(incoming) ? incoming : [])]
    .forEach((friend) => {
      const id = String(friend && friend.id || "");
      if (!id) return;
      const existing = friends.get(id) || {};
      friends.set(id, {
        ...existing,
        ...friend,
        id,
        name: friend.name || existing.name || "",
        status: existing.status === "active" || friend.status === "active" ? "active" : friend.status || existing.status || "pending",
        xp: Math.max(Number(existing.xp) || 0, Number(friend.xp) || 0)
      });
    });
  return Array.from(friends.values());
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
  const previousDate = String(previous.lastActiveDate || "");
  const incomingDate = String(incoming.lastActiveDate || "");
  const latest = previousDate > incomingDate ? previous : incoming;
  stats.lastActiveDate = latest.lastActiveDate || null;
  stats.streak = Number(latest.streak) || 0;
  stats.dailySolved = Number(latest.dailySolved) || 0;
  if (previousDate && previousDate === incomingDate) {
    stats.streak = Math.max(Number(previous.streak) || 0, Number(incoming.streak) || 0);
    stats.dailySolved = Math.max(Number(previous.dailySolved) || 0, Number(incoming.dailySolved) || 0);
  }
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
    if (existing.banned) return sendJson(res, 403, { ok: false, error: "Account is restricted" });
    const permanentReferrer = existing.referred_by || existing.invitedBy || "";
    const profile = { ...(existing.profile || {}), ...input.profile };
    const grade = Number(profile.grade);
    const language = profile.language;
    if (!Number.isInteger(grade) || grade < 5 || grade > 11) {
      return sendJson(res, 400, { ok: false, error: "Grade must be between 5 and 11" });
    }
    if (!["uz", "ru", "en"].includes(language)) {
      return sendJson(res, 400, { ok: false, error: "Invalid profile language" });
    }
    const quizHistory = mergeRecords(existing.quizHistory, input.quizHistory).slice(-1000);
    const historyTotals = quizHistory.reduce((totals, result) => ({
      xp: totals.xp + (Number(result.xpEarned) || 0),
      correct: totals.correct + (Number(result.correct) || 0),
      answered: totals.answered + (Number(result.answered) || 0)
    }), { xp: 0, correct: 0, answered: 0 });
    const stats = mergeStats(existing.stats, input.stats);
    const adminXpAdjustment = Number(existing.stats && existing.stats.adminXpAdjustment) || 0;
    const incomingAdminAdjustment = Number(input.stats.adminXpAdjustment) || 0;
    const hasStaleXp = incomingAdminAdjustment !== adminXpAdjustment;
    const savedXpBase = Number(existing.stats && existing.stats.xpBase);
    const xpBase = Math.max(
      Number.isFinite(savedXpBase) ? savedXpBase : 0,
      hasStaleXp ? 0 : Math.max(0, (Number(input.stats.xp) || 0) - adminXpAdjustment),
      historyTotals.xp
    );
    stats.xpBase = xpBase;
    stats.adminXpAdjustment = adminXpAdjustment;
    stats.xp = Math.max(0, xpBase + adminXpAdjustment);
    stats.totalCorrect = Math.max(stats.totalCorrect || 0, historyTotals.correct);
    stats.totalAnswered = Math.max(stats.totalAnswered || 0, historyTotals.answered);
    stats.completedTests = Math.max(
      stats.completedTests || 0,
      Number(existing.completedTests) || 0,
      Number(input.completedTests) || 0,
      quizHistory.length
    );
    const completedResultIds = mergeRecords(existing.completedResultIds, input.completedResultIds).map(String);
    const completedResultOffset = Math.max(Number(existing.completedResultOffset) || 0, Number(input.completedResultOffset) || 0);
    stats.completedTests = Math.max(stats.completedTests, completedResultOffset + completedResultIds.length);
    stats.testsSolved = stats.completedTests;
    const storedResultIds = completedResultIds.slice(-1000);
    const storedResultOffset = Math.max(completedResultOffset, stats.completedTests - storedResultIds.length);
    const subjectProgress = { ...(existing.subjectProgress || {}) };
    Object.entries(input.subjectProgress || {}).forEach(([subjectId, value]) => {
      subjectProgress[subjectId] = Math.max(Number(subjectProgress[subjectId]) || 0, Number(value) || 0);
    });
    database.users[databaseKey] = {
      ...existing,
      ...input,
      telegram_id: telegramId,
      onboarded: Boolean(input.onboarded || existing.onboarded),
      profile: { ...profile, id: databaseKey, telegram_id: telegramId, grade, photoDataUrl: "" },
      stats,
      completedTests: stats.completedTests,
      settings: { ...(existing.settings || {}), ...(input.settings || {}) },
      badges: mergeRecords(existing.badges, input.badges),
      recentActivity: mergeRecords(existing.recentActivity, input.recentActivity),
      certificates: mergeRecords(existing.certificates, input.certificates),
      invitedFriends: mergeInvitedFriends(existing.invitedFriends, input.invitedFriends),
      referred_by: permanentReferrer,
      invitedBy: permanentReferrer,
      quizHistory,
      completedResultIds: storedResultIds,
      completedResultOffset: storedResultOffset,
      usedPromos: mergeRecords(existing.usedPromos, input.usedPromos),
      subjectProgress,
      schemaVersion: 3,
      updatedAt: new Date().toISOString()
    };
    if (permanentReferrer && database.users[permanentReferrer]) {
      const inviter = database.users[permanentReferrer];
      inviter.invitedFriends = Array.isArray(inviter.invitedFriends) ? inviter.invitedFriends : [];
      const invited = inviter.invitedFriends.find((friend) => String(friend.id) === databaseKey);
      if (invited) invited.name = profile.name || invited.name || "";
    }
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("User state sync failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "User storage unavailable" });
  }
};
