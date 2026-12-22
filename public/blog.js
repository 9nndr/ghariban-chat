/* theme toggle: system by default, manual override remembered */
(function () {
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) {}
  if (saved === 'dark' || saved === 'light') root.setAttribute('data-theme', saved);

  var btn = document.getElementById('theme');
  if (!btn) return;
  function current() {
    var explicit = root.getAttribute('data-theme');
    if (explicit) return explicit;
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  function label() {
    btn.setAttribute('aria-label', current() === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي');
    btn.setAttribute('title', btn.getAttribute('aria-label'));
  }
  label();
  btn.addEventListener('click', function () {
    var next = current() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) {}
    label();
  });
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', label);
})();
