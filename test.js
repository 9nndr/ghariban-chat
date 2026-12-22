'use strict';
const assert = require('assert');
const { server } = require('./server');

// كل الطلبات هنا بتحاكي متصفح حقيقي، لأن السيرفر بيرفض أدوات التحميل الآلي بالـ user agent
const BROWSER_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

async function get(base, p, ua) {
  const res = await fetch(base + p, { headers: { 'user-agent': ua || BROWSER_UA } });
  return {
    status: res.status,
    type: res.headers.get('content-type') || '',
    cache: res.headers.get('cache-control') || '',
    text: await res.text(),
  };
}

async function main() {
  await new Promise(r => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;

  const home = await get(base, '/');
  assert.equal(home.status, 200, 'home 200');
  assert(home.text.includes('<html lang="ar" dir="rtl">'), 'rtl html');
  assert(home.text.includes('property="og:image"'), 'og image');
  assert(home.text.includes('class="list"'), 'post list');
  assert(home.text.includes('/blog.css?v='), 'stylesheet');
  assert(home.text.includes('/fonts/amiri-700-ar.woff2'), 'display font preloaded');

  const posts = require('./lib/posts').load().posts;
  assert(posts.length >= 3, 'at least three posts');

  const post = await get(base, posts[0].url);
  assert.equal(post.status, 200, 'post 200');
  assert(post.text.includes('<h1>'), 'post heading');
  assert(post.text.includes('application/ld+json'), 'json-ld');
  assert(post.text.includes('rel="canonical"'), 'canonical');

  const cat = await get(base, '/category/' + encodeURIComponent(posts[0].category));
  assert.equal(cat.status, 404, 'category route gone');

  const tag = await get(base, '/tag/' + encodeURIComponent(posts[0].tags[0]));
  assert.equal(tag.status, 404, 'tag route gone');

  const hit = await get(base, '/search?q=' + encodeURIComponent(posts[0].title.split(' ')[0]));
  assert.equal(hit.status, 200, 'search 200');
  assert(hit.text.includes(posts[0].title), 'search finds post');

  const miss = await get(base, '/search?q=' + encodeURIComponent('ززززززززز'));
  assert(miss.text.includes('مفيش نتيجة'), 'search empty state');

  const about = await get(base, '/about');
  assert.equal(about.status, 404, 'about route gone');

  const cats = await get(base, '/categories');
  assert.equal(cats.status, 404, 'categories route gone');

  const feed = await get(base, '/feed.xml');
  assert.equal(feed.status, 404, 'feed route gone');
  assert(!home.text.includes('/feed.xml'), 'no feed link in the page');
  assert(!home.text.includes('application/rss+xml'), 'no rss rel in the head');
  assert(!home.text.includes('foot-links'), 'footer nav gone');
  assert(!home.text.includes('بروفايل'), 'no profile link in the footer');
  assert(home.cache.includes('no-store'), 'html is never cached');

  const bot = await get(base, '/', 'curl/8.4.0');
  assert.equal(bot.status, 403, 'curl gets 403');
  const bot2 = await get(base, '/profile', 'Wget/1.21.3');
  assert.equal(bot2.status, 403, 'wget gets 403');
  const bot3 = await get(base, '/blog.css', 'python-requests/2.31.0');
  assert.equal(bot3.status, 403, 'python-requests gets 403');
  const google = await get(base, '/', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)');
  assert.equal(google.status, 200, 'search crawlers still allowed');

  const css = await get(base, '/blog.css');
  assert.equal(css.status, 200, 'css 200');
  assert(css.type.includes('text/css'), 'css type');

  const map = await get(base, '/sitemap.xml');
  assert.equal(map.status, 200, 'sitemap 200');
  assert(map.text.includes('/profile'), 'sitemap lists the profile');
  assert(!map.text.includes('/about'), 'sitemap has no about');
  assert(!map.text.includes('/categories'), 'sitemap has no categories');
  assert(!map.text.includes('/category/'), 'sitemap has no category routes');
  assert(!map.text.includes('/tag/'), 'sitemap has no tag routes');

  const homeAgain = await get(base, '/');
  assert(!homeAgain.text.includes('href="/about"'), 'home has no about link');
  assert(!homeAgain.text.includes('href="/categories"'), 'home has no categories link');

  const profile = await get(base, '/profile');
  assert.equal(profile.status, 200, 'profile 200');
  assert(profile.text.includes('class="lockup"'), 'name lockup');
  assert(profile.text.includes('ANIR'), 'latin name');
  assert(profile.text.includes('https://www.instagram.com/9k_9ik/'), 'instagram link');
  assert(profile.text.includes('https://www.tiktok.com/@9k_9i'), 'tiktok link');
  assert(profile.text.includes('https://www.snapchat.com/add/k99.ki'), 'snapchat link');
  assert(profile.text.includes('https://t.me/k9_9i'), 'telegram link');
  assert(!profile.text.includes('wa.me'), 'whatsapp is not a guessed link');
  assert(profile.text.includes('/img/anir.jpg'), 'portrait');
  assert(profile.text.includes('application/ld+json'), 'person json-ld');
  assert(profile.text.includes('<title>أنير — ANIR</title>'), 'profile title not duplicated');
  assert(profile.text.includes('og:image" content="https://anir-blog.onrender.com/img/anir.jpg"'), 'portrait as share image');

  const profileImg = await get(base, '/img/anir.jpg');
  assert.equal(profileImg.status, 200, 'portrait served');

  const nf = await get(base, '/nope');
  assert.equal(nf.status, 404, '404');

  const trav = await get(base, '/img/../../server.js');
  assert.equal(trav.status, 404, 'no traversal');

  console.log('ok: ' + posts.length + ' posts');
  server.close();
}

main().catch(e => { console.error(e); process.exit(1); });
