const fs = require("fs");
const path = require("path");
const { sendJson } = require("./_lib");

module.exports = function tests(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  try {
    const bank = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "tests.json"), "utf8"));
    res.setHeader("Cache-Control", "public, max-age=60");
    return sendJson(res, 200, bank);
  } catch (error) {
    console.error("Could not read test bank:", error.message);
    return sendJson(res, 503, { error: "Test bank unavailable" });
  }
};
