/* ==========================================================================
   ImtihonPro — Main SPA Router, Telegram Gate, Dynamic Banners & Settings
   Pure Vanilla JS | Zero fake data | Zero admin links
   ========================================================================== */
(function () {
  const MOON_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
  const SUN_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;

  const NAV_GROUP = {
    dashboard: "dashboard",
    catalog: "catalog",
    "test-setup": "catalog",
    quiz: "catalog",
    result: "catalog",
    duel: "duel",
    "duel-match": "duel",
    referral: "duel",
    leaderboard: "dashboard",
    "cert-form": "cert-form",
    "cert-templates": "cert-form",
    verify: "cert-form",
    profile: "profile"
  };

  let currentScreen = "home";
  let historyStack = [];
  let catalogCategory = "all";
  let catalogQuery = "";

  function toast(message) {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.2s ease";
      setTimeout(() => el.remove(), 220);
    }, 2400);
  }

  function applyTheme(theme) {
    const state = Store.getState();
    state.theme = theme === "dark" ? "dark" : "light";
    localStorage.setItem("ip_theme", state.theme);
    document.documentElement.setAttribute("data-theme", state.theme);
    document.querySelectorAll(".js-theme-toggle").forEach((btn) => {
      btn.innerHTML = state.theme === "dark" ? SUN_ICON : MOON_ICON;
    });
    const sw = document.getElementById("profile-dark-switch");
    if (sw) sw.checked = state.theme === "dark";
    Store.saveState();
  }

  function toggleTheme() {
    applyTheme(Store.getState().theme === "dark" ? "light" : "dark");
  }

  function navigate(screenId, opts = {}) {
    // Enforce mandatory Telegram auth for all user screens (except public ?verify=ID lookup)
    const auth = Store.getAuth();
    if (!auth.authenticated && screenId !== "home" && screenId !== "tg-gate" && screenId !== "verify") {
      screenId = "tg-gate";
    }

    const target = document.getElementById("screen-" + screenId);
    if (!target) return;

    if (!opts.replace && currentScreen && currentScreen !== screenId) {
      historyStack.push(currentScreen);
      if (historyStack.length > 25) historyStack.shift();
    }

    currentScreen = screenId;
    const publicVerification = screenId === "verify" && new URLSearchParams(location.search).has("verify");
    const isStandalone = screenId === "home" || screenId === "tg-gate" || screenId === "splash" || screenId === "onboarding" || screenId === "verify" && (!auth.authenticated || publicVerification);
    document.getElementById("main-layout").classList.toggle("hidden", isStandalone);

    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    target.classList.add("active");

    const activeGroup = NAV_GROUP[screenId] || "dashboard";
    document.querySelectorAll("[data-nav]").forEach((btn) => {
      if (btn.classList.contains("sidebar-link") || btn.classList.contains("bottom-nav-btn")) {
        btn.classList.toggle("active", btn.getAttribute("data-nav") === activeGroup);
      }
    });

    if (screenId === "tg-gate") renderTgGate();
    if (screenId === "home") renderLandingAd();
    if (screenId === "dashboard") renderDashboard();
    if (screenId === "catalog") renderCatalog();
    if (screenId === "profile") renderProfile();
    if (screenId === "test-setup" && window.Quiz) window.Quiz.renderSetup(opts.subjectId);
    if (screenId === "quiz" && window.Quiz) window.Quiz.renderActive();
    if (screenId === "result" && window.Quiz) window.Quiz.renderResult();
    if (screenId === "duel" && window.Duel) window.Duel.renderLobby();
    if (screenId === "duel-match" && window.Duel) window.Duel.renderMatch();
    if (screenId === "referral" && window.Duel) window.Duel.renderReferral();
    if (screenId === "leaderboard" && window.Duel) window.Duel.renderLeaderboard();
    if (screenId === "cert-form" && window.Cert) window.Cert.renderForm(opts.certData);
    if (screenId === "cert-templates" && window.Cert) window.Cert.renderTemplates();
    if (screenId === "verify" && window.Cert) window.Cert.renderVerify(opts.verifyId);

    I18N.applyTranslations();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function goBack(fallback = "dashboard") {
    const prev = historyStack.pop();
    if (prev && prev !== currentScreen) {
      navigate(prev, { replace: true });
    } else {
      navigate(fallback, { replace: true });
    }
  }

  function pickLocalized(val, lang) {
    if (!val) return "";
    if (typeof val === "string") return val;
    return val[lang] || val.uz || val.en || val.ru || "";
  }

  function renderTgGate(errorKey = "") {
    const loginLink = document.getElementById("btn-tg-login-link");
    if (loginLink) {
      loginLink.href = Store.getBotUrl("login");
    }
    document.querySelectorAll(".js-gate-lang").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-lang") === I18N.getLang());
    });
    const statusBox = document.getElementById("tg-gate-status");
    if (statusBox) {
      if (errorKey) {
        statusBox.textContent = I18N.t(errorKey);
        statusBox.classList.remove("hidden");
      } else {
        statusBox.classList.add("hidden");
      }
    }
  }

  function renderBannerAndMaintenance() {
    const cfg = Store.getConfig();
    const maint = document.getElementById("maintenance-screen");
    if (maint) maint.classList.toggle("hidden", !cfg.maintenanceMode);

    const banner = document.getElementById("site-banner");
    if (!banner) return;

    const lang = I18N.getLang();
    const banners = Array.isArray(cfg.banners) ? cfg.banners : [];
    const activeBanner = banners.find((b) =>
      b && b.enabled && (!b.targetLang || b.targetLang === "all" || b.targetLang === lang)
    );

    const dismissedId = sessionStorage.getItem("ip_banner_closed_id");
    if (activeBanner && dismissedId !== activeBanner.id) {
      const badgeText = pickLocalized(activeBanner.badge, lang);
      const titleText = pickLocalized(activeBanner.title, lang);
      const subText = pickLocalized(activeBanner.subtitle, lang);
      const btnText = pickLocalized(activeBanner.buttonText, lang);
      const btnUrl = Store.safeUrl(activeBanner.buttonUrl);

      const badgeEl = document.getElementById("site-banner-badge");
      badgeEl.textContent = badgeText;
      badgeEl.classList.toggle("hidden", !badgeText);

      document.getElementById("site-banner-title").textContent = titleText;
      document.getElementById("site-banner-subtitle").textContent = subText;

      const cta = document.getElementById("site-banner-cta");
      if (btnText && btnUrl) {
        cta.textContent = btnText;
        cta.href = btnUrl;
        cta.classList.remove("hidden");
      } else {
        cta.classList.add("hidden");
      }

      banner.setAttribute("data-banner-id", activeBanner.id || "default");
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }
  }

  function renderLandingAd() {
    const slot = document.getElementById("landing-ad");
    document.querySelectorAll(".landing-languages .js-gate-lang").forEach((button) => {
      button.classList.toggle("active", button.getAttribute("data-lang") === I18N.getLang());
    });
    const ad = Store.getConfig().ad;
    if (!slot) return;
    slot.replaceChildren();
    slot.className = "landing-ad hidden";
    slot.removeAttribute("aria-hidden");

    if (!ad || !ad.active || !["image", "video"].includes(ad.type)) return;
    const mediaUrl = Store.safeUrl(ad.mediaUrl);
    if (!mediaUrl) return;

    const media = document.createElement(ad.type === "video" ? "video" : "img");
    media.src = mediaUrl;
    if (ad.type === "video") {
      media.autoplay = true;
      media.muted = true;
      media.loop = true;
      media.playsInline = true;
      media.controls = true;
    } else {
      media.alt = "";
    }
    const recordView = () => {
      if (!Store.getAuth().authenticated) return;
      const key = `ip_ad_view_${ad.type}_${ad.mediaUrl}_${ad.url || ""}`;
      let viewId;
      try {
        viewId = sessionStorage.getItem(key);
        if (!viewId) {
          viewId = window.crypto && window.crypto.randomUUID
            ? window.crypto.randomUUID()
            : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
          sessionStorage.setItem(key, viewId);
        }
      } catch {}
      if (!viewId) return;
      const api = Store.getApiBase();
      if (api) {
        fetch(`${api}/api/ad/view`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...Store.getAuthHeaders() },
          body: JSON.stringify({ viewId })
        }).catch((error) => console.warn("Ad view analytics request failed:", error.message));
      }
    };
    media.addEventListener(ad.type === "video" ? "loadeddata" : "load", recordView, { once: true });

    const targetUrl = Store.safeUrl(ad.url);
    if (targetUrl) {
      const link = document.createElement("a");
      link.className = "landing-ad-link";
      link.href = targetUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.appendChild(media);
      slot.appendChild(link);
    } else {
      slot.appendChild(media);
    }
    slot.classList.add(ad.aspectRatio === "9:16" ? "ratio-tall" : "ratio-wide");
    slot.classList.remove("hidden");
    if (ad.type === "image" && media.complete && media.naturalWidth > 0 ||
        ad.type === "video" && media.readyState >= 2) recordView();
  }

  function renderHeader() {
    const state = Store.getState();
    const t = I18N.t;
    const firstName = (state.profile.name || "O'quvchi").trim().split(/\s+/)[0];
    const avatarEl = document.getElementById("topbar-avatar");
    if (avatarEl) {
      if (state.profile.photoDataUrl) {
        avatarEl.innerHTML = `<img src="${escapeHtml(state.profile.photoDataUrl)}" alt="" />`;
      } else {
        avatarEl.textContent = Store.getInitials(state.profile.name);
      }
    }
    const greet = document.getElementById("topbar-greeting");
    if (greet) greet.textContent = `${t("greeting")}, ${firstName}!`;
    const role = document.getElementById("topbar-role");
    if (role) role.textContent = Store.getRoleLabel();
    const streak = document.getElementById("stat-streak");
    if (streak) streak.textContent = String(state.stats.streak || 0);
    const xp = document.getElementById("stat-xp");
    if (xp) xp.textContent = (state.stats.xp || 0).toLocaleString();
    const overall = document.getElementById("stat-overall");
    if (overall) overall.textContent = `${state.stats.overallProgress || 0}%`;

    const cfg = Store.getConfig();
    const dot = document.getElementById("notif-dot");
    const hasNotifs = Array.isArray(cfg.notifications) && cfg.notifications.length > 0;
    if (dot) dot.classList.toggle("hidden", !(hasNotifs && state.notifications.unread));
  }

  function renderDashboard() {
    renderHeader();
    const state = Store.getState();
    const t = I18N.t;

    const solved = Math.min(state.stats.dailySolved || 0, state.stats.dailyTarget || 10);
    const target = Math.max(1, state.stats.dailyTarget || 10);
    const pct = Math.round((solved / target) * 100);
    document.getElementById("hero-ratio").textContent = `${solved} / ${target}`;
    document.getElementById("hero-progress-fill").style.width = `${pct}%`;
    document.getElementById("hero-pct").textContent = `${pct}%`;
    document.getElementById("dash-cert-count").textContent = String(state.certificates.filter((c) => !c.revoked).length);

    // 9 Subject Chips (with real 0% or mastery %)
    const chipsWrap = document.getElementById("dashboard-subject-chips");
    chipsWrap.innerHTML = Store.SUBJECTS.map((s) => {
      const isSelected = state.selectedSubject === s.id;
      const prog = Number((state.subjectProgress && state.subjectProgress[s.id]) || 0);
      const icon = Store.getSubjectIcon(s.id, s.code);
      return `<button type="button" class="subject-chip ${isSelected ? "active" : ""}" data-open-subject="${s.id}">
        <span>${icon.src ? `<img class="subject-icon-image" src="${escapeHtml(icon.src)}" alt="" />` : escapeHtml(icon.text)}</span>
        <span>${escapeHtml(t(s.key))}</span>
        <span style="opacity:0.75;font-size:11px;">${prog}%</span>
      </button>`;
    }).join("");

    // Recent Activity (strictly empty for new accounts)
    const actWrap = document.getElementById("dashboard-recent-activity");
    const recent = state.recentActivity || [];
    if (!recent.length) {
      actWrap.innerHTML = `<div class="text-xs text-muted">${escapeHtml(t("no_activity_yet"))}</div>`;
    } else {
      actWrap.innerHTML = recent.slice(0, 4).map((a) => `
        <div class="leader-row">
          <div class="leader-left">
            <span class="pill pill-primary">${escapeHtml(a.grade)}</span>
            <div>
              <div class="font-medium text-sm">${escapeHtml(a.subjectName)}</div>
              <div class="text-xs text-muted">${escapeHtml(a.date)}</div>
            </div>
          </div>
          <span class="text-xs font-semibold text-success">${a.percent}% · +${a.xpEarned} XP</span>
        </div>
      `).join("");
    }

    // Top Learners Preview (strictly real users only)
    const lbWrap = document.getElementById("dashboard-leaderboard");
    const top3 = Store.getLeaderboard().slice(0, 3);
    if (!top3.length) {
      lbWrap.innerHTML = `<div class="text-xs text-muted">${escapeHtml(t("no_learners_yet"))}</div>`;
    } else {
      lbWrap.innerHTML = top3.map((u, idx) => `
        <div class="leader-row ${u.isMe ? "is-me" : ""}">
          <div class="leader-left">
            <span class="leader-rank ${idx === 0 ? "top1" : ""}">${idx + 1}</span>
            <div class="avatar avatar-sm ${u.avatarClass || "avatar-primary-soft"}">${escapeHtml(u.initials || Store.getInitials(u.name))}</div>
            <span class="font-medium">${escapeHtml(u.name)}</span>
          </div>
          <span class="text-xs font-semibold text-secondary">${Number(u.xp || 0).toLocaleString()} XP</span>
        </div>
      `).join("");
    }
  }

  function renderCatalog() {
    renderHeader();
    const state = Store.getState();
    const t = I18N.t;
    const grid = document.getElementById("catalog-grid");
    const q = catalogQuery.trim().toLowerCase();

    const enabledSubjects = Store.getConfig().subjectEnabled || {};
    const filtered = Store.SUBJECTS.filter((s) => {
      if (enabledSubjects[s.id] === false) return false;
      const matchCat = catalogCategory === "all" || s.category === catalogCategory;
      const matchQ = !q || t(s.key).toLowerCase().includes(q) || s.id.includes(q);
      return matchCat && matchQ;
    });

    if (!filtered.length) {
      grid.innerHTML = `<div class="card text-center text-secondary">${escapeHtml(t("search"))} — 0</div>`;
      return;
    }

    const colorMap = {
      primary: "icon-box-primary",
      success: "icon-box-success",
      amber: "icon-box-amber",
      danger: "icon-box-danger"
    };

    grid.innerHTML = filtered.map((s) => {
      const count = window.Quiz ? window.Quiz.getQuestionCount(s.id) : 0;
      const prog = Number((state.subjectProgress && state.subjectProgress[s.id]) || 0);
      const icon = Store.getSubjectIcon(s.id, s.code);
      return `
        <button type="button" class="subject-card" data-open-subject="${s.id}">
          <div class="icon-box ${colorMap[s.color] || "icon-box-primary"}" style="font-weight:700;font-size:15px;">
            ${icon.src ? `<img class="subject-icon-image" src="${escapeHtml(icon.src)}" alt="" />` : escapeHtml(icon.text)}
          </div>
          <div class="subject-card-body">
            <div class="flex items-center justify-between gap-2">
              <span class="font-display font-semibold text-base">${escapeHtml(t(s.key))}</span>
              <span class="text-xs font-semibold text-primary">${prog}%</span>
            </div>
            <div class="text-xs text-secondary">${count} ${escapeHtml(t("questions_label"))}</div>
            <div class="progress-track mt-1" style="height:6px;">
              <div class="progress-fill primary" style="width:${prog}%"></div>
            </div>
          </div>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--text-muted);flex-shrink:0;"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      `;
    }).join("");
  }

  function renderProfile() {
    renderHeader();
    const state = Store.getState();
    const t = I18N.t;

    const av = document.getElementById("profile-avatar");
    if (state.profile.photoDataUrl) {
      av.innerHTML = `<img src="${escapeHtml(state.profile.photoDataUrl)}" alt="" />`;
    } else {
      av.textContent = Store.getInitials(state.profile.name);
    }

    document.getElementById("profile-name-display").textContent = state.profile.name || "—";
    document.getElementById("profile-role-display").textContent = Store.getRoleLabel();
    document.getElementById("profile-xp").textContent = (state.stats.xp || 0).toLocaleString();
    document.getElementById("profile-tests").textContent = String(state.stats.completedTests || 0);
    const acc = state.stats.totalAnswered
      ? Math.round((state.stats.totalCorrect / state.stats.totalAnswered) * 100)
      : 0;
    document.getElementById("profile-acc").textContent = acc + "%";

    document.getElementById("profile-name-input").value = state.profile.name || "";
    document.getElementById("profile-role-select").value = state.profile.role;
    document.getElementById("profile-grade-select").value = String(state.profile.grade);
    document.getElementById("profile-language-select").value = state.profile.language || I18N.getLang();
    document.getElementById("profile-reminder-time").value = state.profile.reminderTime || "";
    document.getElementById("profile-grade-wrap").classList.toggle("hidden", state.profile.role !== "school");

    document.querySelectorAll(".js-set-lang").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-set-lang") === I18N.getLang());
    });

    document.getElementById("profile-dark-switch").checked = state.theme === "dark";
    document.getElementById("notif-daily").checked = !!state.notifications.daily;
    document.getElementById("notif-duel").checked = !!state.notifications.duel;
    document.getElementById("notif-ads").checked = !!state.notifications.ads;

    const certsWrap = document.getElementById("profile-certs-list");
    if (!state.certificates.length) {
      certsWrap.innerHTML = `<div class="text-sm text-muted">${escapeHtml(t("no_certs_yet"))}</div>`;
    } else {
      certsWrap.innerHTML = state.certificates.map((c) => `
        <div class="card-sm flex items-center justify-between gap-3">
          <div>
            <div class="font-semibold text-sm">${escapeHtml(c.subjectName)} · <span class="text-primary">${escapeHtml(c.grade)} (${c.percent}%)</span></div>
            <div class="text-xs text-muted">${escapeHtml(c.id)} · ${escapeHtml(c.date)} ${c.revoked ? `<span class="pill pill-danger">Revoked</span>` : ""}</div>
          </div>
          <div class="flex gap-2">
            <button type="button" class="btn btn-soft btn-pill btn-sm" data-view-cert="${escapeHtml(c.id)}">ID</button>
          </div>
        </div>
      `).join("");
    }
  }

  function renderOnboardingGrades() {
    const state = Store.getState();
    const wrap = document.getElementById("onboarding-grade-pills");
    const t = I18N.t;
    wrap.innerHTML = [5, 6, 7, 8, 9, 10, 11].map((g) => `
      <button type="button" class="grade-pill ${state.profile.grade === g ? "selected" : ""}" data-grade="${g}">
        ${g}${escapeHtml(t("grade_suffix"))}
      </button>
    `).join("");
  }

  function openNotifications() {
    const cfg = Store.getConfig();
    const state = Store.getState();
    const list = document.getElementById("notif-list");
    state.notifications.unread = false;
    Store.saveState();
    renderHeader();

    const items = cfg.notifications || [];
    if (!items.length) {
      list.innerHTML = `<div class="text-sm text-muted text-center">${escapeHtml(I18N.t("empty_notifications"))}</div>`;
    } else {
      list.innerHTML = items.map((n) => {
        const href = Store.safeUrl(n.url);
        return `
          <div class="card-sm flex-col gap-1">
            <div class="flex items-center justify-between gap-2">
              <strong class="text-sm">${escapeHtml(n.title)}</strong>
              <span class="text-xs text-muted">${escapeHtml(n.time || "")}</span>
            </div>
            <p class="text-xs text-secondary">${escapeHtml(n.text)}</p>
            ${href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="text-xs font-semibold text-primary mt-1">Ochish →</a>` : ""}
          </div>
        `;
      }).join("");
    }
    document.getElementById("notif-modal").classList.remove("hidden");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function bindEvents() {
    document.addEventListener("submit", async (event) => {
      const form = event.target.closest("[data-auth-code-form]");
      if (!form) return;
      event.preventDefault();
      if (form.dataset.submitting === "true") return;
      const code = Array.from(form.querySelectorAll("[data-auth-digit]"), (input) => input.value).join("");
      const error = form.querySelector(".login-code-error");
      form.dataset.submitting = "true";
      const result = await loginWithCode(code);
      if (result.ok) {
        form.classList.remove("auth-code-shake");
        if (error) {
          error.textContent = "";
          error.classList.add("hidden");
        }
        form.querySelectorAll("[data-auth-digit]").forEach((input) => { input.value = ""; });
      } else {
        showLoginCodeFailure(form);
      }
      form.dataset.submitting = "false";
    });

    document.addEventListener("click", (e) => {
      const pasteButton = e.target.closest("[data-paste-auth]");
      if (pasteButton) {
        readAuthClipboard(pasteButton.closest("[data-auth-code-form]"), true);
        return;
      }

      if (e.target.closest(".js-theme-toggle")) {
        toggleTheme();
        return;
      }

      const gateLang = e.target.closest(".js-gate-lang");
      if (gateLang) {
        I18N.setLang(gateLang.getAttribute("data-lang"));
        renderTgGate();
        renderLandingAd();
        renderBannerAndMaintenance();
        return;
      }

      const backBtn = e.target.closest(".js-back");
      if (backBtn) {
        goBack(backBtn.getAttribute("data-fallback") || "dashboard");
        return;
      }

      const navBtn = e.target.closest("[data-nav]");
      if (navBtn) {
        navigate(navBtn.getAttribute("data-nav"));
        return;
      }

      const closeBtn = e.target.closest(".js-close-modal");
      if (closeBtn) {
        document.getElementById(closeBtn.getAttribute("data-target"))?.classList.add("hidden");
        return;
      }

      const subjBtn = e.target.closest("[data-open-subject]");
      if (subjBtn) {
        const subjectId = subjBtn.getAttribute("data-open-subject");
        Store.getState().selectedSubject = subjectId;
        Store.saveState();
        navigate("test-setup", { subjectId });
        return;
      }

      const modeBtn = e.target.closest("[data-quick-mode]");
      if (modeBtn) {
        const mode = modeBtn.getAttribute("data-quick-mode");
        const subjectId = Store.getState().selectedSubject || "matematika";
        if (window.Quiz) window.Quiz.setPreferredMode(mode);
        navigate("test-setup", { subjectId });
        return;
      }

      const langOpt = e.target.closest(".lang-option");
      if (langOpt) {
        const lang = langOpt.getAttribute("data-lang");
        I18N.setLang(lang);
        Store.getState().profile.language = lang;
        Store.saveState();
        document.querySelectorAll(".lang-option").forEach((el) => {
          const active = el.getAttribute("data-lang") === lang;
          el.classList.toggle("selected", active);
          el.querySelector(".js-lang-check")?.classList.toggle("hidden", !active);
        });
        renderOnboardingGrades();
        renderBannerAndMaintenance();
        return;
      }

      const roleCard = e.target.closest(".role-card");
      if (roleCard) {
        const role = roleCard.getAttribute("data-role");
        Store.getState().profile.role = role;
        Store.saveState();
        document.querySelectorAll(".role-card").forEach((c) => {
          const active = c.getAttribute("data-role") === role;
          c.classList.toggle("selected", active);
          c.querySelector(".js-role-check")?.classList.toggle("hidden", !active);
        });
        document.getElementById("onboarding-grade-card").classList.toggle("hidden", role !== "school");
        return;
      }

      const gradePill = e.target.closest(".grade-pill");
      if (gradePill) {
        Store.getState().profile.grade = Number(gradePill.getAttribute("data-grade"));
        Store.saveState();
        renderOnboardingGrades();
        return;
      }

      const catTab = e.target.closest("#catalog-tabs .tab-btn");
      if (catTab) {
        catalogCategory = catTab.getAttribute("data-cat");
        document.querySelectorAll("#catalog-tabs .tab-btn").forEach((b) => b.classList.toggle("active", b === catTab));
        renderCatalog();
        return;
      }

      const setLangBtn = e.target.closest(".js-set-lang");
      if (setLangBtn) {
        const lang = setLangBtn.getAttribute("data-set-lang");
        I18N.setLang(lang);
        Store.getState().profile.language = lang;
        document.getElementById("profile-language-select").value = lang;
        Store.saveState();
        document.querySelectorAll(".js-set-lang").forEach((b) => b.classList.toggle("active", b === setLangBtn));
        renderHeader();
        renderProfile();
        renderBannerAndMaintenance();
        return;
      }

      const viewCertBtn = e.target.closest("[data-view-cert]");
      if (viewCertBtn) {
        const id = viewCertBtn.getAttribute("data-view-cert");
        navigate("verify", { verifyId: id });
        return;
      }
    });

    document.addEventListener("input", (event) => {
      const input = event.target.closest("[data-auth-digit]");
      if (!input) return;
      const form = input.closest("[data-auth-code-form]");
      const error = form.querySelector(".login-code-error");
      if (error) {
        error.textContent = "";
        error.classList.add("hidden");
      }
      const digits = Array.from(form.querySelectorAll("[data-auth-digit]"));
      const index = digits.indexOf(input);
      const value = input.value.replace(/\D/g, "");
      if (value.length > 1) {
        setAuthCode(form, value);
        return;
      }
      input.value = value;
      if (value && digits[index + 1]) digits[index + 1].focus();
      if (digits.every((digit) => digit.value)) submitAuthCode(form);
    });

    document.addEventListener("keydown", (event) => {
      const input = event.target.closest("[data-auth-digit]");
      if (!input) return;
      const digits = Array.from(input.closest("[data-auth-code-form]").querySelectorAll("[data-auth-digit]"));
      const index = digits.indexOf(input);
      if (event.key === "Backspace" && !input.value && digits[index - 1]) digits[index - 1].focus();
      if (event.key === "ArrowLeft" && digits[index - 1]) digits[index - 1].focus();
      if (event.key === "ArrowRight" && digits[index + 1]) digits[index + 1].focus();
    });

    document.addEventListener("paste", (event) => {
      const input = event.target.closest("[data-auth-digit]");
      if (!input) return;
      const form = input.closest("[data-auth-code-form]");
      const pasted = (event.clipboardData || window.clipboardData).getData("text");
      if (/^\d{5}$/.test(pasted.trim())) {
        event.preventDefault();
        setAuthCode(form, pasted.trim());
      }
    });

    const checkClipboardOnReturn = () => {
      if (document.visibilityState && document.visibilityState !== "visible") return;
      const form = Array.from(document.querySelectorAll("[data-auth-code-form]"))
        .find((candidate) => candidate.offsetParent !== null);
      if (form && Array.from(form.querySelectorAll("[data-auth-digit]")).every((digit) => !digit.value)) {
        readAuthClipboard(form, false);
      }
    };
    document.addEventListener("visibilitychange", checkClipboardOnReturn);
    window.addEventListener("focus", checkClipboardOnReturn);

    document.getElementById("btn-splash-next")?.addEventListener("click", () => {
      const state = Store.getState();
      state.langSelected = true;
      Store.saveState();
      document.getElementById("onboarding-name").value = state.profile.name || "";
      renderOnboardingGrades();
      navigate("onboarding");
    });

    document.getElementById("btn-onboarding-finish")?.addEventListener("click", () => {
      const nameVal = document.getElementById("onboarding-name").value.trim();
      if (!nameVal) {
        toast(I18N.t("name_required"));
        document.getElementById("onboarding-name").focus();
        return;
      }
      const state = Store.getState();
      state.profile.name = nameVal;
      state.onboarded = true;
      Store.saveState();
      navigate("dashboard", { replace: true });
    });

    document.getElementById("btn-hero-start")?.addEventListener("click", () => {
      const subjectId = Store.getState().selectedSubject || "matematika";
      navigate("test-setup", { subjectId });
    });

    document.getElementById("btn-sidebar-collapse")?.addEventListener("click", () => {
      document.getElementById("sidebar")?.classList.toggle("collapsed");
    });

    document.getElementById("site-banner-close")?.addEventListener("click", () => {
      const id = document.getElementById("site-banner")?.getAttribute("data-banner-id") || "default";
      sessionStorage.setItem("ip_banner_closed_id", id);
      document.getElementById("site-banner")?.classList.add("hidden");
    });

    document.getElementById("btn-notifications")?.addEventListener("click", openNotifications);

    document.getElementById("catalog-search")?.addEventListener("input", (e) => {
      catalogQuery = e.target.value;
      renderCatalog();
    });

    document.getElementById("profile-role-select")?.addEventListener("change", (e) => {
      document.getElementById("profile-grade-wrap").classList.toggle("hidden", e.target.value !== "school");
    });

    document.getElementById("btn-save-profile")?.addEventListener("click", () => {
      const state = Store.getState();
      const name = document.getElementById("profile-name-input").value.trim();
      if (!name) return toast(I18N.t("name_required"));
      const grade = Number(document.getElementById("profile-grade-select").value);
      if (!Number.isInteger(grade) || grade < 5 || grade > 11) {
        return toast(I18N.t("select_grade"));
      }
      const language = document.getElementById("profile-language-select").value;
      if (!["uz", "ru", "en"].includes(language)) return;
      state.profile.name = name;
      state.profile.role = document.getElementById("profile-role-select").value;
      state.profile.grade = grade;
      state.profile.language = language;
      state.profile.reminderTime = document.getElementById("profile-reminder-time").value;
      I18N.setLang(language);
      Store.saveState();
      renderProfile();
      toast(I18N.t("saved"));
    });

    document.getElementById("profile-dark-switch")?.addEventListener("change", (e) => {
      applyTheme(e.target.checked ? "dark" : "light");
    });

    ["notif-daily", "notif-duel", "notif-ads"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", (e) => {
        const key = id.replace("notif-", "");
        Store.getState().notifications[key] = e.target.checked;
        Store.saveState();
        toast(I18N.t("saved"));
      });
    });

    document.getElementById("btn-apply-promo")?.addEventListener("click", () => {
      const input = document.getElementById("promo-input");
      const code = input.value.trim().toUpperCase();
      if (!code) return;
      const state = Store.getState();
      if (state.usedPromos.includes(code)) {
        return toast("Bu promo-kod avval ishlatilgan!");
      }
      const cfg = Store.getConfig();
      const found = (cfg.promoCodes || []).find((p) => p.code.toUpperCase() === code && p.active);
      if (!found) {
        return toast("Promo-kod topilmadi yoki muddati tugagan!");
      }
      state.usedPromos.push(code);
      Store.addXP(found.xp);
      input.value = "";
      renderProfile();
      toast(`+${found.xp} XP qo'shildi!`);
    });

    document.querySelectorAll(".overlay").forEach((ov) => {
      ov.addEventListener("click", (e) => {
        if (e.target === ov) ov.classList.add("hidden");
      });
    });

    // Live refresh config on window focus so admin banner/test updates propagate immediately
    window.addEventListener("focus", async () => {
      await Store.loadConfig();
      renderBannerAndMaintenance();
      renderLandingAd();
      if (Store.getAuth().authenticated && currentScreen === "dashboard") {
        await Store.loadLeaderboard();
        renderDashboard();
      }
    });
  }

  async function configureApiRequests() {
    const configResponse = await fetch("./data/config.json", { cache: "no-store" });
    if (!configResponse.ok) throw new Error(`Static configuration request failed: ${configResponse.status}`);
    const config = await configResponse.json();
    const apiBase = new URL(config.apiBaseUrl || ".", window.location.href).origin;
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const request = input instanceof Request ? input : null;
      const rawUrl = request ? request.url : input instanceof URL ? input.href : input;
      if (typeof rawUrl === "string") {
        const target = new URL(rawUrl, window.location.href);
        const apiPathIndex = target.pathname.indexOf("/api/");
        if (target.origin === window.location.origin && apiPathIndex !== -1) {
          const apiUrl = new URL(`${target.pathname.slice(apiPathIndex)}${target.search}${target.hash}`, apiBase);
          const resource = request ? new Request(apiUrl.toString(), request) : apiUrl.toString();
          return originalFetch(resource, options);
        }
      }
      return originalFetch(input, options);
    };
  }

  async function loginWithCode(code) {
    const result = await Store.exchangeLoginCode(code);
    if (!result.ok) return result;
    applyTheme(Store.getState().theme);
    I18N.setLang(Store.getState().profile.language || I18N.getLang());
    await Store.loadLeaderboard();
    navigate(Store.getState().onboarded ? "dashboard" : "onboarding", { replace: true });
    return result;
  }

  function showLoginCodeFailure(form) {
    const target = form || Array.from(document.querySelectorAll("[data-auth-code-form]"))
      .find((candidate) => candidate.offsetParent !== null) ||
      document.querySelector("[data-auth-code-form]");
    if (!target) return;
    target.querySelectorAll("[data-auth-digit]").forEach((input) => { input.value = ""; });
    const error = target.querySelector(".login-code-error");
    if (error) {
      error.textContent = "Kod noto'g'ri yoki muddati tugagan. @imtihonproXbot dan yangi kod oling.";
      error.classList.remove("hidden");
    }
    target.classList.remove("auth-code-shake");
    void target.offsetWidth;
    target.classList.add("auth-code-shake");
    setTimeout(() => target.classList.remove("auth-code-shake"), 450);
    target.querySelector("[data-auth-digit]")?.focus();
  }

  function setAuthCode(form, code) {
    const digits = Array.from(form.querySelectorAll("[data-auth-digit]"));
    digits.forEach((input) => { input.value = ""; });
    String(code).slice(0, 5).split("").forEach((digit, index) => {
      if (digits[index]) digits[index].value = digit;
    });
    if (digits.every((digit) => digit.value)) submitAuthCode(form);
    else digits.find((digit) => !digit.value)?.focus();
  }

  function submitAuthCode(form) {
    if (form.dataset.submitting === "true") return;
    if (typeof form.requestSubmit === "function") form.requestSubmit();
    else form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  }

  async function readAuthClipboard(form, showError) {
    if (!form) return;
    const showPasteHint = () => {
      if (!showError) return;
      const error = form.querySelector(".login-code-error");
      if (error) {
        error.textContent = "Clipboardga ruxsat yo'q. Kod katagida uzoq bosib, “Qo'yish”ni tanlang.";
        error.classList.remove("hidden");
      }
    };
    if (!window.isSecureContext || !navigator.clipboard || !navigator.clipboard.readText) {
      showPasteHint();
      return;
    }
    try {
      const value = (await navigator.clipboard.readText()).trim();
      if (/^\d{5}$/.test(value)) {
        setAuthCode(form, value);
      } else if (showError) {
        const error = form.querySelector(".login-code-error");
        if (error) {
          error.textContent = "Clipboardda 5 xonali kod topilmadi.";
          error.classList.remove("hidden");
        }
      }
    } catch {
      showPasteHint();
    }
  }

  async function init() {
    I18N.setLang(I18N.getLang());
    applyTheme(localStorage.getItem("ip_theme") || "light");

    try {
      await configureApiRequests();
    } catch (error) {
      console.error("Could not configure the API origin:", error.message);
    }
    await Store.loadConfig();
    renderBannerAndMaintenance();
    bindEvents();

    const params = new URLSearchParams(window.location.search);
    const browserAuth = params.get("auth");
    if (browserAuth) {
      params.delete("auth");
      params.set("tg_auth", browserAuth);
      const query = params.toString();
      history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
    }
    const verifyId = params.get("verify");

    // Verify Telegram session first
    const authRes = await Store.authenticateTelegram();
    applyTheme(Store.getState().theme);

    if (!authRes.ok) {
      if (verifyId) {
        navigate("verify", { replace: true, verifyId });
        return;
      }
      navigate("home", { replace: true });
      if (authRes.reason === "code_failed") showLoginCodeFailure();
      else if (authRes.reason === "verify_failed") toast(I18N.t("tg_gate_err"));
      return;
    }

    I18N.setLang(Store.getState().profile.language || I18N.getLang());
    await Store.loadLeaderboard();

    const duelCode = params.get("duel");
    const refCode = params.get("ref");

    if (refCode) {
      const api = Store.getApiBase();
      if (api) {
        try {
          const claim = await fetch(`${api}/api/referral/claim`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...Store.getAuthHeaders() },
            body: JSON.stringify({ refCode })
          });
          if (claim.ok) {
            const cleanParams = new URLSearchParams(location.search);
            cleanParams.delete("ref");
            const cleanSearch = cleanParams.toString();
            history.replaceState({}, "", location.pathname + (cleanSearch ? "?" + cleanSearch : ""));
          } else {
            console.warn("Referral claim was rejected:", claim.status);
          }
        } catch (error) {
          console.warn("Referral claim could not be saved:", error.message);
        }
      }
    }

    if (verifyId) {
      navigate("verify", { replace: true, verifyId });
      return;
    }

    if (duelCode && Store.getState().onboarded) {
      navigate("duel", { replace: true });
      if (window.Duel) window.Duel.prefillCode(duelCode);
      return;
    }

    if (Store.getState().onboarded) {
      navigate("dashboard", { replace: true });
    } else {
      navigate("onboarding", { replace: true });
    }
  }

  window.App = { navigate, goBack, toast, renderHeader, renderBannerAndMaintenance, escapeHtml, loginWithCode };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
