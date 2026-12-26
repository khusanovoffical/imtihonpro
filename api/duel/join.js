const fs = require("fs");
const path = require("path");
const { sendJson, getBody, authenticateRequest, readDatabase, writeDatabase } = require("../_lib");

module.exports = async function joinDuel(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  const code = String(getBody(req).code || "");
  if (!/^\d{5}$/.test(code)) return sendJson(res, 400, { ok: false, error: "Invalid room code" });
  try {
    const database = await readDatabase();
    const room = database.duels && database.duels[code];
    if (!room || room.expiresAt < Date.now() || room.hostId === identity.id) {
      return sendJson(res, 404, { ok: false });
    }
    const host = database.users[room.hostId];
    delete database.duels[code];
    await writeDatabase(database);
    const bank = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "tests.json"), "utf8"));
    const questions = (bank.subjects && bank.subjects[room.subjectId] || [])
      .slice()
      .sort(() => Math.random() - 0.5)
      .slice(0, room.count);
    return sendJson(res, 200, {
      ok: true,
      hostName: room.hostName || host && host.profile && host.profile.name || "O'quvchi",
      subjectId: room.subjectId,
      questions
    });
  } catch (error) {
    console.error("Duel join failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Duel storage unavailable" });
  }
};
