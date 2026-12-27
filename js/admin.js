/* ==========================================================================
   ImtihonPro — Admin Panel Controller (All 7 Figma Admin Screens)
   Pure Vanilla JS | Syncs config/tests/certs via localStorage + JSON export
   for direct GitHub / Telegram Bot sync
   ========================================================================== */
(function () {
  let currentTab = "overview";
  const TITLES = {
    overview: "Boshqaruv paneli",
    ai: "AI Avto-test",
    tests: "Testlar bazasi va Xato shikoyatlari",
    ads: "Reklama va xabarnoma tarqatish",
    events: "Turnir va bayram tadbirlari",
    certs: "Sertifikatlar va Imzo boshqaruvi",
    users: "Foydalanuvchilar, Anti-Cheat va Promo-kodlar",
    settings: "Tizim sozlamalari va Backup"
  };
  let serverAdminData = { users: 0, certificates: 0, subjects: {}, recentResults: [], backups: [] };

  async function adminHeaders() {
    const token = sessionStorage.getItem("ip_admin_token") || "";
    const response = await fetch("./api/admin-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: "{}"
    });
    if (!response.ok) throw new Error(`Admin session refresh failed (${response.status})`);
    const result = await response.json();
    sessionStorage.setItem("ip_admin_token", result.token);
    return { Authorization: `Bearer ${result.token}` };
  }

  async function loadAdminData() {
    const response = await fetch("./api/admin-data", {
      headers: await adminHeaders(),
      cache: "no-store"
    });
    if (!response.ok) throw new Error(`Admin data request failed (${response.status})`);
    serverAdminData = await response.json();
  }

  async function adminAction(payload) {
    const response = await fetch("./api/admin-data", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...await adminHeaders() },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || `Admin request failed (${response.status})`);
    return result;
  }

  function toast(msg) {
    const c = document.getElementById("toast-container");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => el.remove(), 2400);
  }

  function esc(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function downloadJson(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  function switchTab(tab) {
    currentTab = tab;
    document.getElementById("admin-page-title").textContent = TITLES[tab] || tab;
    document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-admin-tab") === tab);
    });
    const wrap = document.getElementById("admin-content");
    if (tab === "overview") renderOverview(wrap);
    if (tab === "ai") renderAI(wrap);
    if (tab === "tests") renderTests(wrap);
    if (tab === "ads") renderAds(wrap);
    if (tab === "events") renderEvents(wrap);
    if (tab === "certs") renderCerts(wrap);
    if (tab === "users") renderUsers(wrap);
    if (tab === "settings") renderSettings(wrap);
  }

  function renderOverview(wrap) {
    const state = Store.getState();
    const cfg = Store.getConfig();
    const openReports = (state.reports || []).filter((r) => r.status === "open").length;
    const flags = (state.antiCheatFlags || []).length;
    const customQ = (state.adminQuestions || []).length;
    const subjectRows = Object.entries(serverAdminData.subjects || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const totalSubjectTests = subjectRows.reduce((total, [, count]) => total + count, 0);

    wrap.innerHTML = `
      <div class="admin-kpi-grid">
        <div class="card-sm">
          <div class="text-xs text-muted">Faol foydalanuvchilar</div>
          <div class="font-display font-bold text-2xl text-primary mt-1">${serverAdminData.users || 0}</div>
          <div class="text-xs text-muted mt-1">Jami ro'yxatdan o'tgan</div>
        </div>
        <div class="card-sm">
          <div class="text-xs text-muted">Berilgan sertifikatlar</div>
          <div class="font-display font-bold text-2xl text-success mt-1">${serverAdminData.certificates || 0}</div>
          <div class="text-xs text-muted mt-1">QR tasdiqlangan</div>
        </div>
        <div class="card-sm">
          <div class="text-xs text-muted">Xato shikoyatlari</div>
          <div class="font-display font-bold text-2xl text-amber mt-1">${openReports}</div>
          <div class="text-xs text-muted mt-1">Qo'shilgan savollar: ${customQ}</div>
        </div>
        <div class="card-sm">
          <div class="text-xs text-muted">Anti-Cheat signallar</div>
          <div class="font-display font-bold text-2xl text-danger mt-1">${flags}</div>
          <div class="text-xs text-muted mt-1">${cfg.maintenanceMode ? "Profilaktika ON" : "Tizim barqaror"}</div>
        </div>
      </div>

      <div class="admin-2col flex-col gap-4">
        <div class="card flex-col gap-3">
          <h2 class="text-base font-bold">Eng mashhur fanlar (haftalik ulush)</h2>
          ${subjectRows.length ? subjectRows.map(([name, count]) => {
            const pct = Math.round((count / Math.max(1, totalSubjectTests)) * 100);
            return `
            <div class="bar-row">
              <span style="width:110px;font-weight:500;">${esc(name)}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
              <strong style="width:36px;text-align:right;">${pct}%</strong>
            </div>
          `; }).join("") : `<p class="text-xs text-muted">Hali haqiqiy natijalar yo'q.</p>`}
        </div>

        <div class="card flex-col gap-3">
          <h3 class="text-base font-bold">Barcha testlar: nashr qilingan va qoralamalar</h3>
          <input id="server-question-search" class="input" type="search" placeholder="Savol yoki fan bo'yicha qidirish..." />
          <div id="server-question-list" class="flex-col gap-2"><span class="text-xs text-muted">Savollar yuklanmoqda...</span></div>
        </div>

        <div class="card flex-col gap-3">
          <h2 class="text-base font-bold">Tezkor amallar</h2>
          <div class="stats-grid-2">
            <button type="button" class="btn btn-soft btn-sm" data-admin-go="tests">➕ Savol qo'shish</button>
            <button type="button" class="btn btn-soft btn-sm" data-admin-go="ads">📢 Reklama yuborish</button>
            <button type="button" class="btn btn-soft btn-sm" data-admin-go="certs">✍️ Imzo yuklash</button>
            <button type="button" class="btn btn-soft btn-sm" data-admin-go="ai">🤖 AI Avto-test</button>
          </div>
          <p class="text-xs text-muted">Barcha rasmlar va videolar Git repo'ga emas, Telegram <code>STORAGE_CHAT_ID</code> kanaliga <code>file_id</code> orqali saqlanadi.</p>
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h2 class="text-base font-bold">Oxirgi test natijalari</h2>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead><tr><th>ID</th><th>Fan</th><th>Natija</th><th>Daraja</th><th>Sana</th></tr></thead>
            <tbody>
              ${(serverAdminData.recentResults || []).slice(0, 6).map((h) => `
                <tr><td><code>${esc(h.id || "")}</code></td><td>${esc(h.subject || "")}</td><td>${Number(h.percent || 0)}%</td><td><span class="pill pill-success">${esc(h.grade || "")}</span></td><td>${esc(h.date || "")}</td></tr>
              `).join("") || `<tr><td colspan="5" class="text-muted">Hali test natijalari yo'q.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    wrap.querySelectorAll("[data-admin-go]").forEach((b) => {
      b.addEventListener("click", () => switchTab(b.getAttribute("data-admin-go")));
    });
  }

  function renderAI(wrap) {
    const cfg = Store.getConfig();
    wrap.innerHTML = `
      <div class="card flex-col gap-4">
        <div class="flex items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold">AI provayderlari</h2>
            <p class="text-xs text-secondary mt-1">Kalitlar faqat server tomondagi private STORAGE_CHAT_ID bazasida saqlanadi.</p>
          </div>
          <label class="switch">
            <input id="ai-flag" type="checkbox" ${cfg.featureFlags.aiAutoTests ? "checked" : ""} />
            <span class="switch-slider"></span>
          </label>
        </div>
        <div id="ai-provider-status" class="flex flex-wrap gap-2"><span class="text-xs text-muted">Providerlar tekshirilmoqda...</span></div>
        <div class="stats-grid-2">
          ${["groq", "gemini", "openrouter", "openai", "anthropic", "mistral", "deepseek"].map((provider) => `
            <div class="field">
              <label for="ai-key-${provider}">${esc(provider)} API key</label>
              <input id="ai-key-${provider}" class="input" type="password" autocomplete="new-password" data-ai-key="${provider}" placeholder="Kalitni serverda saqlash uchun kiriting" />
              <label class="text-xs text-muted"><input type="checkbox" data-ai-clear="${provider}" /> Saqlangan kalitni o'chirish</label>
            </div>
          `).join("")}
        </div>
        <button id="btn-save-ai-keys" type="button" class="btn btn-primary btn-pill btn-sm" style="align-self:flex-start;">API kalitlarini saqlash</button>
      </div>
      <div class="card flex-col gap-3">
          <h2 class="text-base font-bold">Talab bo'yicha AI test yaratish</h2>
          <div class="stats-grid-2">
            <div class="field"><label for="ai-subject">Fan</label><select id="ai-subject" class="select">${Store.SUBJECTS.map((s) => `<option value="${s.id}">${esc(I18N.t(s.key))}</option>`).join("")}</select></div>
            <div class="field"><label for="ai-grade">Sinf</label><select id="ai-grade" class="select">${Array.from({ length: 7 }, (_, i) => `<option value="${i + 5}">${i + 5}-sinf</option>`).join("")}</select></div>
            <div class="field"><label for="ai-difficulty">Qiyinlik</label><select id="ai-difficulty" class="select"><option value="easy">Oson</option><option value="medium">O'rta</option><option value="hard">Qiyin</option></select></div>
            <div class="field"><label for="ai-count">Savollar soni</label><input id="ai-count" class="input" type="number" min="1" max="50" value="10" /></div>
            <div class="field"><label for="ai-provider">AI provider</label><select id="ai-provider" class="select"><option value="gemini">Gemini</option><option value="groq">Groq</option><option value="openrouter">OpenRouter</option><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="mistral">Mistral</option><option value="deepseek">DeepSeek</option></select></div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button id="btn-generate-tests" type="button" class="btn btn-primary btn-pill">AI bilan yaratish</button>
            <button id="btn-ai-prompt" type="button" class="btn btn-secondary btn-pill">Tayyor Prompt</button>
          </div>
          <p class="text-xs text-muted">API kalitlari brauzerga qaytarilmaydi. Yangi kalitlarni vergul bilan ajratib navbat sifatida kiriting.</p>
      </div>
    `;

    document.getElementById("ai-flag").addEventListener("change", async (e) => {
      cfg.featureFlags.aiAutoTests = e.target.checked;
      if (await Store.updateConfig(cfg)) toast("AI Avto-test holati saqlandi!");
    });
    Promise.resolve().then(async () => fetch("./api/admin-generate", { headers: await adminHeaders(), cache: "no-store" }))
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Provider status unavailable")))
      .then((result) => {
        document.getElementById("ai-provider-status").innerHTML = Object.entries(result.providers || {})
          .map(([name, status]) => `<span class="pill ${status.enabled ? "pill-success" : "pill-neutral"}">${esc(name)} · ${status.enabled ? `${status.keyCount} kalit` : "sozlanmagan"}</span>`).join("");
      })
      .catch((error) => {
        console.error("AI provider status unavailable:", error);
        document.getElementById("ai-provider-status").textContent = "Provider holatini olib bo'lmadi.";
      });
    document.getElementById("btn-save-ai-keys").addEventListener("click", async () => {
      const keys = {};
      wrap.querySelectorAll("[data-ai-key]").forEach((input) => {
        const provider = input.getAttribute("data-ai-key");
        const clear = wrap.querySelector(`[data-ai-clear="${provider}"]`).checked;
        if (input.value.trim() || clear) keys[provider] = input.value.trim();
      });
      if (!Object.keys(keys).length) return toast("Yangi API kalitini kiriting yoki saqlangan kalitni o'chirishni tanlang.");
      try {
        const response = await fetch("./api/admin-generate", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...await adminHeaders() },
          body: JSON.stringify({ action: "save-keys", keys })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
        wrap.querySelectorAll("[data-ai-key]").forEach((input) => { input.value = ""; });
        wrap.querySelectorAll("[data-ai-clear]").forEach((input) => { input.checked = false; });
        document.getElementById("ai-provider-status").innerHTML = Object.entries(result.providers || {})
          .map(([name, status]) => `<span class="pill ${status.enabled ? "pill-success" : "pill-neutral"}">${esc(name)} · ${status.enabled ? `${status.keyCount} kalit` : "sozlanmagan"}</span>`).join("");
        toast("API kalitlari serverda saqlandi.");
      } catch (error) {
        console.error("Could not save AI API keys:", error);
        toast(error.message || "API kalitlarini saqlab bo'lmadi.");
      }
    });
    document.getElementById("btn-generate-tests").addEventListener("click", async () => {
      const button = document.getElementById("btn-generate-tests");
      button.disabled = true;
      try {
        const response = await fetch("./api/admin-generate", {
          method: "POST", headers: { "Content-Type": "application/json", ...await adminHeaders() },
          body: JSON.stringify({
            subjectId: document.getElementById("ai-subject").value,
            grade: Number(document.getElementById("ai-grade").value),
            difficulty: document.getElementById("ai-difficulty").value,
            count: Number(document.getElementById("ai-count").value),
            provider: document.getElementById("ai-provider").value
          })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
        toast(`${result.count} ta savol qoralamaga qo'shildi; Testlar bo'limida tekshirib nashr qiling.`);
      } catch (error) {
        console.error("AI question generation failed:", error);
        toast(error.message || "AI savollarini yaratib bo'lmadi.");
      } finally {
        button.disabled = false;
      }
    });
    document.getElementById("btn-ai-prompt").addEventListener("click", () => {
      const subject = document.getElementById("ai-subject").value;
      const grade = document.getElementById("ai-grade").value;
      const difficulty = document.getElementById("ai-difficulty").value;
      const count = document.getElementById("ai-count").value;
      const prompt = `O'zbek tilida ${grade}-sinf ${subject} fani uchun ${difficulty} darajadagi ${count} ta test yarating. Faqat quyidagi ImtihonPro JSON formatini qaytaring: {"questions":[{"question":"savol","options":["A","B","C","D"],"answer":0,"explanation":"izoh"}]}. Har savolda aynan 4 variant va answer 0-3 indeksi bo'lsin.`;
      navigator.clipboard.writeText(prompt).then(() => toast("Tayyor Prompt nusxalandi."))
        .catch((error) => { console.error("Could not copy AI prompt:", error); toast("Promptni nusxalab bo'lmadi."); });
    });
  }

  function renderTests(wrap) {
    const state = Store.getState();
    wrap.innerHTML = `
      <div class="admin-2col flex-col gap-4">
        <div class="card flex-col gap-3">
          <h2 class="text-base font-bold">Yangi savol qo'shish</h2>
          <div class="stats-grid-2">
            <div class="field">
              <label>Fan</label>
              <select id="q-subj" class="select">
                ${Store.SUBJECTS.map((s) => `<option value="${s.id}">${I18N.t(s.key)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Qiyinlik</label>
              <select id="q-diff" class="select">
                <option value="easy">Oson</option>
                <option value="medium" selected>O'rta</option>
                <option value="hard">Qiyin</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label>Savol matni</label>
            <textarea id="q-text" class="textarea" rows="2" placeholder="Savolni kiriting..."></textarea>
          </div>
          <div class="stats-grid-2">
            <input id="q-a" class="input" placeholder="Variant A" />
            <input id="q-b" class="input" placeholder="Variant B" />
            <input id="q-c" class="input" placeholder="Variant C" />
            <input id="q-d" class="input" placeholder="Variant D" />
          </div>
          <div class="stats-grid-2">
            <div class="field">
              <label>To'g'ri javob</label>
              <select id="q-ans" class="select">
                <option value="0">A</option>
                <option value="1">B</option>
                <option value="2">C</option>
                <option value="3">D</option>
              </select>
            </div>
            <div class="field">
              <label>Rasm URL / Telegram file_id (ixtiyoriy)</label>
              <input id="q-img" class="input" placeholder="https://... yoki file_id" />
            </div>
          </div>
          <div class="field">
            <label>Izoh (O'zbekcha)</label>
            <input id="q-exp" class="input" placeholder="Qisqacha yechim izohi..." />
          </div>
          <div class="flex gap-2">
            <button id="btn-add-q" type="button" class="btn btn-primary btn-pill">➕ Qo'shish</button>
            <button id="btn-export-tests" type="button" class="btn btn-secondary btn-pill">⬇ Export JSON</button>
          </div>
        </div>

        <div class="card flex-col gap-3">
          <h2 class="text-base font-bold">Xato shikoyatlari (${state.reports.length})</h2>
          ${!state.reports.length
            ? `<p class="text-xs text-muted">Hozircha yangi shikoyat yo'q.</p>`
            : state.reports.map((r) => `
                <div class="card-sm flex-col gap-1">
                  <div class="flex items-center justify-between">
                    <span class="pill pill-amber">${esc(r.subject)}</span>
                    <span class="text-xs text-muted">${esc(r.date)}</span>
                  </div>
                  <div class="text-xs font-semibold">${esc(r.question)}</div>
                  <div class="text-xs text-secondary">${esc(r.note)} — ${esc(r.user)}</div>
                  <button type="button" class="btn btn-success btn-pill btn-sm" style="align-self:flex-start;" data-resolve="${r.id}">✓ Yopish</button>
                </div>
              `).join("")
          }
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h3 class="text-base font-bold">Admin qo'shgan savollar (${state.adminQuestions.length})</h3>
        ${!state.adminQuestions.length
          ? `<p class="text-xs text-muted">Hali qo'shimcha savol kiritilmagan.</p>`
          : state.adminQuestions.map((q) => `
              <div class="card-sm flex items-center justify-between gap-3">
                <div>
                  <span class="pill pill-primary">${esc(q.subjectId)}</span>
                  <div class="text-sm font-medium mt-1">${esc(q.question)}</div>
                </div>
                <button type="button" class="btn btn-danger btn-pill btn-sm" data-del-q="${q.id}">O'chirish</button>
              </div>
            `).join("")
        }
      </div>
      <div class="card flex-col gap-3">
        <h3 class="text-base font-bold">JSON fayldan savollar yuklash</h3>
        <div class="flex flex-wrap gap-2">
          <input id="questions-json-file" type="file" accept="application/json,.json" class="input" />
          <button id="btn-import-questions" type="button" class="btn btn-primary btn-pill">JSON yuklash</button>
          <button id="btn-copy-tests-prompt" type="button" class="btn btn-secondary btn-pill">Tayyor Prompt</button>
        </div>
        <p class="text-xs text-muted">JSON: {"subjects":{"matematika":[{"question":"...","options":["A","B","C","D"],"answer":0,"explanation":"..."}]}}.</p>
      </div>
    `;

    let editingServerQuestion = null;
    const addQuestionButton = document.getElementById("btn-add-q");
    const questionFields = () => ({
      subjectId: document.getElementById("q-subj").value,
      grade: [5, 6, 7, 8, 9, 10, 11],
      difficulty: document.getElementById("q-diff").value,
      question: document.getElementById("q-text").value.trim(),
      options: ["q-a", "q-b", "q-c", "q-d"].map((id) => document.getElementById(id).value.trim()),
      answer: Number(document.getElementById("q-ans").value),
      explanation: document.getElementById("q-exp").value.trim(),
      image: document.getElementById("q-img").value.trim()
    });
    let serverQuestions = null;
    const loadServerQuestions = async (refresh = false) => {
      try {
        if (refresh || !serverQuestions) {
          const response = await fetch("./api/admin-import", { headers: await adminHeaders(), cache: "no-store" });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
          serverQuestions = result.questions || [];
        }
        const query = document.getElementById("server-question-search").value.trim().toLowerCase();
        const filtered = serverQuestions.filter((question) =>
          !query || `${question.question} ${question.subjectId} ${question.id}`.toLowerCase().includes(query)
        );
        document.getElementById("server-question-list").innerHTML = `
          <span class="text-xs text-muted">${filtered.length} / ${serverQuestions.length} savol · qidiruvda natijalarning dastlabki 50 tasi</span>
          ${filtered.slice(0, 50).map((question, index) => `
            <div class="card-sm flex-col gap-2">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="pill pill-primary">${esc(question.subjectId)}</span>
                <span class="pill ${question.status === "draft" ? "pill-amber" : "pill-success"}">${question.status === "draft" ? "Qoralama" : "Nashr qilingan"}</span>
                <span class="text-xs text-muted">${esc(question.id)}</span>
              </div>
              <div class="text-sm font-medium">${esc(question.question)}</div>
              <div class="flex flex-wrap gap-2">
                <button type="button" class="btn btn-secondary btn-pill btn-sm" data-edit-server-q="${index}">Tahrirlash</button>
                <button type="button" class="btn btn-soft btn-pill btn-sm" data-toggle-server-q="${index}">${question.status === "draft" ? "Nashr qilish" : "Qoralamaga olish"}</button>
                <button type="button" class="btn btn-danger btn-pill btn-sm" data-delete-server-q="${index}">O'chirish</button>
              </div>
            </div>
          `).join("")}
        `;
        return filtered.slice(0, 50);
      } catch (error) {
        console.error("Could not load question bank for editing:", error);
        document.getElementById("server-question-list").textContent = error.message || "Savollar ro'yxatini yuklab bo'lmadi.";
        return [];
      }
    };

    addQuestionButton.addEventListener("click", async () => {
      const text = document.getElementById("q-text").value.trim();
      const opts = ["q-a", "q-b", "q-c", "q-d"].map((id) => document.getElementById(id).value.trim());
      if (!text || opts.some((o) => !o)) return toast("Savol va barcha 4 variantni to'ldiring!");
      if (editingServerQuestion) {
        const updated = { ...questionFields(), id: editingServerQuestion.id };
        try {
          const response = await fetch("./api/admin-import", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...await adminHeaders() },
            body: JSON.stringify({
              action: "update",
              source: editingServerQuestion.source,
              status: editingServerQuestion.status || "published",
              question: updated
            })
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
          editingServerQuestion = null;
          addQuestionButton.textContent = "➕ Qo'shish";
          toast("Test savoli yangilandi.");
          await loadServerQuestions(true);
        } catch (error) {
          console.error("Question update failed:", error);
          toast(error.message || "Savolni yangilab bo'lmadi.");
        }
        return;
      }
      state.adminQuestions.unshift({
        ...questionFields(),
        id: "adm-" + Date.now()
      });
      Store.saveState();
      toast("Savol qo'shildi!");
      renderTests(wrap);
    });

    document.getElementById("btn-export-tests").addEventListener("click", () => {
      downloadJson("custom_questions.json", state.adminQuestions);
      toast("JSON yuklab olindi!");
    });
    document.getElementById("btn-import-questions").addEventListener("click", async () => {
      const file = document.getElementById("questions-json-file").files[0];
      if (!file) return toast("Avval JSON faylni tanlang.");
      try {
        const parsed = JSON.parse(await file.text());
        const response = await fetch("./api/admin-import", {
          method: "POST", headers: { "Content-Type": "application/json", ...await adminHeaders() },
          body: JSON.stringify(parsed)
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
        toast(`${result.count} ta savol bazaga yuklandi.`);
      } catch (error) {
        console.error("Question JSON import failed:", error);
        toast(error.message || "JSON faylni yuklab bo'lmadi.");
      }
    });
    document.getElementById("btn-copy-tests-prompt").addEventListener("click", () => {
      const prompt = "Istalgan fan, sinf, qiyinlik va savollar sonini aniqlang va O'zbek tilida testlar yarating. Faqat ImtihonPro JSON qaytaring: {\"subjects\":{\"matematika\":[{\"question\":\"savol\",\"options\":[\"A\",\"B\",\"C\",\"D\"],\"answer\":0,\"explanation\":\"izoh\"}]}}. Boshqa fan uchun matematika kalitini quyidagilardan biriga almashtiring: ona_tili, ingliz_tili, informatika, biologiya, tarix, geografiya, kimyo, fizika. Javob indeksi 0-3 oralig'ida, variantlar 4 ta bo'lsin.";
      navigator.clipboard.writeText(prompt).then(() => toast("Tayyor Prompt nusxalandi."))
        .catch((error) => { console.error("Could not copy import prompt:", error); toast("Promptni nusxalab bo'lmadi."); });
    });

    wrap.querySelectorAll("[data-del-q]").forEach((b) => {
      b.addEventListener("click", () => {
        state.adminQuestions = state.adminQuestions.filter((x) => x.id !== b.getAttribute("data-del-q"));
        Store.saveState();
        renderTests(wrap);
      });
    });

    wrap.querySelectorAll("[data-resolve]").forEach((b) => {
      b.addEventListener("click", () => {
        state.reports = state.reports.filter((x) => x.id !== b.getAttribute("data-resolve"));
        Store.saveState();
        renderTests(wrap);
      });
    });

    document.getElementById("server-question-search").addEventListener("input", () => loadServerQuestions());
    document.getElementById("server-question-list").addEventListener("click", async (event) => {
      const button = event.target.closest("[data-edit-server-q], [data-toggle-server-q], [data-delete-server-q]");
      if (!button) return;
      const questions = await loadServerQuestions();
      const index = Number(button.getAttribute("data-edit-server-q") || button.getAttribute("data-toggle-server-q") || button.getAttribute("data-delete-server-q"));
      const question = questions[index];
      if (!question) return;
      if (button.hasAttribute("data-edit-server-q")) {
        editingServerQuestion = question;
        document.getElementById("q-subj").value = question.subjectId;
        document.getElementById("q-diff").value = question.difficulty || "medium";
        document.getElementById("q-text").value = question.question || "";
        ["q-a", "q-b", "q-c", "q-d"].forEach((id, optionIndex) => {
          document.getElementById(id).value = question.options[optionIndex] || "";
        });
        document.getElementById("q-ans").value = String(question.answer);
        document.getElementById("q-exp").value = question.explanation || "";
        document.getElementById("q-img").value = question.image || "";
        addQuestionButton.textContent = "O'zgarishni saqlash";
        document.getElementById("q-text").scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (button.hasAttribute("data-delete-server-q") && !window.confirm("Ushbu savolni o'chirasizmi?")) return;
      const payload = button.hasAttribute("data-delete-server-q")
        ? { action: "delete", id: question.id, source: question.source }
        : { action: "update", source: question.source, status: question.status === "draft" ? "published" : "draft", question };
      try {
        const response = await fetch("./api/admin-import", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...await adminHeaders() },
          body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
        toast(button.hasAttribute("data-delete-server-q") ? "Savol o'chirildi." : "Savol holati yangilandi.");
        await loadServerQuestions(true);
      } catch (error) {
        console.error("Question management failed:", error);
        toast(error.message || "Savolni saqlab bo'lmadi.");
      }
    });
    loadServerQuestions();
  }

  function renderAds(wrap) {
    const cfg = Store.getConfig();
    const landingAd = cfg.ad || {};
    wrap.innerHTML = `
      <div class="admin-2col flex-col gap-4">
        <div class="card flex-col gap-3">
          <h2 class="text-base font-bold">Xabar tuzish (Bot + Sayt banneri)</h2>
          <div class="field">
            <label>Sarlavha</label>
            <input id="ad-title" class="input" value="Yangi turnir boshlandi! 🚀" />
          </div>
          <div class="field">
            <label>Matn</label>
            <textarea id="ad-text" class="textarea" rows="3">Qishki Olimpiadada qatnashib +500 XP va Premium Oltin sertifikat yuting!</textarea>
          </div>
          <div class="stats-grid-2">
            <div class="field">
              <label>Inline URL tugma matni</label>
              <input id="ad-btn-text" class="input" value="Qatnashish 🚀" />
            </div>
            <div class="field">
              <label>Havola (URL)</label>
              <input id="ad-btn-url" class="input" value="https://t.me/imtihonproXbot" />
            </div>
          </div>
          <div class="stats-grid-2">
            <div class="field"><label>Telegram kanal posti havolasi</label><input id="ad-channel-url" class="input" type="url" placeholder="https://t.me/kanal/123" /></div>
            <div class="field"><label>Telegram media <code>file_id</code></label><input id="ad-file-id" class="input" placeholder="Rasm/video file_id (ixtiyoriy)" /></div>
          </div>
          <p class="text-xs text-muted">Telefondan rasm yoki videoni botga yuboring, bot qaytargan file_id'ni kiriting. Yoki kanal postining HTTPS havolasidan foydalaning.</p>
          <div class="field"><label for="ad-media-type">Media turi</label><select id="ad-media-type" class="select"><option value="photo">Rasm</option><option value="video">Video</option></select></div>
          <div class="flex flex-wrap gap-2">
            <button id="btn-push-site" type="button" class="btn btn-primary btn-pill">🌐 Sayt + Qo'ng'iroqchaga chiqarish</button>
            <button id="btn-copy-bot-ad" type="button" class="btn btn-secondary btn-pill">📋 Bot buyrug'ini nusxalash</button>
            <button id="btn-send-broadcast" type="button" class="btn btn-success btn-pill">🚀 Hammaga yuborish</button>
          </div>
          <p class="text-xs text-muted">Yuborish Telegram limitlariga mos kichik navbatlarda bajariladi. Admin oynasini yopib qo'ysangiz, shu yerdan davom ettirishingiz mumkin.</p>
        </div>

        <div class="tg-preview">
          <div class="text-xs" style="opacity:0.7;">Jonli Telegram ko'rinishi</div>
          <div class="tg-preview-bubble">
            <strong id="prev-title">Yangi turnir boshlandi! 🚀</strong>
            <p id="prev-text" class="mt-2">Qishki Olimpiadada qatnashib +500 XP va Premium Oltin sertifikat yuting!</p>
          </div>
          <div id="prev-btn" class="tg-preview-btn">Qatnashish 🚀</div>
        </div>
      </div>
      <div class="card flex-col gap-3">
        <h2 class="text-base font-bold">Yuborish holati</h2>
        ${(serverAdminData.broadcasts || []).slice(0, 5).map((campaign) => `
          <div class="card-sm flex items-center justify-between gap-2">
            <div><strong class="text-sm">${esc(campaign.title || "E'lon")}</strong><div class="text-xs text-muted">Yuborildi: ${campaign.sent} · Xato: ${campaign.failed} · Navbatda: ${campaign.pending}</div></div>
            ${campaign.pending ? `<button type="button" class="btn btn-soft btn-pill btn-sm" data-resume-broadcast="${esc(campaign.id)}">Davom ettirish</button>` : `<span class="pill pill-success">${esc(campaign.status)}</span>`}
          </div>
        `).join("") || `<span class="text-xs text-muted">Hozircha yuborishlar yo'q.</span>`}
      </div>

      <div class="card flex-col gap-3">
        <div class="flex items-center justify-between"><h2 class="text-base font-bold">Bosh sahifa reklamasi</h2><span class="pill pill-neutral">${Number(serverAdminData.adViews) || 0} ko'rish</span></div>
        <label class="setting-row"><span>Faol</span><input id="landing-ad-active" type="checkbox" ${landingAd.active ? "checked" : ""} /></label>
        <div class="stats-grid-2">
          <div class="field"><label for="landing-ad-type">Media turi</label><select id="landing-ad-type" class="select"><option value="image" ${landingAd.type === "image" ? "selected" : ""}>Rasm</option><option value="video" ${landingAd.type === "video" ? "selected" : ""}>Video</option></select></div>
          <div class="field"><label for="landing-ad-ratio">Nisbat</label><select id="landing-ad-ratio" class="select"><option value="16:9" ${landingAd.aspectRatio !== "9:16" ? "selected" : ""}>16:9</option><option value="9:16" ${landingAd.aspectRatio === "9:16" ? "selected" : ""}>9:16</option></select></div>
        </div>
        <div class="field"><label for="landing-ad-media">HTTPS media URL</label><input id="landing-ad-media" class="input" type="url" value="${esc(landingAd.mediaUrl || "")}" placeholder="https://..." /></div>
        <div class="field"><label for="landing-ad-link">Ixtiyoriy bosiladigan URL</label><input id="landing-ad-link" class="input" type="url" value="${esc(landingAd.url || "")}" placeholder="https://..." /></div>
        <button id="btn-save-landing-ad" type="button" class="btn btn-primary btn-pill btn-sm" style="align-self:flex-start;">Reklamani saqlash</button>
      </div>
    `;

    const syncPrev = () => {
      document.getElementById("prev-title").textContent = document.getElementById("ad-title").value;
      document.getElementById("prev-text").textContent = document.getElementById("ad-text").value;
      document.getElementById("prev-btn").textContent = document.getElementById("ad-btn-text").value || "Ochish";
    };
    ["ad-title", "ad-text", "ad-btn-text"].forEach((id) => document.getElementById(id).addEventListener("input", syncPrev));

    document.getElementById("btn-push-site").addEventListener("click", async () => {
      const title = document.getElementById("ad-title").value.trim();
      const text = document.getElementById("ad-text").value.trim();
      const buttonText = document.getElementById("ad-btn-text").value.trim();
      const url = document.getElementById("ad-btn-url").value.trim();
      cfg.banner = { enabled: true, text: `${title} — ${text}`, buttonText, url };
      cfg.notifications.unshift({ id: "n-" + Date.now(), title, text, time: "Hozir", url });
      if (await Store.updateConfig(cfg)) toast("Banner va bildirishnomalar yangilandi!");
    });

    document.getElementById("btn-save-landing-ad").addEventListener("click", async () => {
      const mediaUrl = document.getElementById("landing-ad-media").value.trim();
      const url = document.getElementById("landing-ad-link").value.trim();
      const validHttps = (value) => !value || /^https:\/\//i.test(value);
      if (!validHttps(mediaUrl) || !validHttps(url) || (document.getElementById("landing-ad-active").checked && !mediaUrl)) {
        return toast("HTTPS media URL va ixtiyoriy havolani tekshiring.");
      }
      cfg.ad = {
        active: document.getElementById("landing-ad-active").checked,
        type: document.getElementById("landing-ad-type").value,
        aspectRatio: document.getElementById("landing-ad-ratio").value,
        mediaUrl,
        url
      };
      if (await Store.updateConfig(cfg)) toast("Bosh sahifa reklamasi saqlandi.");
    });

    document.getElementById("btn-copy-bot-ad").addEventListener("click", () => {
      const cmd = `/broadcast ${document.getElementById("ad-title").value} | ${document.getElementById("ad-text").value} | ${document.getElementById("ad-btn-text").value} | ${document.getElementById("ad-btn-url").value} | ${document.getElementById("ad-channel-url").value} | ${document.getElementById("ad-file-id").value} | ${document.getElementById("ad-media-type").value}`;
      copyToClipboard(cmd).then(() => toast("Bot buyrug'i nusxalandi.")).catch(() => toast("Nusxalab bo'lmadi."));
    });

    document.getElementById("btn-send-broadcast").addEventListener("click", async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const queued = await adminAction({
          action: "broadcast",
          title: document.getElementById("ad-title").value.trim(),
          text: document.getElementById("ad-text").value.trim(),
          buttonText: document.getElementById("ad-btn-text").value.trim(),
          redirectUrl: document.getElementById("ad-btn-url").value.trim(),
          channelPostUrl: document.getElementById("ad-channel-url").value.trim(),
          mediaFileId: document.getElementById("ad-file-id").value.trim(),
          mediaType: document.getElementById("ad-media-type").value
        });
        await drainBroadcast(queued.id, button, queued.queued);
        await loadAdminData();
        renderAds(wrap);
      } catch (error) {
        console.error("Broadcast failed:", error);
        toast(error.message || "Xabar navbatga qo'shilmadi.");
        button.disabled = false;
      }
    });

    wrap.querySelectorAll("[data-resume-broadcast]").forEach((button) => {
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          await drainBroadcast(button.getAttribute("data-resume-broadcast"), button, Number(serverAdminData.broadcasts.find((item) => item.id === button.getAttribute("data-resume-broadcast"))?.pending) || 0);
          await loadAdminData();
          renderAds(wrap);
        } catch (error) {
          toast(error.message || "Yuborishni davom ettirib bo'lmadi.");
          button.disabled = false;
        }
      });
    });
  }

  async function drainBroadcast(id, button, remaining) {
    let pending = remaining;
    let failed = 0;
    while (pending > 0) {
      button.textContent = `🚀 Yuborilmoqda… (${Math.max(0, pending)} qoldi)`;
      const result = await adminAction({ action: "broadcast-next", id });
      pending = result.pending;
      failed = Number(result.failed) || 0;
      if (!result.processed && pending > 0) throw new Error("Navbatdagi xabarni yuborib bo'lmadi.");
    }
    button.textContent = failed ? `Yakunlandi · ${failed} xato` : "🚀 Hammaga yuborildi";
    toast(failed ? `Navbat tugadi, ${failed} foydalanuvchiga yetkazilmadi.` : "E'lon navbati yakunlandi.");
  }

  async function copyToClipboard(value) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(value);
    const area = document.createElement("textarea");
    area.value = value;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    if (!copied) throw new Error("Clipboard unavailable");
  }

  function renderCerts(wrap) {
    const state = Store.getState();
    const cfg = Store.getConfig();
    wrap.innerHTML = `
      <div class="card flex-col gap-3">
        <h2 class="text-base font-bold">Sertifikat talablari va fan dizaynlari</h2>
        <div class="stats-grid-2">
          <div class="field"><label for="cert-min-questions">Minimal savollar (kamida 20)</label><input id="cert-min-questions" class="input" type="number" min="20" max="200" value="${Math.max(20, Number((cfg.certificateRules || {}).minQuestions) || 20)}" /></div>
          <div class="field"><label for="cert-min-percent">Minimal natija (kamida 60%)</label><input id="cert-min-percent" class="input" type="number" min="60" max="100" value="${Math.max(60, Number((cfg.certificateRules || {}).minPercent) || 60)}" /></div>
        </div>
        <div class="field"><label for="cert-styles-json">Fanlar bo'yicha dizayn ranglari (JSON)</label><textarea id="cert-styles-json" class="textarea" rows="8">${esc(JSON.stringify(cfg.certificateStyles || {}, null, 2))}</textarea></div>
        <button id="btn-save-cert-rules" type="button" class="btn btn-primary btn-pill btn-sm" style="align-self:flex-start;">Talab va dizaynlarni saqlash</button>
      </div>

      <div class="card flex-col gap-3">
        <h2 class="text-base font-bold">Asoschi / Direktor imzosi (PNG)</h2>
        <div class="stats-grid-2">
          <div class="field">
            <label>Imzo egasi nomi</label>
            <input id="sig-name" class="input" value="${esc(cfg.signatureName || "ImtihonPro Direktori")}" />
          </div>
          <div class="field">
            <label>Shaffof PNG yuklash</label>
            <input id="sig-file" type="file" accept="image/png,image/webp" class="input" />
          </div>
        </div>
        ${cfg.signatureDataUrl ? `<img src="${cfg.signatureDataUrl}" alt="Signature" style="max-height:70px;background:var(--surface-muted);padding:8px;border-radius:10px;width:fit-content;" />` : `<span class="text-xs text-muted">Hozircha vektor imzo ishlatilmoqda.</span>`}
        <button id="btn-save-sig" type="button" class="btn btn-primary btn-pill btn-sm" style="align-self:flex-start;">Saqlash</button>
      </div>

      <div class="card flex-col gap-3">
        <h3 class="text-base font-bold">Berilgan sertifikatlar (QR Revoke / Restore)</h3>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead><tr><th>ID</th><th>Ism</th><th>Fan</th><th>Natija</th><th>Holat</th><th>Amal</th></tr></thead>
            <tbody>
              ${state.certificates.map((c) => {
                const rev = c.revoked || (cfg.revokedCerts || []).includes(c.id);
                return `<tr>
                  <td><code>${esc(c.id)}</code></td>
                  <td>${esc(c.name)}</td>
                  <td>${esc(c.subjectName)}</td>
                  <td>${c.percent}% (${c.grade})</td>
                  <td><span class="pill ${rev ? "pill-danger" : "pill-success"}">${rev ? "Bekor" : "Haqiqiy"}</span></td>
                  <td><button type="button" class="btn ${rev ? "btn-success" : "btn-danger"} btn-pill btn-sm" data-toggle-rev="${esc(c.id)}">${rev ? "Tiklash" : "Bekor qilish"}</button></td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("btn-save-cert-rules").addEventListener("click", async () => {
      const minQuestions = Number(document.getElementById("cert-min-questions").value);
      const minPercent = Number(document.getElementById("cert-min-percent").value);
      if (!Number.isInteger(minQuestions) || minQuestions < 20 || minQuestions > 200 ||
          !Number.isInteger(minPercent) || minPercent < 60 || minPercent > 100) {
        return toast("Minimal talablar 20 savol va 60% dan past bo'lmasligi kerak.");
      }
      let styles;
      try {
        styles = JSON.parse(document.getElementById("cert-styles-json").value || "{}");
        if (!styles || Array.isArray(styles) || typeof styles !== "object" ||
            Object.values(styles).some((style) => !style || typeof style !== "object" ||
              Object.values(style).some((color) => typeof color !== "string" || !/^#[0-9a-f]{3,8}$/i.test(color)))) {
          throw new Error("Invalid style values");
        }
      } catch (error) {
        return toast(`Dizayn JSON noto'g'ri: ${error.message}`);
      }
      cfg.certificateRules = { minQuestions, minPercent };
      cfg.certificateStyles = styles;
      if (await Store.updateConfig(cfg)) toast("Sertifikat talablari va dizaynlari saqlandi.");
    });

    document.getElementById("sig-file").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = async () => {
        cfg.signatureDataUrl = reader.result;
        if (await Store.updateConfig(cfg)) {
          toast("Imzo yuklandi!");
          renderCerts(wrap);
        }
      };
      reader.readAsDataURL(f);
    });

    document.getElementById("btn-save-sig").addEventListener("click", async () => {
      cfg.signatureName = document.getElementById("sig-name").value.trim();
      if (await Store.updateConfig(cfg)) toast("Saqlandi!");
    });

    wrap.querySelectorAll("[data-toggle-rev]").forEach((b) => {
      b.addEventListener("click", async () => {
        const id = b.getAttribute("data-toggle-rev");
        const cert = state.certificates.find((c) => c.id === id);
        cfg.revokedCerts = cfg.revokedCerts || [];
        if (cfg.revokedCerts.includes(id)) {
          cfg.revokedCerts = cfg.revokedCerts.filter((x) => x !== id);
          if (cert) cert.revoked = false;
        } else {
          cfg.revokedCerts.push(id);
          if (cert) cert.revoked = true;
        }
        if (!await Store.updateConfig(cfg)) return;
        Store.saveState();
        renderCerts(wrap);
      });
    });
  }

  function renderUsers(wrap) {
    const state = Store.getState();
    const cfg = Store.getConfig();
    wrap.innerHTML = `
      <div class="admin-2col flex-col gap-4">
        <div class="card flex-col gap-3">
          <h2 class="text-base font-bold">Foydalanuvchiga XP berish / ayirish</h2>
          <div class="field"><label for="xp-target-id">Telegram foydalanuvchi ID</label><input id="xp-target-id" class="input" inputmode="numeric" placeholder="123456789" /></div>
          <div class="stats-grid-2">
            <div class="field"><label for="xp-adjustment">XP miqdori (+/-)</label><input id="xp-adjustment" class="input" type="number" step="1" placeholder="500 yoki -100" /></div>
            <div class="field"><label for="xp-note">Izoh (log uchun)</label><input id="xp-note" class="input" maxlength="500" placeholder="Mukofot sababi" /></div>
          </div>
          <button id="btn-grant-xp" type="button" class="btn btn-primary btn-pill btn-sm" style="align-self:flex-start;">XP o'zgarishini saqlash</button>
          <h3 class="text-sm font-bold mt-2">Oxirgi XP yozuvlari</h3>
          ${(serverAdminData.xpLogs || []).slice(0, 8).map((log) => `
            <div class="card-sm flex items-center justify-between gap-2">
              <span class="text-xs">${esc(log.userId)} · ${esc(log.note)}</span>
              <strong class="text-xs ${Number(log.amount) < 0 ? "text-danger" : "text-success"}">${Number(log.amount) > 0 ? "+" : ""}${Number(log.amount)} XP</strong>
            </div>
          `).join("") || `<span class="text-xs text-muted">XP yozuvlari mavjud emas.</span>`}
        </div>
        <div class="card flex-col gap-3">
          <h2 class="text-base font-bold">Qo'shimcha administratorlar</h2>
          <p class="text-xs text-secondary">ADMIN_IDS muhit sozlamasidagi asosiy administratorlar o'zgarmaydi.</p>
          <div class="flex gap-2"><input id="new-admin-id" class="input" inputmode="numeric" placeholder="Telegram ID" /><button id="btn-add-admin" type="button" class="btn btn-primary btn-pill btn-sm">Qo'shish</button></div>
          ${(serverAdminData.adminIds || []).map((id) => `
            <div class="card-sm flex items-center justify-between gap-2"><code>${esc(id)}</code>
              ${(serverAdminData.protectedAdminIds || []).includes(String(id)) ? `<span class="pill pill-neutral">Asosiy</span>` : `<button type="button" class="btn btn-danger btn-pill btn-sm" data-admin-remove="${esc(id)}">O'chirish</button>`}
            </div>
          `).join("")}
        </div>
      </div>
      <div class="admin-2col flex-col gap-4">
        <div class="card flex-col gap-3">
          <h2 class="text-base font-bold">Anti-Cheat signallar (${state.antiCheatFlags.length})</h2>
          ${!state.antiCheatFlags.length
            ? `<p class="text-xs text-muted">Shubhali faollik aniqlanmagan.</p>`
            : state.antiCheatFlags.map((f) => `
                <div class="card-sm flex items-center justify-between">
                  <div>
                    <strong class="text-sm">${esc(f.user)}</strong>
                    <div class="text-xs text-muted">${esc(f.subject)} · ${esc(f.reason)}</div>
                  </div>
                  <span class="pill pill-danger">${esc(f.time)}</span>
                </div>
              `).join("")
          }
        </div>

        <div class="card flex-col gap-3">
          <h2 class="text-base font-bold">Promo-kodlar</h2>
          <div class="flex gap-2">
            <input id="new-promo-code" class="input" placeholder="KOD (masalan: BAHOR26)" style="text-transform:uppercase;" />
            <input id="new-promo-xp" type="number" class="input" style="max-width:110px;" value="200" />
            <button id="btn-add-promo" type="button" class="btn btn-primary btn-pill btn-sm">➕</button>
          </div>
          ${(cfg.promoCodes || []).map((p, idx) => `
            <div class="card-sm flex items-center justify-between">
              <div><strong>${esc(p.code)}</strong> <span class="text-xs text-muted">+${p.xp} XP</span></div>
              <button type="button" class="btn btn-danger btn-pill btn-sm" data-del-promo="${idx}">×</button>
            </div>
          `).join("")}
        </div>
      </div>
    `;

    document.getElementById("btn-grant-xp").addEventListener("click", async () => {
      try {
        await adminAction({
          action: "grant-xp",
          targetId: document.getElementById("xp-target-id").value.trim(),
          amount: Number(document.getElementById("xp-adjustment").value),
          note: document.getElementById("xp-note").value.trim()
        });
        await loadAdminData();
        toast("XP o'zgarishi saqlandi.");
        renderUsers(wrap);
      } catch (error) {
        toast(error.message || "XP o'zgarishini saqlab bo'lmadi.");
      }
    });

    document.getElementById("btn-add-admin").addEventListener("click", async () => {
      try {
        await adminAction({ action: "admin-add", id: document.getElementById("new-admin-id").value.trim() });
        await loadAdminData();
        toast("Administrator saqlandi.");
        renderUsers(wrap);
      } catch (error) {
        toast(error.message || "Administrator qo'shilmadi.");
      }
    });

    wrap.querySelectorAll("[data-admin-remove]").forEach((button) => {
      button.addEventListener("click", async () => {
        try {
          await adminAction({ action: "admin-remove", id: button.getAttribute("data-admin-remove") });
          await loadAdminData();
          toast("Administrator o'chirildi.");
          renderUsers(wrap);
        } catch (error) {
          toast(error.message || "Administratorni o'chirib bo'lmadi.");
        }
      });
    });

    document.getElementById("btn-add-promo").addEventListener("click", async () => {
      const code = document.getElementById("new-promo-code").value.trim().toUpperCase();
      const xp = Number(document.getElementById("new-promo-xp").value) || 100;
      if (!code) return;
      cfg.promoCodes = cfg.promoCodes || [];
      cfg.promoCodes.push({ code, xp, active: true });
      if (!await Store.updateConfig(cfg)) return;
      toast("Promo-kod qo'shildi!");
      renderUsers(wrap);
    });

    wrap.querySelectorAll("[data-del-promo]").forEach((b) => {
      b.addEventListener("click", async () => {
        cfg.promoCodes.splice(Number(b.getAttribute("data-del-promo")), 1);
        if (!await Store.updateConfig(cfg)) return;
        renderUsers(wrap);
      });
    });
  }

  function renderEvents(wrap, editing = null) {
    const subjects = Store.SUBJECTS.map((subject) =>
      `<option value="${esc(subject.id)}" ${editing && editing.subjectId === subject.id ? "selected" : ""}>${esc(I18N.t(subject.key))}</option>`
    ).join("");
    const eventDate = (value) => String(value || "").slice(0, 10);
    wrap.innerHTML = `
      <form id="event-form" class="card flex-col gap-3">
        <h2 class="text-base font-bold">${editing ? "Tadbirni tahrirlash" : "Turnir yoki bayram tadbiri yaratish"}</h2>
        <input id="event-id" type="hidden" value="${esc(editing && editing.id || "")}" />
        <div class="stats-grid-2">
          <div class="field"><label for="event-title">Sarlavha</label><input id="event-title" class="input" maxlength="120" required value="${esc(editing && editing.title || "")}" /></div>
          <div class="field"><label for="event-type">Turi</label><select id="event-type" class="select"><option value="tournament" ${editing && editing.type === "tournament" ? "selected" : ""}>Turnir</option><option value="holiday" ${editing && editing.type === "holiday" ? "selected" : ""}>Bayram tadbiri</option></select></div>
        </div>
        <div class="stats-grid-2">
          <div class="field"><label for="event-start">Boshlanish sanasi</label><input id="event-start" class="input" type="date" required value="${eventDate(editing && editing.startDate)}" /></div>
          <div class="field"><label for="event-end">Tugash sanasi</label><input id="event-end" class="input" type="date" required value="${eventDate(editing && editing.endDate)}" /></div>
        </div>
        <div class="stats-grid-2">
          <div class="field"><label for="event-subject">Fan (ixtiyoriy)</label><select id="event-subject" class="select"><option value="">Barcha fanlar</option>${subjects}</select></div>
          <div class="field"><label for="event-bonus">Bonus XP</label><input id="event-bonus" class="input" type="number" min="0" step="1" value="${Number(editing && editing.bonusXp) || 0}" /></div>
        </div>
        <div class="field"><label for="event-mode">Mukofot kimga beriladi</label><select id="event-mode" class="select"><option value="everyone" ${editing && editing.rewardMode === "everyone" ? "selected" : ""}>Barcha foydalanuvchiga</option><option value="winners" ${editing && editing.rewardMode === "winners" ? "selected" : ""}>G'oliblarga tanlangan Telegram ID'lar</option></select></div>
        <div class="field"><label for="event-winners">G'oliblar ID'si (vergul bilan, g'oliblar rejimida)</label><input id="event-winners" class="input" value="${esc(editing && (editing.winnerIds || []).join(",") || "")}" placeholder="123456789, 987654321" /></div>
        <div class="flex gap-2"><button class="btn btn-primary btn-pill btn-sm" type="submit">Saqlash</button>${editing ? `<button id="btn-cancel-event-edit" class="btn btn-secondary btn-pill btn-sm" type="button">Bekor qilish</button>` : ""}</div>
      </form>
      <div class="card flex-col gap-3">
        <h2 class="text-base font-bold">Saqlangan turnirlar va tadbirlar</h2>
        ${(serverAdminData.events || []).map((event) => `
          <div class="card-sm flex-col gap-2">
            <div class="flex items-center justify-between gap-2"><strong>${esc(event.title)}</strong><span class="pill ${event.type === "tournament" ? "pill-primary" : "pill-amber"}">${event.type === "tournament" ? "Turnir" : "Bayram"}</span></div>
            <div class="text-xs text-muted">${esc(event.startDate)} — ${esc(event.endDate)} · ${event.subjectId ? esc(event.subjectId) : "Barcha fanlar"} · ${Number(event.bonusXp) || 0} XP / ${event.rewardMode === "winners" ? "g'olib" : "barcha"}</div>
            ${event.rewardedAt ? `<span class="text-xs text-success">Mukofotlangan foydalanuvchilar: ${(event.rewardedUserIds || []).length}</span>` : ""}
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn btn-soft btn-pill btn-sm" data-event-edit="${esc(event.id)}">Tahrirlash</button>
              <button type="button" class="btn btn-primary btn-pill btn-sm" data-event-reward="${esc(event.id)}" ${event.rewardedAt ? "disabled" : ""}>XP mukofotini berish</button>
              <button type="button" class="btn btn-danger btn-pill btn-sm" data-event-delete="${esc(event.id)}">O'chirish</button>
            </div>
          </div>
        `).join("") || `<span class="text-xs text-muted">Tadbirlar hali yaratilmagan.</span>`}
      </div>
    `;

    document.getElementById("event-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        await adminAction({
          action: "event-save",
          id: document.getElementById("event-id").value || undefined,
          title: document.getElementById("event-title").value,
          type: document.getElementById("event-type").value,
          startDate: document.getElementById("event-start").value,
          endDate: document.getElementById("event-end").value,
          subjectId: document.getElementById("event-subject").value,
          bonusXp: Number(document.getElementById("event-bonus").value),
          rewardMode: document.getElementById("event-mode").value,
          winnerIds: document.getElementById("event-winners").value.split(",").map((id) => id.trim()).filter(Boolean)
        });
        await loadAdminData();
        toast("Tadbir saqlandi.");
        renderEvents(wrap);
      } catch (error) {
        toast(error.message || "Tadbirni saqlab bo'lmadi.");
      }
    });

    document.getElementById("btn-cancel-event-edit")?.addEventListener("click", () => renderEvents(wrap));
    wrap.querySelectorAll("[data-event-edit]").forEach((button) => {
      button.addEventListener("click", () => {
        const event = (serverAdminData.events || []).find((item) => item.id === button.getAttribute("data-event-edit"));
        if (event) renderEvents(wrap, event);
      });
    });
    wrap.querySelectorAll("[data-event-reward]").forEach((button) => {
      button.addEventListener("click", async () => {
        const event = (serverAdminData.events || []).find((item) => item.id === button.getAttribute("data-event-reward"));
        if (!event || !window.confirm(`“${event.title}” tadbiri uchun ${event.bonusXp} XP mukofotini berasizmi?`)) return;
        try {
          const result = await adminAction({ action: "event-reward", id: event.id });
          await loadAdminData();
          toast(`${result.rewarded} foydalanuvchiga mukofot berildi.`);
          renderEvents(wrap);
        } catch (error) {
          toast(error.message || "Mukofotni berib bo'lmadi.");
        }
      });
    });
    wrap.querySelectorAll("[data-event-delete]").forEach((button) => {
      button.addEventListener("click", async () => {
        if (!window.confirm("Tadbirni o'chirasizmi? Berilgan XP loglari saqlanib qoladi.")) return;
        try {
          await adminAction({ action: "event-delete", id: button.getAttribute("data-event-delete") });
          await loadAdminData();
          renderEvents(wrap);
        } catch (error) {
          toast(error.message || "Tadbirni o'chirib bo'lmadi.");
        }
      });
    });
  }

  function renderSettings(wrap) {
    const cfg = Store.getConfig();
    wrap.innerHTML = `
      <div class="card flex-col">
        <h2 class="text-base font-bold mb-2">Feature Flags (Tizim modullari)</h2>
        <div class="setting-row">
          <div><strong>Texnik profilaktika (Maintenance Mode)</strong><div class="text-xs text-muted">Saytni vaqtincha yopib qo'yish</div></div>
          <label class="switch"><input id="flag-maint" type="checkbox" ${cfg.maintenanceMode ? "checked" : ""} /><span class="switch-slider"></span></label>
        </div>
        <div class="setting-row">
          <div><strong>Duel xonalari moduli</strong></div>
          <label class="switch"><input id="flag-duels" type="checkbox" ${cfg.featureFlags.duels ? "checked" : ""} /><span class="switch-slider"></span></label>
        </div>
        <div class="setting-row">
          <div><strong>Sertifikat generatori</strong></div>
          <label class="switch"><input id="flag-certs" type="checkbox" ${cfg.featureFlags.certificates ? "checked" : ""} /><span class="switch-slider"></span></label>
        </div>
        <div class="setting-row">
          <div><strong>Bosh sahifa banneri</strong></div>
          <label class="switch"><input id="flag-banner" type="checkbox" ${cfg.banner.enabled ? "checked" : ""} /><span class="switch-slider"></span></label>
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h2 class="text-base font-bold">Fanlarni yoqish va ikonkalari</h2>
        ${Store.SUBJECTS.map((subject) => `
          <div class="card-sm flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <strong>${esc(I18N.t(subject.key))}</strong>
              <label class="text-xs"><input type="checkbox" aria-label="${esc(subject.id)} enabled" data-subject-enabled="${esc(subject.id)}" ${(!cfg.subjectEnabled || cfg.subjectEnabled[subject.id] !== false) ? "checked" : ""} /> Faol</label>
            </div>
            <label class="text-xs text-muted" for="subject-icon-${esc(subject.id)}">Ikonka / logo: matn, HTTPS URL yoki Telegram file_id</label>
            <input id="subject-icon-${esc(subject.id)}" class="input" aria-label="${esc(subject.id)} icon" data-subject-icon="${esc(subject.id)}" maxlength="512" value="${esc((cfg.subjectIcons || {})[subject.id] || subject.code)}" />
          </div>
        `).join("")}
        <div class="field"><label for="brand-logo-text">Platforma logotipi matni</label><input id="brand-logo-text" class="input" value="${esc(cfg.brandName || "ImtihonPro")}" /></div>
        <button id="btn-save-subjects" type="button" class="btn btn-primary btn-pill btn-sm" style="align-self:flex-start;">Fan sozlamalarini saqlash</button>
      </div>

      <div class="card flex-col gap-3">
        <h2 class="text-base font-bold">Zaxira nusxa va sozlamalar</h2>
        <p class="text-xs text-secondary">Ma'lumotlar har kuni shaxsiy Telegram kanaliga zaxiralanadi.</p>
        <div class="flex flex-wrap gap-2">
          <button id="btn-export-cfg" type="button" class="btn btn-primary btn-pill">⬇ config.json yuklab olish</button>
          <button id="btn-reset-cfg" type="button" class="btn btn-secondary btn-pill">Standart holatga qaytarish</button>
          <button id="btn-restore-backup" type="button" class="btn btn-danger btn-pill" ${serverAdminData.backups && serverAdminData.backups.length ? "" : "disabled"}>Oxirgi zaxirani tiklash</button>
        </div>
        <p class="text-xs text-muted">${serverAdminData.backups && serverAdminData.backups.length ? `Oxirgi zaxira: ${esc(serverAdminData.backups[0].createdAt)}` : "Zaxira nusxasi mavjud emas."}</p>
      </div>
    `;

    document.getElementById("flag-maint").addEventListener("change", async (e) => { cfg.maintenanceMode = e.target.checked; if (await Store.updateConfig(cfg)) toast("Saqlandi!"); });
    document.getElementById("flag-duels").addEventListener("change", async (e) => { cfg.featureFlags.duels = e.target.checked; if (await Store.updateConfig(cfg)) toast("Saqlandi!"); });
    document.getElementById("flag-certs").addEventListener("change", async (e) => { cfg.featureFlags.certificates = e.target.checked; if (await Store.updateConfig(cfg)) toast("Saqlandi!"); });
    document.getElementById("flag-banner").addEventListener("change", async (e) => { cfg.banner.enabled = e.target.checked; if (await Store.updateConfig(cfg)) toast("Saqlandi!"); });
    document.getElementById("btn-save-subjects").addEventListener("click", async () => {
      cfg.subjectEnabled = cfg.subjectEnabled || {};
      cfg.subjectIcons = cfg.subjectIcons || {};
      wrap.querySelectorAll("[data-subject-enabled]").forEach((input) => {
        cfg.subjectEnabled[input.getAttribute("data-subject-enabled")] = input.checked;
      });
      wrap.querySelectorAll("[data-subject-icon]").forEach((input) => {
        cfg.subjectIcons[input.getAttribute("data-subject-icon")] = input.value.trim().slice(0, 512);
      });
      cfg.brandName = document.getElementById("brand-logo-text").value.trim().slice(0, 40) || "ImtihonPro";
      if (await Store.updateConfig(cfg)) toast("Fan sozlamalari saqlandi.");
    });
    document.getElementById("btn-export-cfg").addEventListener("click", () => { downloadJson("config.json", cfg); toast("config.json yuklab olindi!"); });
    document.getElementById("btn-reset-cfg").addEventListener("click", () => {
      localStorage.removeItem("imtihonpro_admin_config");
      location.reload();
    });
    document.getElementById("btn-restore-backup").addEventListener("click", async () => {
      const latest = serverAdminData.backups && serverAdminData.backups[0];
      if (!latest || !window.confirm("Eng so'nggi zaxiradan tiklaysizmi? Joriy ma'lumotlar almashtiriladi.")) return;
      try {
        const response = await fetch("./api/admin-restore", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...await adminHeaders() },
          body: JSON.stringify({ backupId: latest.id })
        });
        if (!response.ok) return toast("Zaxirani tiklab bo'lmadi.");
        toast("Zaxira muvaffaqiyatli tiklandi.");
        await loadAdminData();
        switchTab("settings");
      } catch (error) {
        console.error("Backup restore request failed:", error);
        toast("Zaxirani tiklab bo'lmadi.");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const theme = localStorage.getItem("ip_theme") || "light";
    document.documentElement.setAttribute("data-theme", theme);
    await Store.loadConfig();
    try {
      await loadAdminData();
    } catch (error) {
      console.error("Could not load admin data:", error);
      toast("Boshqaruv ma'lumotlarini yuklab bo'lmadi.");
    }

    document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-admin-tab")));
    });

    document.getElementById("admin-collapse")?.addEventListener("click", () => {
      document.getElementById("admin-sidebar")?.classList.toggle("collapsed");
    });

    document.getElementById("admin-theme-toggle")?.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("ip_theme", next);
    });

    switchTab("overview");
  });
})();
