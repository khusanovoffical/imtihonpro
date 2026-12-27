/* ==========================================================================
   ImtihonPro — Quiz Engine (Timed Exam, Practice Mode, Auto-save, Error Review)
   Pure Vanilla JS | Syncs globally from data/tests.json + Backend API
   ========================================================================== */
(function () {
  const TESTS_URL = "data/tests.json";
  let questionBank = null;
  let preferredMode = "timed"; // timed | practice
  let timerInterval = null;
  let antiCheatBound = false;

  async function loadBank(force = false) {
    if (questionBank && !force) return questionBank;
    let bank = {};
    try {
      const res = await fetch(`${TESTS_URL}?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        bank = json.subjects || {};
      }
    } catch {}

    const api = Store.getApiBase();
    if (api) {
      try {
        const apiRes = await fetch(`${api}/api/tests?t=${Date.now()}`, { cache: "no-store" });
        if (apiRes.ok) {
          const json = await apiRes.json();
          if (json.subjects) bank = json.subjects;
        }
      } catch {}
    }

    questionBank = bank;
    return questionBank;
  }

  function getPool(subjectId) {
    return (questionBank && questionBank[subjectId]) || [];
  }

  function getQuestionCount(subjectId) {
    return getPool(subjectId).length;
  }

  function setPreferredMode(mode) {
    preferredMode = mode === "practice" ? "practice" : "timed";
  }

  async function renderSetup(subjectId) {
    await loadBank(true);
    const t = I18N.t;
    const subj = Store.SUBJECTS.find((s) => s.id === (subjectId || Store.getState().selectedSubject)) || Store.SUBJECTS[0];
    const subjectIcon = Store.getSubjectIcon(subj.id, subj.code);
    Store.getState().selectedSubject = subj.id;
    Store.saveState();

    const wrap = document.getElementById("test-setup-content");
    if (!wrap) return;

    const totalAvail = getQuestionCount(subj.id);
    wrap.innerHTML = `
      <div class="card flex items-center gap-3">
        <div class="icon-box icon-box-primary" style="font-weight:700;font-size:18px;">${subjectIcon.src ? `<img class="subject-icon-image" src="${App.escapeHtml(subjectIcon.src)}" alt="" />` : App.escapeHtml(subjectIcon.text)}</div>
        <div>
          <h2 class="text-lg font-bold">${App.escapeHtml(t(subj.key))}</h2>
          <div class="text-xs text-secondary">${totalAvail} ${App.escapeHtml(t("questions_label"))} · ${App.escapeHtml(Store.getRoleLabel())}</div>
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h3 class="text-base font-semibold">${App.escapeHtml(t("test_mode"))}</h3>
        <div class="stats-grid-2">
          <button type="button" class="template-card js-setup-mode ${preferredMode === "timed" ? "selected" : ""}" data-mode="timed">
            <strong class="text-sm">⏱ ${App.escapeHtml(t("mode_timed"))}</strong>
            <span class="text-xs text-secondary">${App.escapeHtml(t("mode_timed_sub"))}</span>
          </button>
          <button type="button" class="template-card js-setup-mode ${preferredMode === "practice" ? "selected" : ""}" data-mode="practice">
            <strong class="text-sm">💡 ${App.escapeHtml(t("mode_practice"))}</strong>
            <span class="text-xs text-secondary">${App.escapeHtml(t("mode_practice_sub"))}</span>
          </button>
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h3 class="text-base font-semibold">${App.escapeHtml(t("difficulty"))}</h3>
        <div class="grade-pills" id="setup-diff-pills">
          <button type="button" class="grade-pill selected" data-diff="all">${App.escapeHtml(t("diff_all"))}</button>
          <button type="button" class="grade-pill" data-diff="easy">${App.escapeHtml(t("diff_easy"))}</button>
          <button type="button" class="grade-pill" data-diff="medium">${App.escapeHtml(t("diff_medium"))}</button>
          <button type="button" class="grade-pill" data-diff="hard">${App.escapeHtml(t("diff_hard"))}</button>
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h3 class="text-base font-semibold">${App.escapeHtml(t("q_count"))}</h3>
        <div class="grade-pills" id="setup-count-pills">
          <button type="button" class="grade-pill selected" data-count="5">5</button>
          <button type="button" class="grade-pill" data-count="10">10</button>
          <button type="button" class="grade-pill" data-count="15">15</button>
        </div>
      </div>

      <button id="btn-launch-quiz" type="button" class="btn btn-primary btn-pill btn-lg btn-block">
        ${App.escapeHtml(t("start_quiz"))} →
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
    await loadBank(true);
    const pool = getPool(subjectId);
    if (!pool.length) {
      App.toast("Bu fan bo'yicha test savollari mavjud emas.");
      return;
    }

    const requestedCount = Math.max(1, Math.min(50, Number(count) || 5));
    let candidates = pool;
    let expandedDifficulty = false;
    if (diff !== "all") {
      const byDiff = pool.filter((q) => q.difficulty === diff);
      if (byDiff.length >= requestedCount) candidates = byDiff;
      else expandedDifficulty = true;
    }

    const state = Store.getState();
    if (state.profile.role === "school") {
      const byGrade = candidates.filter((q) => Array.isArray(q.grade) && q.grade.includes(state.profile.grade));
      const rest = candidates.filter((q) => !byGrade.includes(q));
      candidates = [...byGrade, ...rest];
    }

    const shuffled = [...candidates];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const chosen = shuffled.slice(0, requestedCount);
    if (chosen.length < requestedCount) {
      App.toast(`Bu fan uchun ${chosen.length} ta savol bor, ${requestedCount} ta so'ralgan. Mavjud savollar ochiladi.`);
    } else if (expandedDifficulty) {
      App.toast("Tanlangan qiyinlikda savol kam, so'ralgan sonni to'ldirish uchun boshqa qiyinliklardan ham tanlandi.");
    }

    state.activeQuiz = {
      subjectId,
      mode,
      questions: chosen,
      answers: {},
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
      const api = Store.getApiBase();
      if (api) {
        fetch(`${api}/api/anticheat`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...Store.getAuthHeaders() },
          body: JSON.stringify({ subject: q.subjectId, reason: `Tab switch (${q.tabSwitches}x)` })
        }).catch(() => {});
      }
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

    const imgSrc = Store.safeUrl(item.image);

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
          <span class="pill pill-primary">${App.escapeHtml(item.difficulty || "medium")}</span>
          <button id="btn-report-q" type="button" class="text-xs font-semibold text-muted">⚑ ${App.escapeHtml(t("report_error"))}</button>
        </div>

        <h2 class="text-base font-semibold" style="line-height:1.5;">${App.escapeHtml(item.question)}</h2>
        ${imgSrc ? `<img src="${App.escapeHtml(imgSrc)}" alt="" style="max-width:100%;border-radius:12px;" />` : ""}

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
            <strong>💡 ${App.escapeHtml(t("explanation"))}:</strong> ${App.escapeHtml(item.explanation || "")}
          </div>
        ` : ""}
      </div>

      <div class="card-sm flex-col gap-2">
        <div class="text-xs font-semibold text-secondary">${App.escapeHtml(t("question_list"))}</div>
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

      <div class="flex items-center justify-between gap-3">
        <button id="btn-q-prev" type="button" class="btn btn-secondary btn-pill" ${qIdx === 0 ? "disabled" : ""}>
          ← ${App.escapeHtml(t("prev_q"))}
        </button>
        ${qIdx < total - 1
          ? `<button id="btn-q-next" type="button" class="btn btn-primary btn-pill">${App.escapeHtml(t("next_q"))} →</button>`
          : `<button id="btn-q-finish" type="button" class="btn btn-success btn-pill">${App.escapeHtml(t("finish_quiz"))} ✓</button>`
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
      const api = Store.getApiBase();
      if (api) {
        fetch(`${api}/api/reports`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...Store.getAuthHeaders() },
          body: JSON.stringify({
            questionId: item.id,
            question: item.question,
            subject: quiz.subjectId,
            note: note.trim().slice(0, 400)
          })
        }).catch(() => {});
      }
      Store.sendToTelegramBot({ type: "error_report", subject: quiz.subjectId, questionId: item.id, note: note.trim() });
      App.toast(t("report_sent"));
    });
  }

  function finishQuiz() {
    stopTimer();
    const state = Store.getState();
    const quiz = state.activeQuiz;
    if (!quiz || quiz.finished) return;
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
    const answered = correct + wrong;
    const xpEarned = correct * 15 + (correct > 0 && percent >= 80 ? 50 : 0);
    const spentSec = Math.max(1, Math.round((Date.now() - quiz.startedAt) / 1000));
    const subj = Store.SUBJECTS.find((s) => s.id === quiz.subjectId) || Store.SUBJECTS[0];
    const subjectName = I18N.t(subj.key);

    const result = {
      id: "IP-2026-" + Math.floor(10000 + Math.random() * 89999),
      subjectId: quiz.subjectId,
      subjectName,
      correct,
      wrong,
      skipped,
      total,
      percent,
      grade,
      xpEarned,
      spentSec,
      errors,
      date: (() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      })()
    };
    state.lastResult = result;
    state.quizHistory.unshift({
      id: result.id,
      subject: subjectName,
      correct,
      wrong,
      skipped,
      total,
      answered,
      percent,
      grade,
      xpEarned,
      date: result.date
    });

    Store.recordCompletedTest({
      resultId: result.id,
      subjectId: quiz.subjectId,
      subjectName,
      correct,
      answered,
      total,
      percent,
      grade,
      xpEarned
    });

    Store.sendToTelegramBot({ type: "quiz_result", subject: subjectName, percent, grade, xp: xpEarned });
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
    const certRules = Store.getConfig().certificateRules || {};
    const certMinQuestions = Math.max(20, Number(certRules.minQuestions) || 20);
    const certMinPercent = Math.min(100, Math.max(60, Number(certRules.minPercent) || 60));
    const canGetCertificate = Number(r.total) >= certMinQuestions && Number(r.percent) >= certMinPercent;

    wrap.innerHTML = `
      <div class="card flex-col gap-4">
        <div class="flex items-center gap-4 flex-wrap">
          <div class="score-ring" style="background: conic-gradient(${ringColor} ${r.percent * 3.6}deg, var(--surface-muted) 0deg);">
            <div class="score-ring-inner">
              <strong class="font-display text-xl">${r.percent}%</strong>
              <span class="text-xs font-semibold text-primary">${App.escapeHtml(r.grade)}</span>
            </div>
          </div>
          <div class="flex-1 flex-col gap-2">
            <span class="pill pill-success" style="align-self:flex-start;">${App.escapeHtml(t("level_grade"))}: ${App.escapeHtml(r.grade)}</span>
            <h2 class="text-xl font-bold">${App.escapeHtml(r.subjectName)}</h2>
            <div class="flex flex-wrap gap-2 text-xs font-semibold">
              <span class="pill pill-success">✓ ${r.correct} ${App.escapeHtml(t("correct"))}</span>
              <span class="pill pill-danger">✕ ${r.wrong} ${App.escapeHtml(t("wrong"))}</span>
              <span class="pill pill-neutral">${r.skipped} ${App.escapeHtml(t("skipped"))}</span>
              <span class="pill pill-neutral">${r.total} ta jami</span>
              <span class="pill pill-amber">⚡ +${r.xpEarned} XP</span>
              <span class="pill pill-neutral">⏱ ${formatTime(r.spentSec)}</span>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          ${canGetCertificate
            ? `<button id="btn-get-cert" type="button" class="btn btn-primary btn-pill">🎓 ${App.escapeHtml(t("get_certificate"))}</button>`
            : `<span class="text-xs text-muted">Sertifikat uchun kamida ${certMinQuestions} ta savol va ${certMinPercent}% natija kerak.</span>`}
          <button id="btn-retry-quiz" type="button" class="btn btn-secondary btn-pill">↻ ${App.escapeHtml(t("retry_test"))}</button>
          <button type="button" class="btn btn-soft btn-pill" data-nav="dashboard">${App.escapeHtml(t("go_home"))}</button>
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h3 class="text-base font-semibold">${App.escapeHtml(t("error_review"))} (${r.errors.length})</h3>
        ${!r.errors.length
          ? `<div class="explanation-box">${App.escapeHtml(t("no_errors"))}</div>`
          : r.errors.map((err, idx) => `
              <div class="accordion-item">
                <button type="button" class="accordion-head js-acc-toggle" data-open="${idx === 0 ? "1" : "0"}">
                  <span class="text-sm">${idx + 1}. ${App.escapeHtml(err.item.question)}</span>
                  <span>${idx === 0 ? "−" : "+"}</span>
                </button>
                <div class="accordion-body ${idx === 0 ? "" : "hidden"}">
                  <div class="text-xs text-danger">${App.escapeHtml(t("your_answer"))}: <strong>${err.picked === null ? App.escapeHtml(t("skipped")) : letters[err.picked] + ") " + App.escapeHtml(err.item.options[err.picked])}</strong></div>
                  <div class="text-xs text-success">${App.escapeHtml(t("correct_answer"))}: <strong>${letters[err.item.answer]}) ${App.escapeHtml(err.item.options[err.item.answer])}</strong></div>
                  <div class="explanation-box mt-1"><strong>${App.escapeHtml(t("explanation"))}:</strong> ${App.escapeHtml(err.item.explanation || "")}</div>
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
