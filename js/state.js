/* ==========================================================================
   ImtihonPro — State Store, Subjects Metadata & Telegram WebApp Sync
   Zero dependencies | Persists cleanly in localStorage
   ========================================================================== */
(function () {
  const STORAGE_KEY = "imtihonpro_state_v1";
  const CONFIG_URL = "data/config.json";
  const BOT_USERNAME = "imtihonpro_bot";

  const SUBJECTS = [
    { id: "matematika", key: "subj_matematika", category: "exact", color: "primary", code: "∑" },
    { id: "ona_tili", key: "subj_ona_tili", category: "lang", color: "success", code: "Aa" },
    { id: "ingliz_tili", key: "subj_ingliz_tili", category: "lang", color: "primary", code: "EN" },
    { id: "informatika", key: "subj_informatika", category: "exact", color: "amber", code: "</>" },
    { id: "biologiya", key: "subj_biologiya", category: "natural", color: "success", code: "DNA" },
    { id: "tarix", key: "subj_tarix", category: "humanities", color: "amber", code: "🏛" },
    { id: "geografiya", key: "subj_geografiya", category: "natural", color: "success", code: "🌍" },
    { id: "kimyo", key: "subj_kimyo", category: "natural", color: "danger", code: "H₂O" },
    { id: "fizika", key: "subj_fizika", category: "exact", color: "amber", code: "⚡" }
  ];

  const DEFAULT_LEADERBOARD = [
    { id: "u1", name: "Sardorbek Alimov", initials: "SA", xp: 2890, grade: 11, region: "Toshkent", avatarClass: "avatar-amber" },
    { id: "u2", name: "Madina Karimova", initials: "MK", xp: 2640, grade: 10, region: "Samarqand", avatarClass: "avatar-primary-soft" },
    { id: "u3", name: "Javohir Tursunov", initials: "JT", xp: 2410, grade: 9, region: "Farg'ona", avatarClass: "avatar-success" },
    { id: "u4", name: "Nilufar Rashidova", initials: "NR", xp: 2150, grade: 11, region: "Buxoro", avatarClass: "avatar-primary-soft" },
    { id: "u5", name: "Bekzod Nurmatov", initials: "BN", xp: 1890, grade: 8, region: "Andijon", avatarClass: "avatar-amber" },
    { id: "u6", name: "Diyora Xasanova", initials: "DX", xp: 1620, grade: 9, region: "Toshkent", avatarClass: "avatar-success" },
    { id: "u7", name: "Shohruh Ismoilov", initials: "SI", xp: 1410, grade: 10, region: "Namangan", avatarClass: "avatar-primary-soft" }
  ];

  const DEFAULT_FRIENDS = [
    { id: "f1", name: "Kamronbek Sobirov", initials: "KS", status: "active", xp: 1320, grade: 9 },
    { id: "f2", name: "Mohira Yunusova", initials: "MY", status: "active", xp: 980, grade: 9 },
    { id: "f3", name: "Temur Qodirov", initials: "TQ", status: "pending", xp: 450, grade: 10 }
  ];

  const DEFAULT_CONFIG = {
    maintenanceMode: false,
    banner: {
      enabled: true,
      text: "Qishki Olimpiadaga ro'yxatdan o'ting va +500 XP yuting!",
      buttonText: "Batafsil",
      url: "https://t.me/imtihonpro_bot"
    },
    featureFlags: {
      duels: true,
      certificates: true,
      aiAutoTests: true,
      referrals: true
    },
    promoCodes: [
      { code: "IMTIHON2026", xp: 250, active: true },
      { code: "START100", xp: 100, active: true }
    ],
    notifications: [
      { id: "n1", title: "Yangi testlar qo'shildi!", text: "Matematika va Ingliz tili bo'yicha 20 ta yangi savol tayyor.", time: "Bugun", url: "" },
      { id: "n2", title: "Haftalik duel turniri", text: "Do'stingizni 1v1 duelga chaqiring va +150 XP bonus oling!", time: "Kecha", url: "" }
    ],
    signatureDataUrl: "",
    signatureName: "ImtihonPro Direktori",
    revokedCerts: []
  };

  function getDefaultState() {
    const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
    const defaultName = tgUser
      ? [tgUser.first_name, tgUser.last_name].filter(Boolean).join(" ")
      : "Aziza Karimova";

    return {
      onboarded: false,
      theme: localStorage.getItem("ip_theme") || "light",
      langSelected: false,
      profile: {
        id: tgUser ? String(tgUser.id) : "me_" + Math.floor(10000 + Math.random() * 89999),
        name: defaultName,
        role: "school", // school | applicant | cert
        grade: 9,
        region: "Toshkent",
        photoDataUrl: ""
      },
      stats: {
        xp: 1240,
        streak: 7,
        dailySolved: 7,
        dailyTarget: 10,
        testsSolved: 18,
        totalCorrect: 148,
        totalAnswered: 180,
        lastActiveDate: new Date().toISOString().slice(0, 10)
      },
      notifications: {
        daily: true,
        duel: true,
        ads: true,
        unread: true
      },
      usedPromos: [],
      certificates: [
        {
          id: "IP-2026-84921",
          name: defaultName,
          status: "9-sinf o'quvchisi",
          subjectId: "matematika",
          subjectName: "Matematika",
          percent: 92,
          correct: 23,
          total: 25,
          grade: "A+",
          date: "2026-12-20",
          template: "classic",
          layout: "landscape",
          revoked: false
        }
      ],
      friends: DEFAULT_FRIENDS,
      reports: [],
      antiCheatFlags: [],
      quizHistory: [],
      activeQuiz: null,
      referralCode: "IP" + Math.floor(10000 + Math.random() * 89999),
      adminQuestions: [],
      lastResult: null,
      selectedSubject: "matematika"
    };
  }

  let state = loadState();
  let remoteConfig = structuredClone ? structuredClone(DEFAULT_CONFIG) : JSON.parse(JSON.stringify(DEFAULT_CONFIG));

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return getDefaultState();
      const parsed = JSON.parse(raw);
      return {
        ...getDefaultState(),
        ...parsed,
        profile: { ...getDefaultState().profile, ...(parsed.profile || {}) },
        stats: { ...getDefaultState().stats, ...(parsed.stats || {}) },
        notifications: { ...getDefaultState().notifications, ...(parsed.notifications || {}) }
      };
    } catch {
      return getDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn("Storage quota warning:", err);
    }
  }

  async function loadConfig() {
    try {
      const localAdminCfg = localStorage.getItem("imtihonpro_admin_config");
      if (localAdminCfg) {
        remoteConfig = { ...DEFAULT_CONFIG, ...JSON.parse(localAdminCfg) };
        return remoteConfig;
      }
      const res = await fetch(CONFIG_URL + "?t=" + Date.now(), { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        remoteConfig = { ...DEFAULT_CONFIG, ...json };
      }
    } catch {
      // Offline / file:// fallback cleanly keeps DEFAULT_CONFIG
    }
    return remoteConfig;
  }

  function getConfig() {
    return remoteConfig;
  }

  function updateConfig(patch) {
    remoteConfig = { ...remoteConfig, ...patch };
    try {
      localStorage.setItem("imtihonpro_admin_config", JSON.stringify(remoteConfig));
    } catch {}
    return remoteConfig;
  }

  function getInitials(name) {
    const parts = (name || "IP").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function getRoleLabel(profile = state.profile) {
    const t = window.I18N.t;
    if (profile.role === "applicant") return t("role_applicant");
    if (profile.role === "cert") return t("role_cert");
    return `${profile.grade}${t("grade_suffix")} · ${t("role_school")}`;
  }

  function calcGrade(percent) {
    if (percent >= 90) return "A+";
    if (percent >= 80) return "A";
    if (percent >= 70) return "B+";
    if (percent >= 60) return "B";
    return "C";
  }

  function addXP(amount) {
    state.stats.xp += Number(amount) || 0;
    const today = new Date().toISOString().slice(0, 10);
    if (state.stats.lastActiveDate !== today) {
      state.stats.streak += 1;
      state.stats.dailySolved = 0;
      state.stats.lastActiveDate = today;
    }
    saveState();
  }

  function getLeaderboard() {
    const me = {
      id: state.profile.id,
      name: state.profile.name,
      initials: getInitials(state.profile.name),
      xp: state.stats.xp,
      grade: state.profile.grade,
      region: state.profile.region || "Toshkent",
      avatarClass: "avatar-primary-soft",
      isMe: true
    };
    const merged = [...DEFAULT_LEADERBOARD, me].sort((a, b) => b.xp - a.xp);
    return merged;
  }

  function resetAll() {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem("imtihonpro_admin_config");
    state = getDefaultState();
    saveState();
  }

  // Telegram WebApp safe init
  function initTelegram() {
    const tg = window.Telegram?.WebApp;
    if (!tg) return false;
    try {
      tg.ready();
      tg.expand();
      if (tg.colorScheme === "dark" && !localStorage.getItem("ip_theme")) {
        state.theme = "dark";
      }
    } catch {}
    return true;
  }

  function sendToTelegramBot(payload) {
    const tg = window.Telegram?.WebApp;
    if (tg && typeof tg.sendData === "function") {
      try {
        tg.sendData(JSON.stringify(payload));
        return true;
      } catch {}
    }
    return false;
  }

  function getBotUrl(startParam = "") {
    return `https://t.me/${BOT_USERNAME}${startParam ? "?start=" + encodeURIComponent(startParam) : ""}`;
  }

  window.Store = {
    SUBJECTS,
    getState: () => state,
    saveState,
    loadConfig,
    getConfig,
    updateConfig,
    getInitials,
    getRoleLabel,
    calcGrade,
    addXP,
    getLeaderboard,
    resetAll,
    initTelegram,
    sendToTelegramBot,
    getBotUrl
  };
})();
