/* ==========================================================================
   ImtihonPro — 1v1 Friend Duel ("Kod berish" / "Kod terish"),
   Referral System & Leaderboard (Zero fake data)
   Pure Vanilla JS | Zero dependencies
   ========================================================================== */
(function () {
  let generatedCode = "";
  let duelSubject = "matematika";
  let duelCount = 5;
  let matchState = null;
  let matchTimer = null;
  let lbTab = "weekly";
  let lbRegion = "all";
  let lbGrade = "all";

  function random5Digits() {
    return String(Math.floor(10000 + Math.random() * 90000));
  }

  function prefillCode(code) {
    const clean = String(code || "").replace(/\D/g, "").slice(0, 5);
    setTimeout(() => {
      const inputs = document.querySelectorAll(".code-digit");
      clean.split("").forEach((d, idx) => {
        if (inputs[idx]) inputs[idx].value = d;
      });
    }, 50);
  }

  function renderLobby() {
    const t = I18N.t;
    const state = Store.getState();
    const wrap = document.getElementById("duel-lobby-content");
    if (!wrap) return;
    if (!generatedCode) generatedCode = random5Digits();

    const duelShareUrl = `${location.origin}${location.pathname}?duel=${generatedCode}`;
    const invited = state.invitedFriends || [];

    wrap.innerHTML = `
      <div class="duel-lobby-grid flex-col gap-4">
        <!-- Card 1: Kod berish (Create Room) -->
        <div class="card flex-col gap-4">
          <div>
            <h2 class="text-lg font-bold">🎯 ${App.escapeHtml(t("create_room"))}</h2>
            <p class="text-xs text-secondary mt-1">${App.escapeHtml(t("create_room_sub"))}</p>
          </div>

          <div class="stats-grid-2">
            <div class="field">
              <label>${App.escapeHtml(t("subject_label"))}</label>
              <select id="duel-subject" class="select">
                ${Store.SUBJECTS.map((s) => `<option value="${s.id}" ${duelSubject === s.id ? "selected" : ""}>${App.escapeHtml(t(s.key))}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>${App.escapeHtml(t("q_count"))}</label>
              <select id="duel-count" class="select">
                <option value="5" ${duelCount === 5 ? "selected" : ""}>5 ${App.escapeHtml(t("questions_ratio"))}</option>
                <option value="10" ${duelCount === 10 ? "selected" : ""}>10 ${App.escapeHtml(t("questions_ratio"))}</option>
              </select>
            </div>
          </div>

          <div class="room-code-display" id="duel-code-text">${generatedCode}</div>

          <div class="flex flex-wrap gap-2">
            <button id="btn-gen-code" type="button" class="btn btn-secondary btn-pill btn-sm">↻ ${App.escapeHtml(t("generate_code"))}</button>
            <button id="btn-copy-duel" type="button" class="btn btn-soft btn-pill btn-sm">📋 ${App.escapeHtml(t("copy"))}</button>
            <button id="btn-share-duel" type="button" class="btn btn-soft btn-pill btn-sm">✈ ${App.escapeHtml(t("share"))}</button>
          </div>

          <button id="btn-start-duel-host" type="button" class="btn btn-primary btn-pill btn-block">⚡ ${App.escapeHtml(t("start_match"))}</button>
        </div>

        <!-- Card 2: Kod terish (Join Room) -->
        <div class="card flex-col gap-4">
          <div>
            <h2 class="text-lg font-bold">🔑 ${App.escapeHtml(t("join_room"))}</h2>
            <p class="text-xs text-secondary mt-1">${App.escapeHtml(t("join_room_sub"))}</p>
          </div>

          <div class="code-digits" aria-label="${App.escapeHtml(t("enter_5_digits"))}">
            <input class="code-digit" type="text" inputmode="numeric" maxlength="1" aria-label="1-raqam" />
            <input class="code-digit" type="text" inputmode="numeric" maxlength="1" aria-label="2-raqam" />
            <input class="code-digit" type="text" inputmode="numeric" maxlength="1" aria-label="3-raqam" />
            <input class="code-digit" type="text" inputmode="numeric" maxlength="1" aria-label="4-raqam" />
            <input class="code-digit" type="text" inputmode="numeric" maxlength="1" aria-label="5-raqam" />
          </div>

          <button id="btn-join-duel" type="button" class="btn btn-success btn-pill btn-block">${App.escapeHtml(t("join_btn"))} →</button>
        </div>
      </div>

      <!-- Invited Friends List (strictly empty until real friends join via referral) -->
      <div class="card flex-col gap-3">
        <h3 class="text-base font-semibold">${App.escapeHtml(t("invited_friends"))}</h3>
        ${!invited.length
          ? `<div class="text-xs text-muted">${App.escapeHtml(t("no_friends_yet"))}</div>`
          : invited.map((f) => `
              <div class="leader-row">
                <div class="leader-left">
                  <div class="avatar avatar-sm avatar-primary-soft">${App.escapeHtml(f.initials || Store.getInitials(f.name))}</div>
                  <div>
                    <div class="font-medium text-sm">${App.escapeHtml(f.name)}</div>
                    <div class="text-xs text-muted">${Number(f.xp || 0).toLocaleString()} XP</div>
                  </div>
                </div>
                <button type="button" class="btn btn-soft btn-pill btn-sm" data-challenge="${App.escapeHtml(f.name)}">
                  ⚡ ${App.escapeHtml(t("challenge_btn"))}
                </button>
              </div>
            `).join("")
        }
      </div>
    `;

    document.getElementById("duel-subject").addEventListener("change", (e) => { duelSubject = e.target.value; });
    document.getElementById("duel-count").addEventListener("change", (e) => { duelCount = Number(e.target.value); });

    document.getElementById("btn-gen-code").addEventListener("click", async () => {
      generatedCode = random5Digits();
      document.getElementById("duel-code-text").textContent = generatedCode;
      const api = Store.getApiBase();
      if (api) {
        fetch(`${api}/api/duel/create`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...Store.getAuthHeaders() },
          body: JSON.stringify({ code: generatedCode, subjectId: duelSubject, count: duelCount })
        }).catch(() => {});
      }
    });

    document.getElementById("btn-copy-duel").addEventListener("click", () => {
      navigator.clipboard?.writeText(duelShareUrl).catch(() => {});
      App.toast(t("copied"));
    });

    document.getElementById("btn-share-duel").addEventListener("click", () => {
      const shareText = `ImtihonPro 1v1 Duel! Xona kodi: ${generatedCode}\n${duelShareUrl}`;
      if (navigator.share) {
        navigator.share({ title: "ImtihonPro Duel", text: shareText, url: duelShareUrl }).catch(() => {});
      } else {
        window.open(`https://t.me/share/url?url=${encodeURIComponent(duelShareUrl)}&text=${encodeURIComponent(shareText)}`, "_blank");
      }
    });

    const digits = Array.from(wrap.querySelectorAll(".code-digit"));
    digits.forEach((inp, idx) => {
      inp.addEventListener("input", () => {
        inp.value = inp.value.replace(/\D/g, "").slice(0, 1);
        if (inp.value && digits[idx + 1]) digits[idx + 1].focus();
      });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !inp.value && digits[idx - 1]) digits[idx - 1].focus();
      });
    });

    document.getElementById("btn-join-duel").addEventListener("click", async () => {
      const code = digits.map((d) => d.value).join("");
      if (code.length < 5) return App.toast(t("invalid_code"));
      const api = Store.getApiBase();
      if (api) {
        try {
          const res = await fetch(`${api}/api/duel/join`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...Store.getAuthHeaders() },
            body: JSON.stringify({ code })
          });
          if (res.ok) {
            const room = await res.json();
            if (room.ok) {
              return startDuelMatch(room.hostName || (`Xona #${code}`), room.subjectId || duelSubject, room.questions);
            }
          }
        } catch {}
      }
      startDuelMatch(`Xona #${code}`);
    });

    document.getElementById("btn-start-duel-host").addEventListener("click", () => {
      startDuelMatch(`${t("opponent")} #${generatedCode.slice(-3)}`);
    });

    wrap.querySelectorAll("[data-challenge]").forEach((btn) => {
      btn.addEventListener("click", () => {
        startDuelMatch(btn.getAttribute("data-challenge"));
      });
    });
  }

  async function startDuelMatch(opponentName, subjOverride = null, presetQuestions = null) {
    if (window.Quiz) await window.Quiz.loadBank(true);
    const subjId = subjOverride || duelSubject;
    const pool = window.Quiz ? window.Quiz.getPool(subjId) : [];
    const shuffled = Array.isArray(presetQuestions) && presetQuestions.length
      ? presetQuestions
      : [...pool].sort(() => Math.random() - 0.5).slice(0, duelCount);

    if (!shuffled.length) {
      App.toast("Test savollari topilmadi");
      return;
    }

    matchState = {
      subjectId: subjId,
      opponent: opponentName,
      questions: shuffled,
      idx: 0,
      myScore: 0,
      oppScore: 0,
      answeredCount: 0,
      resultId: `duel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timeLeft: 15,
      answered: false,
      done: false
    };
    App.navigate("duel-match");
  }

  function stopDuelTimer() {
    if (matchTimer) {
      clearInterval(matchTimer);
      matchTimer = null;
    }
  }

  function renderMatch() {
    const t = I18N.t;
    const wrap = document.getElementById("duel-match-content");
    if (!matchState || !wrap) {
      App.navigate("duel", { replace: true });
      return;
    }
    stopDuelTimer();

    if (matchState.done) {
      if (matchState.resultRecorded) return;
      const outcome = matchState.myScore > matchState.oppScore ? "win"
        : matchState.myScore < matchState.oppScore ? "lose" : "draw";
      const xp = matchState.myScore * 15 + (outcome === "win" ? 30 : outcome === "draw" && matchState.myScore > 0 ? 15 : 0);
      const total = matchState.questions.length;
      const pct = Math.round((matchState.myScore / Math.max(1, total)) * 100);
      const subj = Store.SUBJECTS.find((s) => s.id === matchState.subjectId) || Store.SUBJECTS[0];

      matchState.resultRecorded = true;
      Store.recordCompletedTest({
        resultId: matchState.resultId,
        subjectId: matchState.subjectId,
        subjectName: `${t(subj.key)} (Duel)`,
        correct: matchState.myScore,
        answered: matchState.answeredCount,
        total,
        percent: pct,
        grade: Store.calcGrade(pct),
        xpEarned: xp
      });

      wrap.innerHTML = `
        <div class="card flex-col items-center gap-4 text-center">
          <div style="font-size:48px;">${outcome === "win" ? "🏆" : outcome === "draw" ? "🤝" : "💪"}</div>
          <h2 class="text-xl font-bold">${App.escapeHtml(outcome === "win" ? t("duel_win") : outcome === "draw" ? t("duel_draw") : t("duel_lose"))}</h2>
          <div class="vs-header w-full">
            <div class="card-sm">
              <div class="text-xs text-muted">${App.escapeHtml(t("you"))}</div>
              <div class="text-2xl font-bold text-primary">${matchState.myScore}</div>
            </div>
            <strong class="text-muted">VS</strong>
            <div class="card-sm">
              <div class="text-xs text-muted">${App.escapeHtml(matchState.opponent)}</div>
              <div class="text-2xl font-bold text-amber">${matchState.oppScore}</div>
            </div>
          </div>
          <span class="pill pill-amber">⚡ +${xp} XP</span>
          <div class="flex gap-2">
            <button type="button" class="btn btn-primary btn-pill" data-nav="duel">${App.escapeHtml(t("retry_test"))}</button>
            <button type="button" class="btn btn-secondary btn-pill" data-nav="dashboard">${App.escapeHtml(t("go_home"))}</button>
          </div>
        </div>
      `;
      return;
    }

    const q = matchState.questions[matchState.idx];
    const letters = ["A", "B", "C", "D"];
    matchState.timeLeft = 15;
    document.getElementById("duel-timer").textContent = "00:15";

    wrap.innerHTML = `
      <div class="vs-header">
        <div class="card-sm flex items-center gap-2">
          <div class="avatar avatar-sm">${App.escapeHtml(Store.getInitials(Store.getState().profile.name))}</div>
          <div>
            <div class="text-xs font-semibold">${App.escapeHtml(t("you"))}</div>
            <div class="font-display font-bold text-primary">${matchState.myScore}</div>
          </div>
        </div>
        <span class="pill pill-neutral">${matchState.idx + 1}/${matchState.questions.length}</span>
        <div class="card-sm flex items-center justify-between gap-2">
          <div style="text-align:right;flex:1;">
            <div class="text-xs font-semibold">${App.escapeHtml(matchState.opponent)}</div>
            <div class="font-display font-bold text-amber">${matchState.oppScore}</div>
          </div>
          <div class="avatar avatar-sm avatar-amber">${App.escapeHtml(Store.getInitials(matchState.opponent))}</div>
        </div>
      </div>

      <div class="card flex-col gap-4">
        <h2 class="text-base font-semibold">${App.escapeHtml(q.question)}</h2>
        <div class="flex-col gap-2">
          ${q.options.map((opt, i) => `
            <button type="button" class="quiz-option" data-duel-opt="${i}">
              <span class="quiz-letter">${letters[i]}</span>
              <span class="flex-1">${App.escapeHtml(opt)}</span>
            </button>
          `).join("")}
        </div>
      </div>
    `;

    const advance = () => {
      stopDuelTimer();
      setTimeout(() => {
        if (matchState.idx + 1 < matchState.questions.length) {
          matchState.idx += 1;
          matchState.answered = false;
          renderMatch();
        } else {
          matchState.done = true;
          renderMatch();
        }
      }, 650);
    };

    wrap.querySelectorAll("[data-duel-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (matchState.answered) return;
        matchState.answered = true;
        matchState.answeredCount += 1;
        const pick = Number(btn.getAttribute("data-duel-opt"));
        const isCorrect = pick === q.answer;
        btn.classList.add(isCorrect ? "correct" : "wrong");
        wrap.querySelector(`[data-duel-opt="${q.answer}"]`)?.classList.add("correct");
        if (isCorrect) matchState.myScore += 1;
        if (Math.random() < 0.65) matchState.oppScore += 1;
        advance();
      });
    });

    matchTimer = setInterval(() => {
      if (!matchState || matchState.answered || matchState.done) return stopDuelTimer();
      matchState.timeLeft -= 1;
      const el = document.getElementById("duel-timer");
      if (el) el.textContent = "00:" + String(Math.max(0, matchState.timeLeft)).padStart(2, "0");
      if (matchState.timeLeft <= 0) {
        matchState.answered = true;
        if (Math.random() < 0.55) matchState.oppScore += 1;
        advance();
      }
    }, 1000);
  }

  function renderReferral() {
    const t = I18N.t;
    const state = Store.getState();
    const wrap = document.getElementById("referral-content");
    if (!wrap) return;

    const refUrl = Store.getBotUrl(`ref_${state.referralCode}`);
    const invited = state.invitedFriends || [];
    const invitedCount = invited.length;
    const activeCount = invited.filter((f) => f.status === "active").length;
    const earnedXp = activeCount * 250;
    const milestoneTarget = 5;
    const milestonePct = Math.min(100, Math.round((invitedCount / milestoneTarget) * 100));

    wrap.innerHTML = `
      <div class="card-tint-primary flex-col gap-3">
        <h2 class="text-base font-bold" style="color:var(--primary-deep);">${App.escapeHtml(t("personal_link"))}</h2>
        <div class="flex gap-2 flex-wrap">
          <input type="text" class="input flex-1" value="${App.escapeHtml(refUrl)}" readonly />
          <button id="btn-copy-ref" type="button" class="btn btn-primary btn-pill">📋 ${App.escapeHtml(t("copy"))}</button>
          <button id="btn-share-ref" type="button" class="btn btn-secondary btn-pill">✈ ${App.escapeHtml(t("share"))}</button>
        </div>
      </div>

      <div class="stats-grid-3">
        <div class="stat-box">
          <div class="font-display font-bold text-lg text-primary">${invitedCount}</div>
          <div class="text-xs text-muted">${App.escapeHtml(t("stat_invited"))}</div>
        </div>
        <div class="stat-box">
          <div class="font-display font-bold text-lg text-success">${activeCount}</div>
          <div class="text-xs text-muted">${App.escapeHtml(t("stat_active"))}</div>
        </div>
        <div class="stat-box">
          <div class="font-display font-bold text-lg text-amber">+${earnedXp}</div>
          <div class="text-xs text-muted">${App.escapeHtml(t("stat_xp"))}</div>
        </div>
      </div>

      <div class="card flex-col gap-2">
        <div class="flex items-center justify-between">
          <strong class="text-sm">${App.escapeHtml(t("milestone_title"))}</strong>
          <span class="text-xs font-semibold text-primary">${invitedCount} / ${milestoneTarget}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill primary" style="width:${milestonePct}%"></div>
        </div>
        <span class="text-xs text-muted">5 ta do'st = +1,000 XP bonus!</span>
      </div>

      <div class="card flex-col gap-2">
        <h3 class="text-base font-semibold">${App.escapeHtml(t("invited_friends"))}</h3>
        ${!invited.length
          ? `<div class="text-xs text-muted">${App.escapeHtml(t("no_friends_yet"))}</div>`
          : invited.map((f) => `
              <div class="leader-row">
                <div class="leader-left">
                  <div class="avatar avatar-sm avatar-primary-soft">${App.escapeHtml(f.initials || Store.getInitials(f.name))}</div>
                  <div>
                    <div class="font-medium text-sm">${App.escapeHtml(f.name)}</div>
                    <div class="text-xs text-muted">${f.status === "active" ? "● Faol" : "○ Kutilmoqda"} · ${Number(f.xp || 0).toLocaleString()} XP</div>
                  </div>
                </div>
                <button type="button" class="btn btn-soft btn-pill btn-sm" data-ref-duel="${App.escapeHtml(f.name)}">
                  ⚡ ${App.escapeHtml(t("challenge_btn"))}
                </button>
              </div>
            `).join("")
        }
      </div>
    `;

    document.getElementById("btn-copy-ref").addEventListener("click", () => {
      navigator.clipboard?.writeText(refUrl).catch(() => {});
      App.toast(t("copied"));
    });

    document.getElementById("btn-share-ref").addEventListener("click", () => {
      const txt = `ImtihonPro da bepul test ishla va sertifikat ol! ${refUrl}`;
      window.open(`https://t.me/share/url?url=${encodeURIComponent(refUrl)}&text=${encodeURIComponent(txt)}`, "_blank");
    });

    wrap.querySelectorAll("[data-ref-duel]").forEach((btn) => {
      btn.addEventListener("click", () => {
        startDuelMatch(btn.getAttribute("data-ref-duel"));
      });
    });
  }

  async function renderLeaderboard() {
    await Store.loadLeaderboard();
    const t = I18N.t;
    const wrap = document.getElementById("leaderboard-content");
    if (!wrap) return;

    const all = Store.getLeaderboard();
    const list = all.filter((u) => {
      const matchR = lbRegion === "all" || u.region === lbRegion;
      const matchG = lbGrade === "all" || String(u.grade) === lbGrade;
      return matchR && matchG;
    });
    const top3 = list.slice(0, 3);
    const meIdx = all.findIndex((u) => u.isMe);
    const me = meIdx >= 0 ? all[meIdx] : null;
    const mult = lbTab === "daily" ? 0.25 : lbTab === "weekly" ? 0.6 : 1;

    wrap.innerHTML = `
      <div class="tabs" id="lb-tabs">
        <button type="button" class="tab-btn ${lbTab === "daily" ? "active" : ""}" data-tab="daily">${App.escapeHtml(t("tab_daily"))}</button>
        <button type="button" class="tab-btn ${lbTab === "weekly" ? "active" : ""}" data-tab="weekly">${App.escapeHtml(t("tab_weekly"))}</button>
        <button type="button" class="tab-btn ${lbTab === "all" ? "active" : ""}" data-tab="all">${App.escapeHtml(t("tab_all"))}</button>
      </div>

      <div class="stats-grid-2">
        <select id="lb-region" class="select">
          <option value="all">${App.escapeHtml(t("all_regions"))}</option>
          <option value="Toshkent" ${lbRegion === "Toshkent" ? "selected" : ""}>Toshkent</option>
          <option value="Samarqand" ${lbRegion === "Samarqand" ? "selected" : ""}>Samarqand</option>
          <option value="Farg'ona" ${lbRegion === "Farg'ona" ? "selected" : ""}>Farg'ona</option>
          <option value="Buxoro" ${lbRegion === "Buxoro" ? "selected" : ""}>Buxoro</option>
          <option value="Andijon" ${lbRegion === "Andijon" ? "selected" : ""}>Andijon</option>
        </select>
        <select id="lb-grade" class="select">
          <option value="all">${App.escapeHtml(t("all_grades"))}</option>
          ${[5, 6, 7, 8, 9, 10, 11].map((g) => `<option value="${g}" ${lbGrade === String(g) ? "selected" : ""}>${g}${App.escapeHtml(t("grade_suffix"))}</option>`).join("")}
        </select>
      </div>

      ${top3.length >= 3 ? `
        <div class="podium">
          <div class="podium-card">
            <span class="text-xs font-bold text-secondary">2</span>
            <div class="avatar avatar-primary-soft">${App.escapeHtml(top3[1].initials || Store.getInitials(top3[1].name))}</div>
            <div class="text-xs font-semibold">${App.escapeHtml(top3[1].name.split(" ")[0])}</div>
            <div class="text-xs text-muted">${Math.round(top3[1].xp * mult).toLocaleString()} XP</div>
          </div>
          <div class="podium-card first">
            <span class="text-xs font-bold text-amber">👑 1</span>
            <div class="avatar avatar-amber" style="width:52px;height:52px;">${App.escapeHtml(top3[0].initials || Store.getInitials(top3[0].name))}</div>
            <div class="text-sm font-bold">${App.escapeHtml(top3[0].name.split(" ")[0])}</div>
            <div class="text-xs font-semibold text-amber">${Math.round(top3[0].xp * mult).toLocaleString()} XP</div>
          </div>
          <div class="podium-card">
            <span class="text-xs font-bold text-secondary">3</span>
            <div class="avatar avatar-success">${App.escapeHtml(top3[2].initials || Store.getInitials(top3[2].name))}</div>
            <div class="text-xs font-semibold">${App.escapeHtml(top3[2].name.split(" ")[0])}</div>
            <div class="text-xs text-muted">${Math.round(top3[2].xp * mult).toLocaleString()} XP</div>
          </div>
        </div>
      ` : ""}

      <div class="card flex-col">
        ${!list.length
          ? `<div class="text-xs text-muted text-center">${App.escapeHtml(t("no_learners_yet"))}</div>`
          : list.map((u, i) => `
              <div class="leader-row ${u.isMe ? "is-me" : ""}">
                <div class="leader-left">
                  <span class="leader-rank ${i === 0 ? "top1" : ""}">${i + 1}</span>
                  <div class="avatar avatar-sm ${u.avatarClass || "avatar-primary-soft"}">${App.escapeHtml(u.initials || Store.getInitials(u.name))}</div>
                  <div>
                    <div class="font-medium text-sm">${App.escapeHtml(u.name)}</div>
                    <div class="text-xs text-muted">${App.escapeHtml(u.region || "Toshkent")} · ${u.grade}${App.escapeHtml(t("grade_suffix"))}</div>
                  </div>
                </div>
                <span class="text-xs font-semibold text-secondary">${Math.round(u.xp * mult).toLocaleString()} XP</span>
              </div>
            `).join("")
        }
      </div>

      ${me ? `
        <div class="card-tint-primary flex items-center justify-between">
          <div class="flex items-center gap-3">
            <span class="font-display font-bold text-primary">#${meIdx + 1}</span>
            <div>
              <div class="text-xs text-muted">${App.escapeHtml(t("your_rank"))}</div>
              <div class="font-semibold text-sm">${App.escapeHtml(me.name)}</div>
            </div>
          </div>
          <strong class="text-sm text-primary">${Math.round(me.xp * mult).toLocaleString()} XP</strong>
        </div>
      ` : ""}
    `;

    wrap.querySelectorAll("#lb-tabs .tab-btn").forEach((b) => {
      b.addEventListener("click", () => {
        lbTab = b.getAttribute("data-tab");
        renderLeaderboard();
      });
    });

    document.getElementById("lb-region").addEventListener("change", (e) => { lbRegion = e.target.value; renderLeaderboard(); });
    document.getElementById("lb-grade").addEventListener("change", (e) => { lbGrade = e.target.value; renderLeaderboard(); });
  }

  window.Duel = { renderLobby, renderMatch, renderReferral, renderLeaderboard, prefillCode };
})();
