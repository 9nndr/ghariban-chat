'use strict';
const { esc, inline } = require('./markdown');

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/* كل الأرقام في الواجهة عربية-هندية، زي المطبوعات المصرية */
function ar(n) {
  return String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
}

function parts(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return { day: '', month: '', year: '', full: '' };
  const day = ar(Number(m[3]));
  const month = MONTHS[Number(m[2]) - 1] || '';
  const year = ar(m[1]);
  return { day, month, year, full: day + ' ' + month + ' ' + year };
}

function formatDate(iso) {
  return parts(iso).full;
}

function isoDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
}

function countLabel(n) {
  if (n === 1) return 'مقال واحد';
  if (n === 2) return 'مقالين';
  if (n >= 3 && n <= 10) return ar(n) + ' مقالات';
  return ar(n) + ' مقال';
}

function readingLabel(minutes) {
  if (minutes === 1) return 'دقيقة';
  if (minutes === 2) return 'دقيقتين';
  if (minutes <= 10) return ar(minutes) + ' دقايق';
  return ar(minutes) + ' دقيقة';
}

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4.3-4.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
};

function icon(name, cls) {
  return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICONS[name] || '') + '</svg>';
}

const NAV = [
  ['/', 'المقالات'],
  ['/categories', 'التصنيفات'],
  ['/about', 'عنّي'],
];

function navLinks(active) {
  return NAV.map(([href, label]) =>
    '<a href="' + href + '"' + (active === href ? ' aria-current="page"' : '') + '>' + label + '</a>').join('');
}

function head(site, o) {
  const title = o.title ? o.title + ' — ' + site.name : site.name + ' — ' + site.tagline;
  const description = o.description || site.description;
  const canonical = site.url + (o.path || '/');
  const ogImage = site.url + (o.image || site.ogImage || '/img/og.png');
  const jsonld = o.jsonld ? '<script type="application/ld+json">' + JSON.stringify(o.jsonld) + '</script>' : '';
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#121110" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#f6f2e9" media="(prefers-color-scheme: light)">
<meta property="og:type" content="${o.type || 'website'}">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:locale" content="ar_EG">
<meta property="og:title" content="${esc(o.title || site.name)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(o.title || site.name)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(ogImage)}">
${o.published ? '<meta property="article:published_time" content="' + esc(o.published) + '">' : ''}
<link rel="alternate" type="application/rss+xml" title="${esc(site.name)}" href="/feed.xml">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/amiri-700-ar.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/blog.css?v=${site.assetV}">
${jsonld}`;
}

function layout(site, o) {
  const isHome = (o.path || '/') === '/';
  const name = isHome
    ? '<h1 class="name">' + esc(site.name) + '</h1>'
    : '<a class="name" href="/">' + esc(site.name) + '</a>';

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
    ${name}
    <div class="acts">
      <a class="ico" href="/search" aria-label="بحث">${icon('search')}</a>
      <button class="ico" id="theme" type="button" aria-label="تبديل الوضع">${icon('sun', 'i-sun')}${icon('moon', 'i-moon')}</button>
    </div>
  </div>
  <nav class="nav" aria-label="التنقل">${navLinks(o.active)}</nav>
</header>
<main id="main">
${o.body || ''}
</main>
<footer class="foot">
  <span>${esc(site.author)} · ${ar(site.year)}</span>
  <span class="foot-links"><a href="/feed.xml">RSS</a>${site.telegram ? ' · <a href="' + esc(site.telegram) + '" rel="me noopener">تليجرام</a>' : ''}</span>
</footer>
</div>
<script src="/blog.js?v=${site.assetV}" defer></script>
</body>
</html>`;
}

function row(post, big) {
  const d = parts(post.date);
  return `<li>
  <a class="row${big ? ' row-lead' : ''}" href="${post.url}">
    <span class="when"><b>${d.day}</b><span>${d.month}</span></span>
    <span class="what">
      <span class="t">${esc(post.title)}</span>
      <span class="x">${esc(post.excerpt)}</span>
      <span class="k">${esc(post.category)} · ${readingLabel(post.minutes)}</span>
    </span>
  </a>
</li>`;
}

function postList(posts, lead) {
  if (!posts.length) return '<p class="note">لسه مفيش حاجة هنا.</p>';
  return '<ul class="list">' + posts.map((p, i) => row(p, lead && i === 0)).join('\n') + '</ul>';
}

function homePage(site, data) {
  const body = `<p class="lede">${esc(site.tagline)}</p>
${postList(data.posts, true)}`;
  return layout(site, {
    path: '/',
    active: '/',
    description: site.description,
    body,
    jsonld: {
      '@context': 'https://schema.org', '@type': 'Blog', name: site.name, description: site.description,
      url: site.url, inLanguage: 'ar', author: { '@type': 'Person', name: site.author },
      blogPost: data.posts.slice(0, 10).map(p => ({ '@type': 'BlogPosting', headline: p.title, datePublished: isoDate(p.date), url: site.url + p.url })),
    },
  });
}

