/* ==========================================================================
   ImtihonPro — Quiz Engine (Timed Exam, Practice Mode, Auto-save, Error Review)
   Pure Vanilla JS | Zero dependencies
   ========================================================================== */
(function () {
  const TESTS_URL = "data/tests.json";
  let questionBank = null;
  let preferredMode = "timed"; // timed | practice
  let timerInterval = null;
  let antiCheatBound = false;

  const FALLBACK_BANK = {
    matematika: [
      { id: "fb-m1", grade: [9], difficulty: "easy", question: "To'g'ri burchakli uchburchakning katetlari 6 sm va 8 sm. Gipotenuza necha sm?", options: ["9 sm", "10 sm", "12 sm", "14 sm"], answer: 1, explanation: "Pifagor teoremasiga ko'ra c² = 6² + 8² = 100, c = 10 sm." },
      { id: "fb-m2", grade: [9], difficulty: "easy", question: "3x + 7 = 22 bo'lsa, 2x - 1 nechaga teng?", options: ["7", "8", "9", "11"], answer: 2, explanation: "3x = 15 → x = 5 → 2·5 - 1 = 9." }
    ]
  };

  async function loadBank() {
    if (questionBank) return questionBank;
    try {
      const res = await fetch(TESTS_URL + "?t=" + Date.now());
      if (res.ok) {
        const json = await res.json();
        questionBank = json.subjects || FALLBACK_BANK;
      } else {
        questionBank = FALLBACK_BANK;
      }
    } catch {
      questionBank = FALLBACK_BANK;
    }
    return questionBank;
  }

  function getPool(subjectId) {
    const base = (questionBank && questionBank[subjectId]) || [];
    const custom = (Store.getState().adminQuestions || []).filter((q) => q.subjectId === subjectId);
    return [...custom, ...base];
  }

  function getQuestionCount(subjectId) {
    const pool = getPool(subjectId);
    return pool.length || 5;
  }

  function setPreferredMode(mode) {
    preferredMode = mode === "practice" ? "practice" : "timed";
  }

  function renderSetup(subjectId) {
    const t = I18N.t;
    const subj = Store.SUBJECTS.find((s) => s.id === (subjectId || Store.getState().selectedSubject)) || Store.SUBJECTS[0];
    Store.getState().selectedSubject = subj.id;
    Store.saveState();

    const wrap = document.getElementById("test-setup-content");
    if (!wrap) return;

    const totalAvail = getQuestionCount(subj.id);
    wrap.innerHTML = `
      <div class="card flex items-center gap-3">
        <div class="icon-box icon-box-primary" style="font-weight:700;font-size:18px;">${subj.code}</div>
        <div>
          <h2 class="text-lg font-bold">${t(subj.key)}</h2>
          <div class="text-xs text-secondary">${totalAvail} ${t("questions_label")} · ${Store.getRoleLabel()}</div>
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h3 class="text-base font-semibold">${t("test_mode")}</h3>
        <div class="stats-grid-2">
          <button type="button" class="template-card js-setup-mode ${preferredMode === "timed" ? "selected" : ""}" data-mode="timed">
            <strong class="text-sm">⏱ ${t("mode_timed")}</strong>
            <span class="text-xs text-secondary">${t("mode_timed_sub")}</span>
          </button>
          <button type="button" class="template-card js-setup-mode ${preferredMode === "practice" ? "selected" : ""}" data-mode="practice">
            <strong class="text-sm">💡 ${t("mode_practice")}</strong>
            <span class="text-xs text-secondary">${t("mode_practice_sub")}</span>
          </button>
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h3 class="text-base font-semibold">${t("difficulty")}</h3>
        <div class="grade-pills" id="setup-diff-pills">
          <button type="button" class="grade-pill selected" data-diff="all">${t("diff_all")}</button>
          <button type="button" class="grade-pill" data-diff="easy">${t("diff_easy")}</button>
          <button type="button" class="grade-pill" data-diff="medium">${t("diff_medium")}</button>
          <button type="button" class="grade-pill" data-diff="hard">${t("diff_hard")}</button>
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h3 class="text-base font-semibold">${t("q_count")}</h3>
        <div class="grade-pills" id="setup-count-pills">
          <button type="button" class="grade-pill selected" data-count="5">5</button>
          <button type="button" class="grade-pill" data-count="10">10</button>
          <button type="button" class="grade-pill" data-count="15">15</button>
        </div>
      </div>

      <button id="btn-launch-quiz" type="button" class="btn btn-primary btn-pill btn-lg btn-block">
        ${t("start_quiz")} →
      </button>
    `;

    let selectedDiff = "all";
    let selectedCount = 5;

    wrap.querySelectorAll(".js-setup-mode").forEach((btn) => {
      btn.addEventListener("click", () => {
        preferredMode = btn.getAttribute("data-mode");
        wrap.querySelectorAll(".js-setup-mode").forEach((b) => b.classList.toggle("selected", b === btn));
      });
    });

    wrap.querySelectorAll("#setup-diff-pills .grade-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedDiff = btn.getAttribute("data-diff");
        wrap.querySelectorAll("#setup-diff-pills .grade-pill").forEach((b) => b.classList.toggle("selected", b === btn));
      });
    });

    wrap.querySelectorAll("#setup-count-pills .grade-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedCount = Number(btn.getAttribute("data-count"));
        wrap.querySelectorAll("#setup-count-pills .grade-pill").forEach((b) => b.classList.toggle("selected", b === btn));
      });
    });

    document.getElementById("btn-launch-quiz").addEventListener("click", () => {
      startQuiz(subj.id, preferredMode, selectedCount, selectedDiff);
    });
  }

  async function startQuiz(subjectId, mode = "timed", count = 5, diff = "all") {
    await loadBank();
    let pool = getPool(subjectId);
    if (!pool.length) {
      pool = Object.values(questionBank || FALLBACK_BANK).flat();
    }

    if (diff !== "all") {
      const byDiff = pool.filter((q) => q.difficulty === diff);
      if (byDiff.length) pool = byDiff;
    }

    // Prioritize user's grade if school student
    const state = Store.getState();
    if (state.profile.role === "school") {
      const byGrade = pool.filter((q) => Array.isArray(q.grade) && q.grade.includes(state.profile.grade));
      if (byGrade.length >= 3) {
        const rest = pool.filter((q) => !byGrade.includes(q));
        pool = [...byGrade, ...rest];
      }
    }

    // Shuffle & slice
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const chosen = shuffled.slice(0, Math.min(count, shuffled.length));

    state.activeQuiz = {
      subjectId,
      mode,
      questions: chosen,
      answers: {}, // index -> option index
      current: 0,
      secondsLeft: mode === "timed" ? chosen.length * 45 : 0,
      startedAt: Date.now(),
      tabSwitches: 0,
      finished: false
    };
    Store.saveState();

    bindAntiCheat();
    App.navigate("quiz");
  }

  function bindAntiCheat() {
    if (antiCheatBound) return;
    antiCheatBound = true;
    document.addEventListener("visibilitychange", () => {
      const q = Store.getState().activeQuiz;
      if (!q || q.finished || q.mode !== "timed" || !document.hidden) return;
      q.tabSwitches = (q.tabSwitches || 0) + 1;
      Store.getState().antiCheatFlags.unshift({
        id: "ac-" + Date.now(),
        user: Store.getState().profile.name,
        subject: q.subjectId,
        reason: `Tab switch (${q.tabSwitches}x)`,
        time: new Date().toLocaleTimeString().slice(0, 5)
      });
      Store.saveState();
      App.toast(I18N.t("anti_cheat_warn"));
    });
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function formatTime(sec) {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function startTimer() {
    stopTimer();
    const timerEl = document.getElementById("quiz-timer");
    const quiz = Store.getState().activeQuiz;
    if (!quiz || quiz.mode !== "timed") {
      if (timerEl) timerEl.textContent = "💡 " + I18N.t("mode_practice");
      return;
    }
    if (timerEl) timerEl.textContent = formatTime(quiz.secondsLeft);
    timerInterval = setInterval(() => {
      const active = Store.getState().activeQuiz;
      if (!active || active.finished) return stopTimer();
      active.secondsLeft -= 1;
      if (timerEl) timerEl.textContent = formatTime(active.secondsLeft);
      if (active.secondsLeft <= 0) {
        stopTimer();
        finishQuiz();
      }
      if (active.secondsLeft % 5 === 0) Store.saveState();
    }, 1000);
  }

  function renderActive() {
    const state = Store.getState();
    const quiz = state.activeQuiz;
    const t = I18N.t;
    const wrap = document.getElementById("quiz-content");
    if (!quiz || !quiz.questions.length || !wrap) {
      App.navigate("catalog", { replace: true });
      return;
    }

    const subj = Store.SUBJECTS.find((s) => s.id === quiz.subjectId) || Store.SUBJECTS[0];
    document.getElementById("quiz-subject-title").textContent = t(subj.key);

    startTimer();

    const qIdx = quiz.current;
    const item = quiz.questions[qIdx];
    const total = quiz.questions.length;
    const picked = quiz.answers[qIdx];
    const showExplain = quiz.mode === "practice" && picked !== undefined;
    const pct = Math.round(((qIdx + 1) / total) * 100);
    const letters = ["A", "B", "C", "D"];

    wrap.innerHTML = `
      <div class="flex-col gap-2">
        <div class="flex items-center justify-between text-xs font-semibold text-secondary">
          <span>${qIdx + 1} / ${total}</span>
          <span>${pct}%</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill primary" style="width:${pct}%"></div>
        </div>
      </div>

      <div class="card flex-col gap-4">
        <div class="flex items-center justify-between gap-2">
          <span class="pill pill-primary">${item.difficulty || "medium"}</span>
          <button id="btn-report-q" type="button" class="text-xs font-semibold text-muted">⚑ ${t("report_error")}</button>
        </div>

        <h2 class="text-base font-semibold" style="line-height:1.5;">${App.escapeHtml(item.question)}</h2>
        ${item.image ? `<img src="${App.escapeHtml(item.image)}" alt="" style="max-width:100%;border-radius:12px;" />` : ""}

        <div class="flex-col gap-2">
          ${item.options.map((opt, idx) => {
            let cls = "quiz-option";
            if (showExplain) {
              cls += " locked";
              if (idx === item.answer) cls += " correct";
              else if (idx === picked) cls += " wrong";
            } else if (idx === picked) {
              cls += " selected";
            }
            return `
              <button type="button" class="${cls}" data-pick="${idx}" ${showExplain ? "disabled" : ""}>
                <span class="quiz-letter">${letters[idx]}</span>
                <span class="flex-1">${App.escapeHtml(opt)}</span>
              </button>
            `;
          }).join("")}
        </div>

        ${showExplain ? `
          <div class="explanation-box">
            <strong>💡 ${t("explanation")}:</strong> ${App.escapeHtml(item.explanation || "")}
          </div>
        ` : ""}
      </div>

      <!-- Question Jump Dots -->
      <div class="card-sm flex-col gap-2">
        <div class="text-xs font-semibold text-secondary">${t("question_list")}</div>
        <div class="quiz-nav-grid">
          ${quiz.questions.map((_, i) => {
            let cls = "q-dot";
            if (i === qIdx) cls += " current";
            if (quiz.answers[i] !== undefined) {
              if (quiz.mode === "practice") {
                cls += quiz.answers[i] === quiz.questions[i].answer ? " correct" : " wrong";
              } else {
                cls += " answered";
              }
            }
            return `<button type="button" class="${cls}" data-jump="${i}">${i + 1}</button>`;
          }).join("")}
        </div>
      </div>

      <!-- Navigation Footer -->
      <div class="flex items-center justify-between gap-3">
        <button id="btn-q-prev" type="button" class="btn btn-secondary btn-pill" ${qIdx === 0 ? "disabled" : ""}>
          ← ${t("prev_q")}
        </button>
        ${qIdx < total - 1
          ? `<button id="btn-q-next" type="button" class="btn btn-primary btn-pill">${t("next_q")} →</button>`
          : `<button id="btn-q-finish" type="button" class="btn btn-success btn-pill">${t("finish_quiz")} ✓</button>`
        }
      </div>
    `;

    wrap.querySelectorAll("[data-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        quiz.answers[qIdx] = Number(btn.getAttribute("data-pick"));
        Store.saveState();
        renderActive();
      });
    });

    wrap.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        quiz.current = Number(btn.getAttribute("data-jump"));
        Store.saveState();
        renderActive();
      });
    });

    document.getElementById("btn-q-prev")?.addEventListener("click", () => {
      if (quiz.current > 0) {
        quiz.current -= 1;
        Store.saveState();
        renderActive();
      }
    });

    document.getElementById("btn-q-next")?.addEventListener("click", () => {
      if (quiz.current < total - 1) {
        quiz.current += 1;
        Store.saveState();
        renderActive();
      }
    });

    document.getElementById("btn-q-finish")?.addEventListener("click", finishQuiz);

    document.getElementById("btn-report-q")?.addEventListener("click", () => {
      const note = prompt(t("report_placeholder"));
      if (!note) return;
      Store.getState().reports.unshift({
        id: "rep-" + Date.now(),
        questionId: item.id,
        question: item.question,
        subject: quiz.subjectId,
        note,
        user: Store.getState().profile.name,
        status: "open",
        date: new Date().toISOString().slice(0, 10)
      });
      Store.saveState();
      App.toast(t("report_sent"));
    });
  }

  function finishQuiz() {
    stopTimer();
    const state = Store.getState();
    const quiz = state.activeQuiz;
    if (!quiz) return;
    quiz.finished = true;

    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    const errors = [];

    quiz.questions.forEach((item, idx) => {
      const picked = quiz.answers[idx];
      if (picked === undefined) {
        skipped += 1;
        errors.push({ item, picked: null });
      } else if (picked === item.answer) {
        correct += 1;
      } else {
        wrong += 1;
        errors.push({ item, picked });
      }
    });

    const total = quiz.questions.length;
    const percent = Math.round((correct / Math.max(1, total)) * 100);
    const grade = Store.calcGrade(percent);
    const xpEarned = correct * 15 + (percent >= 80 ? 50 : 10);
    const spentSec = Math.max(1, Math.round((Date.now() - quiz.startedAt) / 1000));
    const subj = Store.SUBJECTS.find((s) => s.id === quiz.subjectId) || Store.SUBJECTS[0];

    state.stats.testsSolved += 1;
    state.stats.dailySolved += total;
    state.stats.totalCorrect += correct;
    state.stats.totalAnswered += total;
    Store.addXP(xpEarned);

    const result = {
      id: "IP-2026-" + Math.floor(10000 + Math.random() * 89999),
      subjectId: quiz.subjectId,
      subjectName: I18N.t(subj.key),
      correct,
      wrong,
      skipped,
      total,
      percent,
      grade,
      xpEarned,
      spentSec,
      errors,
      date: new Date().toISOString().slice(0, 10)
    };
    state.lastResult = result;
    state.quizHistory.unshift({
      id: result.id,
      subject: result.subjectName,
      percent,
      grade,
      date: result.date
    });
    Store.saveState();

    // Optional sync notification to Telegram bot
    Store.sendToTelegramBot({ type: "quiz_result", subject: result.subjectName, percent, grade, xp: xpEarned });

    App.navigate("result", { replace: true });
  }

  function renderResult() {
    const r = Store.getState().lastResult;
    const t = I18N.t;
    const wrap = document.getElementById("result-content");
    if (!r || !wrap) {
      App.navigate("dashboard", { replace: true });
      return;
    }

    const ringColor = r.percent >= 80 ? "#10b981" : r.percent >= 60 ? "#f59e0b" : "#ef4444";
    const letters = ["A", "B", "C", "D"];

    wrap.innerHTML = `
      <div class="card flex-col gap-4">
        <div class="flex items-center gap-4 flex-wrap">
          <div class="score-ring" style="background: conic-gradient(${ringColor} ${r.percent * 3.6}deg, var(--surface-muted) 0deg);">
            <div class="score-ring-inner">
              <strong class="font-display text-xl">${r.percent}%</strong>
              <span class="text-xs font-semibold text-primary">${r.grade}</span>
            </div>
          </div>
          <div class="flex-1 flex-col gap-2">
            <span class="pill pill-success" style="align-self:flex-start;">${t("level_grade")}: ${r.grade}</span>
            <h2 class="text-xl font-bold">${App.escapeHtml(r.subjectName)}</h2>
            <div class="flex flex-wrap gap-2 text-xs font-semibold">
              <span class="pill pill-success">✓ ${r.correct} ${t("correct")}</span>
              <span class="pill pill-danger">✕ ${r.wrong} ${t("wrong")}</span>
              <span class="pill pill-amber">⚡ +${r.xpEarned} XP</span>
              <span class="pill pill-neutral">⏱ ${formatTime(r.spentSec)}</span>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          <button id="btn-get-cert" type="button" class="btn btn-primary btn-pill">🎓 ${t("get_certificate")}</button>
          <button id="btn-retry-quiz" type="button" class="btn btn-secondary btn-pill">↻ ${t("retry_test")}</button>
          <button type="button" class="btn btn-soft btn-pill" data-nav="dashboard">${t("go_home")}</button>
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h3 class="text-base font-semibold">${t("error_review")} (${r.errors.length})</h3>
        ${!r.errors.length
          ? `<div class="explanation-box">${t("no_errors")}</div>`
          : r.errors.map((err, idx) => `
              <div class="accordion-item">
                <button type="button" class="accordion-head js-acc-toggle" data-open="${idx === 0 ? "1" : "0"}">
                  <span class="text-sm">${idx + 1}. ${App.escapeHtml(err.item.question)}</span>
                  <span>${idx === 0 ? "−" : "+"}</span>
                </button>
                <div class="accordion-body ${idx === 0 ? "" : "hidden"}">
                  <div class="text-xs text-danger">${t("your_answer")}: <strong>${err.picked === null ? t("skipped") : letters[err.picked] + ") " + App.escapeHtml(err.item.options[err.picked])}</strong></div>
                  <div class="text-xs text-success">${t("correct_answer")}: <strong>${letters[err.item.answer]}) ${App.escapeHtml(err.item.options[err.item.answer])}</strong></div>
                  <div class="explanation-box mt-1"><strong>${t("explanation")}:</strong> ${App.escapeHtml(err.item.explanation || "")}</div>
                </div>
              </div>
            `).join("")
        }
      </div>
    `;

    wrap.querySelectorAll(".js-acc-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        const body = btn.nextElementSibling;
        const open = body.classList.toggle("hidden") === false;
        btn.lastElementChild.textContent = open ? "−" : "+";
      });
    });

    document.getElementById("btn-get-cert")?.addEventListener("click", () => {
      App.navigate("cert-form", {
        certData: {
          id: r.id,
          name: Store.getState().profile.name,
          status: Store.getRoleLabel(),
          subjectId: r.subjectId,
          subjectName: r.subjectName,
          percent: r.percent,
          correct: r.correct,
          total: r.total,
          grade: r.grade,
          date: r.date
        }
      });
    });

    document.getElementById("btn-retry-quiz")?.addEventListener("click", () => {
      startQuiz(r.subjectId, preferredMode, r.total, "all");
    });
  }

  // Preload question bank quietly
  loadBank();

  window.Quiz = {
    loadBank,
    getPool,
    getQuestionCount,
    setPreferredMode,
    renderSetup,
    startQuiz,
    renderActive,
    renderResult
  };
})();
