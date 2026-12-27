function publicRoom(room) {
  return {
    status: room.status,
    hostId: room.hostId,
    subjectId: room.subjectId,
    count: room.count,
    players: Object.values(room.players || {}),
    questions: (room.questions || []).map(({ id, question, options }) => ({ id, question, options })),
    results: room.results || null,
    deadline: room.deadline || null
  };
}

function finishRoom(database, room) {
  if (room.status !== "started") return;
  room.results = Object.values(room.players)
    .map((player) => ({ ...player, score: Number(player.score) || 0 }))
    .sort((a, b) => b.score - a.score || (a.submittedAt || Infinity) - (b.submittedAt || Infinity))
    .map((player, index) => {
      const place = index + 1;
      const xp = place === 1 ? 300 : place === 2 ? 200 : place === 3 ? 100 : 50;
      const user = database.users[player.id] || { profile: { name: player.name }, stats: { xp: 0 } };
      user.stats = user.stats || { xp: 0 };
      const adjustment = Number(user.stats.adminXpAdjustment) || 0;
      const savedBase = Number(user.stats.xpBase);
      const base = Number.isFinite(savedBase) ? Math.max(0, savedBase) : Math.max(0, (Number(user.stats.xp) || 0) - adjustment);
      user.stats.xpBase = base + xp;
      user.stats.xp = Math.max(0, user.stats.xpBase + adjustment);
      user.duelHistory = Array.isArray(user.duelHistory) ? user.duelHistory : [];
      user.duelHistory.push({ roomCode: room.code, place, score: player.score, xp, completedAt: new Date().toISOString() });
      user.duelHistory = user.duelHistory.slice(-100);
      database.users[player.id] = user;
      return { id: player.id, name: player.name, score: player.score, place, xp };
    });
  room.status = "finished";
  room.finishedAt = new Date().toISOString();
}

module.exports = { publicRoom, finishRoom };