function postPage(site, post) {
  const d = parts(post.date);
  const tags = post.tags.length
    ? '<span class="tags">' + post.tags.map(t => '<a href="/tag/' + encodeURIComponent(t) + '">' + esc(t) + '</a>').join('<i aria-hidden="true">·</i>') + '</span>'
    : '';
  const navs = [];
  if (post.prev) navs.push('<a class="pn" href="' + post.prev.url + '"><span>أقدم</span><b>' + esc(post.prev.title) + '</b></a>');
  if (post.next) navs.push('<a class="pn" href="' + post.next.url + '"><span>أحدث</span><b>' + esc(post.next.title) + '</b></a>');
  const pager = navs.length ? '<nav class="pager" aria-label="مقالات قريبة">' + navs.join('') + '</nav>' : '';

  const body = `<article class="post">
  <header class="post-head">
    <p class="when-line"><time datetime="${isoDate(post.date)}">${d.full}</time></p>
    <h1>${esc(post.title)}</h1>
  </header>
  <div class="prose">${post.html}</div>
  <footer class="post-foot">
    <span>${esc(post.category)} · ${readingLabel(post.minutes)}</span>
    ${tags}
  </footer>
</article>${pager}`;

  return layout(site, {
    title: post.title,
    description: post.excerpt,
    path: post.url,
    active: '/',
    type: 'article',
    published: isoDate(post.date),
    body,
    jsonld: {
      '@context': 'https://schema.org', '@type': 'BlogPosting',
      headline: post.title, description: post.excerpt, datePublished: isoDate(post.date),
      inLanguage: 'ar', mainEntityOfPage: site.url + post.url,
      image: site.url + (site.ogImage || '/img/og.png'),
      author: { '@type': 'Person', name: site.author }, publisher: { '@type': 'Person', name: site.author },
      keywords: post.tags.join(', '), articleSection: post.category,
    },
  });
}

function listPage(site, heading, kind, name, posts) {
  const body = `<header class="page-head">
  <p class="crumb">${kind === 'tag' ? 'وسم' : 'تصنيف'}</p>
  <h1>${esc(name)}</h1>
  <p class="crumb">${countLabel(posts.length)}</p>
</header>
${postList(posts, false)}`;
  return layout(site, { title: heading, description: heading + ' — ' + site.name, path: '/' + kind + '/' + encodeURIComponent(name), active: '/categories', body });
}

function categoriesPage(site, data) {
  const cats = [...data.categories.entries()].map(([name, posts]) =>
    '<li><a href="/category/' + encodeURIComponent(name) + '">' + esc(name) + '</a><span>' + countLabel(posts.length) + '</span></li>').join('');
  const tags = [...data.tags.entries()].map(([name]) =>
    '<a href="/tag/' + encodeURIComponent(name) + '">' + esc(name) + '</a>').join('');
  const body = `<header class="page-head"><h1>التصنيفات</h1></header>
<ul class="plain">${cats}</ul>
<h2 class="sub">الوسوم</h2>
<div class="taglist">${tags}</div>`;
  return layout(site, { title: 'التصنيفات', description: 'كل تصنيفات ووسوم مدونة ' + site.author, path: '/categories', active: '/categories', body });
}

function searchForm(q, big) {
  return `<form class="find${big ? ' find-big' : ''}" action="/search" role="search">
  <label class="sr" for="q">ابحث في المدونة</label>
  <input id="q" type="search" name="q" value="${esc(q || '')}" placeholder="كلمة تبحث عنها" autocomplete="off"${big ? ' autofocus' : ''}>
  <button type="submit">ابحث</button>
</form>`;
}

function searchPage(site, q, results, total) {
  const body = `<header class="page-head">
  <h1>${q ? 'بحث' : 'ابحث في المدونة'}</h1>
</header>
${searchForm(q, true)}
${q ? '<p class="crumb count">' + (results.length ? countLabel(results.length) + ' من ' + countLabel(total) : 'مفيش نتيجة لـ «' + esc(q) + '»') + '</p>' : '<p class="crumb count">' + countLabel(total) + '</p>'}
${q && !results.length ? '<p class="note">جرّب كلمة أقصر أو أعم، أو بص على <a href="/categories">التصنيفات</a>.</p>' : ''}
${results.length ? postList(results, false) : ''}`;
  return layout(site, { title: q ? 'بحث: ' + q : 'بحث', description: 'ابحث في مقالات ' + site.name, path: '/search', active: '', query: q, body });
}

function aboutPage(site, about) {
  const body = `<header class="page-head"><h1>${esc(about.title || 'عنّي')}</h1></header>
<div class="prose about">${about.html}</div>`;
  return layout(site, { title: about.title || 'عنّي', description: about.plain.slice(0, 155), path: '/about', active: '/about', body });
}

function notFound(site) {
  const body = `<header class="page-head">
  <h1>الصفحة مش موجودة</h1>
</header>
<p class="note">الرابط قديم أو فيه غلطة. <a href="/">ارجع للمقالات</a>، أو دوّر هنا:</p>
${searchForm('', false)}`;
  return layout(site, { title: 'الصفحة مش موجودة', description: 'الصفحة مش موجودة', path: '/404', body });
}

function rss(site, posts) {
  const items = posts.map(p => `    <item>
      <title>${esc(p.title)}</title>
      <link>${site.url}${p.url}</link>
      <guid isPermaLink="true">${site.url}${p.url}</guid>
      <pubDate>${new Date(p.date + 'T09:00:00+02:00').toUTCString()}</pubDate>
      <category>${esc(p.category)}</category>
      <description>${esc(p.excerpt)}</description>
    </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(site.name)}</title>
    <link>${site.url}/</link>
    <atom:link href="${site.url}/feed.xml" rel="self" type="application/rss+xml"/>
    <description>${esc(site.description)}</description>
    <language>ar-eg</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>`;
}

module.exports = { layout, homePage, postPage, listPage, categoriesPage, searchPage, aboutPage, notFound, rss, formatDate, isoDate };
