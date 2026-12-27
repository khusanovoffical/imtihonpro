const { sendJson } = require("./_lib");

const routes = {
  "admin-auth": require("./_admin-auth"),
  "admin-config": require("./_admin-config"),
  "admin-data": require("./_admin-data"),
  "admin-generate": require("./_admin-generate"),
  "admin-import": require("./_admin-import"),
  "admin-restore": require("./_admin-restore"),
  "admin-ui": require("./_admin-ui"),
  anticheat: require("./_anticheat"),
  backup: require("./_backup-route"),
  config: require("./_config"),
  leaderboard: require("./_leaderboard"),
  reports: require("./_reports"),
  telegram: require("./_telegram"),
  tests: require("./_tests"),
  verify: require("./_verify"),
  "auth/exchange": require("./auth/_exchange"),
  "auth/telegram": require("./auth/_telegram"),
  "duel/create": require("./duel/_create"),
  "duel/join": require("./duel/_join"),
  "referral/claim": require("./referral/_claim"),
  "user/me": require("./user/_me"),
  "user/sync": require("./user/_sync")
};

module.exports = async function routeApi(req, res) {
  let pathname;
  try {
    pathname = new URL(req.url || "/", "http://localhost").pathname;
  } catch {
    return sendJson(res, 400, { error: "Invalid request path" });
  }

  const match = pathname.match(/^\/api\/(.+)$/);
  if (!match) return sendJson(res, 404, { error: "Not found" });

  let segments;
  try {
    segments = match[1].split("/").map(decodeURIComponent);
  } catch {
    return sendJson(res, 400, { error: "Invalid request path" });
  }

  if (segments[0] === "media" && segments.length === 2) {
    req.query = { ...(req.query || {}), fileId: segments[1] };
    return require("./media/_file")(req, res);
  }

  const handler = routes[segments.join("/")];
  if (!handler) return sendJson(res, 404, { error: "Not found" });
  return handler(req, res);
};
