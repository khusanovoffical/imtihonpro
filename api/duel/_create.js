const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { sendJson, getBody, authenticateRequest, readDatabase, writeDatabase } = require("../_lib");
const { publicRoom, finishRoom } = require("../_duel");
const SUBJECT_IDS = new Set([
  "matematika", "ona_tili", "ingliz_tili", "informatika", "biologiya",
  "tarix", "geografiya", "kimyo", "fizika"
]);

module.exports = async function createDuel(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  const body = getBody(req);
  try {
    const database = await readDatabase();
    if (database.users[identity.id] && database.users[identity.id].banned) {
      return sendJson(res, 403, { ok: false, error: "Account is restricted" });
    }
    database.duels = database.duels || {};
    const now = Date.now();
    let databaseChanged = false;
    for (const [key, room] of Object.entries(database.duels)) {
      if (room.expiresAt < now) {
        delete database.duels[key];
        databaseChanged = true;
      } else if (room.status === "started" && room.deadline < now) {
        finishRoom(database, room);
        databaseChanged = true;
      }
    }

    if (body.action === "status" || body.action === "start") {
      const code = String(body.code || "");
      const room = database.duels[code];
      if (!room || room.expiresAt < now) return sendJson(res, 404, { ok: false, error: "Xona topilmadi yoki muddati tugadi." });
      if (room.hostId !== identity.id) return sendJson(res, 403, { ok: false, error: "Faqat xona egasi bu amalni bajarishi mumkin." });
      if (body.action === "start") {
        if (room.status !== "waiting") return sendJson(res, 409, { ok: false, error: "O'yin allaqachon boshlangan." });
        if (Object.keys(room.players).length < 2) return sendJson(res, 409, { ok: false, error: "Boshlash uchun kamida 2 nafar haqiqiy o'yinchi kerak." });
        room.status = "started";
        room.startedAt = new Date().toISOString();
        room.deadline = now + 10 * 60 * 1000;
      }
      if (body.action === "start" || databaseChanged) await writeDatabase(database);
      return sendJson(res, 200, { ok: true, room: publicRoom(room) });
    }

    if (body.action !== "create") return sendJson(res, 400, { ok: false, error: "Noma'lum xona amali." });
    const code = String(body.code || "");
    const count = Number(body.count);
    if (!/^\d{5}$/.test(code) || !SUBJECT_IDS.has(body.subjectId) || ![5, 10].includes(count)) {
      return sendJson(res, 400, { ok: false, error: "Xona ma'lumotlari noto'g'ri." });
    }
    if (database.duels[code]) return sendJson(res, 409, { ok: false, error: "Bu xona kodi band. Yangi kod yarating." });

    const bank = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "tests.json"), "utf8"));
    const pool = bank.subjects && bank.subjects[body.subjectId] || [];
    const shuffled = pool.slice();
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swap = crypto.randomInt(index + 1);
      [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
    }
    const questions = shuffled.slice(0, count);
    if (questions.length !== count) return sendJson(res, 503, { ok: false, error: "Bu fan uchun yetarli savol topilmadi." });
    const user = database.users[identity.id] || {};
    const name = user.profile && user.profile.name || "O'quvchi";
    database.duels[code] = {
      code,
      hostId: identity.id,
      subjectId: body.subjectId,
      count,
      questions,
      players: { [identity.id]: { id: identity.id, name, score: 0 } },
      status: "waiting",
      createdAt: new Date().toISOString(),
      expiresAt: now + 60 * 60 * 1000
    };
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true, room: publicRoom(database.duels[code]) });
  } catch (error) {
    console.error("Duel creation failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Duel storage unavailable" });
  }
};
