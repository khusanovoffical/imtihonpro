const { sendJson, webAppBaseUrl } = require("./_lib");

const routes = {
  "admin-auth": require("./_admin-auth"),
  "admin-config": require("./_admin-config"),
  "admin-data": require("./_admin-data"),
  "ad/view": require("./_ad-view"),
  "admin-generate": require("./_admin-generate"),
  "admin-import": require("./_admin-import"),
  "admin-pin": require("./_admin-pin"),
  "admin-restore": require("./_admin-restore"),
  "admin-ui": require("./_admin-ui"),
  anticheat: require("./_anticheat"),
  backup: require("./_backup-route"),
  config: require("./_config"),
  leaderboard: require("./_leaderboard"),
  reports: require("./_reports"),
  telegram: require("./_telegram"),
  webhook: require("./_telegram"),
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
  const allowedOrigin = new URL(webAppBaseUrl()).origin;
  const requestOrigin = req.headers.origin;
  res.setHeader("Vary", "Origin");
  if (requestOrigin === allowedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Telegram-Init-Data");
    res.setHeader("Access-Control-Max-Age", "600");
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  let pathname;
  let routeQuery;
  try {
    const requestUrl = new URL(req.url || "/", "http://localhost");
    pathname = requestUrl.pathname;
    routeQuery = requestUrl.searchParams.get("__route");
  } catch {
    return sendJson(res, 400, { error: "Invalid request path" });
  }

  let routePath = pathname.replace(/^\/api(?=\/|$)/, "");
  const rewrittenRoute = req.query && req.query.__route;
  if (typeof rewrittenRoute === "string") routePath = rewrittenRoute;
  else if (routeQuery !== null && routeQuery !== undefined) routePath = routeQuery;
  routePath = routePath.replace(/^\/+|\/+$/g, "");
  if (!routePath) return sendJson(res, 404, { error: "Not found" });

  let segments;
  try {
    segments = routePath.split("/").map(decodeURIComponent);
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
