'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const sessions = new Map(); // id -> session
let waiting = []; // session ids

const WYR = [
  ['تسافر للماضي', 'تسافر للمستقبل'],
  ['تعيش بدون موبايل شهر', 'تعيش بدون تلفزيون سنة'],
  ['تطير', 'تختفي'],
  ['تعرف كل اللغات', 'تعزف كل الآلات'],
  ['تعيش عالبحر', 'تعيش بالجبل'],
  ['تاكل بيتزا كل يوم', 'تاكل برجر كل يوم'],
  ['تقرا أفكار الناس', 'تشوف المستقبل'],
  ['تكون غني ومشهور', 'تكون غني ومحدش يعرفك'],
];

function newSession() {
  const id = crypto.randomBytes(16).toString('hex');
  const s = { id, partner: null, events: [], blocked: new Set(), lastSeen: Date.now(), msgTimes: [], game: null };
  sessions.set(id, s);
  return s;
}
function emit(s, ev) { if (s) s.events.push(ev); }
function counts() {
  return { online: sessions.size, waiting: waiting.filter(id => sessions.has(id)).length };
}
function tryMatch(s) {
  waiting = waiting.filter(id => id !== s.id && sessions.has(id) && !sessions.get(id).partner);
  const idx = waiting.findIndex(id => {
    const o = sessions.get(id);
    return o && !s.blocked.has(id) && !o.blocked.has(s.id);
  });
  if (idx === -1) { waiting.push(s.id); emit(s, { type: 'waiting', ...counts() }); return; }
  const other = sessions.get(waiting.splice(idx, 1)[0]);
  s.partner = other.id; other.partner = s.id;
  s.game = other.game = null;
  emit(s, { type: 'matched', role: 'x', ...counts() });
  emit(other, { type: 'matched', role: 'o', ...counts() });
}
function unpair(s, reason) {
  const p = s.partner ? sessions.get(s.partner) : null;
  if (p) { p.partner = null; p.game = null; emit(p, { type: 'partner_left', reason: reason || 'left' }); }
  s.partner = null; s.game = null;
  waiting = waiting.filter(id => id !== s.id);
  return p;
}
function mask(text) {
  let masked = false;
  let out = text.replace(/(https?:\/\/|www\.)\S+/gi, () => { masked = true; return '[رابط محجوب]'; });
  out = out.replace(/(\+?\d[\d\s\-]{7,}\d)/g, () => { masked = true; return '[رقم محجوب]'; });
  return { text: out, masked };
}
function tttWinner(b) {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for (const [a,c,d] of lines) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  return b.every(Boolean) ? 'draw' : null;
}

