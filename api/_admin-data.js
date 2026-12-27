const crypto = require("crypto");
const { sendJson, getBody, requireAdmin, readDatabase, writeDatabase } = require("./_lib");
const { processQueue: processBroadcastQueue } = require("./_broadcast");

const SUBJECT_IDS = new Set([
  "matematika", "ona_tili", "ingliz_tili", "informatika", "biologiya",
  "tarix", "geografiya", "kimyo", "fizika"
]);
const protectedAdminIds = () => (process.env.ADMIN_IDS || "").split(",").map((id) => id.trim()).filter(Boolean);

function isTelegramId(value) {
  const id = String(value || "");
  const numericId = Number(id);
  return /^\d{1,20}$/.test(id) && Number.isSafeInteger(numericId) && numericId > 0;
}

function applyXp(user, amount) {
  user.stats = user.stats || { xp: 0 };
  const oldXp = Math.max(0, Number(user.stats.xp) || 0);
  const adjustment = Number(user.stats.adminXpAdjustment) || 0;
  const savedBase = Number(user.stats.xpBase);
  const base = Number.isFinite(savedBase) ? Math.max(0, savedBase) : Math.max(0, oldXp - adjustment);
  const newXp = Math.max(0, oldXp + amount);
  const applied = newXp - oldXp;
  user.stats.xpBase = base;
  user.stats.adminXpAdjustment = adjustment + applied;
  user.stats.xp = newXp;
  return applied;
}

function safeHttpsUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

