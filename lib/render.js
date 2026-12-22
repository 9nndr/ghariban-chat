'use strict';
const { esc, inline } = require('./markdown');

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

function countLabel(n, one, two, few, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return n + ' ' + few;
  return n + ' ' + many;
}

function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return '';
  const day = Number(m[3]);
  const month = MONTHS[Number(m[2]) - 1] || '';
  return day + ' ' + month + ' ' + m[1];
}

function isoDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
}

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4.3-4.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
  folder: '<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2.5h7A1.5 1.5 0 0 1 19 10v7.5A1.5 1.5 0 0 1 17.5 19h-13A1.5 1.5 0 0 1 3 17.5z"/>',
  tag: '<path d="M4 4h7.2l8.8 8.8-7.2 7.2L4 11.2z"/><circle cx="8" cy="8" r="1.4"/>',
  rss: '<circle cx="6" cy="18" r="1.6"/><path d="M4 11a9 9 0 0 1 9 9M4 4.5A15.5 15.5 0 0 1 19.5 20"/>',
  chevronRight: '<path d="M9 6l6 6-6 6"/>',
  chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
  arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  send: '<path d="M21 4L3 11l7 3 3 7z"/><path d="M21 4l-8 10"/>',
  pen: '<path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 5.5v15"/>',
  link: '<path d="M10 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 1 0-5.7-5.7L11.5 6"/><path d="M14 10.5a4 4 0 0 0-5.7 0l-3 3A4 4 0 1 0 11 19.2l1.4-1.4"/>',
};

function icon(name, cls) {
  return '<svg class="i ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
}

