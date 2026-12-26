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
    certs: "Sertifikatlar va Imzo boshqaruvi",
    users: "Foydalanuvchilar, Anti-Cheat va Promo-kodlar",
    settings: "Tizim sozlamalari va Backup"
  };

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
    if (tab === "certs") renderCerts(wrap);
    if (tab === "users") renderUsers(wrap);
    if (tab === "settings") renderSettings(wrap);
  }

  function renderOverview(wrap) {
    const state = Store.getState();
    const cfg = Store.getConfig();
    const totalCerts = state.certificates.length;
    const openReports = state.reports.filter((r) => r.status === "open").length;
    const flags = state.antiCheatFlags.length;
    const customQ = state.adminQuestions.length;

    const bars = [
      { name: "Matematika", pct: 84 },
      { name: "Ingliz tili", pct: 72 },
      { name: "Ona tili", pct: 64 },
      { name: "Informatika", pct: 58 },
      { name: "Fizika", pct: 49 }
    ];

    wrap.innerHTML = `
      <div class="admin-kpi-grid">
        <div class="card-sm">
          <div class="text-xs text-muted">Faol foydalanuvchilar</div>
          <div class="font-display font-bold text-2xl text-primary mt-1">1,428</div>
          <div class="text-xs text-success mt-1">+12% bu hafta</div>
        </div>
        <div class="card-sm">
          <div class="text-xs text-muted">Berilgan sertifikatlar</div>
          <div class="font-display font-bold text-2xl text-success mt-1">${totalCerts}</div>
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
          ${bars.map((b) => `
            <div class="bar-row">
              <span style="width:110px;font-weight:500;">${b.name}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${b.pct}%"></div></div>
              <strong style="width:36px;text-align:right;">${b.pct}%</strong>
            </div>
          `).join("")}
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
              ${(state.quizHistory.length ? state.quizHistory.slice(0, 6) : [{ id: "IP-2026-84921", subject: "Matematika", percent: 92, grade: "A+", date: "2026-12-20" }]).map((h) => `
                <tr><td><code>${esc(h.id)}</code></td><td>${esc(h.subject)}</td><td>${h.percent}%</td><td><span class="pill pill-success">${esc(h.grade)}</span></td><td>${esc(h.date)}</td></tr>
              `).join("")}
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
            <h2 class="text-base font-bold">GitHub Actions + Gemini API Free Tier</h2>
            <p class="text-xs text-secondary mt-1">Har kuni/hafta bulutda 9 ta fan uchun yangi savollar yaratilib <code>data/tests.json</code> ga avtomatik commit qilinadi.</p>
          </div>
          <label class="switch">
            <input id="ai-flag" type="checkbox" ${cfg.featureFlags.aiAutoTests ? "checked" : ""} />
            <span class="switch-slider"></span>
          </label>
        </div>
        <div class="flex flex-wrap gap-2">
          <span class="pill pill-primary">Jadval: Har hafta (Yakshanba 03:00 UTC)</span>
          <span class="pill pill-success">Model: gemini-2.0-flash (Free)</span>
          <span class="pill pill-amber">Secret: GEMINI_API_KEY</span>
        </div>
        <div class="explanation-box">
          <strong>Ishga tushirish:</strong> GitHub repo → Settings → Secrets → Actions bo'limiga <code>GEMINI_API_KEY</code> qo'shing. So'ng <code>Actions → Auto Update Tests → Run workflow</code> tugmasini bosing. Kompyuteringizga hech narsa o'rnatish shart emas!
        </div>
      </div>

      <div class="card flex-col gap-3">
        <h3 class="text-base font-bold">Tekshiruv navbati (Review Queue — namuna)</h3>
        <div class="card-sm flex-col gap-2">
          <div class="flex items-center justify-between"><span class="pill pill-primary">Matematika · 10-sinf</span><span class="text-xs text-muted">O'rta</span></div>
          <p class="text-sm font-medium">Agar log₅(x) = 3 bo'lsa, x ning qiymatini toping.</p>
          <p class="text-xs text-secondary">Izoh: x = 5³ = 125.</p>
          <div class="flex gap-2">
            <button type="button" class="btn btn-success btn-pill btn-sm" id="btn-approve-ai">✓ Tasdiqlash</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById("ai-flag").addEventListener("change", (e) => {
      cfg.featureFlags.aiAutoTests = e.target.checked;
      Store.updateConfig(cfg);
      toast("AI Avto-test holati saqlandi!");
    });
    document.getElementById("btn-approve-ai").addEventListener("click", () => {
      Store.getState().adminQuestions.unshift({
        id: "ai-" + Date.now(),
        subjectId: "matematika",
        grade: [10, 11],
        difficulty: "medium",
        question: "Agar log₅(x) = 3 bo'lsa, x ning qiymatini toping.",
        options: ["15", "25", "125", "243"],
        answer: 2,
        explanation: "Logarifm ta'rifiga ko'ra x = 5³ = 125."
      });
      Store.saveState();
      toast("Savol bazaga qo'shildi!");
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
    `;

    document.getElementById("btn-add-q").addEventListener("click", () => {
      const text = document.getElementById("q-text").value.trim();
      const opts = ["q-a", "q-b", "q-c", "q-d"].map((id) => document.getElementById(id).value.trim());
      if (!text || opts.some((o) => !o)) return toast("Savol va barcha 4 variantni to'ldiring!");
      state.adminQuestions.unshift({
        id: "adm-" + Date.now(),
        subjectId: document.getElementById("q-subj").value,
        grade: [5, 6, 7, 8, 9, 10, 11],
        difficulty: document.getElementById("q-diff").value,
        question: text,
        options: opts,
        answer: Number(document.getElementById("q-ans").value),
        explanation: document.getElementById("q-exp").value.trim(),
        image: document.getElementById("q-img").value.trim()
      });
      Store.saveState();
      toast("Savol qo'shildi!");
      renderTests(wrap);
    });

    document.getElementById("btn-export-tests").addEventListener("click", () => {
      downloadJson("custom_questions.json", state.adminQuestions);
      toast("JSON yuklab olindi!");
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
  }

  function renderAds(wrap) {
    const cfg = Store.getConfig();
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
              <input id="ad-btn-url" class="input" value="https://t.me/imtihonpro_bot" />
            </div>
          </div>
          <div class="field">
            <label>Media Telegram <code>file_id</code> (video/rasm)</label>
            <input id="ad-file-id" class="input" placeholder="Botga yuborib olingan file_id..." />
          </div>
          <div class="flex flex-wrap gap-2">
            <button id="btn-push-site" type="button" class="btn btn-primary btn-pill">🌐 Sayt + Qo'ng'iroqchaga chiqarish</button>
            <button id="btn-copy-bot-ad" type="button" class="btn btn-secondary btn-pill">✈ Bot buyrug'ini nusxalash</button>
          </div>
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
    `;

    const syncPrev = () => {
      document.getElementById("prev-title").textContent = document.getElementById("ad-title").value;
      document.getElementById("prev-text").textContent = document.getElementById("ad-text").value;
      document.getElementById("prev-btn").textContent = document.getElementById("ad-btn-text").value || "Ochish";
    };
    ["ad-title", "ad-text", "ad-btn-text"].forEach((id) => document.getElementById(id).addEventListener("input", syncPrev));

    document.getElementById("btn-push-site").addEventListener("click", () => {
      const title = document.getElementById("ad-title").value.trim();
      const text = document.getElementById("ad-text").value.trim();
      const buttonText = document.getElementById("ad-btn-text").value.trim();
      const url = document.getElementById("ad-btn-url").value.trim();
      cfg.banner = { enabled: true, text: `${title} — ${text}`, buttonText, url };
      cfg.notifications.unshift({ id: "n-" + Date.now(), title, text, time: "Hozir", url });
      Store.updateConfig(cfg);
      toast("Banner va bildirishnomalar yangilandi!");
    });

    document.getElementById("btn-copy-bot-ad").addEventListener("click", () => {
      const cmd = `/broadcast ${document.getElementById("ad-title").value} | ${document.getElementById("ad-text").value} | ${document.getElementById("ad-btn-text").value} | ${document.getElementById("ad-btn-url").value}`;
      navigator.clipboard?.writeText(cmd).catch(() => {});
      toast("Bot buyrug'i nusxalandi!");
    });
  }

  function renderCerts(wrap) {
    const state = Store.getState();
    const cfg = Store.getConfig();
    wrap.innerHTML = `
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

    document.getElementById("sig-file").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        cfg.signatureDataUrl = reader.result;
        Store.updateConfig(cfg);
        toast("Imzo yuklandi!");
        renderCerts(wrap);
      };
      reader.readAsDataURL(f);
    });

    document.getElementById("btn-save-sig").addEventListener("click", () => {
      cfg.signatureName = document.getElementById("sig-name").value.trim();
      Store.updateConfig(cfg);
      toast("Saqlandi!");
    });

    wrap.querySelectorAll("[data-toggle-rev]").forEach((b) => {
      b.addEventListener("click", () => {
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
        Store.updateConfig(cfg);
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

    document.getElementById("btn-add-promo").addEventListener("click", () => {
      const code = document.getElementById("new-promo-code").value.trim().toUpperCase();
      const xp = Number(document.getElementById("new-promo-xp").value) || 100;
      if (!code) return;
      cfg.promoCodes = cfg.promoCodes || [];
      cfg.promoCodes.push({ code, xp, active: true });
      Store.updateConfig(cfg);
      toast("Promo-kod qo'shildi!");
      renderUsers(wrap);
    });

    wrap.querySelectorAll("[data-del-promo]").forEach((b) => {
      b.addEventListener("click", () => {
        cfg.promoCodes.splice(Number(b.getAttribute("data-del-promo")), 1);
        Store.updateConfig(cfg);
        renderUsers(wrap);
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
          <div><strong>1v1 Duel moduli</strong></div>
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
        <h2 class="text-base font-bold">Backup & GitHub Sinxronizatsiya</h2>
        <p class="text-xs text-secondary"><code>data/config.json</code> faylini yuklab olib GitHub repository ga commit qiling — barcha o'quvchilarda darhol yangilanadi!</p>
        <div class="flex flex-wrap gap-2">
          <button id="btn-export-cfg" type="button" class="btn btn-primary btn-pill">⬇ config.json yuklab olish</button>
          <button id="btn-reset-cfg" type="button" class="btn btn-secondary btn-pill">Standart holatga qaytarish</button>
        </div>
      </div>
    `;

    document.getElementById("flag-maint").addEventListener("change", (e) => { cfg.maintenanceMode = e.target.checked; Store.updateConfig(cfg); toast("Saqlandi!"); });
    document.getElementById("flag-duels").addEventListener("change", (e) => { cfg.featureFlags.duels = e.target.checked; Store.updateConfig(cfg); toast("Saqlandi!"); });
    document.getElementById("flag-certs").addEventListener("change", (e) => { cfg.featureFlags.certificates = e.target.checked; Store.updateConfig(cfg); toast("Saqlandi!"); });
    document.getElementById("flag-banner").addEventListener("change", (e) => { cfg.banner.enabled = e.target.checked; Store.updateConfig(cfg); toast("Saqlandi!"); });
    document.getElementById("btn-export-cfg").addEventListener("click", () => { downloadJson("config.json", cfg); toast("config.json yuklab olindi!"); });
    document.getElementById("btn-reset-cfg").addEventListener("click", () => {
      localStorage.removeItem("imtihonpro_admin_config");
      location.reload();
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const theme = localStorage.getItem("ip_theme") || "light";
    document.documentElement.setAttribute("data-theme", theme);
    await Store.loadConfig();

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
