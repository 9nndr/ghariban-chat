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

/* منع النسخ والاختصارات: ده بيمنع النسخ العادي، مش بيمنع اللي فاهم ياخد المحتوى */
(function () {
  var editable = function (el) {
    return !!(el && el.closest && el.closest('input, textarea, [contenteditable=""], [contenteditable="true"]'));
  };

  document.addEventListener('contextmenu', function (e) {
    if (!editable(e.target)) e.preventDefault();
  }, { passive: false });

  document.addEventListener('selectstart', function (e) {
    if (!editable(e.target)) e.preventDefault();
  }, { passive: false });

  document.addEventListener('dragstart', function (e) {
    if (e.target && e.target.tagName === 'IMG') e.preventDefault();
  }, { passive: false });

  ['copy', 'cut'].forEach(function (evt) {
    document.addEventListener(evt, function (e) {
      if (editable(e.target)) return;
      var sel = String(window.getSelection ? window.getSelection() : '');
      if (sel) e.preventDefault();
    }, { passive: false });
  });

  document.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase();
    var mod = e.ctrlKey || e.metaKey;
    if (e.key === 'F12') { e.preventDefault(); return; }
    if (!mod) return;
    if (k === 'u' || k === 's') { e.preventDefault(); return; }
    if (e.shiftKey && (k === 'i' || k === 'j' || k === 'c' || k === 'k')) e.preventDefault();
  });

  Array.prototype.forEach.call(document.images, function (img) {
    img.setAttribute('draggable', 'false');
  });
})();

/* واتساب: الاسم بيتنسخ على الجهاز، واللينك بيفتح واتساب بالاسم جواه */
(function () {
  var link = document.querySelector('a.wa');
  var hint = document.getElementById('wa-hint');
  if (!link) return;

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {}
  }

  function show() { if (hint) hint.hidden = false; }

  link.addEventListener('click', function () {
    var handle = link.getAttribute('data-handle') || link.textContent.trim();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(handle).then(show, function () { legacyCopy(handle); show(); });
    } else {
      legacyCopy(handle);
      show();
    }
  });
})();
