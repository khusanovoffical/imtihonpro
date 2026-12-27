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
    const invitee = database.users[identity.id] || {
      profile: { id: identity.id },
      stats: { xp: 0 },
      createdAt: new Date().toISOString()
    };
    const permanentReferrer = invitee.referred_by || invitee.invitedBy;
    if (permanentReferrer) {
      let changed = false;
      const savedReferrerId = String(permanentReferrer);
      if (!invitee.referred_by) {
        invitee.referred_by = savedReferrerId;
        changed = true;
      }
      const originalReferrer = database.users[savedReferrerId];
      if (originalReferrer) {
        originalReferrer.invitedFriends = Array.isArray(originalReferrer.invitedFriends) ? originalReferrer.invitedFriends : [];
        let friend = originalReferrer.invitedFriends.find((entry) => String(entry.id) === identity.id);
        if (!friend) {
          friend = { id: identity.id, name: "", status: "active", xp: 250 };
          originalReferrer.invitedFriends.push(friend);
          changed = true;
        }
        const name = invitee.profile && invitee.profile.name || friend.name || "";
        if (friend.name !== name || friend.status !== "active" || (Number(friend.xp) || 0) < 250) changed = true;
        friend.name = name;
        friend.status = "active";
        friend.xp = Math.max(Number(friend.xp) || 0, 250);
        database.users[savedReferrerId] = originalReferrer;
      }
      if (changed) {
        database.users[identity.id] = invitee;
        await writeDatabase(database);
      }
      return sendJson(res, 200, { ok: true, locked: true, duplicate: true });
    }
    const referrer = database.users[referrerId];
    if (!referrer) return sendJson(res, 404, { ok: false });
    referrer.invitedFriends = Array.isArray(referrer.invitedFriends) ? referrer.invitedFriends : [];
    const existingInvite = referrer.invitedFriends.find((friend) => String(friend.id) === identity.id);
    if (existingInvite) {
      invitee.referred_by = referrerId;
      invitee.invitedBy = referrerId;
      existingInvite.name = invitee.profile && invitee.profile.name || existingInvite.name || "";
      existingInvite.status = "active";
      existingInvite.xp = Math.max(Number(existingInvite.xp) || 0, 250);
      database.users[referrerId] = referrer;
      database.users[identity.id] = invitee;
      await writeDatabase(database);
      return sendJson(res, 200, { ok: true, duplicate: true });
    }
    invitee.referred_by = referrerId;
    invitee.invitedBy = referrerId;
    invitee.updatedAt = new Date().toISOString();
    referrer.invitedFriends.push({
      id: identity.id,
      name: invitee.profile && invitee.profile.name || "",
      status: "active",
      xp: 250
    });
    referrer.stats = referrer.stats || { xp: 0 };
    const referrerXp = Math.max(0, Number(referrer.stats.xp) || 0);
    const adminAdjustment = Number(referrer.stats.adminXpAdjustment) || 0;
    referrer.stats.xpBase = Math.max(0, Number(referrer.stats.xpBase) || referrerXp - adminAdjustment) + 250;
    referrer.stats.xp = Math.max(0, referrer.stats.xpBase + adminAdjustment);
    database.users[identity.id] = invitee;
    await writeDatabase(database);
    return sendJson(res, 200, { ok: true });
  } catch (error) {
    console.error("Referral claim failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Referral storage unavailable" });
  }
};
