const { sendJson, readDatabase } = require("./_lib");

module.exports = async function leaderboard(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" });
  try {
    const database = await readDatabase();
    const items = Object.entries(database.users)
      .map(([id, user]) => ({
        id,
        name: user.profile && user.profile.name || "",
        xp: Number(user.stats && user.stats.xp || 0),
        grade: Number(user.profile && user.profile.grade || 9),
        region: user.profile && user.profile.region || ""
      }))
      .filter((user) => user.xp > 0 && user.name)
      .sort((a, b) => b.xp - a.xp)
      .slice(0, 100);
    return sendJson(res, 200, { items });
  } catch (error) {
    console.error("Leaderboard load failed:", error.message);
    return sendJson(res, 503, { error: "Leaderboard unavailable" });
  }
};
