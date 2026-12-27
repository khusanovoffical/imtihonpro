const crypto = require("crypto");
const { sendJson, getBody, authenticateRequest, readDatabase, writeDatabase } = require("./_lib");

module.exports = async function recordAdView(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "Method not allowed" });
  const identity = authenticateRequest(req);
  if (!identity) return sendJson(res, 401, { ok: false });
  try {
    const database = await readDatabase();
    const ad = database.config && database.config.ad;
    if (!ad || !ad.active || !ad.mediaUrl) return sendJson(res, 404, { ok: false });
    const adId = crypto.createHash("sha256")
      .update([ad.type, ad.mediaUrl, ad.url || ""].join("|"))
      .digest("hex")
      .slice(0, 20);
    const viewId = String(getBody(req).viewId || "");
    if (!/^[A-Za-z0-9_-]{20,80}$/.test(viewId)) {
      return sendJson(res, 400, { ok: false, error: "Invalid ad impression ID" });
    }
    database.adViews = database.adViews || {};
    const entry = database.adViews[adId] || { count: 0, impressions: {} };
    entry.impressions = entry.impressions || {};
    const impressionKey = `${identity.id}:${viewId}`;
    let changed = false;
    if (!entry.impressions[impressionKey]) {
      entry.impressions[impressionKey] = Date.now();
      entry.count += 1;
      changed = true;
    }
    const impressionIds = Object.keys(entry.impressions);
    if (impressionIds.length > 20000) {
      impressionIds.sort((a, b) => entry.impressions[a] - entry.impressions[b])
        .slice(0, impressionIds.length - 20000)
        .forEach((id) => delete entry.impressions[id]);
    }
    database.adViews[adId] = entry;
    if (changed) await writeDatabase(database);
    return sendJson(res, 200, { ok: true, views: entry.count });
  } catch (error) {
    console.error("Ad view could not be recorded:", error.message);
    return sendJson(res, 503, { ok: false, error: "Ad analytics unavailable" });
  }
};