module.exports = async function adminData(req, res) {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  try {
    const database = await readDatabase();
    if (req.method === "POST") {
      const body = getBody(req);
      const action = String(body.action || "");
      if (action === "broadcast-next") {
        return sendJson(res, 200, { ok: true, ...(await processBroadcastQueue(String(body.id || ""), database)) });
      } else if (action === "grant-xp") {
        const targetId = String(body.targetId || "");
        const amount = Number(body.amount);
        const note = String(body.note || "").trim().slice(0, 500);
        const target = database.users[targetId];
        if (!isTelegramId(targetId) || !Number.isSafeInteger(amount) || !amount || !note) {
          return sendJson(res, 400, { ok: false, error: "Foydalanuvchi ID, XP miqdori va izohni tekshiring." });
        }
        if (!target) return sendJson(res, 404, { ok: false, error: "Foydalanuvchi topilmadi." });
        if (!Number.isSafeInteger((Number(target.stats && target.stats.xp) || 0) + amount)) {
          return sendJson(res, 400, { ok: false, error: "XP natijasi xavfsiz butun son chegarasidan oshib ketadi." });
        }
        const applied = applyXp(target, amount);
        database.xpLogs.unshift({
          id: crypto.randomUUID(),
          adminId: admin.id,
          userId: targetId,
          amount: applied,
          note,
          createdAt: new Date().toISOString()
        });
        database.xpLogs = database.xpLogs.slice(0, 1000);
      } else if (action === "admin-add" || action === "admin-remove") {
        const targetId = String(body.id || "");
        if (!isTelegramId(targetId)) return sendJson(res, 400, { ok: false, error: "Telegram ID noto'g'ri." });
        database.adminIds = Array.isArray(database.adminIds) ? database.adminIds.map(String) : [];
        if (action === "admin-add") {
          if (!database.adminIds.includes(targetId) && !protectedAdminIds().includes(targetId)) database.adminIds.push(targetId);
        } else {
          if (protectedAdminIds().includes(targetId)) return sendJson(res, 403, { ok: false, error: "ADMIN_IDS muhit sozlamasidagi asosiy adminni o'chirib bo'lmaydi." });
          database.adminIds = database.adminIds.filter((id) => id !== targetId);
        }
      } else if (action === "event-save") {
        const title = String(body.title || "").trim().slice(0, 120);
        const type = body.type === "holiday" ? "holiday" : body.type === "tournament" ? "tournament" : "";
        const startDate = String(body.startDate || "");
        const endDate = String(body.endDate || "");
        const subjectId = body.subjectId || "";
        const bonusXp = Number(body.bonusXp);
        const rewardMode = body.rewardMode === "winners" ? "winners" : "everyone";
        const winnerIds = Array.isArray(body.winnerIds) ? body.winnerIds.map(String).filter(isTelegramId) : [];
        if (!title || !type || !Number.isFinite(Date.parse(startDate)) || !Number.isFinite(Date.parse(endDate)) ||
            Date.parse(endDate) < Date.parse(startDate) || subjectId && !SUBJECT_IDS.has(subjectId) ||
            !Number.isSafeInteger(bonusXp) || bonusXp < 0 || rewardMode === "winners" && !winnerIds.length) {
          return sendJson(res, 400, { ok: false, error: "Tadbir ma'lumotlarini tekshiring." });
        }
        database.events = Array.isArray(database.events) ? database.events : [];
        const eventId = String(body.id || `event-${crypto.randomUUID()}`);
        const existing = database.events.find((event) => event.id === eventId);
        const event = {
          id: eventId, title, type, startDate, endDate, subjectId, bonusXp, rewardMode, winnerIds,
          rewardedUserIds: existing && existing.rewardedUserIds || [],
          updatedAt: new Date().toISOString()
        };
        if (existing) Object.assign(existing, event);
        else database.events.unshift(event);
      } else if (action === "event-delete") {
        database.events = (database.events || []).filter((event) => event.id !== body.id);
      } else if (action === "event-reward") {
        const event = (database.events || []).find((entry) => entry.id === body.id);
        if (!event) return sendJson(res, 404, { ok: false, error: "Tadbir topilmadi." });
        const userIds = event.rewardMode === "winners" ? event.winnerIds : Object.keys(database.users);
        const validUserIds = userIds.filter((userId) => database.users[userId]);
        if (validUserIds.some((userId) =>
          !Number.isSafeInteger((Number(database.users[userId].stats && database.users[userId].stats.xp) || 0) + (Number(event.bonusXp) || 0))
        )) {
          return sendJson(res, 400, { ok: false, error: "XP mukofoti ayrim foydalanuvchining xavfsiz XP chegarasidan oshadi." });
        }
        event.rewardedUserIds = Array.isArray(event.rewardedUserIds) ? event.rewardedUserIds : [];
        let rewarded = 0;
        validUserIds.forEach((userId) => {
          if (event.rewardedUserIds.includes(userId) || !database.users[userId]) return;
          const applied = applyXp(database.users[userId], Number(event.bonusXp) || 0);
          event.rewardedUserIds.push(userId);
          rewarded += 1;
          database.xpLogs.unshift({
            id: crypto.randomUUID(), adminId: admin.id, userId,
            amount: applied, note: `Tadbir mukofoti: ${event.title}`,
            createdAt: new Date().toISOString()
          });
        });
        database.xpLogs = database.xpLogs.slice(0, 1000);
        if (rewarded) event.rewardedAt = new Date().toISOString();
        await writeDatabase(database);
        return sendJson(res, 200, { ok: true, rewarded });
      } else if (action === "broadcast") {
        const title = String(body.title || "").trim().slice(0, 150);
        const text = String(body.text || "").trim().slice(0, 3500);
        const mediaFileId = String(body.mediaFileId || "").trim().slice(0, 512);
        const mediaType = body.mediaType === "video" ? "video" : "photo";
        const channelPostUrl = safeHttpsUrl(body.channelPostUrl);
        const redirectUrl = safeHttpsUrl(body.redirectUrl);
        const buttonText = String(body.buttonText || "").trim().slice(0, 50);
        if (!title && !text && !mediaFileId && !channelPostUrl) {
          return sendJson(res, 400, { ok: false, error: "Xabar matni yoki media kiriting." });
        }
        if (body.channelPostUrl && (!channelPostUrl || channelPostUrl.length > 2048) ||
            body.redirectUrl && (!redirectUrl || redirectUrl.length > 2048)) {
          return sendJson(res, 400, { ok: false, error: "Havolalar HTTPS bo'lishi kerak." });
        }
        const recipients = Object.keys(database.users).filter(isTelegramId);
        const campaign = {
          id: `broadcast-${crypto.randomUUID()}`,
          title, text, mediaFileId, mediaType, channelPostUrl, redirectUrl, buttonText,
          pendingUserIds: recipients,
          sent: 0, failed: 0, createdAt: new Date().toISOString(), status: recipients.length ? "queued" : "complete"
        };
        database.broadcasts = Array.isArray(database.broadcasts) ? database.broadcasts : [];
        database.broadcasts.unshift(campaign);
        database.broadcasts = database.broadcasts.slice(0, 50);
        await writeDatabase(database);
        return sendJson(res, 200, { ok: true, id: campaign.id, queued: recipients.length });
      } else {
        return sendJson(res, 400, { ok: false, error: "Noma'lum boshqaruv amali." });
      }
      await writeDatabase(database);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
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
      backups: (database.backups || []).map(({ id, createdAt }) => ({ id, createdAt })),
      xpLogs: (database.xpLogs || []).slice(0, 100),
      adminIds: [...new Set([...protectedAdminIds(), ...(database.adminIds || []).map(String)])],
      protectedAdminIds: protectedAdminIds(),
      events: database.events || [],
      adViews: Object.values(database.adViews || {}).reduce((total, entry) => total + (Number(entry.count) || 0), 0),
      broadcasts: (database.broadcasts || []).map(({ id, title, status, sent, failed, pendingUserIds, createdAt }) => ({
        id, title, status, sent, failed, pending: (pendingUserIds || []).length, createdAt
      }))
    });
  } catch (error) {
    console.error("Admin data load failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Admin data unavailable" });
  }
};
