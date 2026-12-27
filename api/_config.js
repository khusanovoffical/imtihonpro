const { sendJson, staticConfig, readDatabase } = require("./_lib");

module.exports = async function config(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  const baseConfig = staticConfig();
  let live = {};
  if (process.env.BOT_TOKEN && process.env.STORAGE_CHAT_ID) {
    try { live = (await readDatabase()).config || {}; }
    catch (error) {
      console.error("Could not load live config:", error.message);
      return sendJson(res, 503, { error: "Configuration storage unavailable" });
    }
  }
  return sendJson(res, 200, {
    ...baseConfig,
    ...live,
    apiBaseUrl: process.env.API_BASE_URL || baseConfig.apiBaseUrl || "."
  });
};
