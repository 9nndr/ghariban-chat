'use strict';
const fs = require('fs');
const path = require('path');
const md = require('./markdown');

const CONTENT = path.join(__dirname, '..', 'content');
const POSTS_DIR = path.join(CONTENT, 'posts');

function unquote(v) {
  v = v.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1);
  return v;
}

function parseFrontmatter(raw) {
  const data = {};
  let body = raw;
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  if (m) {
    body = raw.slice(m[0].length);
    for (const line of m[1].split('\n')) {
      if (!line.trim() || /^\s*#/.test(line)) continue;
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      let val = line.slice(idx + 1).trim();
      if (/^\[.*\]$/.test(val)) {
        data[key] = val.slice(1, -1).split(',').map(s => unquote(s)).filter(Boolean);
      } else if (val === 'true') data[key] = true;
      else if (val === 'false') data[key] = false;
      else data[key] = unquote(val);
    }
  }
  return { data, body: body.trim() };
}

function readingTime(text) {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}

function wordCount(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

function load() {
  const files = fs.existsSync(POSTS_DIR) ? fs.readdirSync(POSTS_DIR).filter(f => f.endsWith('.md')) : [];
  const posts = files.map(file => {
    const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
    const { data, body } = parseFrontmatter(raw);
    const slug = file.replace(/\.md$/, '');
    const plainText = md.plain(body);
    return {
      slug,
      url: '/post/' + slug,
      title: data.title || slug,
      date: data.date || '',
      category: data.category || 'عام',
      tags: Array.isArray(data.tags) ? data.tags : (data.tags ? [data.tags] : []),
      excerpt: data.excerpt || plainText.slice(0, 160),
      cover: data.cover || '',
      featured: data.featured === true,
      draft: data.draft === true,
      body,
      html: md.render(body),
      plain: plainText,
      words: wordCount(plainText),
      minutes: readingTime(plainText),
    };
  }).filter(p => !p.draft);

  posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  posts.forEach((p, idx) => {
    p.next = posts[idx - 1] || null; // newer
    p.prev = posts[idx + 1] || null; // older
  });

  const categories = new Map();
  const tags = new Map();
  for (const p of posts) {
    if (!categories.has(p.category)) categories.set(p.category, []);
    categories.get(p.category).push(p);
    for (const t of p.tags) {
      if (!tags.has(t)) tags.set(t, []);
      tags.get(t).push(p);
    }
  }

  const profile = readProfile();
  return { posts, categories, tags, profile };
}

function readProfile() {
  const file = path.join(CONTENT, 'profile.json');
  const fallback = { latinName: 'ANIR', bio: '', accounts: [] };
  if (!fs.existsSync(file)) return fallback;
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return {
      latinName: data.latinName || fallback.latinName,
      bio: data.bio || '',
      accounts: Array.isArray(data.accounts) ? data.accounts.filter(a => a && a.label && a.handle) : [],
    };
  } catch (err) {
    console.error('profile.json: ' + err.message);
    return fallback;
  }
}

function search(posts, q) {
  const query = String(q || '').trim();
  if (!query) return [];
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return posts.map(p => {
    const title = p.title.toLowerCase();
    const hay = (p.title + ' ' + p.category + ' ' + p.tags.join(' ') + ' ' + p.excerpt + ' ' + p.plain).toLowerCase();
    let score = 0;
    for (const t of terms) {
      if (!hay.includes(t)) return null;
      if (title.includes(t)) score += 6;
      if (p.category.toLowerCase().includes(t)) score += 2;
      if (p.tags.join(' ').toLowerCase().includes(t)) score += 2;
      score += 1;
    }
    return { post: p, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score || (a.post.date < b.post.date ? 1 : -1)).map(r => r.post);
}

module.exports = { load, search, parseFrontmatter };
