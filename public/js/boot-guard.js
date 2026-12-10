(function () {
  function show(title, detail) {
    var app = document.getElementById('app');
    if (!app) return;
    app.setAttribute('data-error', '1');
    app.innerHTML =
      '<div style="max-width:900px;margin:60px auto;padding:24px;border:1px solid rgba(251,113,133,.45);border-radius:16px;background:#160b14;color:#fecdd3;font-family:monospace;font-size:13px;white-space:pre-wrap">' +
      '<b style="font-size:16px">Ошибка загрузки интерфейса</b>\n\n' +
      String(title || '') + '\n\n' + String(detail || '') +
      '</div>';
  }
  window.addEventListener(
    'error',
    function (e) {
      if (e && e.target && e.target.tagName === 'SCRIPT') {
        show('Не удалось загрузить скрипт', e.target.src);
        return;
      }
      show(e.message || 'Uncaught error', (e.filename || '') + ':' + (e.lineno || '') + '\n' + (e.error && e.error.stack ? e.error.stack : ''));
    },
    true
  );
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason || {};
    show('Необработанная ошибка', (r.stack || r.message || String(r)));
  });
})();