function handleAction(s, body) {
  const p = s.partner ? sessions.get(s.partner) : null;
  switch (body.type) {
    case 'message': {
      if (!p) return { error: 'no_partner' };
      const now = Date.now();
      s.msgTimes = s.msgTimes.filter(t => now - t < 10000);
      if (s.msgTimes.length >= 20) return { error: 'rate_limited' };
      const raw = String(body.text || '').slice(0, 1000).trim();
      if (!raw) return { error: 'empty' };
      s.msgTimes.push(now);
      const { text, masked } = mask(raw);
      emit(p, { type: 'message', text, at: now });
      return { ok: true, text, masked };
    }
    case 'typing': if (p) emit(p, { type: 'typing' }); return { ok: true };
    case 'skip': unpair(s, 'skipped'); tryMatch(s); return { ok: true };
    case 'report': {
      if (p) { s.blocked.add(p.id); p.blocked.add(s.id); }
      unpair(s, 'reported'); tryMatch(s); return { ok: true };
    }
    case 'end': unpair(s, 'ended'); return { ok: true };
    case 'requeue': if (!s.partner) tryMatch(s); return { ok: true };
    case 'game_start': {
      if (!p) return { error: 'no_partner' };
      const game = body.game;
      if (game === 'ttt') s.game = p.game = { kind: 'ttt', board: Array(9).fill(''), turn: 'x', scores: (s.game && s.game.scores) || { x: 0, o: 0 } };
      else if (game === 'rps') s.game = p.game = { kind: 'rps', picks: {}, scores: (s.game && s.game.scores) || { x: 0, o: 0 } };
      else if (game === 'wyr') {
        const q = WYR[Math.floor(Math.random() * WYR.length)];
        s.game = p.game = { kind: 'wyr', question: q, picks: {} };
      } else return { error: 'bad_game' };
      emit(s, { type: 'game', game: publicGame(s) });
      emit(p, { type: 'game', game: publicGame(p) });
      return { ok: true };
    }
    case 'ttt_move': {
      if (!p || !s.game || s.game.kind !== 'ttt') return { error: 'no_game' };
      const role = roleOf(s), cell = Number(body.cell);
      if (s.game.turn !== role || !(cell >= 0 && cell < 9) || s.game.board[cell]) return { error: 'bad_move' };
      s.game.board[cell] = role;
      const w = tttWinner(s.game.board);
      if (w && w !== 'draw') s.game.scores[w]++;
      s.game.winner = w; s.game.turn = role === 'x' ? 'o' : 'x';
      emit(s, { type: 'game', game: publicGame(s) });
      emit(p, { type: 'game', game: publicGame(p) });
      return { ok: true };
    }
    case 'pick': { // rps or wyr
      if (!p || !s.game || (s.game.kind !== 'rps' && s.game.kind !== 'wyr')) return { error: 'no_game' };
      const role = roleOf(s);
      s.game.picks[role] = body.pick;
      const { x, o } = s.game.picks;
      if (x !== undefined && o !== undefined) {
        if (s.game.kind === 'rps') {
          const beats = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
          s.game.result = x === o ? 'draw' : (beats[x] === o ? 'x' : 'o');
          if (s.game.result !== 'draw') s.game.scores[s.game.result]++;
        } else s.game.result = x === o ? 'same' : 'different';
        emit(s, { type: 'game', game: publicGame(s) });
        emit(p, { type: 'game', game: publicGame(p) });
      } else {
        emit(s, { type: 'game', game: publicGame(s) });
        emit(p, { type: 'game_waiting_pick' });
      }
      return { ok: true };
    }
    default: return { error: 'bad_type' };
  }
}
function roleOf(s) {
  // first matched got role x; store on session at match time via game? derive: partner who waited is o.
  return s.role || 'x';
}
function publicGame(s) {
  const g = s.game; if (!g) return null;
  const out = { kind: g.kind, scores: g.scores || null, winner: g.winner || null, result: g.result || null };
  if (g.kind === 'ttt') { out.board = g.board; out.turn = g.turn; }
  if (g.kind === 'wyr') out.question = g.question;
  if (g.picks) {
    const both = g.picks.x !== undefined && g.picks.o !== undefined;
    out.myPick = g.picks[roleOf(s)] ?? null;
    out.picks = both ? g.picks : null; // hidden until both chose
  }
  out.myRole = roleOf(s);
  return out;
}

// patch tryMatch to record roles
const _tryMatch = tryMatch;
tryMatch = function (s) {
  const before = s.partner;
  _tryMatch(s);
  if (s.partner && s.partner !== before) {
    const other = sessions.get(s.partner);
    // whoever was waiting is 'o', the newcomer is 'x' — events already sent say so
    s.role = 'x'; if (other) other.role = 'o';
  }
};

function sendJson(res, code, obj) {
  const data = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(data);
}
function readBody(req) {
  return new Promise(resolve => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 20000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/health') return sendJson(res, 200, { ok: true, ...counts() });
  if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
    const body = await readBody(req);
    if (url.pathname === '/api/join') {
      if (!body.adult) return sendJson(res, 400, { error: 'adult_required' });
      const s = newSession();
      tryMatch(s);
      return sendJson(res, 200, { id: s.id, ...counts() });
    }
    const s = sessions.get(body.id);
    if (!s) return sendJson(res, 404, { error: 'session_gone' });
    s.lastSeen = Date.now();
    if (url.pathname === '/api/poll') {
      const events = s.events.splice(0);
      return sendJson(res, 200, { events, matched: !!s.partner, ...counts() });
    }
    if (url.pathname === '/api/action') return sendJson(res, 200, handleAction(s, body));
    return sendJson(res, 404, { error: 'not_found' });
  }
  // static
  let file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  file = path.normalize(file).replace(/^(\.\.[/\\])+/, '');
  const full = path.join(PUBLIC, file);
  if (!full.startsWith(PUBLIC) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('مش موجود');
  }
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };
  res.writeHead(200, { 'Content-Type': (types[path.extname(full)] || 'application/octet-stream') + '; charset=utf-8' });
  fs.createReadStream(full).pipe(res);
});

// cleanup idle sessions (messages live only in memory and die with the session)
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (now - s.lastSeen > 60000) { unpair(s, 'timeout'); sessions.delete(id); }
  }
  waiting = waiting.filter(id => sessions.has(id));
}, 15000).unref();

if (require.main === module) {
  server.listen(PORT, () => console.log('Ghariban listening on http://localhost:' + PORT));
}
module.exports = { server, sessions };
