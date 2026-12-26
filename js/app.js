/* ==========================================================================
   ImtihonPro — Main SPA Router, Navigation History, Dashboard, Catalog & Settings
   Pure Vanilla JS | Zero dependencies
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

  let currentScreen = "splash";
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
    const target = document.getElementById("screen-" + screenId);
    if (!target) return;

    if (!opts.replace && currentScreen && currentScreen !== screenId) {
      historyStack.push(currentScreen);
      if (historyStack.length > 25) historyStack.shift();
    }

    currentScreen = screenId;
    const isAuth = screenId === "splash" || screenId === "onboarding";
    document.getElementById("main-layout").classList.toggle("hidden", isAuth);

    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    target.classList.add("active");

    // Highlight active nav item
    const activeGroup = NAV_GROUP[screenId] || "dashboard";
    document.querySelectorAll("[data-nav]").forEach((btn) => {
      if (btn.classList.contains("sidebar-link") || btn.classList.contains("bottom-nav-btn")) {
        btn.classList.toggle("active", btn.getAttribute("data-nav") === activeGroup);
      }
    });

    // Screen-specific render hooks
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

  function renderHeader() {
    const state = Store.getState();
    const t = I18N.t;
    const firstName = (state.profile.name || "O'quvchi").trim().split(/\s+/)[0];
    const avatarEl = document.getElementById("topbar-avatar");
    if (avatarEl) {
      if (state.profile.photoDataUrl) {
        avatarEl.innerHTML = `<img src="${state.profile.photoDataUrl}" alt="" />`;
      } else {
        avatarEl.textContent = Store.getInitials(state.profile.name);
      }
    }
    const greet = document.getElementById("topbar-greeting");
    if (greet) greet.textContent = `${t("greeting")}, ${firstName}!`;
    const role = document.getElementById("topbar-role");
    if (role) role.textContent = Store.getRoleLabel();
    const streak = document.getElementById("stat-streak");
    if (streak) streak.textContent = state.stats.streak;
    const xp = document.getElementById("stat-xp");
    if (xp) xp.textContent = state.stats.xp.toLocaleString();
    const dot = document.getElementById("notif-dot");
    if (dot) dot.classList.toggle("hidden", !state.notifications.unread);
  }

  function renderBannerAndMaintenance() {
    const cfg = Store.getConfig();
    const maint = document.getElementById("maintenance-screen");
    if (maint) maint.classList.toggle("hidden", !cfg.maintenanceMode);

    const banner = document.getElementById("site-banner");
    if (!banner) return;
    const dismissed = sessionStorage.getItem("ip_banner_closed") === "1";
    if (cfg.banner && cfg.banner.enabled && cfg.banner.text && !dismissed) {
      banner.classList.remove("hidden");
      document.getElementById("site-banner-text").textContent = cfg.banner.text;
      const cta = document.getElementById("site-banner-cta");
      if (cfg.banner.buttonText && cfg.banner.url) {
        cta.textContent = cfg.banner.buttonText;
        cta.href = cfg.banner.url;
        cta.classList.remove("hidden");
      } else {
        cta.classList.add("hidden");
      }
    } else {
      banner.classList.add("hidden");
    }
  }

  function renderDashboard() {
    renderHeader();
    const state = Store.getState();
    const t = I18N.t;

    const solved = Math.min(state.stats.dailySolved, state.stats.dailyTarget);
    const pct = Math.round((solved / Math.max(1, state.stats.dailyTarget)) * 100);
    document.getElementById("hero-ratio").textContent = `${solved} / ${state.stats.dailyTarget}`;
    document.getElementById("hero-progress-fill").style.width = `${pct}%`;
    document.getElementById("hero-pct").textContent = `${pct}%`;
    document.getElementById("dash-cert-count").textContent = state.certificates.filter((c) => !c.revoked).length;

    // 9 Subject Chips
    const chipsWrap = document.getElementById("dashboard-subject-chips");
    chipsWrap.innerHTML = Store.SUBJECTS.map((s) => {
      const isSelected = state.selectedSubject === s.id;
      return `<button type="button" class="subject-chip ${isSelected ? "active" : ""}" data-open-subject="${s.id}">
        <span>${s.code}</span>
        <span>${t(s.key)}</span>
      </button>`;
    }).join("");

    // Top 3 Leaderboard Preview
    const lbWrap = document.getElementById("dashboard-leaderboard");
    const top3 = Store.getLeaderboard().slice(0, 3);
    lbWrap.innerHTML = top3.map((u, idx) => `
      <div class="leader-row ${u.isMe ? "is-me" : ""}">
        <div class="leader-left">
          <span class="leader-rank ${idx === 0 ? "top1" : ""}">${idx + 1}</span>
          <div class="avatar avatar-sm ${u.avatarClass}">${u.initials}</div>
          <span class="font-medium">${escapeHtml(u.name)}</span>
        </div>
        <span class="text-xs font-semibold text-secondary">${u.xp.toLocaleString()} XP</span>
      </div>
    `).join("");
  }

  function renderCatalog() {
    renderHeader();
    const t = I18N.t;
    const grid = document.getElementById("catalog-grid");
    const q = catalogQuery.trim().toLowerCase();

    const filtered = Store.SUBJECTS.filter((s) => {
      const matchCat = catalogCategory === "all" || s.category === catalogCategory;
      const matchQ = !q || t(s.key).toLowerCase().includes(q) || s.id.includes(q);
      return matchCat && matchQ;
    });

    if (!filtered.length) {
      grid.innerHTML = `<div class="card text-center text-secondary">${t("search")} — 0</div>`;
      return;
    }

    const colorMap = {
      primary: "icon-box-primary",
      success: "icon-box-success",
      amber: "icon-box-amber",
      danger: "icon-box-danger"
    };

    grid.innerHTML = filtered.map((s) => {
      const count = window.Quiz ? window.Quiz.getQuestionCount(s.id) : 10;
      return `
        <button type="button" class="subject-card" data-open-subject="${s.id}">
          <div class="icon-box ${colorMap[s.color] || "icon-box-primary"}" style="font-weight:700;font-size:15px;">
            ${s.code}
          </div>
          <div class="subject-card-body">
            <div class="font-display font-semibold text-base">${t(s.key)}</div>
            <div class="text-xs text-secondary">${count} ${t("questions_label")}</div>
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
      av.innerHTML = `<img src="${state.profile.photoDataUrl}" alt="" />`;
    } else {
      av.textContent = Store.getInitials(state.profile.name);
    }

    document.getElementById("profile-name-display").textContent = state.profile.name;
    document.getElementById("profile-role-display").textContent = Store.getRoleLabel();
    document.getElementById("profile-xp").textContent = state.stats.xp.toLocaleString();
    document.getElementById("profile-tests").textContent = state.stats.testsSolved;
    const acc = state.stats.totalAnswered
      ? Math.round((state.stats.totalCorrect / state.stats.totalAnswered) * 100)
      : 0;
    document.getElementById("profile-acc").textContent = acc + "%";

    document.getElementById("profile-name-input").value = state.profile.name;
    document.getElementById("profile-role-select").value = state.profile.role;
    document.getElementById("profile-grade-select").value = String(state.profile.grade);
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
      certsWrap.innerHTML = `<div class="text-sm text-muted">${t("no_certs_yet")}</div>`;
    } else {
      certsWrap.innerHTML = state.certificates.map((c) => `
        <div class="card-sm flex items-center justify-between gap-3">
          <div>
            <div class="font-semibold text-sm">${escapeHtml(c.subjectName)} · <span class="text-primary">${c.grade} (${c.percent}%)</span></div>
            <div class="text-xs text-muted">${c.id} · ${c.date} ${c.revoked ? `<span class="pill pill-danger">Revoked</span>` : ""}</div>
          </div>
          <div class="flex gap-2">
            <button type="button" class="btn btn-soft btn-pill btn-sm" data-view-cert="${c.id}">ID</button>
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
        ${g}${t("grade_suffix")}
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
      list.innerHTML = `<div class="text-sm text-muted text-center">${I18N.t("empty_notifications")}</div>`;
    } else {
      list.innerHTML = items.map((n) => `
        <div class="card-sm flex-col gap-1">
          <div class="flex items-center justify-between gap-2">
            <strong class="text-sm">${escapeHtml(n.title)}</strong>
            <span class="text-xs text-muted">${escapeHtml(n.time || "")}</span>
          </div>
          <p class="text-xs text-secondary">${escapeHtml(n.text)}</p>
          ${n.url ? `<a href="${escapeHtml(n.url)}" target="_blank" rel="noopener" class="text-xs font-semibold text-primary mt-1">Ochish →</a>` : ""}
        </div>
      `).join("");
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
    // Global delegated clicks
    document.addEventListener("click", (e) => {
      // Theme toggle
      if (e.target.closest(".js-theme-toggle")) {
        toggleTheme();
        return;
      }

      // Back buttons ("← Orqaga")
      const backBtn = e.target.closest(".js-back");
      if (backBtn) {
        goBack(backBtn.getAttribute("data-fallback") || "dashboard");
        return;
      }

      // Nav buttons
      const navBtn = e.target.closest("[data-nav]");
      if (navBtn) {
        navigate(navBtn.getAttribute("data-nav"));
        return;
      }

      // Close modals
      const closeBtn = e.target.closest(".js-close-modal");
      if (closeBtn) {
        document.getElementById(closeBtn.getAttribute("data-target"))?.classList.add("hidden");
        return;
      }

      // Open subject setup
      const subjBtn = e.target.closest("[data-open-subject]");
      if (subjBtn) {
        const subjectId = subjBtn.getAttribute("data-open-subject");
        Store.getState().selectedSubject = subjectId;
        Store.saveState();
        navigate("test-setup", { subjectId });
        return;
      }

      // Quick modes on dashboard
      const modeBtn = e.target.closest("[data-quick-mode]");
      if (modeBtn) {
        const mode = modeBtn.getAttribute("data-quick-mode");
        const subjectId = Store.getState().selectedSubject || "matematika";
        if (window.Quiz) {
          window.Quiz.setPreferredMode(mode);
        }
        navigate("test-setup", { subjectId });
        return;
      }

      // Splash language options
      const langOpt = e.target.closest(".lang-option");
      if (langOpt) {
        const lang = langOpt.getAttribute("data-lang");
        I18N.setLang(lang);
        document.querySelectorAll(".lang-option").forEach((el) => {
          const active = el.getAttribute("data-lang") === lang;
          el.classList.toggle("selected", active);
          el.querySelector(".js-lang-check")?.classList.toggle("hidden", !active);
        });
        renderOnboardingGrades();
        return;
      }

      // Onboarding role cards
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

      // Onboarding grade pills
      const gradePill = e.target.closest(".grade-pill");
      if (gradePill) {
        Store.getState().profile.grade = Number(gradePill.getAttribute("data-grade"));
        Store.saveState();
        renderOnboardingGrades();
        return;
      }

      // Catalog tabs
      const catTab = e.target.closest("#catalog-tabs .tab-btn");
      if (catTab) {
        catalogCategory = catTab.getAttribute("data-cat");
        document.querySelectorAll("#catalog-tabs .tab-btn").forEach((b) => b.classList.toggle("active", b === catTab));
        renderCatalog();
        return;
      }

      // Settings language buttons
      const setLangBtn = e.target.closest(".js-set-lang");
      if (setLangBtn) {
        const lang = setLangBtn.getAttribute("data-set-lang");
        I18N.setLang(lang);
        document.querySelectorAll(".js-set-lang").forEach((b) => b.classList.toggle("active", b === setLangBtn));
        renderHeader();
        renderProfile();
        return;
      }

      // View saved cert in verify screen
      const viewCertBtn = e.target.closest("[data-view-cert]");
      if (viewCertBtn) {
        const id = viewCertBtn.getAttribute("data-view-cert");
        navigate("verify", { verifyId: id });
        return;
      }
    });

    // Splash Next
    document.getElementById("btn-splash-next")?.addEventListener("click", () => {
      const state = Store.getState();
      state.langSelected = true;
      Store.saveState();
      document.getElementById("onboarding-name").value = state.profile.name || "";
      renderOnboardingGrades();
      navigate("onboarding");
    });

    // Onboarding Finish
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

    // Hero Quick Test CTA
    document.getElementById("btn-hero-start")?.addEventListener("click", () => {
      const subjectId = Store.getState().selectedSubject || "matematika";
      if (window.Quiz) {
        window.Quiz.startQuiz(subjectId, "timed", 5, "all");
      } else {
        navigate("test-setup", { subjectId });
      }
    });

    // Sidebar collapse
    document.getElementById("btn-sidebar-collapse")?.addEventListener("click", () => {
      document.getElementById("sidebar")?.classList.toggle("collapsed");
    });

    // Banner close
    document.getElementById("site-banner-close")?.addEventListener("click", () => {
      sessionStorage.setItem("ip_banner_closed", "1");
      document.getElementById("site-banner")?.classList.add("hidden");
    });

    // Notifications modal
    document.getElementById("btn-notifications")?.addEventListener("click", openNotifications);

    // Search catalog
    document.getElementById("catalog-search")?.addEventListener("input", (e) => {
      catalogQuery = e.target.value;
      renderCatalog();
    });

    // Profile edit controls
    document.getElementById("profile-role-select")?.addEventListener("change", (e) => {
      document.getElementById("profile-grade-wrap").classList.toggle("hidden", e.target.value !== "school");
    });

    document.getElementById("btn-save-profile")?.addEventListener("click", () => {
      const state = Store.getState();
      const name = document.getElementById("profile-name-input").value.trim();
      if (!name) return toast(I18N.t("name_required"));
      state.profile.name = name;
      state.profile.role = document.getElementById("profile-role-select").value;
      state.profile.grade = Number(document.getElementById("profile-grade-select").value);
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

    // Promo code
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

    // Reset data
    document.getElementById("btn-reset-data")?.addEventListener("click", () => {
      Store.resetAll();
      historyStack = [];
      navigate("splash", { replace: true });
      toast("Tozalandi!");
    });

    // Close modal on backdrop click
    document.querySelectorAll(".overlay").forEach((ov) => {
      ov.addEventListener("click", (e) => {
        if (e.target === ov) ov.classList.add("hidden");
      });
    });
  }

  async function init() {
    Store.initTelegram();
    applyTheme(Store.getState().theme);
    I18N.setLang(I18N.getLang());

    await Store.loadConfig();
    renderBannerAndMaintenance();
    bindEvents();

    // Support URL params: ?verify=ID, ?duel=CODE, ?ref=CODE
    const params = new URLSearchParams(window.location.search);
    const verifyId = params.get("verify");
    const duelCode = params.get("duel");
    const refCode = params.get("ref");

    if (refCode && !localStorage.getItem("ip_ref_used")) {
      localStorage.setItem("ip_ref_used", refCode);
      Store.addXP(100);
      toast("Do'stingiz taklifi bilan +100 XP bonus!");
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
      navigate("splash", { replace: true });
    }
  }

  window.App = { navigate, goBack, toast, renderHeader, renderBannerAndMaintenance, escapeHtml };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
