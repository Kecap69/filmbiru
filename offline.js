// OFFLINE GUARD — blokir layar saat internet mati
(function () {
  'use strict';

  const PING_INTERVAL = 4000;   // polling tiap 4 detik
  const PING_TIMEOUT  = 3000;   // timeout per ping
  const PING_URLS = [
    'https://www.gstatic.com/generate_204',
    'https://cdn.jsdelivr.net/favicon.ico'
  ];

  let overlay, iconEl, statusEl, statusText, retryBtn;
  let checkInterval = null;
  let isChecking = false;
  let isVisible = false;

  /* ---------- STYLES ---------- */
  function injectStyles() {
    if (document.getElementById('offline-guard-styles')) return;
    const style = document.createElement('style');
    style.id = 'offline-guard-styles';
    style.textContent = `
      #offline-overlay {
        position: fixed; inset: 0; z-index: 2147483647;
        display: none; align-items: center; justify-content: center;
        padding: 24px; text-align: center; overflow: auto;
        background:
          radial-gradient(circle at 50% 20%, rgba(67,56,202,0.35), transparent 55%),
          radial-gradient(circle at 50% 90%, rgba(190,24,93,0.18), transparent 60%),
          rgba(9, 9, 20, 0.97);
        backdrop-filter: blur(24px) saturate(140%);
        -webkit-backdrop-filter: blur(24px) saturate(140%);
        font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
        color: #fff;
        opacity: 0; transition: opacity .35s ease;
      }
      #offline-overlay.visible { display: flex; }
      #offline-overlay.show    { opacity: 1; }

      .og-card {
        max-width: 420px; width: 100%;
        transform: translateY(14px) scale(.98);
        transition: transform .45s cubic-bezier(.22,1,.36,1);
      }
      #offline-overlay.show .og-card { transform: translateY(0) scale(1); }

      /* --- Radar pulse --- */
      .og-radar {
        position: relative; width: 128px; height: 128px;
        margin: 0 auto 28px; display: flex;
        align-items: center; justify-content: center;
      }
      .og-radar::before, .og-radar::after {
        content: ''; position: absolute; inset: 0;
        border-radius: 50%;
        border: 2px solid rgba(239, 68, 68, .45);
        animation: og-pulse 2.2s ease-out infinite;
      }
      .og-radar::after { animation-delay: 1.1s; }
      .og-radar.online::before, .og-radar.online::after {
        border-color: rgba(34, 197, 94, .45);
      }
      @keyframes og-pulse {
        0%   { transform: scale(.85); opacity: .9; }
        100% { transform: scale(1.7); opacity: 0; }
      }

      .og-icon {
        width: 76px; height: 76px; border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        font-size: 36px; position: relative; z-index: 1;
        background: linear-gradient(135deg, #ef4444, #b91c1c);
        box-shadow:
          0 12px 40px rgba(239, 68, 68, .5),
          inset 0 1px 0 rgba(255, 255, 255, .25);
        transition: background .5s ease, box-shadow .5s ease, transform .3s ease;
        animation: og-bob 3s ease-in-out infinite;
      }
      .og-icon.online {
        background: linear-gradient(135deg, #22c55e, #15803d);
        box-shadow:
          0 12px 40px rgba(34, 197, 94, .5),
          inset 0 1px 0 rgba(255, 255, 255, .25);
      }
      @keyframes og-bob {
        0%, 100% { transform: translateY(0); }
        50%      { transform: translateY(-4px); }
      }

      /* --- Text --- */
      .og-title {
        font-size: 1.55rem; font-weight: 800; letter-spacing: -.02em;
        margin: 0 0 10px;
        background: linear-gradient(135deg, #fff 30%, #cbd5e1);
        -webkit-background-clip: text; background-clip: text;
        -webkit-text-fill-color: transparent;
      }
      .og-desc {
        font-size: .93rem; color: #94a3b8; line-height: 1.6;
        margin: 0 auto 26px; max-width: 340px;
      }

      /* --- Status pill --- */
      .og-status {
        display: inline-flex; align-items: center; gap: 10px;
        padding: 10px 16px; border-radius: 999px;
        background: rgba(239, 68, 68, .08);
        border: 1px solid rgba(239, 68, 68, .25);
        font-size: .82rem; font-weight: 500; color: #fca5a5;
        margin-bottom: 22px;
        transition: all .3s ease;
      }
      .og-status.checking {
        background: rgba(251, 191, 36, .08);
        border-color: rgba(251, 191, 36, .3);
        color: #fcd34d;
      }
      .og-status.online {
        background: rgba(34, 197, 94, .1);
        border-color: rgba(34, 197, 94, .35);
        color: #86efac;
      }
      .og-dot {
        width: 8px; height: 8px; border-radius: 50%;
        background: #ef4444; box-shadow: 0 0 12px currentColor;
        animation: og-blink 1.4s ease-in-out infinite;
      }
      .og-status.checking .og-dot { background: #fbbf24; }
      .og-status.online   .og-dot { background: #22c55e; }
      @keyframes og-blink {
        0%, 100% { opacity: 1; }
        50%      { opacity: .3; }
      }

      /* --- Retry button --- */
      .og-btn {
        appearance: none; border: none; cursor: pointer;
        padding: 13px 30px; border-radius: 12px;
        font-size: .9rem; font-weight: 700; color: #fff;
        font-family: inherit;
        background: linear-gradient(135deg, #6366f1, #4f46e5);
        box-shadow: 0 10px 28px rgba(79, 70, 229, .45);
        transition: transform .15s ease, box-shadow .25s ease, filter .2s ease;
        display: inline-flex; align-items: center; justify-content: center;
        gap: 8px;
      }
      .og-btn:hover:not(:disabled) {
        transform: translateY(-1px);
        box-shadow: 0 14px 34px rgba(79, 70, 229, .6);
        filter: brightness(1.1);
      }
      .og-btn:active:not(:disabled) { transform: translateY(0) scale(.98); }
      .og-btn:disabled { opacity: .65; cursor: not-allowed; }

      .og-spinner {
        width: 13px; height: 13px;
        border: 2px solid rgba(255, 255, 255, .35);
        border-top-color: #fff;
        border-radius: 50%;
        animation: og-spin .7s linear infinite;
      }
      @keyframes og-spin { to { transform: rotate(360deg); } }

      body.og-locked { overflow: hidden !important; }

      @media (prefers-reduced-motion: reduce) {
        .og-radar::before, .og-radar::after,
        .og-icon, .og-dot, .og-spinner { animation: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  /* ---------- DOM ---------- */
  function build() {
    overlay = document.createElement('div');
    overlay.id = 'offline-overlay';
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-live', 'assertive');
    overlay.innerHTML = `
      <div class="og-card">
        <div class="og-radar" id="og-radar">
          <div class="og-icon" id="og-icon">📡</div>
        </div>
        <h2 class="og-title">Koneksi Terputus</h2>
        <p class="og-desc">Kamu sedang offline. Periksa jaringan internetmu — kami akan otomatis menyambung kembali saat online.</p>
        <div class="og-status checking" id="og-status">
          <span class="og-dot"></span>
          <span id="og-status-text">Memeriksa koneksi...</span>
        </div>
        <div>
          <button class="og-btn" id="og-retry" type="button">Coba Lagi</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    iconEl     = overlay.querySelector('#og-icon');
    statusEl   = overlay.querySelector('#og-status');
    statusText = overlay.querySelector('#og-status-text');
    retryBtn   = overlay.querySelector('#og-retry');
    retryBtn.addEventListener('click', manualRetry);
  }

  /* ---------- PING ---------- */
  function ping(url) {
    return new Promise((resolve) => {
      const controller = new AbortController();
      const timer = setTimeout(() => { controller.abort(); resolve(false); }, PING_TIMEOUT);
      fetch(url, {
        method: 'GET',
        mode: 'no-cors',
        cache: 'no-store',
        signal: controller.signal
      })
        .then(() => { clearTimeout(timer); resolve(true); })
        .catch(() => { clearTimeout(timer); resolve(false); });
    });
  }

  async function checkConnection() {
    const results = await Promise.all(PING_URLS.map(ping));
    return results.some(Boolean);
  }

  /* ---------- UI STATE ---------- */
  function setUI(state) {
    const radar = overlay.querySelector('#og-radar');
    if (state === 'checking') {
      iconEl.classList.remove('online');
      iconEl.textContent = '📡';
      radar.classList.remove('online');
      statusEl.className = 'og-status checking';
      statusText.textContent = 'Memeriksa koneksi...';
      retryBtn.disabled = true;
      retryBtn.innerHTML = '<span class="og-spinner"></span>Memeriksa...';
    } else if (state === 'offline') {
      iconEl.classList.remove('online');
      iconEl.textContent = '📡';
      radar.classList.remove('online');
      statusEl.className = 'og-status';
      statusText.textContent = 'Tidak ada koneksi';
      retryBtn.disabled = false;
      retryBtn.textContent = 'Coba Lagi';
    } else if (state === 'online') {
      iconEl.classList.add('online');
      iconEl.textContent = '✓';
      radar.classList.add('online');
      statusEl.className = 'og-status online';
      statusText.textContent = 'Koneksi pulih!';
      retryBtn.disabled = true;
      retryBtn.textContent = 'Tersambung';
    }
  }

  /* ---------- FLOW ---------- */
  async function runCheck() {
    if (isChecking) return;
    isChecking = true;
    setUI('checking');

    const online = await checkConnection();
    isChecking = false;
    if (!isVisible) return;

    if (online) {
      setUI('online');
      setTimeout(hide, 900);
    } else {
      setUI('offline');
    }
  }

  function show() {
    if (isVisible) return;
    isVisible = true;
    document.body.classList.add('og-locked');
    overlay.classList.add('visible');
    requestAnimationFrame(() => overlay.classList.add('show'));

    stopPolling();
    setTimeout(runCheck, 60);
    checkInterval = setInterval(runCheck, PING_INTERVAL);
  }

  function hide() {
    if (!isVisible) return;
    isVisible = false;
    stopPolling();
    overlay.classList.remove('show');
    document.body.classList.remove('og-locked');
    setTimeout(() => {
      if (isVisible) return;
      overlay.classList.remove('visible');
      setUI('checking');
    }, 400);
  }

  function stopPolling() {
    if (checkInterval) { clearInterval(checkInterval); checkInterval = null; }
  }

  function manualRetry() { runCheck(); }

  function onOffline() { show(); }
  function onOnline()  { if (isVisible) runCheck(); }

  /* ---------- INIT ---------- */
  function init() {
    injectStyles();
    build();
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    if (!navigator.onLine) show();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
