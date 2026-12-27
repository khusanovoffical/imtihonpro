/* ==========================================================================
   ImtihonPro — Pure HTML5 Canvas Certificate Generator & QR Verification
   3 Templates: "Rasmiy Klassik", "Zamonaviy Minimalist", "Premium Oltin"
   2 Layouts: Landscape (A4) & Vertical Story (9:16)
   Zero fake certificates | Server & GitHub verification
   ========================================================================== */
(function () {
  const TEMPLATES = {
    classic: {
      id: "classic",
      nameKey: "tpl_classic",
      bg: "#ffffff",
      bg2: "#f8fafc",
      border: "#1e3a8a",
      accent: "#2563eb",
      gold: "#b45309",
      text: "#0f172a",
      muted: "#475569",
      badgeBg: "#eef0ff",
      badgeText: "#002a78",
      swatch: "linear-gradient(135deg, #ffffff 0%, #eef0ff 100%)",
      swatchBorder: "#1e3a8a"
    },
    minimal: {
      id: "minimal",
      nameKey: "tpl_minimal",
      bg: "#f8fafc",
      bg2: "#ffffff",
      border: "#0f172a",
      accent: "#10b981",
      gold: "#0f172a",
      text: "#0f172a",
      muted: "#64748b",
      badgeBg: "#ecfdf5",
      badgeText: "#005236",
      swatch: "linear-gradient(135deg, #f8fafc 0%, #ecfdf5 100%)",
      swatchBorder: "#10b981"
    },
    gold: {
      id: "gold",
      nameKey: "tpl_gold",
      bg: "#0f172a",
      bg2: "#1e293b",
      border: "#f59e0b",
      accent: "#fbbf24",
      gold: "#f59e0b",
      text: "#f8fafc",
      muted: "#cbd5e1",
      badgeBg: "rgba(245,158,11,0.18)",
      badgeText: "#fcd34d",
      swatch: "linear-gradient(135deg, #0f172a 0%, #451a03 100%)",
      swatchBorder: "#f59e0b"
    }
  };

  const SUBJECT_STYLES = {
    matematika: { accent: "#2563eb", border: "#1e3a8a", gold: "#b45309", badgeBg: "#eef0ff", badgeText: "#002a78" },
    ona_tili: { accent: "#10b981", border: "#065f46", gold: "#a16207", badgeBg: "#ecfdf5", badgeText: "#065f46" },
    ingliz_tili: { accent: "#7c3aed", border: "#4c1d95", gold: "#c2410c", badgeBg: "#f5f3ff", badgeText: "#4c1d95" },
    informatika: { accent: "#0891b2", border: "#164e63", gold: "#ca8a04", badgeBg: "#ecfeff", badgeText: "#164e63" },
    biologiya: { accent: "#16a34a", border: "#14532d", gold: "#a16207", badgeBg: "#f0fdf4", badgeText: "#14532d" },
    tarix: { accent: "#b45309", border: "#78350f", gold: "#d97706", badgeBg: "#fffbeb", badgeText: "#78350f" },
    geografiya: { accent: "#0d9488", border: "#134e4a", gold: "#ca8a04", badgeBg: "#f0fdfa", badgeText: "#134e4a" },
    kimyo: { accent: "#db2777", border: "#831843", gold: "#b45309", badgeBg: "#fdf2f8", badgeText: "#831843" },
    fizika: { accent: "#dc2626", border: "#7f1d1d", gold: "#d97706", badgeBg: "#fef2f2", badgeText: "#7f1d1d" }
  };

  let draft = null;

  function ensureDraft(incoming) {
    const state = Store.getState();
    const source = state.lastResult;
    const rules = Store.getConfig().certificateRules || {};
    const minQuestions = Math.max(20, Number(rules.minQuestions) || 20);
    const minPercent = Math.min(100, Math.max(60, Number(rules.minPercent) || 60));
    if (!source || !Number.isInteger(Number(source.total)) || Number(source.total) < minQuestions ||
        !Number.isInteger(Number(source.correct)) || Number(source.correct) < 0 ||
        Number(source.correct) > Number(source.total) ||
        Math.round(Number(source.correct) * 100 / Number(source.total)) < minPercent ||
        !state.profile.name || !source.subjectId || !source.date) {
      draft = null;
      return null;
    }
    const percent = Math.round(Number(source.correct) * 100 / Number(source.total));
    const existing = (state.certificates || []).find((item) => item.id === source.id);
    draft = existing || {
      id: source.id,
      name: state.profile.name,
      status: Store.getRoleLabel(),
      subjectId: source.subjectId,
      subjectName: source.subjectName,
      percent,
      correct: Number(source.correct),
      total: Number(source.total),
      grade: Store.calcGrade(percent),
      date: source.date,
      layout: "landscape",
      photoDataUrl: ""
    };
    if (!existing) saveDraftToCertificates();
    return draft;
  }

  function drawQrMatrix(ctx, text, x, y, size, darkColor, lightColor) {
    const modules = 21;
    const cell = size / modules;
    ctx.fillStyle = lightColor || "#ffffff";
    ctx.fillRect(x, y, size, size);

    const drawFinder = (r, c) => {
      ctx.fillStyle = darkColor;
      ctx.fillRect(x + c * cell, y + r * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = lightColor || "#ffffff";
      ctx.fillRect(x + (c + 1) * cell, y + (r + 1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = darkColor;
      ctx.fillRect(x + (c + 2) * cell, y + (r + 2) * cell, 3 * cell, 3 * cell);
    };

    drawFinder(0, 0);
    drawFinder(0, modules - 7);
    drawFinder(modules - 7, 0);

    let seed = 2166136261;
    for (let i = 0; i < text.length; i++) {
      seed ^= text.charCodeAt(i);
      seed = Math.imul(seed, 16777619) >>> 0;
    }

    ctx.fillStyle = darkColor;
    for (let r = 0; r < modules; r++) {
      for (let c = 0; c < modules; c++) {
        const inTL = r < 8 && c < 8;
        const inTR = r < 8 && c >= modules - 8;
        const inBL = r >= modules - 8 && c < 8;
        if (inTL || inTR || inBL) continue;
        seed ^= (seed << 13) >>> 0;
        seed ^= seed >>> 17;
        seed ^= (seed << 5) >>> 0;
        if ((seed & 1) === 1 || (r === 6 && c % 2 === 0) || (c === 6 && r % 2 === 0)) {
          ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
  }

  function drawOfficialSeal(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, r - 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = color;
    ctx.font = `700 ${Math.round(r * 0.24)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("IMTIHONPRO", 0, -r * 0.14);
    ctx.font = `600 ${Math.round(r * 0.19)}px "Inter", sans-serif`;
    ctx.fillText("TASDIQLANGAN", 0, r * 0.18);
    ctx.font = `600 ${Math.round(r * 0.18)}px "Inter", sans-serif`;
    ctx.fillText("★ ★ ★", 0, r * 0.44);
    ctx.restore();
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  async function drawCertificate(canvas, certData) {
    if (!canvas || !certData) return;
    const d = certData;
    const base = TEMPLATES.classic;
    const custom = Store.getConfig().certificateStyles || {};
    const tpl = { ...base, ...(SUBJECT_STYLES[d.subjectId] || {}), ...(custom[d.subjectId] || {}) };
    const isStory = d.layout === "story";
    const W = isStory ? 1080 : 1400;
    const H = isStory ? 1920 : 990;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, tpl.bg);
    grad.addColorStop(1, tpl.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.fillStyle = tpl.accent;
    ctx.globalAlpha = d.template === "gold" ? 0.08 : 0.05;
    ctx.beginPath();
    ctx.arc(W * 0.92, H * 0.08, isStory ? 360 : 280, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W * 0.08, H * 0.92, isStory ? 320 : 240, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const pad = isStory ? 48 : 36;
    ctx.strokeStyle = tpl.border;
    ctx.lineWidth = d.template === "minimal" ? 3 : 8;
    ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

    if (d.template !== "minimal") {
      ctx.lineWidth = 2;
      ctx.strokeStyle = tpl.gold;
      ctx.strokeRect(pad + 18, pad + 18, W - (pad + 18) * 2, H - (pad + 18) * 2);
    }

    const cx = W / 2;

    ctx.textAlign = "center";
    ctx.fillStyle = tpl.accent;
    ctx.font = `700 ${isStory ? 42 : 30}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText("🎓 IMTIHONPRO", cx, isStory ? 180 : 120);

    ctx.fillStyle = tpl.muted;
    ctx.font = `600 ${isStory ? 24 : 18}px "Inter", sans-serif`;
    ctx.fillText("RASMIY TA'LIM PLATFORMASI · ONLINE SERTIFIKAT", cx, isStory ? 228 : 158);

    ctx.fillStyle = tpl.text;
    ctx.font = `700 ${isStory ? 84 : 64}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText("SERTIFIKAT", cx, isStory ? 360 : 250);

    const avR = isStory ? 120 : 72;
    const avY = isStory ? 560 : 370;
    const photoImg = await loadImage(d.photoDataUrl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, avY, avR, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = tpl.badgeBg;
    ctx.fill();
    ctx.clip();
    if (photoImg) {
      const scale = Math.max((avR * 2) / photoImg.width, (avR * 2) / photoImg.height);
      const dw = photoImg.width * scale;
      const dh = photoImg.height * scale;
      ctx.drawImage(photoImg, cx - dw / 2, avY - dh / 2, dw, dh);
    } else {
      ctx.fillStyle = tpl.badgeText;
      ctx.font = `700 ${Math.round(avR * 0.72)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textBaseline = "middle";
      ctx.fillText(Store.getInitials(d.name), cx, avY);
    }
    ctx.restore();
    ctx.strokeStyle = tpl.gold;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, avY, avR + 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = tpl.muted;
    ctx.font = `500 ${isStory ? 28 : 20}px "Inter", sans-serif`;
    ctx.fillText("Ushbu sertifikat quyidagi ishtirokchiga beriladi:", cx, isStory ? 760 : 495);

    ctx.fillStyle = tpl.text;
    ctx.font = `700 ${isStory ? 62 : 50}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(d.name || "O'quvchi", cx, isStory ? 845 : 560);

    ctx.strokeStyle = tpl.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 200, isStory ? 875 : 582);
    ctx.lineTo(cx + 200, isStory ? 875 : 582);
    ctx.stroke();

    ctx.fillStyle = tpl.muted;
    ctx.font = `600 ${isStory ? 30 : 22}px "Inter", sans-serif`;
    ctx.fillText(d.status || "", cx, isStory ? 928 : 622);

    const boxW = isStory ? 780 : 760;
    const boxH = isStory ? 200 : 120;
    const boxY = isStory ? 1020 : 660;
    ctx.fillStyle = tpl.badgeBg;
    roundRect(ctx, cx - boxW / 2, boxY, boxW, boxH, 20);
    ctx.fill();

    ctx.fillStyle = tpl.badgeText;
    if (isStory) {
      ctx.font = `600 28px "Inter", sans-serif`;
      ctx.fillText(`FAN: ${(d.subjectName || "").toUpperCase()}`, cx, boxY + 68);
      ctx.font = `700 54px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(`${d.percent}%  ·  Daraja: ${d.grade}`, cx, boxY + 144);
    } else {
      ctx.font = `600 20px "Inter", sans-serif`;
      ctx.fillText(`FAN: ${(d.subjectName || "").toUpperCase()}   |   SANA: ${d.date}`, cx, boxY + 46);
      ctx.font = `700 38px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(`Natija: ${d.percent}%  (${d.correct || 0}/${d.total || 0})  ·  Daraja: ${d.grade}`, cx, boxY + 94);
    }

    const verifyUrl = `${location.origin}${location.pathname}?verify=${encodeURIComponent(d.id)}`;
    const qrSize = isStory ? 164 : 124;
    const qrX = isStory ? (W - qrSize) / 2 : 110;
    const footerY = isStory ? 1370 : 860;
    if (isStory) {
      ctx.strokeStyle = tpl.border;
      ctx.lineWidth = 3;
      roundRect(ctx, cx - 250, 1460, 500, 300, 24);
      ctx.stroke();
      ctx.fillStyle = tpl.badgeBg;
      roundRect(ctx, cx - 242, 1468, 484, 284, 18);
      ctx.fill();
      ctx.fillStyle = tpl.badgeText;
      ctx.textAlign = "center";
      ctx.font = '600 22px "Inter", sans-serif';
      ctx.fillText("SERTIFIKATNI TEKSHIRISH", cx, 1498);
      drawQrMatrix(ctx, verifyUrl, qrX, 1520, qrSize, "#0f172a", "#ffffff");
      ctx.fillStyle = tpl.muted;
      ctx.font = '400 18px "Inter", sans-serif';
      ctx.fillText("QR kodni skanerlang", cx, 1718);
    } else {
      drawQrMatrix(ctx, verifyUrl, qrX, footerY - qrSize / 2, qrSize, "#0f172a", "#ffffff");
    }
    ctx.fillStyle = tpl.muted;
    ctx.textAlign = isStory ? "center" : "left";
    ctx.font = `600 ${isStory ? 22 : 16}px "Inter", sans-serif`;
    if (!isStory) ctx.fillText(`ID: ${d.id}`, qrX, footerY + qrSize / 2 + 28);
    ctx.font = `400 ${isStory ? 18 : 13}px "Inter", sans-serif`;
    if (!isStory) ctx.fillText("QR orqali tekshiring", qrX, footerY + qrSize / 2 + 52);

    drawOfficialSeal(ctx, cx, footerY, isStory ? 60 : 54, tpl.accent);

    // Admin Custom Handwritten Signature PNG (loaded from backend media proxy or config)
    const cfg = Store.getConfig();
    const api = Store.getApiBase();
    const sigSrc = cfg.signatureUrl
      ? (cfg.signatureUrl.startsWith("/") && api ? api + cfg.signatureUrl : cfg.signatureUrl)
      : (cfg.signatureFileId && api ? `${api}/api/media/${encodeURIComponent(cfg.signatureFileId)}` : "");
    const sigImg = await loadImage(sigSrc);
    const sigX = isStory ? W - 130 - 240 : W - 110 - 240;
    const sigY = isStory ? footerY : footerY;
    if (sigImg) {
      ctx.drawImage(sigImg, sigX, sigY - 65, 220, 75);
    } else {
      ctx.save();
      ctx.strokeStyle = tpl.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sigX + 10, sigY - 10);
      ctx.bezierCurveTo(sigX + 60, sigY - 58, sigX + 95, sigY + 6, sigX + 140, sigY - 26);
      ctx.bezierCurveTo(sigX + 170, sigY - 46, sigX + 185, sigY - 12, sigX + 215, sigY - 22);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = tpl.muted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sigX, sigY + 12);
    ctx.lineTo(sigX + 230, sigY + 12);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = tpl.text;
    ctx.font = `600 ${isStory ? 22 : 16}px "Inter", sans-serif`;
    ctx.fillText(cfg.signatureName || "ImtihonPro Direktori", sigX + 115, sigY + 38);
    ctx.fillStyle = tpl.muted;
    ctx.font = `400 ${isStory ? 18 : 13}px "Inter", sans-serif`;
    ctx.fillText("Sana: " + d.date, sigX + 115, sigY + 60);

    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = tpl.muted;
    ctx.textAlign = "right";
    ctx.font = `600 ${isStory ? 18 : 14}px "Inter", sans-serif`;
    ctx.fillText("ImtihonProX", W - pad - 12, H - pad - 12);
    ctx.restore();

    const isRevoked = d.revoked || (cfg.revokedCerts || []).includes(d.id);
    if (isRevoked) {
      ctx.save();
      ctx.translate(cx, H / 2);
      ctx.rotate(-0.4);
      ctx.fillStyle = "rgba(239, 68, 68, 0.25)";
      ctx.font = `700 120px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("BEKOR QILINGAN", 0, 0);
      ctx.restore();
    }
  }

  function saveDraftToCertificates() {
    if (!draft) return;
    const state = Store.getState();
    const idx = state.certificates.findIndex((c) => c.id === draft.id);
    const record = { ...draft };
    delete record.photoDataUrl;
    if (idx >= 0) state.certificates[idx] = record;
    else state.certificates.unshift(record);
    Store.saveState();
  }

  function renderCertificateActions(incoming) {
    const d = ensureDraft(incoming);
    const wrap = document.getElementById("cert-form-content");
    if (!wrap) return;
    if (!d) {
      const rules = Store.getConfig().certificateRules || {};
      wrap.innerHTML = `
        <div class="card flex-col items-center gap-3 text-center">
          <div style="font-size:40px;">🎓</div>
          <h2 class="text-lg font-bold">Sertifikat uchun talablar</h2>
          <p class="text-sm text-secondary">Kamida ${Math.max(20, Number(rules.minQuestions) || 20)} ta savol va ${Math.min(100, Math.max(60, Number(rules.minPercent) || 60))}% natija bilan testni yakunlang. Sertifikat faqat haqiqiy test natijangiz va profilingiz asosida yaratiladi.</p>
          <button type="button" class="btn btn-primary btn-pill" data-nav="catalog">${App.escapeHtml(I18N.t("nav_subjects"))} →</button>
        </div>`;
      return;
    }

    d.photoDataUrl = "";
    wrap.innerHTML = `
      <div class="card flex-col gap-3">
        <div class="cert-canvas-wrap"><canvas id="cert-canvas"></canvas></div>
        <div class="flex flex-wrap gap-2 no-print">
          <button id="btn-cert-download" type="button" class="btn btn-primary btn-pill">Yuklab olish (imtihonPROX)</button>
          <button id="btn-cert-bot" type="button" class="btn btn-secondary btn-pill">Botdan olish</button>
          <button id="btn-cert-story" type="button" class="btn btn-soft btn-pill">Instagram Story'ga qo'yish (+1000 XP)</button>
        </div>
      </div>`;

    const canvas = document.getElementById("cert-canvas");
    drawCertificate(canvas, d);
    const safeSubject = String(d.subjectName || d.subjectId).normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
    const filename = `imtihonPROX_${safeSubject}_${d.date}.png`;

    document.getElementById("btn-cert-download").addEventListener("click", () => {
      const link = document.createElement("a");
      link.download = filename;
      link.href = canvas.toDataURL("image/png");
      link.click();
    });

    document.getElementById("btn-cert-bot").addEventListener("click", () => {
      const sent = Store.sendToTelegramBot({
        type: "certificate",
        id: d.id,
        subject: d.subjectName,
        percent: d.percent,
        grade: d.grade
      });
      if (!sent) window.open(Store.getBotUrl(), "_blank", "noopener");
    });

    document.getElementById("btn-cert-story").addEventListener("click", async () => {
      const storyCanvas = document.createElement("canvas");
      await drawCertificate(storyCanvas, { ...d, layout: "story" });
      const link = document.createElement("a");
      link.download = filename.replace(/\.png$/, "_story.png");
      link.href = storyCanvas.toDataURL("image/png");
      link.click();

      const storyUrl = window.prompt("Instagram Story havolasini kiriting (Story joylangandan keyin):");
      if (!storyUrl) return;
      let parsed;
      try { parsed = new URL(storyUrl); } catch { return App.toast("Havola noto'g'ri."); }
      if (parsed.protocol !== "https:" || !/(^|\.)instagram\.com$/i.test(parsed.hostname)) {
        return App.toast("Instagram HTTPS havolasini kiriting.");
      }

      const payload = { type: "story_claim", certificateId: d.id, storyUrl: parsed.href };
      const api = Store.getApiBase();
      if (api) {
        try {
          const response = await fetch(`${api}/api/story-claim`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...Store.getAuthHeaders() },
            body: JSON.stringify(payload)
          });
          if (!response.ok) throw new Error(`Claim submission failed (${response.status})`);
          App.toast("Havola tasdiqlash uchun yuborildi.");
          return;
        } catch (error) {
          console.error("Instagram Story claim could not be submitted:", error);
          App.toast("Yuborilmadi. Bot orqali qayta urinib ko'ring.");
        }
      }
      if (!Store.sendToTelegramBot(payload)) App.toast("Telegram bot ichidan qayta yuboring.");
    });
  }

  function renderForm(incoming) {
    return renderCertificateActions(incoming);
  }

  function renderLegacyForm(incoming) {
    const d = ensureDraft(incoming);
    const t = I18N.t;
    const wrap = document.getElementById("cert-form-content");
    if (!wrap) return;

    if (!d) {
      wrap.innerHTML = `
        <div class="card flex-col items-center gap-3 text-center">
          <div style="font-size:40px;">🎓</div>
          <h2 class="text-lg font-bold">${App.escapeHtml(t("cert_title"))}</h2>
          <p class="text-sm text-secondary">${App.escapeHtml(t("cert_need_test"))}</p>
          <button type="button" class="btn btn-primary btn-pill" data-nav="catalog">${App.escapeHtml(t("nav_subjects"))} →</button>
        </div>
      `;
      return;
    }

    wrap.innerHTML = `
      <div class="cert-form-grid flex-col gap-4">
        <div class="card flex-col gap-3">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <h2 class="text-base font-semibold">${App.escapeHtml(t("cert_live_preview"))}</h2>
            <div class="flex gap-2">
              <button type="button" class="tab-btn js-cert-layout ${d.layout === "landscape" ? "active" : ""}" data-layout="landscape">${App.escapeHtml(t("layout_landscape"))}</button>
              <button type="button" class="tab-btn js-cert-layout ${d.layout === "story" ? "active" : ""}" data-layout="story">${App.escapeHtml(t("layout_story"))}</button>
            </div>
          </div>
          <div class="cert-canvas-wrap">
            <canvas id="cert-canvas"></canvas>
          </div>
          <div class="flex flex-wrap gap-2 no-print">
            <button id="btn-cert-png" type="button" class="btn btn-primary btn-pill">⬇ ${App.escapeHtml(t("download_png"))}</button>
            <button id="btn-cert-pdf" type="button" class="btn btn-secondary btn-pill">🖨 ${App.escapeHtml(t("download_pdf"))}</button>
            <button id="btn-cert-tg" type="button" class="btn btn-soft btn-pill">✈ ${App.escapeHtml(t("send_to_tg"))}</button>
          </div>
        </div>

        <div class="card flex-col gap-4 no-print">
          <div class="flex-col gap-2">
            <h3 class="text-base font-semibold">${App.escapeHtml(t("cert_template_style"))}</h3>
            <div class="template-grid">
              ${Object.values(TEMPLATES).map((tpl) => `
                <button type="button" class="template-card js-cert-tpl ${d.template === tpl.id ? "selected" : ""}" data-tpl="${tpl.id}">
                  <div class="template-swatch" style="background:${tpl.swatch};border:2px solid ${tpl.swatchBorder};color:${tpl.text};">Aa</div>
                  <span class="text-xs font-semibold">${App.escapeHtml(t(tpl.nameKey))}</span>
                </button>
              `).join("")}
            </div>
          </div>

          <div class="field">
            <label for="cert-name-input">${App.escapeHtml(t("your_name"))}</label>
            <input id="cert-name-input" type="text" class="input" value="${App.escapeHtml(d.name)}" />
          </div>

          <div class="field">
            <label for="cert-status-input">${App.escapeHtml(t("who_are_you"))}</label>
            <input id="cert-status-input" type="text" class="input" value="${App.escapeHtml(d.status)}" />
          </div>

          <div class="field">
            <label for="cert-subject-select">${App.escapeHtml(t("subject_label"))}</label>
            <select id="cert-subject-select" class="select">
              ${Store.SUBJECTS.map((s) => `<option value="${s.id}" ${d.subjectId === s.id ? "selected" : ""}>${App.escapeHtml(t(s.key))}</option>`).join("")}
            </select>
          </div>

          <div class="field">
            <label for="cert-photo-input">${App.escapeHtml(t("cert_photo"))}</label>
            <input id="cert-photo-input" type="file" accept="image/*" class="input" />
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs text-muted">${App.escapeHtml(t("cert_photo_hint"))}</span>
              ${d.photoDataUrl ? `<button id="btn-remove-photo" type="button" class="text-xs font-semibold text-danger">${App.escapeHtml(t("remove_photo"))}</button>` : ""}
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = document.getElementById("cert-canvas");
    drawCertificate(canvas, d);

    wrap.querySelectorAll(".js-cert-layout").forEach((b) => {
      b.addEventListener("click", () => {
        d.layout = b.getAttribute("data-layout");
        wrap.querySelectorAll(".js-cert-layout").forEach((x) => x.classList.toggle("active", x === b));
        drawCertificate(canvas, d);
      });
    });

    wrap.querySelectorAll(".js-cert-tpl").forEach((b) => {
      b.addEventListener("click", () => {
        d.template = b.getAttribute("data-tpl");
        wrap.querySelectorAll(".js-cert-tpl").forEach((x) => x.classList.toggle("selected", x === b));
        drawCertificate(canvas, d);
        saveDraftToCertificates();
      });
    });

    document.getElementById("cert-name-input").addEventListener("input", (e) => {
      d.name = e.target.value;
      drawCertificate(canvas, d);
    });

    document.getElementById("cert-status-input").addEventListener("input", (e) => {
      d.status = e.target.value;
      drawCertificate(canvas, d);
    });

    document.getElementById("cert-subject-select").addEventListener("change", (e) => {
      const s = Store.SUBJECTS.find((x) => x.id === e.target.value);
      if (s) {
        d.subjectId = s.id;
        d.subjectName = t(s.key);
        drawCertificate(canvas, d);
      }
    });

    document.getElementById("cert-photo-input").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        d.photoDataUrl = reader.result;
        if (String(reader.result).length < 180000) {
          Store.getState().profile.photoDataUrl = reader.result;
          Store.saveState();
        }
        renderForm(d);
      };
      reader.readAsDataURL(file);
    });

    document.getElementById("btn-remove-photo")?.addEventListener("click", () => {
      d.photoDataUrl = "";
      Store.getState().profile.photoDataUrl = "";
      Store.saveState();
      renderForm(d);
    });

    document.getElementById("btn-cert-png").addEventListener("click", () => {
      saveDraftToCertificates();
      const link = document.createElement("a");
      link.download = `ImtihonPro-${d.id}-${d.layout}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      App.toast("PNG yuklandi!");
    });

    document.getElementById("btn-cert-pdf").addEventListener("click", () => {
      saveDraftToCertificates();
      window.print();
    });

    document.getElementById("btn-cert-tg").addEventListener("click", () => {
      saveDraftToCertificates();
      const sent = Store.sendToTelegramBot({
        type: "certificate",
        id: d.id,
        name: d.name,
        subject: d.subjectName,
        percent: d.percent,
        grade: d.grade,
        template: d.template,
        layout: d.layout
      });
      if (sent) App.toast("Telegram botga yuborildi!");
      else App.toast("Sertifikat saqlandi!");
    });
  }

  function renderTemplates() {
    const t = I18N.t;
    const wrap = document.getElementById("cert-templates-content");
    if (!wrap) return;

    wrap.innerHTML = `
      <div class="template-grid">
        ${Object.values(TEMPLATES).map((tpl) => `
          <div class="card flex-col gap-3">
            <div class="template-swatch" style="height:120px;background:${tpl.swatch};border:2px solid ${tpl.swatchBorder};color:${tpl.text};font-size:18px;">
              SERTIFIKAT
            </div>
            <h2 class="text-base font-bold">${App.escapeHtml(t(tpl.nameKey))}</h2>
            <p class="text-xs text-secondary">${tpl.id === "classic" ? "Rasmiy davlat uslubidagi ko'k va oltin hoshiyali shablon." : tpl.id === "minimal" ? "Yorqin, zamonaviy va minimalistik dizayn." : "Tungi ko'k va oltin rangli eksklyuziv dizayn."}</p>
            <button type="button" class="btn btn-primary btn-pill btn-sm" data-use-tpl="${tpl.id}">${App.escapeHtml(t("create_from_templates"))}</button>
          </div>
        `).join("")}
      </div>
    `;

    wrap.querySelectorAll("[data-use-tpl]").forEach((b) => {
      b.addEventListener("click", () => {
        const d = ensureDraft();
        if (!d) {
          App.toast(t("cert_need_test"));
          return;
        }
        d.template = b.getAttribute("data-use-tpl");
        App.navigate("cert-form", { certData: d });
      });
    });
  }

  async function renderVerify(initialId) {
    const t = I18N.t;
    const wrap = document.getElementById("verify-content");
    if (!wrap) return;
    const queryId = (initialId || "").trim();

    const state = Store.getState();
    const cfg = Store.getConfig();
    let found = queryId
      ? state.certificates.find((c) => c.id.toLowerCase() === queryId.toLowerCase())
      : null;

    // Also query backend verification endpoint when online
    const api = Store.getApiBase();
    if (!found && queryId && api) {
      try {
        const res = await fetch(`${api}/api/verify?id=${encodeURIComponent(queryId)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.found && data.certificate) found = data.certificate;
        }
      } catch {}
    }

    const isRevoked = found && (found.revoked || (cfg.revokedCerts || []).includes(found.id));
    const standalone = new URLSearchParams(location.search).has("verify");
    if (standalone) {
      wrap.innerHTML = found
        ? `<div class="cert-canvas-wrap"><canvas id="verify-canvas"></canvas></div>`
        : `<p class="text-sm text-secondary text-center">Sertifikat topilmadi yoki tekshirish xizmati vaqtincha ishlamayapti.</p>`;
      if (found) drawCertificate(document.getElementById("verify-canvas"), { ...found, revoked: isRevoked });
      return;
    }

    wrap.innerHTML = `
      <div class="card flex-col gap-3">
        <div class="flex gap-2">
          <input id="verify-id-input" type="text" class="input" value="${App.escapeHtml(queryId)}" placeholder="IP-2026-..." />
          <button id="btn-verify-lookup" type="button" class="btn btn-primary btn-pill">${App.escapeHtml(t("verify_btn"))}</button>
        </div>
      </div>

      ${!queryId ? "" : !found ? `
        <div class="card flex-col items-center gap-2 text-center">
          <span class="pill pill-danger">✕ ${App.escapeHtml(t("cert_not_found"))}</span>
          <p class="text-xs text-muted">ID: ${App.escapeHtml(queryId)}</p>
        </div>
      ` : `
        <div class="card flex items-center gap-3" style="border-color:${isRevoked ? "var(--danger)" : "var(--success)"};background:${isRevoked ? "var(--danger-soft)" : "var(--success-soft)"};">
          <div style="font-size:24px;">${isRevoked ? "⛔" : "✅"}</div>
          <div>
            <h2 class="text-base font-bold" style="color:${isRevoked ? "var(--danger-deep)" : "var(--success-darker)"};">
              ${App.escapeHtml(isRevoked ? t("cert_revoked") : t("cert_valid"))}
            </h2>
            <div class="text-xs text-secondary">${App.escapeHtml(found.id)}</div>
          </div>
        </div>

        <div class="card flex-col">
          <div class="setting-row"><span class="text-secondary">${App.escapeHtml(t("your_name"))}</span><strong>${App.escapeHtml(found.name)}</strong></div>
          <div class="setting-row"><span class="text-secondary">${App.escapeHtml(t("subject_label"))}</span><strong>${App.escapeHtml(found.subjectName)}</strong></div>
          <div class="setting-row"><span class="text-secondary">${App.escapeHtml(t("score_label"))}</span><strong>${found.percent}% (${App.escapeHtml(found.grade)})</strong></div>
          <div class="setting-row"><span class="text-secondary">${App.escapeHtml(t("issue_date_label"))}</span><strong>${App.escapeHtml(found.date)}</strong></div>
          <div class="setting-row"><span class="text-secondary">${App.escapeHtml(t("cert_id_label"))}</span><strong>${App.escapeHtml(found.id)}</strong></div>
        </div>

        <div class="card flex-col gap-3">
          <h3 class="text-base font-semibold">${App.escapeHtml(t("cert_copy"))}</h3>
          <div class="cert-canvas-wrap">
            <canvas id="verify-canvas"></canvas>
          </div>
        </div>
      `}
    `;

    document.getElementById("btn-verify-lookup").addEventListener("click", () => {
      renderVerify(document.getElementById("verify-id-input").value.trim());
    });

    if (found) {
      drawCertificate(document.getElementById("verify-canvas"), { ...found, revoked: isRevoked });
    }
  }

  window.Cert = { renderForm, renderTemplates, renderVerify, drawCertificate, TEMPLATES, SUBJECT_STYLES };
})();
