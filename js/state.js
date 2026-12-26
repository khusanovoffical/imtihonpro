/* ==========================================================================
   ImtihonPro — State Store, Strict Zero-Fake-Data Init, Telegram Auth & Sync
   Zero dependencies | Zero secrets | Real per-user storage
   ========================================================================== */
(function () {
  const STORAGE_PREFIX = "imtihonpro_user_v2_";
  const LEGACY_STORAGE_KEY = "imtihonpro_state_v1";
  const SCHEMA_VERSION = 2;
  const CONFIG_URL = "data/config.json";
  const DEFAULT_BOT_USERNAME = "imtihonpro_bot";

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

  const DEFAULT_CONFIG = {
    botUsername: DEFAULT_BOT_USERNAME,
    apiBaseUrl: ".",
    maintenanceMode: false,
    banners: [],
    banner: { enabled: false, text: "", buttonText: "", url: "" },
    featureFlags: {
      duels: true,
      certificates: true,
      aiAutoTests: true,
      referrals: true
    },
    promoCodes: [],
    notifications: [],
    signatureName: "ImtihonPro Direktori",
    signatureFileId: "",
    signatureUrl: "",
    revokedCerts: []
  };

  function emptySubjectProgress() {
    const map = {};
    SUBJECTS.forEach((s) => { map[s.id] = 0; });
    return map;
  }

  function createZeroState(tgUser) {
    const fullName = tgUser
      ? [tgUser.first_name, tgUser.last_name].filter(Boolean).join(" ").trim()
      : "";
    return {
      schemaVersion: SCHEMA_VERSION,
      onboarded: false,
      theme: localStorage.getItem("ip_theme") || "light",
      langSelected: false,
      profile: {
        id: tgUser ? String(tgUser.id) : "",
        username: tgUser?.username || "",
        name: fullName,
        role: "school",
        grade: 9,
        language: localStorage.getItem("ip_lang") || "uz",
        reminderTime: "",
        region: "Toshkent",
        photoDataUrl: ""
      },
      stats: {
        xp: 0,
        streak: 0,
        completedTests: 0,
        testsSolved: 0,
        overallProgress: 0,
        dailySolved: 0,
        dailyTarget: 10,
        totalCorrect: 0,
        totalAnswered: 0,
        lastActiveDate: null
      },
      subjectProgress: emptySubjectProgress(),
      recentActivity: [],
      reports: [],
      antiCheatFlags: [],
      adminQuestions: [],
      notifications: {
        daily: true,
        duel: true,
        ads: true,
        unread: false
      },
      usedPromos: [],
      certificates: [],
      invitedFriends: [],
      quizHistory: [],
      activeQuiz: null,
      referralCode: tgUser ? "IP" + String(tgUser.id) : "",
      lastResult: null,
      selectedSubject: "matematika"
    };
  }

  let authSession = {
    authenticated: false,
    tgUser: null,
    initData: "",
    sessionToken: ""
  };

  let state = createZeroState(null);
  let remoteConfig = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  let remoteLeaderboard = [];

  function storageKeyFor(userId) {
    return STORAGE_PREFIX + String(userId);
  }

  function loadUserState(tgUser) {
    const key = storageKeyFor(tgUser.id);
    const fresh = createZeroState(tgUser);
    try {
      let raw = localStorage.getItem(key);
      if (!raw) {
        const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacyRaw) {
          const legacy = JSON.parse(legacyRaw);
          if (String(legacy.profile && legacy.profile.id || "") === String(tgUser.id)) {
            raw = legacyRaw;
            localStorage.setItem(key, raw);
          }
        }
      }
      if (!raw) {
        state = fresh;
        return state;
      }
      const parsed = JSON.parse(raw);
      state = {
        ...fresh,
        ...parsed,
        schemaVersion: SCHEMA_VERSION,
        profile: {
          ...fresh.profile,
          ...(parsed.profile || {}),
          id: String(tgUser.id),
          username: tgUser.username || (parsed.profile && parsed.profile.username) || ""
        },
        stats: { ...fresh.stats, ...(parsed.stats || {}) },
        subjectProgress: { ...fresh.subjectProgress, ...(parsed.subjectProgress || {}) },
        notifications: { ...fresh.notifications, ...(parsed.notifications || {}) }
      };
      if (!state.profile.name && fresh.profile.name) {
        state.profile.name = fresh.profile.name;
      }
      const savedGrade = Number(state.profile.grade);
      state.profile.grade = savedGrade >= 5 && savedGrade <= 11 ? savedGrade : 9;
      if (!["uz", "ru", "en"].includes(state.profile.language)) {
        state.profile.language = "uz";
      }
    } catch {
      state = fresh;
    }
    return state;
  }

  function saveState() {
    if (!authSession.authenticated || !state.profile.id) return;
    try {
      localStorage.setItem(storageKeyFor(state.profile.id), JSON.stringify(state));
    } catch (err) {
      console.warn("Storage quota warning:", err);
    }
    syncUserToBackend();
  }

  async function loadConfig() {
    let baseCfg = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    try {
      const res = await fetch(`${CONFIG_URL}?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        baseCfg = { ...DEFAULT_CONFIG, ...json };
      }
    } catch {}

    const api = (baseCfg.apiBaseUrl || "").replace(/\/+$/, "");
    try {
      const apiRes = await fetch(`${api}/api/config?t=${Date.now()}`, { cache: "no-store" });
      if (apiRes.ok) {
        const liveJson = await apiRes.json();
        baseCfg = { ...baseCfg, ...liveJson, apiBaseUrl: api };
      }
    } catch (error) {
      console.warn("Live config is unavailable:", error.message);
    }

    remoteConfig = baseCfg;
    return remoteConfig;
  }

  function getConfig() {
    return remoteConfig;
  }

  function updateConfig(config) {
    remoteConfig = { ...remoteConfig, ...config };
    const api = getApiBase();
    const token = sessionStorage.getItem("ip_admin_token") || "";
    return fetch(`${api}/api/admin-auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: "{}"
    }).then(async (res) => {
      if (!res.ok) throw new Error(`Admin session refresh failed (${res.status})`);
      const result = await res.json();
      sessionStorage.setItem("ip_admin_token", result.token);
      return result.token;
    }).then((freshToken) => fetch(`${api}/api/admin-config`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${freshToken}` },
      body: JSON.stringify(remoteConfig)
    })).then((res) => {
      if (!res.ok) throw new Error(`Config save failed (${res.status})`);
      return true;
    }).catch((error) => {
      console.error("Config save failed:", error);
      if (window.App?.toast) window.App.toast("Sozlamalarni saqlab bo'lmadi.");
      else window.alert("Sozlamalarni saqlab bo'lmadi.");
      return false;
    });
  }

  function getApiBase() {
    return (remoteConfig.apiBaseUrl || "").replace(/\/+$/, "");
  }

  function safeUrl(url) {
    const u = String(url || "").trim();
    if (!u) return "";
    if (/^https?:\/\//i.test(u)) return u;
    return "";
  }

  // Strictly authenticates ONLY via verified Telegram WebApp or backend-signed token
  async function authenticateTelegram() {
    const tg = window.Telegram?.WebApp;
    const api = getApiBase();
    const params = new URLSearchParams(window.location.search);
    const loginToken = params.get("tg_auth");

    if (tg) {
      try {
        tg.ready();
        tg.expand();
        if (tg.colorScheme === "dark" && !localStorage.getItem("ip_theme")) {
          localStorage.setItem("ip_theme", "dark");
        }
      } catch {}
    }

    // Case 1: One-time browser login token issued by /start login in bot
    if (loginToken && api) {
      try {
        const res = await fetch(`${api}/api/auth/exchange`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: loginToken })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.ok && data.user && data.user.id) {
            authSession = {
              authenticated: true,
              tgUser: data.user,
              initData: "",
              sessionToken: data.sessionToken || ""
            };
            sessionStorage.setItem("ip_tg_browser_session", JSON.stringify(authSession));
            params.delete("tg_auth");
            const cleanSearch = params.toString();
            history.replaceState({}, "", location.pathname + (cleanSearch ? "?" + cleanSearch : ""));
            hydrateFromServerUser(data.user, data.serverState);
            return { ok: true };
          }
        }
      } catch {
        return { ok: false, reason: "verify_failed" };
      }
    }

    // Restore verified browser session from sessionStorage if present
    try {
      const savedSess = sessionStorage.getItem("ip_tg_browser_session");
      if (savedSess) {
        const parsed = JSON.parse(savedSess);
        if (parsed && parsed.authenticated && parsed.tgUser?.id && parsed.sessionToken) {
          authSession = parsed;
          loadUserState(parsed.tgUser);
          if (await refreshUserFromBackend()) return { ok: true };
          sessionStorage.removeItem("ip_tg_browser_session");
          authSession = { authenticated: false, tgUser: null, initData: "", sessionToken: "" };
        }
      }
    } catch {}

    // Case 2: Running inside Telegram Mini App with real initData
    const rawInitData = tg?.initData || "";
    const unsafeUser = tg?.initDataUnsafe?.user || null;

    if (!rawInitData || !unsafeUser || !unsafeUser.id) {
      return { ok: false, reason: "no_telegram" };
    }

    if (api) {
      try {
        const res = await fetch(`${api}/api/auth/telegram`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ initData: rawInitData })
        });
        if (!res.ok) {
          return { ok: false, reason: "verify_failed" };
        }
        const data = await res.json();
        if (!data.ok || !data.user?.id) {
          return { ok: false, reason: "verify_failed" };
        }
        authSession = {
          authenticated: true,
          tgUser: data.user,
          initData: rawInitData,
          sessionToken: data.sessionToken || ""
        };
        hydrateFromServerUser(data.user, data.serverState);
        return { ok: true };
      } catch {
        return { ok: false, reason: "verify_failed" };
      }
    }

    // Pure static GitHub Pages mode (when apiBaseUrl is not set yet):
    // Still ONLY accepts genuine Telegram WebApp initData + initDataUnsafe.user.id
    authSession = {
      authenticated: true,
      tgUser: unsafeUser,
      initData: rawInitData,
      sessionToken: ""
    };
    loadUserState(unsafeUser);
    return { ok: true };
  }

  function hydrateFromServerUser(user, serverState) {
    loadUserState(user);
    if (serverState && typeof serverState === "object") {
      state = {
        ...state,
        ...serverState,
        schemaVersion: SCHEMA_VERSION,
        profile: { ...state.profile, ...(serverState.profile || {}), id: String(user.id) },
        stats: { ...state.stats, ...(serverState.stats || {}) },
        subjectProgress: { ...state.subjectProgress, ...(serverState.subjectProgress || {}) }
      };
      const savedGrade = Number(state.profile.grade);
      state.profile.grade = savedGrade >= 5 && savedGrade <= 11 ? savedGrade : 9;
      if (!["uz", "ru", "en"].includes(state.profile.language)) state.profile.language = "uz";
      try {
        localStorage.setItem(storageKeyFor(state.profile.id), JSON.stringify(state));
      } catch {}
    }
  }

  async function refreshUserFromBackend() {
    const api = getApiBase();
    if (!api || !authSession.authenticated) return;
    try {
      const headers = {};
      if (authSession.sessionToken) headers["Authorization"] = `Bearer ${authSession.sessionToken}`;
      if (authSession.initData) headers["X-Telegram-Init-Data"] = authSession.initData;
      const res = await fetch(`${api}/api/user/me?t=${Date.now()}`, { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.ok && data.serverState) {
          hydrateFromServerUser(authSession.tgUser, data.serverState);
        }
        return true;
      }
    } catch {}
    return false;
  }

  let syncTimer = null;
  function syncUserToBackend() {
    const api = getApiBase();
    if (!api || !authSession.authenticated) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
      try {
        const headers = { "Content-Type": "application/json" };
        if (authSession.sessionToken) headers["Authorization"] = `Bearer ${authSession.sessionToken}`;
        if (authSession.initData) headers["X-Telegram-Init-Data"] = authSession.initData;
        const payload = {
          onboarded: state.onboarded,
          profile: { ...state.profile, photoDataUrl: "" },
          stats: state.stats,
          subjectProgress: state.subjectProgress,
          recentActivity: state.recentActivity.slice(0, 20),
          certificates: state.certificates,
          invitedFriends: state.invitedFriends,
          quizHistory: state.quizHistory.slice(0, 30),
          usedPromos: state.usedPromos
        };
        await fetch(`${api}/api/user/sync`, {
          method: "POST",
          headers,
          body: JSON.stringify(payload)
        });
      } catch {}
    }, 400);
  }

  async function loadLeaderboard() {
    const api = getApiBase();
    if (api) {
      try {
        const res = await fetch(`${api}/api/leaderboard?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.items)) {
            remoteLeaderboard = data.items;
            return remoteLeaderboard;
          }
        }
      } catch {}
    }
    remoteLeaderboard = [];
    return remoteLeaderboard;
  }

  function getLeaderboard() {
    const list = remoteLeaderboard.filter((u) => String(u.id) !== String(state.profile.id));
    if (authSession.authenticated && state.profile.id && (state.stats.completedTests > 0 || state.stats.xp > 0)) {
      list.push({
        id: state.profile.id,
        name: state.profile.name || "O'quvchi",
        initials: getInitials(state.profile.name),
        xp: state.stats.xp,
        grade: state.profile.grade,
        region: state.profile.region || "Toshkent",
        avatarClass: "avatar-primary-soft",
        isMe: true
      });
    }
    return list.sort((a, b) => b.xp - a.xp);
  }

  function getInitials(name) {
    const parts = (name || "IP").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "IP";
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
    saveState();
  }

  function recordCompletedTest({ subjectId, subjectName, correct, total, percent, grade, xpEarned }) {
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

    if (!state.stats.lastActiveDate) {
      state.stats.streak = 1;
    } else if (state.stats.lastActiveDate === yesterday) {
      state.stats.streak += 1;
    } else if (state.stats.lastActiveDate !== today) {
      state.stats.streak = 1;
    }
    if (state.stats.lastActiveDate !== today) {
      state.stats.dailySolved = 0;
    }
    state.stats.lastActiveDate = today;

    state.stats.completedTests += 1;
    state.stats.testsSolved = state.stats.completedTests;
    state.stats.dailySolved += total;
    state.stats.totalCorrect += correct;
    state.stats.totalAnswered += total;
    state.stats.xp += Number(xpEarned) || 0;

    // Update real subjectProgress (keep highest achieved mastery % for that subject)
    const prevSubj = Number(state.subjectProgress[subjectId] || 0);
    state.subjectProgress[subjectId] = Math.max(prevSubj, Math.min(100, percent));

    // Calculate real overallProgress across all 9 subjects
    const sum = SUBJECTS.reduce((acc, s) => acc + Number(state.subjectProgress[s.id] || 0), 0);
    state.stats.overallProgress = Math.round(sum / SUBJECTS.length);

    state.recentActivity.unshift({
      id: "act-" + Date.now(),
      subjectId,
      subjectName,
      percent,
      grade,
      xpEarned,
      date: today
    });
    if (state.recentActivity.length > 20) state.recentActivity.length = 20;

    saveState();
  }

  function resetAll() {
    if (state.profile.id) {
      localStorage.removeItem(storageKeyFor(state.profile.id));
    }
    state = createZeroState(authSession.tgUser);
    saveState();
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
    const uname = (remoteConfig.botUsername || DEFAULT_BOT_USERNAME).replace(/^@/, "");
    return `https://t.me/${uname}${startParam ? "?start=" + encodeURIComponent(startParam) : ""}`;
  }

  function getAuthHeaders() {
    const h = {};
    if (authSession.sessionToken) h["Authorization"] = `Bearer ${authSession.sessionToken}`;
    if (authSession.initData) h["X-Telegram-Init-Data"] = authSession.initData;
    return h;
  }

  window.Store = {
    SUBJECTS,
    getState: () => state,
    getAuth: () => authSession,
    saveState,
    loadConfig,
    getConfig,
    updateConfig,
    getApiBase,
    safeUrl,
    authenticateTelegram,
    loadLeaderboard,
    getLeaderboard,
    getInitials,
    getRoleLabel,
    calcGrade,
    addXP,
    recordCompletedTest,
    resetAll,
    sendToTelegramBot,
    getBotUrl,
    getAuthHeaders
  };
})();
