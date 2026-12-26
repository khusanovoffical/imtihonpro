const { telegram } = require("../_lib");

module.exports = async function telegramMedia(req, res) {
  if (req.method !== "GET") {
    res.status(405).end("Not found");
    return;
  }
  const fileId = String(req.query && req.query.fileId || "");
  if (!fileId || fileId.length > 2048) {
    res.status(404).end("Not found");
    return;
  }
  try {
    const file = await telegram("getFile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ file_id: fileId })
    });
    const media = await fetch(`https://api.telegram.org/file/bot${process.env.BOT_TOKEN}/${file.file_path}`);
    if (!media.ok) throw new Error(`Telegram media fetch failed: ${media.status}`);
    const contentType = media.headers.get("content-type") || "application/octet-stream";
    if (!contentType.startsWith("image/")) {
      res.status(415).end("Unsupported media");
      return;
    }
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.status(200).end(Buffer.from(await media.arrayBuffer()));
  } catch (error) {
    console.error("Telegram media fetch failed:", error.message);
    res.status(404).end("Not found");
  }
};
