const { sendJson, getBody, authenticateRequest, readDatabase, writeDatabase } = require("../_lib");

module.exports = async function claimReferral(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  const code = String(getBody(req).refCode || "");
  const referrerId = code.startsWith("IP") ? code.slice(2) : "";
  if (!referrerId || referrerId === identity.id || !/^\d+$/.test(referrerId)) {
    return sendJson(res, 400, { ok: false, error: "Invalid referral code" });
  }
  try {
    const database = await readDatabase();
    const referrer = database.users[referrerId];
    if (!referrer) return sendJson(res, 404, { ok: false });
    referrer.invitedFriends = Array.isArray(referrer.invitedFriends) ? referrer.invitedFriends : [];
    if (referrer.invitedFriends.some((friend) => String(friend.id) === identity.id)) {
      return sendJson(res, 200, { ok: true, duplicate: true });
    }
    referrer.invitedFriends.push({ id: identity.id, name: "", status: "pending", xp: 0 });
    referrer.stats = { ...(referrer.stats || {}), xp: Number(referrer.stats && referrer.stats.xp || 0) + 250 };
    const invitee = database.users[identity.id];
    if (invitee) {
      invitee.invitedBy = referrerId;
      invitee.updatedAt = new Date().toISOString();
    }
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("Referral claim failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Referral storage unavailable" });
  }
};
