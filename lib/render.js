'use strict';

const AR_DIGITS = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];

function ar(n) {
  return String(n).replace(/[0-9]/g, d => AR_DIGITS[Number(d)]);
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function head(site, o) {
  const title = o.title;
  const description = o.description;
  const canonical = site.url + (o.path || '/');
  const image = site.url + (o.image || '/img/anir.jpg');
  const jsonld = o.jsonld ? '<script type="application/ld+json">' + JSON.stringify(o.jsonld) + '</script>' : '';
  const robots = o.noindex ? '\n<meta name="robots" content="noindex">' : '';
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">${robots}
<link rel="canonical" href="${esc(canonical)}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#121110" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#f6f2e9" media="(prefers-color-scheme: light)">
<meta property="og:type" content="${o.type || 'website'}">
<meta property="og:site_name" content="${esc(site.author)}">
<meta property="og:locale" content="ar_EG">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="${o.card || 'summary'}">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/amiri-700-ar.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/blog.css?v=${site.assetV}">
${jsonld}`;
}

const ICON_SUN = '<svg class="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>';
const ICON_MOON = '<svg class="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';

function layout(site, o) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
${head(site, o)}
</head>
<body>
<a class="skip" href="#main">تخطَّ إلى المحتوى</a>
<div class="page">
<header class="site">
  <div class="bar">
    <div class="acts">
      <button class="ico" id="theme" type="button" aria-label="تبديل الوضع">${ICON_SUN}${ICON_MOON}</button>
    </div>
  </div>
</header>
<main id="main">
${o.body || ''}
</main>
<footer class="foot">
  <span>${esc(site.author)} · ${ar(site.year)}</span>
</footer>
</div>
<script src="/blog.js?v=${site.assetV}" defer></script>
</body>
</html>`;
}

function profilePage(site, profile) {
  const rows = (profile.accounts || []).map(a => {
    const handle = a.href
      ? '<a class="hdl' + (a.action === 'whatsapp' ? ' wa' : '') + '" dir="ltr" href="' + esc(a.href) + '"' +
        (a.action === 'whatsapp' ? ' data-handle="' + esc(a.handle) + '"' : '') +
        ' rel="me noopener">' + esc(a.handle) + '</a>'
      : '<span class="hdl" dir="ltr">' + esc(a.handle) + '</span>';
    return '<li><span class="lbl">' + esc(a.label) + '</span>' + handle + '</li>';
  }).join('');

  const body = `<div class="profile">
  <div class="plate">
    <img class="portrait" src="/img/anir.jpg" alt="${esc(site.author)}" width="480" height="600" decoding="async">
  </div>
  <h1 class="lockup"><span class="ar">${esc(site.author)}</span><span class="sep">—</span><span class="en">${esc(profile.latinName)}</span></h1>
  <p class="bio">${esc(profile.bio)}</p>
  <ul class="accounts">${rows}</ul>
  <p class="hint" id="wa-hint" aria-live="polite" hidden>الاسم اتنسخ — الصقه في بحث واتساب</p>
</div>`;

  const sameAs = (profile.accounts || []).filter(a => a.href && a.action !== 'whatsapp').map(a => a.href);

  return layout(site, {
    title: site.author + ' — ' + profile.latinName,
    description: profile.bio,
    path: '/',
    type: 'profile',
    image: '/img/anir.jpg',
    body,
    jsonld: {
      '@context': 'https://schema.org', '@type': 'Person',
      name: site.author, alternateName: profile.latinName,
      description: profile.bio, url: site.url + '/',
      image: site.url + '/img/anir.jpg', sameAs,
    },
  });
}

function notFound(site) {
  return layout(site, {
    title: 'الصفحة مش موجودة — ' + site.author,
    description: 'الصفحة مش موجودة',
    path: '/404',
    noindex: true,
    body: `<div class="nf">
  <h1>٤٠٤</h1>
  <p>الصفحة دي مش موجودة.</p>
  <p><a href="/">البروفايل</a></p>
</div>`,
  });
}

module.exports = { layout, profilePage, notFound };
