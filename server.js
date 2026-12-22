'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const site = JSON.parse(fs.readFileSync(path.join(__dirname, 'site.json'), 'utf8'));
site.year = new Date().getFullYear();
const PUBLIC = path.join(__dirname, 'public');
const store = require('./lib/posts');
const R = require('./lib/render');

let data = store.load();

// cache-busting version for the stylesheet and script, so a deploy is picked up immediately
site.assetV = (() => {
  try {
    const a = Math.floor(fs.statSync(path.join(PUBLIC, 'blog.css')).mtimeMs / 1000);
    const b = Math.floor(fs.statSync(path.join(PUBLIC, 'blog.js')).mtimeMs / 1000);
    return String(Math.max(a, b));
  } catch { return '1'; }
})();

const TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff2': 'font/woff2',
};

// أدوات التحميل الآلي: بنرفضها بالـ user agent. ده مش حماية حقيقية، أي حد يقدر يزوّر الاسم،
// بس بيسدّ الطرق السهلة (curl وwget وhttrack وشبههم) اللي بيبدأ بيها أي حد عايز ياخد الملفات.
const UA_DENY = [
  'curl', 'wget', 'wget2', 'httrack', 'lftp', 'httrack', 'aria2',
  'python-requests', 'python-urllib', 'aiohttp', 'scrapy', 'httpx',
  'go-http-client', 'httpie', 'libwww-perl', 'winhttp', 'powershell',
  'postmanruntime', 'insomnia', 'axios', 'node-fetch', 'okhttp',
  'java/', 'php/', 'ruby/', 'guzzle', 'mechanize',
];

function isDownloader(ua) {
  if (!ua) return true;
  const s = String(ua).trim().toLowerCase();
  if (s === 'node' || s === 'python' || s === 'go') return true;
  return UA_DENY.some(t => s.includes(t));
}

function send(req, res, status, body, type, extraHeaders) {
  const headers = Object.assign({
    'Content-Type': type || 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  }, extraHeaders || {});
  let payload = Buffer.from(body);
  if (/^(text\/|application\/(xml|rss|json|javascript))/.test(headers['Content-Type']) &&
      /\bgzip\b/.test(req.headers['accept-encoding'] || '') && payload.length > 512) {
    payload = zlib.gzipSync(payload, { level: 6 });
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
  }
  headers['Content-Length'] = payload.length;
  res.writeHead(status, headers);
  if (req.method === 'HEAD') return res.end();
  res.end(payload);
}

function html(req, res, status, markup, cache) {
  // الصفحات عمرها ما تيجي من كاش قديم: أي ديبلوي بيتشاف على طول
  send(req, res, status, markup, 'text/html; charset=utf-8', {
    'Cache-Control': cache || 'no-store, no-cache, must-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'Expires': '0',
  });
}

function staticFile(req, res, rel) {
  const full = path.join(PUBLIC, path.normalize(rel).replace(/^(\.\.[\/\\])+/, ''));
  if (!full.startsWith(PUBLIC)) return html(req, res, 404, R.notFound(site), 'no-store');
  fs.readFile(full, (err, buf) => {
    if (err) return html(req, res, 404, R.notFound(site), 'no-store');
    const ext = path.extname(full).toLowerCase();
    const font = /\.woff2$/.test(ext);
    const immutable = /\.(svg|png|jpg|jpeg|webp)$/.test(ext);
    res.writeHead(200, {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'Content-Length': buf.length,
      'Cache-Control': font ? 'public, max-age=31536000, immutable' : immutable ? 'public, max-age=3600' : 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') return res.end();
    res.end(buf);
  });
}

function sitemap() {
  const urls = ['/', '/profile'];
  for (const p of data.posts) urls.push(p.url);
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => '  <url><loc>' + site.url + u + '</loc></url>').join('\n') + '\n</urlset>';
}

function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { pathname = url.pathname; }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(req, res, 405, 'Method Not Allowed', 'text/plain; charset=utf-8', { Allow: 'GET, HEAD' });
  }

  if (pathname === '/' ) return html(req, res, 200, R.homePage(site, data));
  if (pathname === '/profile') return html(req, res, 200, R.profilePage(site, data.profile));
  if (pathname === '/search') return html(req, res, 200, R.searchPage(site, (url.searchParams.get('q') || '').slice(0, 120), store.search(data.posts, url.searchParams.get('q')), data.posts.length), 'no-store');
  if (pathname === '/sitemap.xml') return send(req, res, 200, sitemap(), 'application/xml; charset=utf-8', { 'Cache-Control': 'public, max-age=3600' });
  if (pathname === '/robots.txt') return send(req, res, 200, 'User-agent: *\nAllow: /\nSitemap: ' + site.url + '/sitemap.xml\n', 'text/plain; charset=utf-8', { 'Cache-Control': 'public, max-age=3600' });
  if (pathname === '/healthz') return send(req, res, 200, 'ok', 'text/plain; charset=utf-8', { 'Cache-Control': 'no-store' });

  let m = pathname.match(/^\/post\/([^/]+)\/?$/);
  if (m) {
    const post = data.posts.find(p => p.slug === m[1]);
    if (post) return html(req, res, 200, R.postPage(site, post, data));
    return html(req, res, 404, R.notFound(site), 'no-store');
  }

  m = null;

  if (/^\/(blog\.css|blog\.js|img\/[\w\-./]+|fonts\/[\w\-./]+)$/.test(pathname)) return staticFile(req, res, pathname.slice(1));

  return html(req, res, 404, R.notFound(site), 'no-store');
}

const server = http.createServer((req, res) => {
  const bare = String(req.url || '/').split('?')[0];
  if (bare !== '/healthz' && isDownloader(req.headers['user-agent'])) {
    return send(req, res, 403,
      '403 Forbidden\n\nالصفحة دي للقراية في المتصفح بس.\n',
      'text/plain; charset=utf-8', { 'Cache-Control': 'no-store' });
  }
  try { route(req, res); }
  catch (err) {
    console.error(err);
    if (!res.headersSent) send(req, res, 500, 'Server Error', 'text/plain; charset=utf-8', { 'Cache-Control': 'no-store' });
    else res.end();
  }
});

const PORT = Number(process.env.PORT) || 3000;
if (require.main === module) server.listen(PORT, () => console.log('blog on http://localhost:' + PORT));

module.exports = { server, reload: () => { data = store.load(); } };
