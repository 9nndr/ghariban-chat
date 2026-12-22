'use strict';
const assert = require('assert');
const { server } = require('./server');

async function get(base, p) {
  const res = await fetch(base + p);
  return { status: res.status, type: res.headers.get('content-type') || '', text: await res.text() };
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
  assert.equal(cat.status, 200, 'category 200');
  assert(cat.text.includes(posts[0].title), 'category lists post');

  const hit = await get(base, '/search?q=' + encodeURIComponent(posts[0].title.split(' ')[0]));
  assert.equal(hit.status, 200, 'search 200');
  assert(hit.text.includes(posts[0].title), 'search finds post');

  const miss = await get(base, '/search?q=' + encodeURIComponent('ززززززززز'));
  assert(miss.text.includes('مفيش نتيجة'), 'search empty state');

  const about = await get(base, '/about');
  assert.equal(about.status, 200, 'about 200');

  const cats = await get(base, '/categories');
  assert.equal(cats.status, 200, 'categories 200');

  const rss = await get(base, '/feed.xml');
  assert(rss.text.includes('<rss'), 'rss');
  assert(rss.text.includes(posts[0].url), 'rss item');

  const css = await get(base, '/blog.css');
  assert.equal(css.status, 200, 'css 200');
  assert(css.type.includes('text/css'), 'css type');

  const nf = await get(base, '/nope');
  assert.equal(nf.status, 404, '404');

  const trav = await get(base, '/img/../../server.js');
  assert.equal(trav.status, 404, 'no traversal');

  console.log('ok: ' + posts.length + ' posts, ' + [...require('./lib/posts').load().categories.keys()].length + ' categories');
  server.close();
}

main().catch(e => { console.error(e); process.exit(1); });
