const { sendJson, getBody, authenticateRequest, readDatabase, writeDatabase } = require("../_lib");
const { publicRoom, finishRoom } = require("../_duel");

module.exports = async function joinDuel(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  const body = getBody(req);
  const code = String(body.code || "");
  if (!/^\d{5}$/.test(code)) return sendJson(res, 400, { ok: false, error: "Xona kodi 5 ta raqamdan iborat bo'lishi kerak." });
  try {
    const database = await readDatabase();
    if (database.users[identity.id] && database.users[identity.id].banned) {
      return sendJson(res, 403, { ok: false, error: "Account is restricted" });
    }
    const room = database.duels && database.duels[code];
    if (!room || room.expiresAt < Date.now()) return sendJson(res, 404, { ok: false, error: "Xona topilmadi yoki muddati tugadi." });

    if (room.status === "started" && room.deadline < Date.now()) finishRoom(database, room);
    if (body.action === "join") {
      if (room.hostId === identity.id) return sendJson(res, 409, { ok: false, error: "Siz o'zingiz yaratgan xonaga qo'shila olmaysiz." });
      if (room.status !== "waiting") return sendJson(res, 409, { ok: false, error: "Bu xona qabulni yopgan yoki o'yin boshlangan." });
      if (!room.players[identity.id] && Object.keys(room.players).length >= 10) {
        return sendJson(res, 409, { ok: false, error: "Xona to'la: eng ko'pi bilan 10 nafar o'yinchi qatnashadi." });
      }
      const user = database.users[identity.id] || {};
      room.players[identity.id] = {
        id: identity.id,
        name: user.profile && user.profile.name || "O'quvchi",
        score: 0
      };
      await writeDatabase(database);
      return sendJson(res, 200, { ok: true, room: publicRoom(room) });
    }

    if (body.action === "submit") {
      if (room.status !== "started" || !room.players[identity.id]) {
        return sendJson(res, 409, { ok: false, error: "Siz bu o'yinda qatnashmayapsiz yoki o'yin tugagan." });
      }
      const player = room.players[identity.id];
      if (player.submittedAt) return sendJson(res, 409, { ok: false, error: "Javoblaringiz allaqachon yuborilgan." });
      if (!Array.isArray(body.answers) || body.answers.length !== room.questions.length ||
          body.answers.some((answer) => answer !== null && (!Number.isInteger(answer) || answer < 0 || answer > 3))) {
        return sendJson(res, 400, { ok: false, error: "Javoblar formati noto'g'ri." });
      }
      player.score = body.answers.reduce((score, answer, index) =>
        score + (answer !== null && answer === Number(room.questions[index].answer) ? 1 : 0), 0);
      player.submittedAt = Date.now();
      if (Object.values(room.players).every((entry) => entry.submittedAt)) finishRoom(database, room);
      await writeDatabase(database);
      return sendJson(res, 200, { ok: true, room: publicRoom(room) });
    }

    if (body.action !== "status") return sendJson(res, 400, { ok: false, error: "Noma'lum xona amali." });
    if (!room.players[identity.id]) return sendJson(res, 403, { ok: false, error: "Avval xona kodi bilan qo'shiling." });
    if (room.status === "finished" && !room.results) finishRoom(database, room);
    if (room.status === "finished") await writeDatabase(database);
    return sendJson(res, 200, { ok: true, room: publicRoom(room), submitted: Boolean(room.players[identity.id].submittedAt) });
  } catch (error) {
    console.error("Duel join failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Duel storage unavailable" });
  }
};
