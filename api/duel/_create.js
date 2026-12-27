const { sendJson, getBody, authenticateRequest, readDatabase, writeDatabase } = require("../_lib");
const SUBJECT_IDS = new Set([
  "matematika", "ona_tili", "ingliz_tili", "informatika", "biologiya",
  "tarix", "geografiya", "kimyo", "fizika"
]);

module.exports = async function createDuel(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  const body = getBody(req);
  const code = String(body.code || "");
  const count = Number(body.count);
  if (!/^\d{5}$/.test(code) || !SUBJECT_IDS.has(body.subjectId) || ![5, 10].includes(count)) {
    return sendJson(res, 400, { ok: false, error: "Invalid duel" });
  }
  try {
    const database = await readDatabase();
    database.duels = database.duels || {};
    for (const [key, room] of Object.entries(database.duels)) if (room.expiresAt < Date.now()) delete database.duels[key];
    if (database.duels[code]) return sendJson(res, 409, { ok: false, error: "Room code is already active" });
    const host = database.users[identity.id];
    database.duels[code] = {
      hostId: identity.id,
      hostName: host && host.profile && host.profile.name || "O'quvchi",
      subjectId: body.subjectId,
      count,
      expiresAt: Date.now() + 60 * 60 * 1000
    };
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("Duel creation failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Duel storage unavailable" });
  }
};
