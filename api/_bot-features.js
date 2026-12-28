const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const {
  telegram, readDatabase, writeDatabase, isAdminId, webAppBaseUrl, signToken, issueLoginCode
} = require("./_lib");
const { createBackup } = require("./_backup");
const { processQueue: processBroadcastQueue } = require("./_broadcast");

const SUBJECTS = [
  ["matematika", "Matematika"], ["fizika", "Fizika"], ["ona_tili", "Ona tili"],
  ["ingliz_tili", "Ingliz tili"], ["informatika", "Informatika"], ["biologiya", "Biologiya"],
  ["tarix", "Tarix"], ["geografiya", "Geografiya"], ["kimyo", "Kimyo"]
];
const GAMES = [
  ["classic", "Klassik Viktorina"], ["sprint", "Tezkor Sprint"], ["survival", "Survival / 3 Jon"],
  ["team", "Jamoaviy Bellashuv"], ["blitz", "Kunlik Blitz"]
];
const GROUP_DEFAULTS = {
  lobbySeconds: 60, secondsPerQuestion: 20, questionCount: 5,
  allowedGames: GAMES.map(([id]) => id), xpRewards: true
};
const ADMIN_PAGES = {
  users: [
    ["User count", "/admin users"], ["Search user", "/admin search <name|id>"],
    ["View profile", "/admin profile <telegram_id>"], ["Grant XP", "/admin xp <id> <amount> <reason>"],
    ["Deduct XP", "/admin xp <id> -<amount> <reason>"], ["Ban user", "/admin ban <id>"],
    ["Unban user", "/admin unban <id>"], ["Message user", "/admin message <id> | <text>"],
    ["Top active", "/admin top"], ["Recent joins", "/admin recent"]
  ],
  ads: [
    ["Text broadcast", "/broadcast title | text"], ["Photo/media ad", "/admin ad <file_id> | title | text"],
    ["Channel link ad", "/admin adlink <https://t.me/...> | title | text"],
    ["Poll/survey", "/admin poll <question> | <option> | <option>"],
    ["Pinned notice", "/admin notice <text>"], ["Ad view stats", "/admin adstats"],
    ["Copy broadcast command", "Use /broadcast title | text | button | https://url"],
    ["Test-send to self", "/admin test <text>"]
  ],
  tests: [
    ["Subject quick stats", "/admin subject <subject_id>"], ["Draft count", "/admin drafts"],
    ["Trigger AI generation", "/admin generate <gemini|groq> <subject_id> <grade> <count>"],
    ["Toggle subject", "/admin subject-toggle <subject_id>"],
    ["Export backup JSON", "/admin backup"], ["Backup to storage chat", "/admin backup"],
    ["Restore check/instructions", "/admin restore-check"]
  ],
  ops: [
    ["Story approval queue", "/admin stories"], ["Approve story +1000 XP", "/admin story-approve <id>"],
    ["Reject story", "/admin story-reject <id>"], ["Create event", "/admin event <tournament|holiday> | <title>"],
    ["List events", "/admin events"], ["Toggle event", "/admin event-toggle <id>"],
    ["API key status", "/admin keys"], ["Add API key", "/admin key-add <provider> <key>"],
    ["Remove API key", "/admin key-remove <gemini|groq|...>"],
    ["Add Admin ID", "/admin admin-add <telegram_id>"], ["Remove Admin ID", "/admin admin-remove <telegram_id>"],
    ["Groups / active games", "/admin groups"], ["Webhook / health", "/admin health"],
    ["Recent errors/logs", "/admin errors"]
  ]
};

const escapeHtml = (value) => String(value == null ? "" : value).replace(/[&<>"]/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;"
})[char]);
const inline = (rows) => ({ inline_keyboard: rows });
const post = (method, body) => telegram(method, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
});

async function send(chatId, text, replyMarkup) {
  return post("sendMessage", {
    chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: replyMarkup
  });
}

async function edit(chatId, messageId, text, replyMarkup) {
  return post("editMessageText", {
    chat_id: chatId, message_id: messageId, text, parse_mode: "HTML",
    disable_web_page_preview: true, reply_markup: replyMarkup
  });
}

function ensureUser(database, telegramUser) {
  const id = String(telegramUser.id);
  const current = database.users[id] || {};
  const profile = current.profile || {};
  current.profile = {
    ...profile,
    id,
    telegram_id: Number(telegramUser.id),
    name: profile.name || [telegramUser.first_name, telegramUser.last_name].filter(Boolean).join(" ") || "O'quvchi",
    username: telegramUser.username || profile.username || "",
    grade: Number(profile.grade) >= 5 && Number(profile.grade) <= 11 ? Number(profile.grade) : 9,
    language: ["uz", "ru", "en"].includes(profile.language) ? profile.language : "uz"
  };
  current.stats = current.stats || { xp: 0, completedTests: 0, totalAnswered: 0, totalCorrect: 0, streak: 0 };
  current.createdAt = current.createdAt || new Date().toISOString();
  current.lastSeenAt = new Date().toISOString();
  database.users[id] = current;
  return current;
}

function userStats(state) {
  const stats = state.stats || {};
  const answered = Number(stats.totalAnswered) || 0;
  return {
    xp: Number(stats.xp) || 0,
    tests: Number(stats.completedTests || stats.testsSolved) || 0,
    accuracy: answered ? Math.round((Number(stats.totalCorrect) || 0) * 100 / answered) : 0,
    streak: Number(stats.streak) || 0
  };
}

function addXp(user, amount) {
  user.stats = user.stats || { xp: 0 };
  const oldXp = Math.max(0, Number(user.stats.xp) || 0);
  const adjustment = Number(user.stats.adminXpAdjustment) || 0;
  const base = Number.isFinite(Number(user.stats.xpBase))
    ? Math.max(0, Number(user.stats.xpBase))
    : Math.max(0, oldXp - adjustment);
  user.stats.xpBase = base + amount;
  user.stats.xp = Math.max(0, user.stats.xpBase + adjustment);
}

function userDisplay(id, state) {
  const name = state.profile && state.profile.name || "Ismsiz";
  return `<a href="tg://user?id=${encodeURIComponent(id)}">${escapeHtml(name)}</a> · <code>${escapeHtml(id)}</code>`;
}

async function isGroupAdmin(chatId, userId) {
  const member = await post("getChatMember", { chat_id: chatId, user_id: userId });
  return member.status === "creator" || member.status === "administrator";
}

function getGroup(database, chatId) {
  database.groupGames = database.groupGames || {};
  const group = database.groupGames[String(chatId)] || { settings: { ...GROUP_DEFAULTS }, game: null };
  group.settings = { ...GROUP_DEFAULTS, ...(group.settings || {}) };
  group.settings.allowedGames = Array.isArray(group.settings.allowedGames)
    ? group.settings.allowedGames.filter((id) => GAMES.some(([gameId]) => gameId === id))
    : GROUP_DEFAULTS.allowedGames.slice();
  database.groupGames[String(chatId)] = group;
  return group;
}

function bankQuestions(database, subjectId) {
  const bank = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "tests.json"), "utf8"));
  const deleted = new Set(database.deletedQuestions || []);
  const disabled = new Set(database.config && database.config.disabledSubjects || []);
  if (disabled.has(subjectId)) return [];
  const items = (bank.subjects && bank.subjects[subjectId] || [])
    .filter((question) => !deleted.has(question.id))
    .map((question) => database.questionOverrides && database.questionOverrides[question.id] || question)
    .concat((database.generatedQuestions || []).filter((question) =>
      question.subjectId === subjectId && question.status !== "draft" && !deleted.has(question.id)));
  return items.filter((question) => question && question.status !== "draft" && typeof question.question === "string" &&
    Array.isArray(question.options) && question.options.length === 4 &&
    Number.isInteger(Number(question.answer)) && Number(question.answer) >= 0 && Number(question.answer) <= 3);
}

