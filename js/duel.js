/* ==========================================================================
   ImtihonPro — live 10-player Duel rooms and referrals,
   Referral System & Leaderboard (Zero fake data)
   Pure Vanilla JS | Zero dependencies
   ========================================================================== */
(function () {
  let generatedCode = "";
  let duelSubject = "matematika";
  let duelCount = 5;
  let matchState = null;
  let matchTimer = null;
  let roomTimer = null;
  let roomPolling = false;
  let activeRoom = null;
  let isRoomHost = false;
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

  async function roomRequest(route, body) {
    const api = Store.getApiBase();
    if (!api) throw new Error("Duel serveri sozlanmagan.");
    const response = await fetch(`${api}/api/duel/${route}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...Store.getAuthHeaders() },
      body: JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || "Xona bilan bog'lanib bo'lmadi.");
    return result;
  }

  function stopRoomPolling() {
    if (roomTimer) clearInterval(roomTimer);
    roomTimer = null;
  }

  function roomShareUrl(code) {
    return Store.getBotUrl(`duel_${code}`);
  }

  function renderRoom(room) {
    const status = document.getElementById("duel-room-state");
    const start = document.getElementById("btn-start-duel-host");
    if (!status || !room) return;
    status.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <strong class="text-sm">${room.status === "waiting" ? "🟢 Kutish xonasi" : "⚡ O'yin boshlandi"}</strong>
        <span class="pill pill-neutral">${room.players.length}/10 o'yinchi</span>
      </div>
      <div class="flex-col gap-2 mt-2">
        ${room.players.map((player, index) => `
          <div class="leader-row">
            <div class="leader-left"><span class="leader-rank">${index + 1}</span><strong class="text-sm">${App.escapeHtml(player.name)}</strong></div>
            <span class="text-xs text-muted">${player.submittedAt ? "Javob yuborildi" : "Kutmoqda"}</span>
          </div>
        `).join("")}
      </div>`;
    if (start) {
      start.disabled = !isRoomHost || room.status !== "waiting" || room.players.length < 2;
      start.textContent = !isRoomHost ? "Xona egasi boshlashini kuting" :
        room.players.length < 2 ? "⚡ Kamida 2 o'yinchi kerak" : "⚡ Boshlash";
    }
  }

  async function pollRoom() {
    if (!activeRoom || !document.getElementById("screen-duel").classList.contains("active") &&
        !document.getElementById("screen-duel-match").classList.contains("active") || roomPolling) return;
    roomPolling = true;
    try {
      const result = await roomRequest(isRoomHost ? "create" : "join", {
        action: "status",
        code: activeRoom.code
      });
      activeRoom = { ...result.room, code: activeRoom.code };
      if (activeRoom.status === "waiting") renderRoom(activeRoom);
      if (activeRoom.status === "started" && !matchState) {
        stopRoomPolling();
        startDuelMatch(activeRoom);
      } else if (activeRoom.status === "started" && matchState &&
          document.getElementById("screen-duel").classList.contains("active") && !matchState.waitingForResults) {
        App.navigate("duel-match", { replace: true });
      } else if (activeRoom.status === "finished") {
        stopRoomPolling();
        if (matchState) {
          matchState.results = activeRoom.results;
          matchState.done = true;
          App.navigate("duel-match", { replace: true });
        } else {
          showPodium(activeRoom.results);
        }
      } else if (matchState && activeRoom.status === "started") {
        const me = activeRoom.players.find((player) => player.id === Store.getState().profile.id);
        if (me && me.submittedAt) {
          matchState.waitingForResults = true;
          renderMatch();
        }
      }
    } catch (error) {
      console.warn("Duel room refresh failed:", error.message);
    } finally {
      roomPolling = false;
    }
  }

  function startRoomPolling() {
    stopRoomPolling();
    pollRoom();
    roomTimer = setInterval(pollRoom, 2500);
  }

  function renderLobby() {
    const t = I18N.t;
    const state = Store.getState();
    const wrap = document.getElementById("duel-lobby-content");
    if (!wrap) return;
    if (activeRoom && activeRoom.status === "finished") {
      activeRoom = null;
      matchState = null;
      isRoomHost = false;
    }
    if (!generatedCode) generatedCode = random5Digits();
    const invited = state.invitedFriends || [];

    wrap.innerHTML = `
      <div class="card flex-col gap-4">
        <div>
          <h2 class="text-lg font-bold">🎯 10 o'yinchilik jonli xona</h2>
          <p class="text-xs text-secondary mt-1">Faqat haqiqiy foydalanuvchilar qatnashadi. Xonada botlar bo'lmaydi.</p>
        </div>
        <div class="card flex-col gap-4">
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
          <div class="room-code-display" id="duel-code-text">${activeRoom ? activeRoom.code : generatedCode}</div>
          <div class="flex flex-wrap gap-2">
            <button id="btn-gen-code" type="button" class="btn btn-primary btn-pill btn-sm">${activeRoom ? "↻ Yangi xona kodi" : "➕ Xona yaratish"}</button>
            <button id="btn-copy-duel" type="button" class="btn btn-soft btn-pill btn-sm" ${activeRoom ? "" : "disabled"}>📋 ${App.escapeHtml(t("copy"))}</button>
            <button id="btn-share-duel" type="button" class="btn btn-soft btn-pill btn-sm" ${activeRoom ? "" : "disabled"}>✈ ${App.escapeHtml(t("share"))}</button>
          </div>
          <div id="duel-room-state" class="card-sm flex-col gap-2">${activeRoom ? "" : "Xona yaratib, do'stlaringizga 5 xonali kodni yuboring."}</div>
          <button id="btn-start-duel-host" type="button" class="btn btn-primary btn-pill btn-block" ${activeRoom ? "" : "disabled"}>⚡ Boshlash</button>
        </div>
        <div class="card flex-col gap-4">
          <h2 class="text-lg font-bold">🔑 Mavjud xonaga qo'shilish</h2>
          <div class="code-digits" aria-label="${App.escapeHtml(t("enter_5_digits"))}">
            <input class="code-digit" type="text" inputmode="numeric" maxlength="1" aria-label="1-raqam" />
            <input class="code-digit" type="text" inputmode="numeric" maxlength="1" aria-label="2-raqam" />
            <input class="code-digit" type="text" inputmode="numeric" maxlength="1" aria-label="3-raqam" />
            <input class="code-digit" type="text" inputmode="numeric" maxlength="1" aria-label="4-raqam" />
            <input class="code-digit" type="text" inputmode="numeric" maxlength="1" aria-label="5-raqam" />
          </div>
          <button id="btn-join-duel" type="button" class="btn btn-success btn-pill btn-block">${App.escapeHtml(t("join_btn"))} →</button>
          <span id="duel-room-error" class="text-xs text-danger" aria-live="polite"></span>
        </div>
      </div>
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
              </div>
            `).join("")
        }
      </div>
    `;

    document.getElementById("duel-subject").addEventListener("change", (e) => { duelSubject = e.target.value; });
    document.getElementById("duel-count").addEventListener("change", (e) => { duelCount = Number(e.target.value); });

    document.getElementById("btn-gen-code").addEventListener("click", async () => {
      const button = document.getElementById("btn-gen-code");
      button.disabled = true;
      try {
        generatedCode = random5Digits();
        const result = await roomRequest("create", { action: "create", code: generatedCode, subjectId: duelSubject, count: duelCount });
        activeRoom = { ...result.room, code: generatedCode };
        isRoomHost = true;
        matchState = null;
        renderLobby();
        startRoomPolling();
      } catch (error) {
        document.getElementById("duel-room-error").textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });

    document.getElementById("btn-copy-duel").addEventListener("click", async () => {
      if (!activeRoom) return;
      await copyText(`${activeRoom.code}\n${roomShareUrl(activeRoom.code)}`);
    });

    document.getElementById("btn-share-duel").addEventListener("click", () => {
      if (!activeRoom) return;
      const shareText = `ImtihonPro Duel! Xona kodi: ${activeRoom.code}\n${roomShareUrl(activeRoom.code)}`;
      if (navigator.share) {
        navigator.share({ title: "ImtihonPro Duel", text: shareText, url: roomShareUrl(activeRoom.code) }).catch(() => {});
      } else {
        window.open(`https://t.me/share/url?url=${encodeURIComponent(roomShareUrl(activeRoom.code))}&text=${encodeURIComponent(shareText)}`, "_blank");
      }
    });

    const digits = Array.from(wrap.querySelectorAll(".code-digit"));
    digits.forEach((inp, idx) => {
      inp.addEventListener("input", () => {
        const value = inp.value.replace(/\D/g, "");
        if (value.length > 1) {
          value.slice(0, 5).split("").forEach((digit, index) => { if (digits[index]) digits[index].value = digit; });
          digits[Math.min(value.length, 5) - 1].focus();
          return;
        }
        inp.value = value.slice(-1);
        if (inp.value && digits[idx + 1]) digits[idx + 1].focus();
      });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !inp.value && digits[idx - 1]) digits[idx - 1].focus();
      });
      inp.addEventListener("paste", (e) => {
        const value = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 5);
        if (!value) return;
        e.preventDefault();
        value.split("").forEach((digit, index) => { if (digits[index]) digits[index].value = digit; });
        digits[Math.min(value.length, 5) - 1].focus();
      });
    });

    document.getElementById("btn-join-duel").addEventListener("click", async () => {
      const code = digits.map((d) => d.value).join("");
      if (code.length < 5) return App.toast(t("invalid_code"));
      try {
        const result = await roomRequest("join", { action: "join", code });
        activeRoom = { ...result.room, code };
        isRoomHost = false;
        document.getElementById("duel-room-error").textContent = "";
        renderRoom(activeRoom);
        startRoomPolling();
      } catch (error) {
        document.getElementById("duel-room-error").textContent = error.message;
      }
    });

    document.getElementById("btn-start-duel-host").addEventListener("click", async () => {
      if (!activeRoom || !isRoomHost) return;
      try {
        const result = await roomRequest("create", { action: "start", code: activeRoom.code });
        activeRoom = { ...result.room, code: activeRoom.code };
        renderRoom(activeRoom);
      } catch (error) {
        document.getElementById("duel-room-error").textContent = error.message;
      }
    });

    if (activeRoom) {
      renderRoom(activeRoom);
      startRoomPolling();
    } else stopRoomPolling();
  }

  function startDuelMatch(room) {
    if (!room.questions || !room.questions.length) return App.toast("Xonada test savollari topilmadi.");
    activeRoom = room;
    matchState = {
      roomCode: activeRoom.code,
      subjectId: activeRoom.subjectId || duelSubject,
      questions: room.questions,
      answers: [],
      idx: 0,
      answeredCount: 0,
      timeLeft: 15,
      answered: false,
      done: false,
      waitingForResults: false,
      results: room.results || null
    };
    App.navigate("duel-match");
    startRoomPolling();
  }

  function stopDuelTimer() {
    if (matchTimer) {
      clearInterval(matchTimer);
      matchTimer = null;
    }
  }

  async function copyText(value) {
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(value);
      else {
        const area = document.createElement("textarea");
        area.value = value;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        const copied = document.execCommand("copy");
        area.remove();
        if (!copied) throw new Error("Clipboard access denied");
      }
      App.toast(I18N.t("copied"));
    } catch (error) {
      console.warn("Clipboard copy failed:", error.message);
      App.toast("Nusxalab bo'lmadi. Havolani belgilang va qo'lda nusxalang.");
    }
  }

  function showPodium(results) {
    const wrap = document.getElementById("duel-match-content");
    if (!wrap || !Array.isArray(results)) return;
    wrap.innerHTML = `
      <div class="card flex-col gap-3">
        <h2 class="text-xl font-bold text-center">🏆 Yakuniy reyting</h2>
        ${results.map((player) => `
          <div class="leader-row">
            <div class="leader-left"><span class="leader-rank ${player.place === 1 ? "top1" : ""}">${player.place}</span>
              <strong class="text-sm">${App.escapeHtml(player.name)}</strong>
            </div>
            <span class="text-sm font-semibold">${player.score} to'g'ri · +${player.xp} XP</span>
          </div>
        `).join("")}
        <button type="button" class="btn btn-primary btn-pill" data-nav="duel">Yangi xona</button>
      </div>`;
  }

  function renderMatch() {
    const wrap = document.getElementById("duel-match-content");
    if (!matchState || !wrap) {
      App.navigate("duel", { replace: true });
      return;
    }
    stopDuelTimer();

    if (matchState.done && matchState.results) {
      const currentId = String(Store.getState().profile.id);
      const me = matchState.results.find((player) => String(player.id) === currentId);
      if (me && !matchState.resultRecorded) {
        const total = matchState.questions.length;
        const percent = Math.round(me.score / Math.max(1, total) * 100);
        const subject = Store.SUBJECTS.find((item) => item.id === matchState.subjectId) || Store.SUBJECTS[0];
        Store.recordCompletedTest({
          resultId: `duel-${matchState.roomCode}`,
          subjectId: matchState.subjectId,
          subjectName: `${I18N.t(subject.key)} (Duel)`,
          correct: me.score,
          answered: matchState.answers.filter((answer) => answer !== null).length,
          total,
          percent,
          grade: Store.calcGrade(percent),
          xpEarned: me.xp
        });
        matchState.resultRecorded = true;
      }
      showPodium(matchState.results);
      return;
    }

    if (matchState.waitingForResults) {
      wrap.innerHTML = `<div class="card flex-col items-center gap-3 text-center">
        <div class="text-xl">⏳</div><h2 class="text-lg font-bold">Javoblar qabul qilindi</h2>
        <p class="text-sm text-secondary">Barcha haqiqiy o'yinchilar tugatishi bilan reyting va XP beriladi.</p>
        <div id="duel-room-state" class="w-full"></div>
      </div>`;
      return;
    }

    const q = matchState.questions[matchState.idx];
    if (!q) return;
    const letters = ["A", "B", "C", "D"];
    matchState.timeLeft = 15;
    document.getElementById("duel-timer").textContent = "00:15";
    wrap.innerHTML = `
      <div class="card-sm flex items-center justify-between">
        <span>${matchState.idx + 1}/${matchState.questions.length}</span>
        <span>${activeRoom ? activeRoom.players.length : 0} haqiqiy o'yinchi</span>
      </div>
      <div class="card flex-col gap-4">
        <h2 class="text-base font-semibold">${App.escapeHtml(q.question)}</h2>
        <div class="flex-col gap-2">${q.options.map((option, index) => `
          <button type="button" class="quiz-option" data-duel-opt="${index}">
            <span class="quiz-letter">${letters[index]}</span><span class="flex-1">${App.escapeHtml(option)}</span>
          </button>`).join("")}</div>
      </div>`;

    const advance = () => {
      stopDuelTimer();
      setTimeout(() => {
        if (matchState.idx + 1 < matchState.questions.length) {
          matchState.idx += 1;
          matchState.answered = false;
          renderMatch();
        } else {
          submitDuelAnswers();
        }
      }, 250);
    };

    wrap.querySelectorAll("[data-duel-opt]").forEach((button) => {
      button.addEventListener("click", () => {
        if (matchState.answered) return;
        matchState.answered = true;
        matchState.answeredCount += 1;
        matchState.answers[matchState.idx] = Number(button.getAttribute("data-duel-opt"));
        button.classList.add("selected");
        advance();
      });
    });

    matchTimer = setInterval(() => {
      if (!matchState || matchState.answered || matchState.done) return stopDuelTimer();
      matchState.timeLeft -= 1;
      const timer = document.getElementById("duel-timer");
      if (timer) timer.textContent = "00:" + String(Math.max(0, matchState.timeLeft)).padStart(2, "0");
      if (matchState.timeLeft <= 0) {
        matchState.answered = true;
        matchState.answers[matchState.idx] = null;
        advance();
      }
    }, 1000);
  }

  async function submitDuelAnswers() {
    if (!matchState || matchState.waitingForResults) return;
    matchState.waitingForResults = true;
    renderMatch();
    try {
      const result = await roomRequest("join", {
        action: "submit",
        code: matchState.roomCode,
        answers: matchState.answers
      });
      activeRoom = { ...result.room, code: matchState.roomCode };
      if (activeRoom.status === "finished") {
        matchState.results = activeRoom.results;
        matchState.done = true;
        matchState.waitingForResults = false;
        stopRoomPolling();
        renderMatch();
      }
    } catch (error) {
      matchState.waitingForResults = false;
      App.toast(error.message);
      renderMatch();
    }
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
              </div>
            `).join("")
        }
      </div>
    `;

    document.getElementById("btn-copy-ref").addEventListener("click", () => copyText(refUrl));

    document.getElementById("btn-share-ref").addEventListener("click", () => {
      const txt = `ImtihonPro da bepul test ishla va sertifikat ol! ${refUrl}`;
      window.open(`https://t.me/share/url?url=${encodeURIComponent(refUrl)}&text=${encodeURIComponent(txt)}`, "_blank");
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
