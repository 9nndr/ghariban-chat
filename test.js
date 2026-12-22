'use strict';
const assert = require('assert');
const { server } = require('./server');

// كل الطلبات هنا بتحاكي متصفح حقيقي، لأن السيرفر بيرفض أدوات التحميل الآلي بالـ user agent
const BROWSER_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

async function get(base, p, ua) {
  const res = await fetch(base + p, { headers: { 'user-agent': ua || BROWSER_UA }, redirect: 'manual' });
  return {
    status: res.status,
    type: res.headers.get('content-type') || '',
    cache: res.headers.get('cache-control') || '',
    location: res.headers.get('location') || '',
    text: await res.text(),
  };
}

async function main() {
  await new Promise(r => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;

  const page = await get(base, '/');
  assert.equal(page.status, 200, 'root 200');
  assert(page.text.includes('<html lang="ar" dir="rtl">'), 'rtl html');
  assert(page.text.includes('class="lockup"'), 'name lockup');
  assert(page.text.includes('أنير') && page.text.includes('ANIR'), 'both scripts of the name');
  assert(page.text.includes('مو كلمن فتح عينه صاحي أكو گلب نايم من الوجع وهو يمشي'), 'bio verbatim');
  for (const h of ['9k_9ik', '9k_9i', '9k.9i', 'k99.ki', 'k9_9i']) {
    assert(page.text.includes(h), 'handle ' + h);
  }
  for (const l of ['https://www.instagram.com/9k_9ik/', 'https://www.tiktok.com/@9k_9i',
                   'https://www.snapchat.com/add/k99.ki', 'https://t.me/k9_9i']) {
    assert(page.text.includes(l), 'link ' + l);
  }
  assert(page.text.includes('href="https://wa.me/9k.9i"'), 'whatsapp row opens whatsapp');
  assert(page.text.includes('data-handle="9k.9i"'), 'whatsapp handle is copyable');
  assert(page.text.includes('/img/anir.jpg'), 'portrait');
  assert(page.text.includes('application/ld+json'), 'person json-ld');
  assert(page.text.includes('<title>أنير — ANIR</title>'), 'title');
  assert(page.text.includes('og:image" content="https://anir-blog.onrender.com/img/anir.jpg"'), 'portrait as share image');
  assert(page.cache.includes('no-store'), 'html is never cached');

  // مفيش أثر للمدونة
  assert(page.text.includes('<footer class="foot">'), 'footer is back');
  assert(page.text.includes('أنير · ٢٠٢٦'), 'footer line exactly as it was');
  assert(!page.text.includes('wa-hint'), 'no hint line');
  assert(!page.text.includes('اتنسخ'), 'no words he did not write');
  assert(!page.text.includes('/feed.xml'), 'no feed link');
  assert(!page.text.includes('application/rss+xml'), 'no rss rel');
  assert(!page.text.includes('rel="alternate"'), 'no alternate links');

  const profile = await get(base, '/profile');
  assert.equal(profile.status, 301, 'old profile route redirects');
  assert.equal(profile.location, '/', 'redirect target is the root');

  for (const gone of ['/post/welcome', '/search', '/search?q=x', '/feed.xml', '/categories', '/about', '/tag/x', '/category/x']) {
    const r = await get(base, gone);
    assert.equal(r.status, 404, gone + ' is gone');
  }

  const map = await get(base, '/sitemap.xml');
  assert.equal(map.status, 200, 'sitemap 200');
  assert.equal((map.text.match(/<loc>/g) || []).length, 1, 'sitemap has a single page');
  assert(map.text.includes('<loc>https://anir-blog.onrender.com/</loc>'), 'sitemap points at the root');

  const css = await get(base, '/blog.css');
  assert.equal(css.status, 200, 'css 200');
  assert(css.type.includes('text/css'), 'css type');
  const js = await get(base, '/blog.js');
  assert.equal(js.status, 200, 'js 200');
  const img = await get(base, '/img/anir.jpg');
  assert.equal(img.status, 200, 'portrait served');
  const font = await get(base, '/fonts/amiri-700-ar.woff2');
  assert.equal(font.status, 200, 'font served');
  const robots = await get(base, '/robots.txt');
  assert.equal(robots.status, 200, 'robots 200');

  // الحماية
  assert.equal((await get(base, '/', 'curl/8.4.0')).status, 403, 'curl gets 403');
  assert.equal((await get(base, '/', 'Wget/1.21.3')).status, 403, 'wget gets 403');
  assert.equal((await get(base, '/blog.css', 'python-requests/2.31.0')).status, 403, 'python-requests gets 403');
  assert.equal((await get(base, '/', 'Go-http-client/1.1')).status, 403, 'go-http-client gets 403');
  assert.equal((await get(base, '/', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).status, 200, 'search crawlers still allowed');
  assert.equal((await get(base, '/healthz', 'Go-http-client/1.1')).status, 200, 'health check is never blocked');

  console.log('ok: profile page');
  server.close();
}

main().catch(e => { console.error(e.message); process.exit(1); });