function shuffled(items) {
  const result = items.slice();
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = crypto.randomInt(index + 1);
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

async function adminPanel(chatId, page = "root") {
  const pages = [["users", "👥 Foydalanuvchilar"], ["ads", "📣 Reklama"], ["tests", "🧠 Testlar va AI"], ["ops", "🛠 Kontent va Ops"]];
  if (page === "root") {
    return send(chatId, "🛡️ <b>Admin boshqaruv paneli</b>\nHar bir bo'limdan tezkor amallarni tanlang.", inline([
      ...pages.map(([id, title]) => [{ text: title, callback_data: `adm:page:${id}` }])
    ]));
  }
  const items = ADMIN_PAGES[page];
  if (!items) return send(chatId, "Bo'lim topilmadi.");
  return send(chatId, `🛡️ <b>${escapeHtml(pages.find(([id]) => id === page)[1])}</b>\n` +
    "Buyruqni nusxalab yuboring yoki kerakli admin paneldan davom eting.",
    inline([...items.map(([label], index) => [{ text: label, callback_data: `adm:cmd:${page}:${index}` }]),
      [{ text: "⬅️ Bosh sahifa", callback_data: "adm:home" }]]));
}

async function privateCommand(message, command, args, user) {
  const chatId = message.chat.id;
  if (command === "/start") {
    const startArg = args[0] || "";
    if (startArg === "login" || startArg.startsWith("auth_")) {
      await loginOptions(chatId, { id: user.id, first_name: user.first_name, last_name: user.last_name, username: user.username });
      return true;
    }
    if (startArg.startsWith("duel_")) {
      await send(chatId, `⚔️ Duel xona <code>${escapeHtml(startArg.slice(5))}</code>\nBrauzerda xonaga kirish uchun bosing.`,
        inline([[{ text: "🎮 Duelni ochish", web_app: { url: `${webAppBaseUrl()}?duel=${encodeURIComponent(startArg.slice(5))}` } }]]));
      return true;
    }
    const target = new URL(webAppBaseUrl());
    if (startArg.startsWith("ref_")) target.searchParams.set("ref", startArg.slice(4));
    else if (startArg.startsWith("verify_")) target.searchParams.set("verify", startArg.slice(7));
    const name = escapeHtml([user.first_name, user.last_name].filter(Boolean).join(" "));
    return send(chatId,
      `👋 <b>${name ? `${name}, ` : ""}ImtihonProX'ga xush kelibsiz!</b>\n\n` +
      "📚 9 fan · 🎓 QR sertifikat · ⚔️ 10 kishilik duel · 📈 reyting\n\n" +
      "<i>Buyruqlar: /login /profile /stats /top /certs /ref /duel /daily /settings /help /feedback</i>",
      inline([[{ text: "🚀 Mini App'ni ochish", web_app: { url: target.toString() } },
        { text: "📊 Mening holatim", callback_data: "my_status" }]]));
  }
  if (command === "/help") {
    return send(chatId,
      "ℹ️ <b>ImtihonPro bot buyruqlari</b>\n" +
      "<code>/start</code> — Mini App\n<code>/login</code> — bir martalik kod\n" +
      "<code>/profile</code> — profil\n<code>/stats</code> — natijalar\n<code>/top</code> — reyting\n" +
      "<code>/certs</code> — sertifikatlar\n<code>/ref</code> — taklif havolasi\n<code>/duel</code> — 10 kishilik duel\n" +
      "<code>/daily</code> — kunlik savol\n<code>/settings</code> — sinf, til, eslatma\n<code>/feedback</code> — fikr yuborish");
  }
  if (command === "/admin") {
    let allowed = isAdminId(user.id);
    if (!allowed) {
      const database = await readDatabase(true);
      allowed = isAdminId(user.id, database.adminIds);
    }
    if (!allowed) return send(chatId, "⛔ Admin paneli faqat tasdiqlangan administratorlar uchun.");
    const entryCode = signToken({
      id: String(user.id), admin: true, adminEntry: true,
      exp: Math.floor(Date.now() / 1000) + 5 * 60
    });
    const adminUrl = new URL(`${webAppBaseUrl()}/admin.html`);
    adminUrl.searchParams.set("admin_token", entryCode);
    return send(chatId, "🛡️ <b>ImtihonPro Admin</b>\nDavom etish uchun admin PIN kodingizni kiriting.",
      inline([[{ text: "🔐 Admin panelini ochish", url: adminUrl.toString() }]]));
  }

  const database = await readDatabase();
  const state = ensureUser(database, user);
  const userId = String(user.id);
  await writeDatabase(database);

  if (state.banned && command !== "/help") {
    return send(chatId, "⛔ Hisobingiz vaqtincha cheklangan. Administratorlarga murojaat qiling.");
  }
  if (command === "/profile") {
    const lang = { uz: "O'zbek", ru: "Русский", en: "English" }[state.profile.language] || "O'zbek";
    return send(chatId, `👤 <b>Profil</b>\nIsm: ${escapeHtml(state.profile.name)}\nSinf: ${state.profile.grade}\nTil: ${lang}\nXP: <b>${userStats(state).xp}</b>`);
  }
  if (command === "/stats") {
    const stats = userStats(state);
    return send(chatId, `📊 <b>Natijalar</b>\nTestlar: ${stats.tests}\nAniqlik: ${stats.accuracy}%\nStreak: ${stats.streak} kun\nXP: ${stats.xp}`);
  }
  if (command === "/top") {
    const rows = Object.entries(database.users || {}).map(([id, entry]) => ({
      id, name: entry.profile && entry.profile.name || "O'quvchi", xp: Number(entry.stats && entry.stats.xp) || 0
    })).sort((a, b) => b.xp - a.xp).slice(0, 10);
    return send(chatId, `🏆 <b>ImtihonPro reytingi</b>\n${rows.map((entry, index) =>
      `${index + 1}. ${escapeHtml(entry.name)} — <b>${entry.xp} XP</b>`).join("\n") || "Hozircha natija yo'q."}`);
  }
  if (command === "/certs") {
    const certs = Array.isArray(state.certificates) ? state.certificates.slice(-15).reverse() : [];
    return send(chatId, `🎓 <b>Sertifikatlaringiz</b>\n${certs.map((cert) =>
      `• ${escapeHtml(cert.subject || cert.title || "Sertifikat")} · <code>${escapeHtml(cert.id)}</code>\n  <a href="${escapeHtml(webAppBaseUrl())}?verify=${encodeURIComponent(cert.id)}">Tekshirish</a>`
    ).join("\n") || "Hozircha sertifikat yo'q."}`);
  }
  if (command === "/ref") {
    const count = Array.isArray(state.invitedFriends) ? state.invitedFriends.length : 0;
    const botUsername = process.env.BOT_USERNAME || database.config.botUsername || "imtihonproXbot";
    const link = `https://t.me/${encodeURIComponent(botUsername)}?start=ref_${userId}`;
    return send(chatId, `🔗 <b>Taklif havolangiz</b>\n<code>${escapeHtml(link)}</code>\nTaklif qilinganlar: <b>${count}</b>`,
      inline([[{ text: "📋 Havolani nusxalash", copy_text: { text: link } }]]));
  }
  if (command === "/settings") return sendSettings(chatId, state);
  if (command === "/daily") return dailyChallenge(chatId, userId);
  if (command === "/duel") return duelCommand(chatId, userId, args);
  if (command === "/feedback") {
    const feedback = args.join(" ").trim();
    if (!feedback) return send(chatId, "Fikr yuborish: <code>/feedback matningiz</code>");
    database.reports = Array.isArray(database.reports) ? database.reports : [];
    const report = { id: crypto.randomUUID(), userId, text: feedback.slice(0, 2000), createdAt: new Date().toISOString(), status: "new" };
    database.reports.unshift(report);
    database.reports = database.reports.slice(0, 500);
    await writeDatabase(database);
    const admins = [...new Set([...(process.env.ADMIN_IDS || "").split(",").map((id) => id.trim()),
      ...(database.adminIds || []).map(String)].filter(Boolean))];
    await Promise.allSettled(admins.map((id) => send(id,
      `📩 <b>Yangi fikr</b> · #<code>${escapeHtml(report.id.slice(0, 8))}</code>\n` +
      `${userDisplay(userId, state)}\n${escapeHtml(report.text)}`)));
    return send(chatId, "✅ Fikringiz administratorlarga yuborildi. Rahmat!");
  }
  if (command === "/story") {
    const text = args.join(" ").trim();
    if (!text || text.length > 2000) return send(chatId, "Hikoyangizni yuboring: <code>/story matningiz</code> (2000 belgigacha)");
    database.stories = Array.isArray(database.stories) ? database.stories : [];
    const story = { id: crypto.randomUUID(), userId, text, status: "pending", createdAt: new Date().toISOString() };
    database.stories.unshift(story);
    database.stories = database.stories.slice(0, 1000);
    await writeDatabase(database);
    return send(chatId, "✅ Hikoyangiz moderatorlar ko'rib chiqishi uchun yuborildi.");
  }
  if (command === "/login") return loginOptions(chatId, user);
  return false;
}

async function loginOptions(chatId, user) {
  const code = await issueLoginCode(user);
  const text = `🔐 <b>Kirish kodingiz</b>: <code>${code}</code>\n10 daqiqa amal qiladi.`;
  try {
    await send(chatId, text, inline([
      [{ text: "📋 Kodni nusxalash", copy_text: { text: code } }],
      [{ text: "🌐 Brauzerda kirish", url: `${webAppBaseUrl()}?auth_code=${code}` }]
    ]));
  } catch (error) {
    if (!/copy[_ ]text|BUTTON_TYPE_INVALID|button type/i.test(error.message)) throw error;
    await send(chatId, text, inline([[{ text: "🌐 Brauzerda kirish", url: `${webAppBaseUrl()}?auth_code=${code}` }]]));
  }
}

async function sendSettings(chatId, state) {
  const p = state.profile || {};
  const s = state.settings || {};
  return send(chatId, `⚙️ <b>Sozlamalar</b>\nSinf: ${Number(p.grade) || 9} · Til: ${(p.language || "uz").toUpperCase()}\nEslatmalar: ${s.reminders === false ? "o'chiq" : "yoqilgan"}`,
    inline([
      [{ text: "Sinf −", callback_data: "stu:grade:-1" }, { text: "Sinf +", callback_data: "stu:grade:+1" }],
      [{ text: "🇺🇿 UZ", callback_data: "stu:lang:uz" }, { text: "🇷🇺 RU", callback_data: "stu:lang:ru" }, { text: "🇬🇧 EN", callback_data: "stu:lang:en" }],
      [{ text: "🔔 Eslatmalarni almashtirish", callback_data: "stu:reminders" }]
    ]));
}

async function dailyChallenge(chatId, userId) {
  const database = await readDatabase();
  const day = new Date().toISOString().slice(0, 10);
  database.dailyChallenges = database.dailyChallenges || {};
  let challenge = database.dailyChallenges[userId];
  if (!challenge || challenge.day !== day) {
    const subjects = SUBJECTS.map(([id]) => id);
    const subject = subjects[crypto.randomInt(subjects.length)];
    const questions = bankQuestions(database, subject);
    if (!questions.length) return send(chatId, "⚠️ Bugungi savol hozir mavjud emas.");
    challenge = { day, subject, question: shuffled(questions)[0], answered: false };
    database.dailyChallenges[userId] = challenge;
    await writeDatabase(database);
  }
  if (challenge.answered) return send(chatId, "✅ Bugungi kunlik savolni allaqachon bajardingiz. Ertaga qayta urinib ko'ring!");
  const q = challenge.question;
  return send(chatId, `☀️ <b>Kunlik viktorina · ${escapeHtml(SUBJECTS.find(([id]) => id === challenge.subject)[1])}</b>\n${escapeHtml(q.question)}`,
    inline(q.options.map((option, index) => [{ text: `${index + 1}. ${option.slice(0, 55)}`, callback_data: `daily:${index}` }])));
}

async function duelCommand(chatId, userId, args) {
  const database = await readDatabase();
  database.duels = database.duels || {};
  const code = String(args[0] || "").replace(/^#/, "");
  if (/^\d{5}$/.test(code)) {
    const room = database.duels[code];
    if (!room || room.expiresAt < Date.now()) return send(chatId, "Xona topilmadi yoki muddati tugadi.");
    if (room.status !== "waiting") return send(chatId, "Bu xona qabulni yopgan.");
    if (!room.players[userId] && Object.keys(room.players).length >= 10) return send(chatId, "Xona to'la: 10 o'yinchi.");
    const user = database.users[userId] || {};
    room.players[userId] = { id: userId, name: user.profile && user.profile.name || "O'quvchi", score: 0 };
    await writeDatabase(database);
    return send(chatId, `✅ <b>${escapeHtml(code)}</b> xonasiga qo'shildingiz (${Object.keys(room.players).length}/10).`,
      inline([[{ text: "⚔️ Duelni ochish", web_app: { url: `${webAppBaseUrl()}?duel=${code}` } }]]));
  }
  if (args[0] && args[0].toLowerCase() !== "create") {
    return send(chatId, "Duelga qo'shilish: <code>/duel 12345</code>\nYangi xona: <code>/duel create</code>");
  }
  const count = Number(args[1]) || 10;
  const subjectId = SUBJECTS.find(([id]) => id === String(args[2] || "matematika"))?.[0] || "matematika";
  const questions = shuffled(bankQuestions(database, subjectId)).slice(0, Math.min(10, Math.max(5, count)));
  if (questions.length < 5) return send(chatId, "Duel uchun savollar yetarli emas.");
  let roomCode;
  do { roomCode = String(crypto.randomInt(10000, 100000)); } while (database.duels[roomCode]);
  const state = database.users[userId] || {};
  database.duels[roomCode] = {
    code: roomCode, hostId: userId, subjectId, count: questions.length, questions,
    players: { [userId]: { id: userId, name: state.profile && state.profile.name || "O'quvchi", score: 0 } },
    status: "waiting", createdAt: new Date().toISOString(), expiresAt: Date.now() + 3600000
  };
  await writeDatabase(database);
  const link = `https://t.me/${process.env.BOT_USERNAME || "imtihonproXbot"}?start=duel_${roomCode}`;
  return send(chatId, `⚔️ <b>Duel xonasi yaratildi!</b>\nKod: <code>${roomCode}</code>\n1/10 o'yinchi`,
    inline([[{ text: "🎮 O'yinni ochish", web_app: { url: `${webAppBaseUrl()}?duel=${roomCode}` } }],
      [{ text: "📋 Taklif havolasini nusxalash", copy_text: { text: link } }]]));
}

async function groupCommand(message, command, args, user) {
  const chatId = String(message.chat.id);
  const database = await readDatabase();
  const group = getGroup(database, chatId);
  if (message.new_chat_members) {
    await writeDatabase(database);
    await send(message.chat.id, "👋 Guruh Quiz Games tayyor!\nO'yin: <code>/startgame</code> · Sozlamalar: <code>/groupsettings</code>");
    return true;
  }
  if (command === "/groupsettings") {
    if (!await isGroupAdmin(message.chat.id, user.id)) {
      await send(message.chat.id, "⛔ Bu guruh sozlamalarini faqat guruh adminlari boshqara oladi.");
      return true;
    }
    await writeDatabase(database);
    return send(message.chat.id,
      `⚙️ <b>Guruh o'yin sozlamalari</b>\nLobby: ${group.settings.lobbySeconds}s · Savol: ${group.settings.secondsPerQuestion}s · Savollar: ${group.settings.questionCount}\nXP: ${group.settings.xpRewards ? "yoqilgan" : "o'chiq"}`,
      inline([
        [{ text: "Lobby −10s", callback_data: "gs:lobby:-10" }, { text: "Lobby +10s", callback_data: "gs:lobby:+10" }],
        [{ text: "Savol −5s", callback_data: "gs:time:-5" }, { text: "Savol +5s", callback_data: "gs:time:+5" }],
        [{ text: "Savollar −1", callback_data: "gs:count:-1" }, { text: "Savollar +1", callback_data: "gs:count:+1" }],
        [{ text: "XP ni almashtirish", callback_data: "gs:xp" }, { text: "O'yinlarni tanlash", callback_data: "gs:games" }]
      ]));
  }
  if (command === "/startgame") {
    if (message.chat.type === "private") return false;
    if (!group.settings.allowedGames.length) return send(message.chat.id, "Bu guruhda o'yinlar o'chirilgan.");
    group.game = { stage: "game", hostId: String(user.id), createdAt: Date.now(), chatId };
    await writeDatabase(database);
    return send(message.chat.id, "🎮 <b>Top 5 Group Quiz Games</b>\nO'yin turini tanlang:",
      inline(GAMES.filter(([id]) => group.settings.allowedGames.includes(id))
        .map(([id, label]) => [{ text: label, callback_data: `gm:game:${id}` }])));
  }
  if (command === "/start") return send(message.chat.id, "👋 Guruh Quiz Games botiga xush kelibsiz!\nYangi o'yin: <code>/startgame</code>\nSozlamalar: <code>/groupsettings</code>");
  return false;
}

async function adminCommand(message, args, user) {
  const chatId = message.chat.id;
  const database = await readDatabase();
  if (!isAdminId(user.id, database.adminIds)) {
    await send(chatId, "⛔ Buyruq faqat tasdiqlangan administratorlar uchun.");
    return true;
  }
  const action = String(args.shift() || "").toLowerCase();
  const argLine = args.join(" ");
  const users = database.users || {};
  if (!action) return adminPanel(chatId);
  if (action === "menu") return adminPanel(chatId);
  if (action === "users") return send(chatId, `👥 Foydalanuvchilar: <b>${Object.keys(users).length}</b>`);
  if (action === "search") {
    const query = argLine.toLowerCase();
    const found = Object.entries(users).filter(([id, state]) =>
      id.includes(query) || String(state.profile && (state.profile.name || state.profile.username) || "").toLowerCase().includes(query)
    ).slice(0, 15);
    return send(chatId, `🔎 <b>Qidiruv natijalari (${found.length})</b>\n${found.map(([id, state]) => userDisplay(id, state)).join("\n") || "Topilmadi."}`);
  }
  if (action === "profile") {
    const target = users[String(args[0])];
    if (!target) return send(chatId, "Foydalanuvchi topilmadi.");
    const stats = userStats(target);
    return send(chatId, `👤 ${userDisplay(args[0], target)}\nSinf: ${target.profile && target.profile.grade || "—"}\nXP: ${stats.xp} · Test: ${stats.tests} · Aniqlik: ${stats.accuracy}%\nBan: ${target.banned ? "ha" : "yo'q"}`);
  }
  if (action === "xp") {
    const [targetId, amountRaw, ...noteParts] = args;
    const amount = Number(amountRaw);
    const target = users[String(targetId)];
    if (!target || !Number.isSafeInteger(amount) || !amount) return send(chatId, "Format: <code>/admin xp &lt;id&gt; &lt;+/-miqdor&gt; &lt;sabab&gt;</code>");
    addXp(target, amount);
    database.xpLogs = Array.isArray(database.xpLogs) ? database.xpLogs : [];
    database.xpLogs.unshift({ id: crypto.randomUUID(), adminId: String(user.id), userId: String(targetId), amount, note: noteParts.join(" ").slice(0, 500), createdAt: new Date().toISOString() });
    await writeDatabase(database);
    return send(chatId, `✅ ${escapeHtml(amount > 0 ? "+" : "")}${amount} XP · ${userDisplay(targetId, target)}`);
  }
  if (action === "ban" || action === "unban") {
    const target = users[String(args[0])];
    if (!target) return send(chatId, "Foydalanuvchi topilmadi.");
    target.banned = action === "ban";
    await writeDatabase(database);
    return send(chatId, `✅ ${action === "ban" ? "Bloklandi" : "Blokdan chiqarildi"}: ${userDisplay(args[0], target)}`);
  }
  if (action === "message") {
    const [targetId, ...body] = argLine.split("|").map((part) => part.trim());
    const text = body.join(" ");
    if (!users[String(targetId)] || !text) return send(chatId, "Format: <code>/admin message &lt;id&gt; | &lt;matn&gt;</code>");
    await send(targetId, `📩 <b>ImtihonPro admin xabari</b>\n${escapeHtml(text)}`);
    return send(chatId, "✅ Xabar yuborildi.");
  }
  if (action === "top") {
    const top = Object.entries(users).sort((a, b) => (Number(b[1].stats && b[1].stats.xp) || 0) - (Number(a[1].stats && a[1].stats.xp) || 0)).slice(0, 15);
    return send(chatId, `🏆 <b>Top faol (XP bo'yicha)</b>\n${top.map(([id, state], index) => `${index + 1}. ${userDisplay(id, state)} — ${Number(state.stats && state.stats.xp) || 0} XP`).join("\n")}`);
  }
  if (action === "recent") {
    const recent = Object.entries(users).sort((a, b) => String(b[1].createdAt || "").localeCompare(String(a[1].createdAt || ""))).slice(0, 15);
    return send(chatId, `🆕 <b>Yaqinda qo'shilganlar</b>\n${recent.map(([id, state]) => `${userDisplay(id, state)} · ${escapeHtml(state.createdAt || "—")}`).join("\n")}`);
  }
  if (action === "test") {
    await send(user.id, `✅ Admin test xabari · ${new Date().toISOString()}`);
    return send(chatId, "✅ Test xabar o'zingizga yuborildi.");
  }
  if (action === "notice") {
    const [target, ...textParts] = argLine.split("|").map((part) => part.trim());
    const destination = target.startsWith("@") ? target : chatId;
    const text = (target.startsWith("@") ? textParts.join(" ") : argLine).slice(0, 3500);
    if (!text) return send(chatId, "Format: <code>/admin notice &lt;matn&gt;</code> yoki <code>/admin notice @kanal | matn</code>");
    const msg = await send(destination, `📌 <b>E'lon</b>\n${escapeHtml(text)}`);
    try { await post("pinChatMessage", { chat_id: destination, message_id: msg.message_id, disable_notification: true }); }
    catch (error) { return send(chatId, `Xabar yuborildi, lekin pin qilib bo'lmadi: ${escapeHtml(error.message)}`); }
    return true;
  }
  if (action === "poll") {
    const [question, ...options] = argLine.split("|").map((part) => part.trim());
    if (!question || options.length < 2 || options.length > 10) return send(chatId, "Format: <code>/admin poll savol | javob 1 | javob 2</code>");
    return post("sendPoll", { chat_id: chatId, question: question.slice(0, 300), options: options.map((v) => v.slice(0, 100)), is_anonymous: false });
  }
  if (action === "adstats") {
    const views = Object.values(database.adViews || {}).reduce((sum, item) => sum + (Number(item.count) || 0), 0);
    return send(chatId, `📊 Ad ko'rishlar jami: <b>${views}</b>`);
  }
  if (action === "ad" || action === "adlink") {
    const [first = "", title = "", text = "", requestedMediaType = "photo"] = argLine.split("|").map((part) => part.trim());
    let mediaFileId = "", channelPostUrl = "";
    if (action === "ad") mediaFileId = first;
    else {
      try {
        const url = new URL(first);
        if (url.protocol !== "https:" || !/^(?:www\.)?t\.me$/i.test(url.hostname)) throw new Error();
        channelPostUrl = url.toString();
      } catch {
        return send(chatId, "Kanal havolasi HTTPS Telegram URL bo'lishi kerak.");
      }
    }
    if (action === "ad" && (!mediaFileId || mediaFileId.length > 512)) return send(chatId, "Format: <code>/admin ad &lt;file_id&gt; | sarlavha | matn</code>");
    if (action === "ad" && !["photo", "video"].includes(requestedMediaType)) return send(chatId, "Media turi photo yoki video bo'lishi kerak.");
    const campaign = {
      id: `broadcast-${crypto.randomUUID()}`, title: title.slice(0, 150), text: text.slice(0, 3500),
      mediaFileId, mediaType: requestedMediaType, channelPostUrl, pendingUserIds: Object.keys(users),
      sent: 0, failed: 0, createdAt: new Date().toISOString(), status: Object.keys(users).length ? "queued" : "complete"
    };
    database.broadcasts = Array.isArray(database.broadcasts) ? database.broadcasts : [];
    database.broadcasts.unshift(campaign);
    database.broadcasts = database.broadcasts.slice(0, 50);
    await writeDatabase(database);
    const result = await processBroadcastQueue(campaign.id);
    return send(chatId, `✅ Reklama navbatga qo'yildi.\nYuborildi: ${result.sent || 0} · Navbatda: ${result.pending || 0} · Xato: ${result.failed || 0}`);
  }
  if (action === "subject") {
    const subject = SUBJECTS.find(([id]) => id === args[0]);
    if (!subject) return send(chatId, `Subject ID: ${SUBJECTS.map(([id]) => id).join(", ")}`);
    const count = bankQuestions(database, subject[0]).length;
    const history = Object.values(users).flatMap((entry) => entry.quizHistory || []).filter((result) => result.subjectId === subject[0]).length;
    return send(chatId, `📚 <b>${subject[1]}</b>\nSavollar: ${count} · Yechilgan testlar: ${history}\nHolat: ${(database.config.disabledSubjects || []).includes(subject[0]) ? "o'chiq" : "faol"}`);
  }
  if (action === "subject-toggle") {
    const subjectId = String(args[0] || "");
    if (!SUBJECTS.some(([id]) => id === subjectId)) return send(chatId, `Subject ID: ${SUBJECTS.map(([id]) => id).join(", ")}`);
    database.config = database.config || {};
    database.config.disabledSubjects = Array.isArray(database.config.disabledSubjects) ? database.config.disabledSubjects : [];
    const off = database.config.disabledSubjects.includes(subjectId);
    database.config.disabledSubjects = off
      ? database.config.disabledSubjects.filter((id) => id !== subjectId)
      : [...database.config.disabledSubjects, subjectId];
    await writeDatabase(database);
    return send(chatId, `✅ ${subjectId}: ${off ? "faol" : "o'chiq"}`);
  }
  if (action === "drafts") return send(chatId, `📝 AI qoralamalar: <b>${(database.generatedQuestions || []).filter((q) => q.status === "draft").length}</b>\nAI yaratish: Admin Dashboard > AI generation.`);
  if (action === "generate") {
    const [provider, subjectId, gradeRaw, countRaw] = args;
    const grade = Number(gradeRaw);
    const count = Number(countRaw);
    if (!["gemini", "groq"].includes(provider) || !SUBJECTS.some(([id]) => id === subjectId) ||
        !Number.isInteger(grade) || grade < 5 || grade > 11 || !Number.isInteger(count) || count < 1 || count > 50) {
      return send(chatId, "Format: <code>/admin generate gemini matematika 9 10</code>");
    }
    const generate = require("./_admin-generate");
    const token = signToken({ id: String(user.id), admin: true, exp: Math.floor(Date.now() / 1000) + 60 });
    const response = {
      statusCode: 200, body: null,
      status(code) { this.statusCode = code; return this; },
      setHeader() {},
      end(value) { try { this.body = JSON.parse(value); } catch { this.body = value; } }
    };
    await generate({
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: { provider, subjectId, grade, count, difficulty: "medium" }
    }, response);
    const result = response.body || {};
    return send(chatId, response.statusCode >= 200 && response.statusCode < 300
      ? `✅ AI qoralama yaratildi: <b>${Number(result.count) || 0}</b> ta savol. Moderator tasdig'ini kutmoqda.`
      : `⚠️ AI yaratish muvaffaqiyatsiz: ${escapeHtml(result.error || "noma'lum xato")}`);
  }
  if (action === "backup") {
    const backup = await createBackup();
    return send(chatId, `💾 Storage kanalga backup saqlandi.\nID: <code>${escapeHtml(backup.id)}</code>\nVaqt: ${escapeHtml(backup.createdAt)}`);
  }
  if (action === "restore-check") return send(chatId, `♻️ Backup yozuvlari: ${(database.backups || []).length}\nRestore: Admin Dashboard > Backup > Restore; tanlangan nusxa qaytarilganda joriy ma'lumotlar almashtiriladi.`);
  if (action === "stories") {
    const queue = (database.stories || []).filter((story) => story.status === "pending").slice(0, 6);
    return send(chatId, `📖 <b>Kutilayotgan hikoyalar</b>\n${queue.map((story) =>
      `#<code>${escapeHtml(story.id)}</code> · ${userDisplay(story.userId, users[story.userId] || {})}\n${escapeHtml(String(story.text || story.title || "").slice(0, 350))}\n/admin story-approve ${escapeHtml(story.id)} · /admin story-reject ${escapeHtml(story.id)}`
    ).join("\n\n") || "Navbat bo'sh."}`);
  }
  if (action === "story-approve" || action === "story-reject") {
    const story = (database.stories || []).find((item) => String(item.id) === String(args[0]));
    if (!story || story.status !== "pending") return send(chatId, "Kutilayotgan hikoya topilmadi.");
    story.status = action === "story-approve" ? "approved" : "rejected";
    story.reviewedAt = new Date().toISOString();
    story.reviewedBy = String(user.id);
    const owner = users[String(story.userId)];
    if (owner && action === "story-approve") {
      addXp(owner, 1000);
      database.xpLogs = Array.isArray(database.xpLogs) ? database.xpLogs : [];
      database.xpLogs.unshift({
        id: crypto.randomUUID(), adminId: String(user.id), userId: String(story.userId),
        amount: 1000, note: "Hikoya tasdig'i", createdAt: new Date().toISOString()
      });
      database.xpLogs = database.xpLogs.slice(0, 1000);
    }
    await writeDatabase(database);
    return send(chatId, `✅ Hikoya ${story.status}${action === "story-approve" ? " (+1000 XP)" : ""}.`);
  }
  if (action === "event" || action === "events" || action === "event-toggle") {
    database.events = Array.isArray(database.events) ? database.events : [];
    if (action === "events") return send(chatId, `📅 <b>Tadbirlar</b>\n${database.events.map((event) => `#${escapeHtml(event.id)} · ${escapeHtml(event.type)} · ${escapeHtml(event.title)} · ${event.enabled === false ? "o'chiq" : "faol"}`).join("\n") || "Tadbir yo'q."}`);
    if (action === "event-toggle") {
      const event = database.events.find((item) => String(item.id) === String(args[0]));
      if (!event) return send(chatId, "Tadbir topilmadi.");
      event.enabled = event.enabled === false;
      await writeDatabase(database);
      return send(chatId, `✅ Tadbir ${event.enabled ? "faol" : "o'chiq"}.`);
    }
    const [type, title, startRaw, endRaw, bonusRaw] = argLine.split("|").map((part) => part.trim());
    if (!["tournament", "holiday"].includes(type) || !title) return send(chatId, "Format: <code>/admin event tournament | Nomi</code>");
    const now = new Date();
    const startDate = Number.isFinite(Date.parse(startRaw)) ? new Date(startRaw).toISOString() : now.toISOString();
    const endDate = Number.isFinite(Date.parse(endRaw)) ? new Date(endRaw).toISOString() : new Date(now.getTime() + 86400000).toISOString();
    const bonusXp = bonusRaw ? Number(bonusRaw) : 0;
    if (Date.parse(endDate) < Date.parse(startDate) || !Number.isSafeInteger(bonusXp) || bonusXp < 0) {
      return send(chatId, "Sana yoki bonus XP noto'g'ri.");
    }
    const event = {
      id: `event-${crypto.randomUUID()}`, type, title: title.slice(0, 120),
      startDate, endDate, subjectId: "", bonusXp, rewardMode: "everyone", winnerIds: [],
      rewardedUserIds: [], enabled: true, createdAt: now.toISOString()
    };
    database.events.unshift(event);
    await writeDatabase(database);
    return send(chatId, `✅ Tadbir yaratildi: #<code>${event.id}</code> · ${escapeHtml(title)}`);
  }
  if (action === "keys") {
    const providers = ["gemini", "groq", "openai", "openrouter", "anthropic", "mistral", "deepseek"];
    return send(chatId, `🔑 <b>API key holati</b>\n${providers.map((provider) =>
      `${provider}: ${database.aiKeys && database.aiKeys[provider] && database.aiKeys[provider].length ? "saqlangan" : process.env[`${provider.toUpperCase()}_API_KEY`] ? "env" : "yo'q"}`
    ).join("\n")}\nKalitlar chatda ko'rsatilmaydi; boshqarish uchun Admin Dashboard > AI.`);
  }
  if (action === "key-remove") {
    const provider = String(args[0] || "");
    if (!/^(gemini|groq|openai|openrouter|anthropic|mistral|deepseek)$/.test(provider)) return send(chatId, "Provider noto'g'ri.");
    database.aiKeys = database.aiKeys || {};
    delete database.aiKeys[provider];
    await writeDatabase(database);
    return send(chatId, `✅ ${provider} uchun saqlangan kalit o'chirildi. Environment kalitlari o'zgarmadi.`);
  }
  if (action === "key-add") {
    const [provider, ...keyParts] = args;
    const key = keyParts.join(" ").trim();
    if (!/^(gemini|groq|openai|openrouter|anthropic|mistral|deepseek)$/.test(provider) || !key || key.length > 512) {
      return send(chatId, "Format: <code>/admin key-add &lt;provider&gt; &lt;key&gt;</code>\nKalit javoblarda yoki loglarda qaytarilmaydi.");
    }
    database.aiKeys = database.aiKeys || {};
    const existing = Array.isArray(database.aiKeys[provider])
      ? database.aiKeys[provider]
      : String(database.aiKeys[provider] || "").split(",").map((entry) => entry.trim()).filter(Boolean);
    database.aiKeys[provider] = [...new Set([...existing, key])].slice(0, 10);
    await writeDatabase(database);
    return send(chatId, `✅ ${provider} kaliti saqlandi. Qiymat maxfiy qoladi; holat: ${(database.aiKeys[provider] || []).length} ta kalit.`);
  }
  if (action === "admin-add" || action === "admin-remove") {
    const id = String(args[0] || "");
    if (!/^\d{1,20}$/.test(id)) return send(chatId, "Telegram ID noto'g'ri.");
    database.adminIds = Array.isArray(database.adminIds) ? database.adminIds.map(String) : [];
    const protectedIds = (process.env.ADMIN_IDS || "").split(",").map((value) => value.trim());
    if (action === "admin-add") {
      if (!database.adminIds.includes(id)) database.adminIds.push(id);
    } else {
      if (protectedIds.includes(id)) return send(chatId, "ADMIN_IDS muhit sozlamasidagi adminni olib tashlab bo'lmaydi.");
      database.adminIds = database.adminIds.filter((entry) => entry !== id);
    }
    await writeDatabase(database);
    return send(chatId, `✅ Admin ID ${action === "admin-add" ? "qo'shildi" : "olib tashlandi"}: <code>${escapeHtml(id)}</code>`);
  }
  if (action === "groups") {
    const groups = Object.entries(database.groupGames || {});
    return send(chatId, `👥 <b>Guruhlar (${groups.length})</b>\n${groups.slice(0, 30).map(([id, group]) =>
      `<code>${escapeHtml(id)}</code> · ${group.game && group.game.stage === "lobby" ? "lobby" : group.game && group.game.stage === "playing" ? "o'yin" : "tinch"}`
    ).join("\n") || "Hali guruh sozlamalari yozilmagan."}`);
  }
  if (action === "health") return send(chatId, `✅ Webhook handler faol\nStorage: ${process.env.STORAGE_CHAT_ID ? "sozlangan" : "sozlanmagan"}\nBot token: ${process.env.BOT_TOKEN ? "sozlangan" : "sozlanmagan"}\nUptime: ${Math.floor(process.uptime())}s`);
  if (action === "errors") return send(chatId, `So'nggi xatolar webhook runtime loglarida mavjud. Vercel → Deployments → Functions → api/[...route] → Logs orqali ko'ring.`);
  return adminPanel(chatId);
}

async function handleCallback(callback) {
  const queryId = callback.id;
  const msg = callback.message || {};
  const chatId = msg.chat && msg.chat.id;
  const user = callback.from;
  const data = String(callback.data || "");
  if (!chatId || !user) return;
  const answer = (text) => post("answerCallbackQuery", { callback_query_id: queryId, text: text || "", show_alert: Boolean(text) });

  if (data.startsWith("adm:")) {
    if (msg.chat.type !== "private") {
      await answer("Admin amallari faqat shaxsiy chatda ishlaydi");
      return true;
    }
    const database = await readDatabase();
    if (!isAdminId(user.id, database.adminIds)) {
      await answer("Kirish mumkin emas");
      await send(chatId, "⛔ Admin paneli faqat tasdiqlangan administratorlar uchun.");
      return;
    }
    await answer();
    if (data === "adm:home") return adminPanel(chatId);
    const page = data.split(":")[2];
    if (data.startsWith("adm:page:")) return adminPanel(chatId, page);
    const index = Number(data.split(":")[3]);
    const item = ADMIN_PAGES[page] && ADMIN_PAGES[page][index];
    if (!item) return send(chatId, "Admin amali topilmadi.");
    const help = item[1];
    return send(chatId, `${escapeHtml(help)}\n\nNamuna: <code>${escapeHtml(help.replace(/^Use /, ""))}</code>`);
  }

  if (data.startsWith("stu:")) {
    await answer();
    const database = await readDatabase();
    const state = ensureUser(database, user);
    const [, action, value] = data.split(":");
    if (action === "profile") {
      await writeDatabase(database);
      const stats = userStats(state);
      return send(chatId, `👤 <b>${escapeHtml(state.profile.name)}</b>\nSinf: ${state.profile.grade} · Til: ${state.profile.language.toUpperCase()}\nXP: ${stats.xp} · Testlar: ${stats.tests}`);
    }
    if (action === "grade") state.profile.grade = Math.max(5, Math.min(11, Number(state.profile.grade) + (value === "+1" ? 1 : -1)));
    if (action === "lang" && ["uz", "ru", "en"].includes(value)) state.profile.language = value;
    if (action === "reminders") {
      state.settings = state.settings || {};
      state.settings.reminders = state.settings.reminders === false;
    }
    await writeDatabase(database);
    return sendSettings(chatId, state);
  }

  if (data.startsWith("daily:")) {
    const database = await readDatabase();
    const id = String(user.id);
    const challenge = database.dailyChallenges && database.dailyChallenges[id];
    const index = Number(data.split(":")[1]);
    if (!challenge || challenge.day !== new Date().toISOString().slice(0, 10) || challenge.answered ||
        !Number.isInteger(index) || index < 0 || index > 3) {
      await answer("Kunlik savol eskirgan yoki bajarilgan");
      return;
    }
    challenge.answered = true;
    const correct = index === Number(challenge.question.answer);
    if (correct) addXp(ensureUser(database, user), 15);
    await writeDatabase(database);
    await answer(correct ? "To'g'ri! +15 XP" : "Buguncha shu. Ertaga yana urinib ko'ring.");
    return send(chatId, `${correct ? "✅ To'g'ri javob!" : "❌ Noto'g'ri javob."}\n${escapeHtml(challenge.question.explanation || "")}`);
  }

  if (data.startsWith("gs:")) return groupSettingsCallback(callback, data, answer);
  if (data.startsWith("gm:")) return groupGameCallback(callback, data, answer);
}

async function groupSettingsCallback(callback, data, answer) {
  const chatId = callback.message.chat.id;
  if (!["group", "supergroup"].includes(callback.message.chat.type)) {
    await answer("Guruh sozlamalari faqat guruh ichida ishlaydi");
    return;
  }
  try {
    if (!await isGroupAdmin(chatId, callback.from.id)) {
      await answer("Faqat shu guruh admini sozlashi mumkin");
      return;
    }
  } catch (error) {
    await answer("Guruh adminini tekshirib bo'lmadi");
    throw error;
  }
  const database = await readDatabase();
  const group = getGroup(database, chatId);
  const [, action, raw] = data.split(":");
  if (action === "lobby") group.settings.lobbySeconds = Math.max(10, Math.min(300, group.settings.lobbySeconds + Number(raw)));
  if (action === "time") group.settings.secondsPerQuestion = Math.max(5, Math.min(120, group.settings.secondsPerQuestion + Number(raw)));
  if (action === "count") group.settings.questionCount = Math.max(1, Math.min(30, group.settings.questionCount + Number(raw)));
  if (action === "xp") group.settings.xpRewards = !group.settings.xpRewards;
  if (action === "games" && raw) {
    const index = group.settings.allowedGames.indexOf(raw);
    if (index >= 0) group.settings.allowedGames.splice(index, 1);
    else group.settings.allowedGames.push(raw);
  }
  await writeDatabase(database);
  await answer();
  const markup = inline([
    [{ text: "Lobby −10s", callback_data: "gs:lobby:-10" }, { text: "Lobby +10s", callback_data: "gs:lobby:+10" }],
    [{ text: "Savol −5s", callback_data: "gs:time:-5" }, { text: "Savol +5s", callback_data: "gs:time:+5" }],
    [{ text: "Savollar −1", callback_data: "gs:count:-1" }, { text: "Savollar +1", callback_data: "gs:count:+1" }],
    [{ text: `XP: ${group.settings.xpRewards ? "ON" : "OFF"}`, callback_data: "gs:xp" }],
    ...GAMES.map(([id, label]) => [{ text: `${group.settings.allowedGames.includes(id) ? "✅" : "❌"} ${label}`, callback_data: `gs:games:${id}` }])
  ]);
  return edit(chatId, callback.message.message_id,
    `⚙️ <b>Guruh o'yin sozlamalari</b>\nLobby: ${group.settings.lobbySeconds}s · Savol: ${group.settings.secondsPerQuestion}s · Savollar: ${group.settings.questionCount}\nXP: ${group.settings.xpRewards ? "yoqilgan" : "o'chiq"}`, markup);
}

async function groupGameCallback(callback, data, answer) {
  if (!["group", "supergroup"].includes(callback.message.chat.type)) {
    await answer("Guruh o'yini faqat guruh ichida ishlaydi");
    return;
  }
  const chatId = String(callback.message.chat.id);
  const database = await readDatabase();
  const group = getGroup(database, chatId);
  const [, action, value] = data.split(":");
  const game = group.game;
  if (!game) { await answer("O'yin topilmadi"); return; }
  if (action === "game" && game.stage === "game") {
    if (!group.settings.allowedGames.includes(value)) { await answer("Bu o'yin guruhda o'chirilgan"); return; }
    game.gameType = value;
    game.stage = "subject";
    await writeDatabase(database);
    await answer();
    return edit(chatId, callback.message.message_id, `🎮 <b>${GAMES.find(([id]) => id === value)[1]}</b>\nFanni tanlang:`,
      inline(SUBJECTS.map(([id, label]) => [{ text: label, callback_data: `gm:subject:${id}` }])));
  }
  if (action === "subject" && game.stage === "subject") {
    if (!SUBJECTS.some(([id]) => id === value)) { await answer("Fan noto'g'ri"); return; }
    game.subjectId = value;
    game.stage = "count";
    await writeDatabase(database);
    await answer();
    const choices = [...new Set([group.settings.questionCount, 5, 10, 15, 20])].filter((count) => count <= 20);
    return edit(chatId, callback.message.message_id, "Savollar sonini tanlang:",
      inline(choices.map((count) => [{ text: `${count} ta`, callback_data: `gm:count:${count}` }])));
  }
  if (action === "count" && game.stage === "count") {
    const count = Number(value);
    if (!Number.isInteger(count) || count < 1 || count > 30) { await answer("Miqdor noto'g'ri"); return; }
    const questions = shuffled(bankQuestions(database, game.subjectId)).slice(0, count);
    if (!questions.length) { await answer("Savol mavjud emas"); return; }
    if (questions.length < count) { await answer(`Faqat ${questions.length} ta savol mavjud`); return; }
    game.questions = questions;
    game.count = questions.length;
    game.stage = "lobby";
    game.players = {};
    game.messageId = callback.message.message_id;
    game.lobbyEndsAt = Date.now() + group.settings.lobbySeconds * 1000;
    await writeDatabase(database);
    await answer();
    return edit(chatId, callback.message.message_id, `🏁 <b>${GAMES.find(([id]) => id === game.gameType)[1]}</b>\n` +
      `Fan: ${escapeHtml(SUBJECTS.find(([id]) => id === game.subjectId)[1])} · Savol: ${game.count}\n\n` +
      "O'yinchilar: hali hech kim yo'q\nQo'shilish uchun bosing. Host yoki guruh admini Boshlash tugmasini bosadi.",
      inline([[{ text: "🙋 Qo'shilish", callback_data: "gm:join" }],
        [{ text: "▶️ Boshlash", callback_data: "gm:start" }]]));
  }
  if (action === "join" && game.stage === "lobby") {
    if (Date.now() > game.lobbyEndsAt) { await answer("Lobby vaqti tugadi"); return; }
    if (game.players[String(callback.from.id)]) { await answer("Siz lobbyga qo'shilgansiz"); return; }
    if (Object.keys(game.players).length >= 100) {
      await answer("O'yinchi limiti to'ldi"); return;
    }
    const playerState = ensureUser(database, callback.from);
    const position = Object.keys(game.players).length;
    game.players[String(callback.from.id)] = {
      id: String(callback.from.id), name: playerState.profile.name, score: 0, points: 0,
      lives: 3, answers: {}, team: game.gameType === "team" ? position % 2 ? "B" : "A" : ""
    };
    await writeDatabase(database);
    await answer("Qo'shildingiz!");
    const names = Object.values(game.players).map((player, index) => `${index + 1}. ${escapeHtml(player.name)}`).join("\n");
    return edit(chatId, callback.message.message_id, `🏁 <b>${GAMES.find(([id]) => id === game.gameType)[1]}</b>\n` +
      `Fan: ${escapeHtml(SUBJECTS.find(([id]) => id === game.subjectId)[1])} · Savol: ${game.count}\n\n` +
      `O'yinchilar (${Object.keys(game.players).length}):\n${names}`,
      inline([[{ text: "🙋 Qo'shilish", callback_data: "gm:join" }],
        [{ text: "▶️ Boshlash", callback_data: "gm:start" }]]));
  }
  if (action === "start" && game.stage === "lobby") {
    const memberAllowed = String(callback.from.id) === String(game.hostId) || await isGroupAdmin(callback.message.chat.id, callback.from.id);
    if (!memberAllowed) { await answer("Boshlash faqat host yoki guruh adminiga ruxsat"); return; }
    if (Date.now() > game.lobbyEndsAt) { await answer("Lobby vaqti tugadi. Yangi o'yin boshlang."); return; }
    if (!Object.keys(game.players).length) { await answer("Avval kamida bir o'yinchi qo'shilsin"); return; }
    game.stage = "playing";
    game.questionIndex = 0;
    game.questionStartedAt = Date.now();
    game.players = game.players || {};
    await writeDatabase(database);
    await answer();
    return showGroupQuestion(chatId, callback.message.message_id, game, group.settings);
  }
  if (action === "again" && game.stage === "finished") {
    group.game = { stage: "game", hostId: String(callback.from.id), createdAt: Date.now(), chatId };
    await writeDatabase(database);
    await answer();
    return edit(chatId, callback.message.message_id, "🎮 <b>Top 5 Group Quiz Games</b>\nO'yin turini tanlang:",
      inline(GAMES.filter(([id]) => group.settings.allowedGames.includes(id))
        .map(([id, label]) => [{ text: label, callback_data: `gm:game:${id}` }])));
  }
  if (action === "ans" && game.stage === "playing") {
    const player = game.players[String(callback.from.id)];
    if (!player) { await answer("Avval lobbyga qo'shiling"); return; }
    if (game.gameType === "survival" && player.lives <= 0) { await answer("Uch joningiz tugadi"); return; }
    const q = game.questions[game.questionIndex];
    const answerIndex = Number(value);
    if (!q || !Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex > 3) { await answer("Javob noto'g'ri"); return; }
    if (Date.now() > game.questionStartedAt + group.settings.secondsPerQuestion * 1000) {
      await answer("Vaqt tugadi");
      return advanceGroupGame(chatId, callback.message.message_id, database, group);
    }
    if (player.answers[game.questionIndex] !== undefined) { await answer("Javobingiz qabul qilingan"); return; }
    player.answers[game.questionIndex] = answerIndex;
    if (answerIndex === Number(q.answer)) {
      player.score += 1;
      player.points = (Number(player.points) || 0) +
        (["sprint", "blitz"].includes(game.gameType)
          ? Math.max(1, 100 - Math.floor((Date.now() - game.questionStartedAt) / 1000))
          : 1);
    } else if (game.gameType === "survival") player.lives = Math.max(0, player.lives - 1);
    await writeDatabase(database);
    await answer(answerIndex === Number(q.answer) ? "✅ To'g'ri!" : "Javob qabul qilindi");
    const players = Object.values(game.players);
    const activePlayers = players.filter((entry) => game.gameType !== "survival" || entry.lives > 0);
    if (activePlayers.every((entry) => entry.answers[game.questionIndex] !== undefined) || !activePlayers.length) {
      return advanceGroupGame(chatId, callback.message.message_id, database, group);
    }
    return true;
  }
  if (action === "next" && game.stage === "playing") {
    if (Date.now() < game.questionStartedAt + group.settings.secondsPerQuestion * 1000) {
      await answer("Savol vaqti tugamadi");
      return;
    }
    await answer();
    return advanceGroupGame(chatId, callback.message.message_id, database, group);
  }
  await answer("Bu amal hozir mavjud emas");
}

async function showGroupQuestion(chatId, messageId, game, settings) {
  const question = game.questions[game.questionIndex];
  const markup = inline([
    ...question.options.map((option, index) => [{ text: `${index + 1}. ${option.slice(0, 50)}`, callback_data: `gm:ans:${index}` }]),
    [{ text: "⏭ Vaqt tugagach keyingi savol", callback_data: "gm:next" }]
  ]);
  return edit(chatId, messageId, `❓ <b>${game.questionIndex + 1}/${game.count}</b> · ${settings.secondsPerQuestion}s\n${escapeHtml(question.question)}`, markup);
}

async function advanceGroupGame(chatId, messageId, database, group) {
  const game = group.game;
  const players = Object.values(game.players || {});
  const active = players.filter((player) => game.gameType !== "survival" || player.lives > 0);
  const gameOver = game.questionIndex + 1 >= game.count || !active.length;
  if (!gameOver) {
    game.questionIndex += 1;
    game.questionStartedAt = Date.now();
    await writeDatabase(database);
    return showGroupQuestion(chatId, messageId, game, group.settings);
  }
  game.stage = "finished";
  game.finishedAt = new Date().toISOString();
  const teams = {};
  if (game.gameType === "team") {
    players.forEach((player) => {
      teams[player.team] = (teams[player.team] || 0) + (Number(player.score) || 0);
    });
  }
  const teamRanks = Object.keys(teams).sort((a, b) => teams[b] - teams[a]);
  const ranked = players.sort((a, b) =>
    (Number(b.score) || 0) - (Number(a.score) || 0) ||
    (Number(b.points) || 0) - (Number(a.points) || 0));
  if (group.settings.xpRewards) {
    ranked.forEach((player, index) => {
      const state = database.users[player.id] || { profile: { name: player.name }, stats: { xp: 0 } };
      state.stats = state.stats || { xp: 0 };
      const teamRank = teamRanks.indexOf(player.team);
      const award = game.gameType === "team"
        ? (teamRank === 0 ? 50 : 20)
        : (index === 0 ? 50 : index === 1 ? 30 : index === 2 ? 20 : 10);
      addXp(state, award);
      database.users[player.id] = state;
      player.xp = award;
    });
  }
  group.completedGames = Array.isArray(group.completedGames) ? group.completedGames : [];
  group.completedGames.unshift({ gameType: game.gameType, subjectId: game.subjectId, at: game.finishedAt, players: ranked.length });
  group.completedGames = group.completedGames.slice(0, 100);
  await writeDatabase(database);
  const lines = ranked.map((player, index) => `${index + 1}. <b>${escapeHtml(player.name)}</b>${player.team ? ` [${player.team}]` : ""} — ${Number(player.score) || 0} pt${player.xp ? ` · +${player.xp} XP` : ""}`);
  const teamSummary = game.gameType === "team"
    ? `\nJamoalar: ${teamRanks.map((team) => `${team} — ${teams[team]} pt`).join(" · ")}\n`
    : "";
  return edit(chatId, messageId, `🏆 <b>O'yin yakunlandi!</b>${teamSummary}\n${lines.join("\n") || "Natijalar yo'q."}`,
    inline([[{ text: "🔄 Yangi o'yin", callback_data: "gm:again" }]]));
}

async function handleWebhookMessage(message, command, args, user) {
  if (message.chat.type !== "private") {
    if (message.new_chat_members) return groupCommand(message, command, args, user);
    if (command === "/groupsettings" || command === "/startgame" || command === "/start") {
      return groupCommand(message, command, args, user);
    }
    return false;
  }
  if (command === "/admin" && args.length) return adminCommand(message, args, user);
  return privateCommand(message, command, args, user);
}

module.exports = { handleCallback, handleWebhookMessage, adminPanel };