function layout(site, opts) {
  const o = opts || {};
  const title = o.title ? o.title + ' — ' + site.name : site.name + ' — ' + site.tagline;
  const description = o.description || site.description;
  const canonical = site.url + (o.path || '/');
  const ogImage = site.url + (o.image || site.ogImage || '/img/og.png');
  const type = o.type || 'website';
  const nav = [
    ['/', 'الرئيسية'],
    ['/categories', 'التصنيفات'],
    ['/about', 'عنّي'],
  ].map(([href, label]) =>
    '<a href="' + href + '"' + (o.active === href ? ' class="on" aria-current="page"' : '') + '>' + label + '</a>').join('');

  const jsonld = o.jsonld ? '<script type="application/ld+json">' + JSON.stringify(o.jsonld) + '</script>' : '';

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta name="color-scheme" content="dark light">
<meta name="theme-color" content="#101114" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#faf8f5" media="(prefers-color-scheme: light)">
<meta property="og:type" content="${type}">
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
<link rel="stylesheet" href="/blog.css?v=${site.assetV}">
${jsonld}
</head>
<body>
<a class="skip" href="#main">تخطَّ إلى المحتوى</a>
<header class="head">
  <div class="wrap head-in">
    <a class="brand" href="/">
      <span class="mark" aria-hidden="true">${icon('pen')}</span>
      <span class="brand-txt"><strong>${esc(site.name)}</strong><small>${esc(site.tagline)}</small></span>
    </a>
    <nav class="nav" aria-label="التنقل">${nav}</nav>
    <div class="tools">
      <form class="search" action="/search" role="search">
        <label class="sr" for="q">ابحث في المدونة</label>
        <input id="q" type="search" name="q" placeholder="ابحث…" value="${esc(o.query || '')}" autocomplete="off">
        <button type="submit" aria-label="ابحث">${icon('search')}</button>
      </form>
      <button class="theme" id="theme" type="button" aria-label="تبديل الوضع الليلي">${icon('sun', 'i-sun')}${icon('moon', 'i-moon')}</button>
    </div>
  </div>
</header>
<main id="main" class="wrap">
${o.body || ''}
</main>
<footer class="foot">
  <div class="wrap foot-in">
    <p>${esc(site.name)} — ${esc(site.tagline)}. كل الحقوق محفوظة © ${site.year} ${esc(site.author)}.</p>
    <p class="foot-links">
      <a href="/feed.xml">${icon('rss')} خلاصة RSS</a>
      ${site.telegram ? '<a href="' + esc(site.telegram) + '" rel="me noopener">' + icon('send') + ' تواصل معي</a>' : ''}
      <a href="/about">عنّي</a>
    </p>
  </div>
</footer>
<script src="/blog.js?v=${site.assetV}" defer></script>
</body>
</html>`;
}

function readingLabel(minutes) {
  if (minutes === 1) return 'دقيقة قراءة';
  if (minutes === 2) return 'دقيقتين قراءة';
  return minutes + ' دقائق قراءة';
}

function metaLine(post) {
  return '<span>' + icon('clock') + formatDate(post.date) + '</span><span>' + readingLabel(post.minutes) + '</span>';
}

function card(post, size) {
  return `<article class="card ${size || ''}">
  ${post.cover ? '<a class="card-img" href="' + post.url + '" tabindex="-1" aria-hidden="true"><img src="' + esc(post.cover) + '" alt="" loading="lazy" decoding="async"></a>' : ''}
  <div class="card-body">
    <a class="chip" href="/category/${encodeURIComponent(post.category)}">${esc(post.category)}</a>
    <h3><a href="${post.url}">${esc(post.title)}</a></h3>
    <p class="excerpt">${esc(post.excerpt)}</p>
    <p class="meta">${metaLine(post)}</p>
  </div>
</article>`;
}

function homePage(site, data) {
  const featured = data.posts.find(p => p.featured) || data.posts[0];
  const rest = data.posts.filter(p => p !== featured);
  const hero = featured ? `<section class="hero">
  <div class="hero-body">
    <p class="kicker">${icon('book')} أحدث ما كتبت</p>
    <h1><a href="${featured.url}">${esc(featured.title)}</a></h1>
    <p class="lede">${esc(featured.excerpt)}</p>
    <p class="meta"><a class="chip" href="/category/${encodeURIComponent(featured.category)}">${esc(featured.category)}</a>${metaLine(featured)}</p>
    <a class="more" href="${featured.url}">اقرأ المقال ${icon('arrowLeft')}</a>
  </div>
  ${featured.cover ? '<a class="hero-img" href="' + featured.url + '" tabindex="-1" aria-hidden="true"><img src="' + esc(featured.cover) + '" alt="" decoding="async"></a>' : ''}
</section>` : '';

  const list = rest.length
    ? `<section class="sec"><h2 class="sec-h">مقالات أخرى</h2><div class="grid">${rest.map(p => card(p)).join('\n')}</div></section>`
    : '';

  return layout(site, {
    path: '/',
    active: '/',
    description: site.description,
    body: hero + list + (data.posts.length === 0 ? '<p class="empty">لسه مفيش مقالات.</p>' : ''),
    jsonld: {
      '@context': 'https://schema.org', '@type': 'Blog', name: site.name, description: site.description,
      url: site.url, inLanguage: 'ar', author: { '@type': 'Person', name: site.author },
      blogPost: data.posts.slice(0, 10).map(p => ({ '@type': 'BlogPosting', headline: p.title, datePublished: isoDate(p.date), url: site.url + p.url })),
    },
  });
}

function postPage(site, post, data) {
  const tags = post.tags.length
    ? '<p class="tags">' + post.tags.map(t => '<a class="tag" href="/tag/' + encodeURIComponent(t) + '">' + icon('tag') + esc(t) + '</a>').join('') + '</p>' : '';
  const navs = [];
  if (post.prev) navs.push('<a class="pn" href="' + post.prev.url + '"><span class="pn-l">' + icon('chevronRight') + ' أقدم</span><strong>' + esc(post.prev.title) + '</strong></a>');
  if (post.next) navs.push('<a class="pn" href="' + post.next.url + '"><span class="pn-l">أحدث ' + icon('chevronLeft') + '</span><strong>' + esc(post.next.title) + '</strong></a>');
  const pn = navs.length ? '<nav class="pns" aria-label="مقالات قريبة">' + navs.join('') + '</nav>' : '';

  const body = `<article class="post">
  <header class="post-head">
    <a class="chip" href="/category/${encodeURIComponent(post.category)}">${esc(post.category)}</a>
    <h1>${esc(post.title)}</h1>
    <p class="meta">${metaLine(post)}</p>
    ${post.cover ? '<img class="post-cover" src="' + esc(post.cover) + '" alt="" decoding="async">' : ''}
  </header>
  <div class="prose">${post.html}</div>
  ${tags}
</article>${pn}`;

  return layout(site, {
    title: post.title,
    description: post.excerpt,
    path: post.url,
    active: '/',
    type: 'article',
    image: post.cover && !/\.svg$/i.test(post.cover) ? post.cover : undefined,
    published: isoDate(post.date),
    body,
    jsonld: {
      '@context': 'https://schema.org', '@type': 'BlogPosting',
      headline: post.title, description: post.excerpt, datePublished: isoDate(post.date),
      inLanguage: 'ar', mainEntityOfPage: site.url + post.url,
      image: site.url + (post.cover && !/\.svg$/i.test(post.cover) ? post.cover : site.ogImage),
      author: { '@type': 'Person', name: site.author }, publisher: { '@type': 'Person', name: site.author },
      keywords: post.tags.join(', '), articleSection: post.category,
    },
  });
}

function listPage(site, heading, kind, name, posts) {
  const body = `<header class="page-head">
  <p class="kicker">${icon(kind === 'tag' ? 'tag' : 'folder')} ${kind === 'tag' ? 'وسم' : 'تصنيف'}</p>
  <h1>${esc(name)}</h1>
  <p class="meta"><span>${countLabel(posts.length, 'مقال واحد', 'مقالين', 'مقالات', 'مقال')}</span></p>
</header>
<div class="grid">${posts.map(p => card(p)).join('\n')}</div>`;
  return layout(site, { title: heading, description: heading + ' — ' + site.name, path: '/' + kind + '/' + encodeURIComponent(name), active: '/categories', body });
}

function categoriesPage(site, data) {
  const cats = [...data.categories.entries()].map(([name, posts]) => `<li><a href="/category/${encodeURIComponent(name)}"><span>${icon('folder')}${esc(name)}</span><em>${countLabel(posts.length, 'مقال واحد', 'مقالين', 'مقالات', 'مقال')}</em></a></li>`).join('');
  const tags = [...data.tags.entries()].map(([name, posts]) => `<a class="tag" href="/tag/${encodeURIComponent(name)}">${icon('tag')}${esc(name)}<em>${posts.length}</em></a>`).join('');
  const body = `<header class="page-head"><p class="kicker">${icon('folder')} فهرس</p><h1>التصنيفات والوسوم</h1></header>
<section class="sec"><h2 class="sec-h">التصنيفات</h2><ul class="cats">${cats}</ul></section>
<section class="sec"><h2 class="sec-h">الوسوم</h2><p class="tagcloud">${tags}</p></section>`;
  return layout(site, { title: 'التصنيفات', description: 'كل تصنيفات ووسوم مدونة ' + site.author, path: '/categories', active: '/categories', body });
}

function searchPage(site, q, results, total) {
  const body = `<header class="page-head">
  <p class="kicker">${icon('search')} بحث</p>
  <h1>${q ? 'نتائج البحث عن «' + esc(q) + '»' : 'ابحث في المدونة'}</h1>
  <p class="meta"><span>${q
    ? (results.length ? countLabel(results.length, 'نتيجة واحدة', 'نتيجتين', 'نتائج', 'نتيجة') + ' من ' + countLabel(total, 'مقال واحد', 'مقالين', 'مقالات', 'مقال') : 'مفيش نتائج في ' + countLabel(total, 'مقال واحد', 'مقالين', 'مقالات', 'مقال'))
    : countLabel(total, 'مقال واحد', 'مقالين', 'مقالات', 'مقال')}</span></p>
  <form class="search big" action="/search" role="search">
    <label class="sr" for="q2">كلمة البحث</label>
    <input id="q2" type="search" name="q" value="${esc(q)}" placeholder="اكتب كلمة…" autofocus>
    <button type="submit" aria-label="ابحث">${icon('search')}</button>
  </form>
</header>
${q && results.length === 0 ? '<p class="empty">مفيش نتيجة للكلمة دي. جرّب كلمة أقصر أو أعم.</p>' : ''}
${results.length ? '<div class="grid">' + results.map(p => card(p)).join('\n') + '</div>' : ''}`;
  return layout(site, { title: q ? 'بحث: ' + q : 'بحث', description: 'ابحث في مقالات ' + site.name, path: '/search', active: '', query: q, body });
}

function aboutPage(site, about) {
  const body = `<header class="page-head"><p class="kicker">${icon('pen')} من أنا</p><h1>${esc(about.title || 'عنّي')}</h1></header>
<div class="prose about">${about.html}</div>
<section class="contact">
  <h2>تواصل</h2>
  <p>أي سؤال أو ملاحظة على أي مقال، ابعتلي على تليجرام.</p>
  <p><a class="more" href="${esc(site.telegram)}" rel="me noopener">${icon('send')} تليجرام: ${esc(site.telegramLabel || site.telegram)}</a></p>
</section>`;
  return layout(site, { title: about.title || 'عنّي', description: about.plain.slice(0, 155), path: '/about', active: '/about', body });
}

function notFound(site) {
  const body = `<section class="nf"><p class="kicker">404</p><h1>الصفحة مش موجودة</h1>
  <p class="lede">يمكن الرابط قديم أو فيه غلطة. جرّب من الرئيسية أو دوّر على اللي عايزه.</p>
  <p><a class="more" href="/">${icon('arrowLeft')} رجوع للرئيسية</a></p>
  <form class="search big" action="/search" role="search"><input type="search" name="q" placeholder="ابحث…" aria-label="ابحث"><button type="submit" aria-label="ابحث">${icon('search')}</button></form></section>`;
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
