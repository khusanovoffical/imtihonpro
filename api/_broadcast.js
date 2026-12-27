const { sendJson, telegram, readDatabase, writeDatabase } = require("./_lib");

function messageMarkup(campaign) {
  if (!campaign.redirectUrl) return undefined;
  return {
    inline_keyboard: [[{
      text: campaign.buttonText || "Ochish",
      url: campaign.redirectUrl
    }]]
  };
}

async function deliver(campaign, userId) {
  const markup = messageMarkup(campaign);
  const content = [campaign.title, campaign.text, campaign.channelPostUrl && `Kanal posti: ${campaign.channelPostUrl}`]
    .filter(Boolean).join("\n\n").slice(0, 4096);
  if (campaign.mediaFileId) {
    const mediaMethod = campaign.mediaType === "video" ? "sendVideo" : "sendPhoto";
    await telegram(mediaMethod, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: userId,
        [campaign.mediaType === "video" ? "video" : "photo"]: campaign.mediaFileId,
        caption: content.slice(0, 1000),
        reply_markup: markup
      })
    });
    if (content.length > 1000) {
      await telegram("sendMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: userId, text: content.slice(1000), disable_web_page_preview: true })
      });
    }
    return;
  }
  await telegram("sendMessage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: userId,
      text: content,
      disable_web_page_preview: true,
      reply_markup: markup
    })
  });
}

async function processQueue(campaignId, currentDatabase) {
  const database = currentDatabase || await readDatabase();
  const campaign = (database.broadcasts || []).find((entry) =>
    (!campaignId || entry.id === campaignId) && entry.pendingUserIds && entry.pendingUserIds.length
  );
  if (!campaign) return { processed: 0, pending: 0 };
  const batch = campaign.pendingUserIds.splice(0, 10);
  const results = await Promise.allSettled(batch.map((userId) => deliver(campaign, userId)));
  results.forEach((result) => {
    if (result.status === "fulfilled") campaign.sent += 1;
    else campaign.failed += 1;
  });
  campaign.status = campaign.pendingUserIds.length ? "sending" : campaign.failed ? "complete_with_errors" : "complete";
  await writeDatabase(database);
  if (campaign.pendingUserIds.length) await new Promise((resolve) => setTimeout(resolve, 1000));
  return {
    id: campaign.id,
    processed: batch.length,
    sent: campaign.sent,
    failed: campaign.failed,
    pending: campaign.pendingUserIds.length
  };
}

module.exports = async function broadcastWorker(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  const secret = process.env.CRON_SECRET || "";
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return sendJson(res, 403, { ok: false });
  try {
    return sendJson(res, 200, { ok: true, ...(await processQueue()) });
  } catch (error) {
    console.error("Broadcast queue worker failed:", error.message);
    return sendJson(res, 503, { ok: false, error: "Broadcast queue unavailable" });
  }
};

module.exports.processQueue = processQueue;
