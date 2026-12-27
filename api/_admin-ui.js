const { requireAdmin } = require("./_lib");

module.exports = async function adminUi(req, res) {
  if (req.method !== "GET") {
    res.status(405).end("Not found");
    return;
  }
  if (!await requireAdmin(req, res)) return;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.status(200).end(`<!DOCTYPE html>
<html lang="uz" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ImtihonPro</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="css/styles.css" />
  <style>
    .admin-kpi-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:14px; }
    .admin-table-wrap { overflow-x:auto; }
    .admin-table { width:100%; border-collapse:collapse; font-size:13px; }
    .admin-table th,.admin-table td { padding:10px 12px; border-bottom:1px solid var(--border); text-align:left; }
    .admin-table th { color:var(--text-muted); font-weight:600; font-size:12px; }
    .bar-row { display:flex; align-items:center; gap:10px; font-size:13px; }
    .bar-track { flex:1; height:10px; background:var(--surface-muted); border-radius:9999px; overflow:hidden; }
    .bar-fill { height:100%; background:var(--primary); border-radius:9999px; }
    .tg-preview { background:linear-gradient(135deg,#0f172a,#1e293b); color:#fff; border-radius:16px; padding:18px; display:flex; flex-direction:column; gap:10px; }
    .tg-preview-bubble { background:rgba(255,255,255,.1); border-radius:12px; padding:12px; font-size:13px; line-height:1.5; }
    .tg-preview-btn { background:var(--primary); color:#fff; border-radius:10px; text-align:center; padding:8px 12px; font-weight:600; font-size:13px; }
    @media(min-width:1024px) { .admin-2col { display:grid; grid-template-columns:1.2fr 1fr; gap:18px; align-items:start; } .admin-mobile-tabs { display:none; } }
    .admin-mobile-tabs { display:flex; gap:6px; overflow-x:auto; padding-bottom:4px; }
    @media(max-width:480px) {
      .admin-topbar-row { flex-wrap:wrap; row-gap:6px; }
      .admin-topbar-row .topbar-left { flex:1 1 100%; gap:8px; }
      .admin-topbar-row .topbar-left .back-btn { padding:7px 10px; }
      .admin-topbar-row .topbar-left .back-btn span { display:none; }
      .admin-topbar-row #admin-page-title { min-width:0; font-size:17px; line-height:1.25; overflow-wrap:anywhere; }
      .admin-topbar-row .topbar-right { width:100%; justify-content:flex-end; }
      #admin-content .stats-grid-2 { grid-template-columns:minmax(0,1fr); }
      #admin-content .field { min-width:0; }
    }
  </style>
</head>
<body>
  <div class="main-layout">
    <aside id="admin-sidebar" class="sidebar">
      <div class="sidebar-top">
        <div class="sidebar-header"><div class="brand"><div class="brand-icon">IP</div><span class="brand-name">ImtihonPro</span></div><button id="admin-collapse" type="button" class="icon-btn" aria-label="Collapse">‹</button></div>
        <nav class="sidebar-nav">
          <button type="button" class="sidebar-link active" data-admin-tab="overview">📊 <span class="nav-label">Boshqaruv paneli</span></button>
          <button type="button" class="sidebar-link" data-admin-tab="ai">🤖 <span class="nav-label">AI Avto-test</span></button>
          <button type="button" class="sidebar-link" data-admin-tab="tests">📚 <span class="nav-label">Testlar & Shikoyatlar</span></button>
          <button type="button" class="sidebar-link" data-admin-tab="ads">📢 <span class="nav-label">Reklama tarqatish</span></button>
          <button type="button" class="sidebar-link" data-admin-tab="events">🏆 <span class="nav-label">Turnir & Tadbirlar</span></button>
          <button type="button" class="sidebar-link" data-admin-tab="certs">🎓 <span class="nav-label">Sertifikatlar</span></button>
          <button type="button" class="sidebar-link" data-admin-tab="users">🛡 <span class="nav-label">Anti-Cheat & Promo</span></button>
          <button type="button" class="sidebar-link" data-admin-tab="settings">⚙️ <span class="nav-label">Tizim sozlamalari</span></button>
        </nav>
      </div>
      <a href="index.html" class="btn btn-secondary btn-pill btn-sm">← Ilovaga qaytish</a>
    </aside>
    <div class="content-wrap" style="padding-bottom:32px;">
      <header class="topbar">
        <div class="topbar-row admin-topbar-row">
          <div class="topbar-left"><a href="index.html" class="back-btn">← <span>Orqaga</span></a><h1 id="admin-page-title" class="text-lg font-bold">Boshqaruv paneli</h1></div>
          <div class="topbar-right"><span class="pill pill-success">● Telegram Bot Sync</span><button id="admin-theme-toggle" type="button" class="icon-btn" aria-label="Toggle theme">🌙</button></div>
        </div>
        <div class="admin-mobile-tabs">
          <button type="button" class="tab-btn active" data-admin-tab="overview">Umumiy</button><button type="button" class="tab-btn" data-admin-tab="ai">AI</button><button type="button" class="tab-btn" data-admin-tab="tests">Testlar</button><button type="button" class="tab-btn" data-admin-tab="ads">E'lonlar</button><button type="button" class="tab-btn" data-admin-tab="events">Tadbirlar</button><button type="button" class="tab-btn" data-admin-tab="certs">Sertifikat</button><button type="button" class="tab-btn" data-admin-tab="users">Foydalanuvchi</button><button type="button" class="tab-btn" data-admin-tab="settings">Sozlamalar</button>
        </div>
      </header>
      <main class="page-body" id="admin-content"></main>
    </div>
  </div>
  <div id="toast-container" class="toast-container"></div>
  <script src="js/i18n.js"></script><script src="js/state.js"></script><script src="js/admin.js"></script>
</body>
</html>`);
};
