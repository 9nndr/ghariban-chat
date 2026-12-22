'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const FRIENDS_FILE = path.join(DATA_DIR, 'friends.json');
const FRIEND_TTL = 7 * 24 * 60 * 60 * 1000; // a pending request stays good for a week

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

const IDLE_MS = 120000;      // session dies after two minutes without a poll
const OFFLINE_MS = 15000;    // partner is shown as offline after this long without a poll

const mid = () => crypto.randomBytes(7).toString('hex');
const cleanId = v => String(v || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);

/* ---------- friend requests: small file store, survives a restart of the process ---------- */
let friends = [];
function loadFriends() {
  try {
    const raw = fs.readFileSync(FRIENDS_FILE, 'utf8');
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) friends = arr.filter(f => f && f.id && f.from && f.to);
  } catch { friends = []; }
}
function saveFriends() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FRIENDS_FILE, JSON.stringify(friends.slice(-2000)), 'utf8');
  } catch (e) { /* disk full or read-only: keep running in memory */ }
}
function pruneFriends() {
  const now = Date.now();
  const before = friends.length;
  friends = friends.filter(f => now - f.at < FRIEND_TTL && f.status !== 'declined');
  if (friends.length !== before) saveFriends();
}
loadFriends();
pruneFriends();

function newSession() {
  const id = crypto.randomBytes(16).toString('hex');
  const s = {
    id, partner: null, events: [], blocked: new Set(), lastSeen: Date.now(),
    msgTimes: [], game: null, peerOffline: false, me: '', alias: '', offers: new Map()
  };
  sessions.set(id, s);
  return s;
}
function emit(s, ev) { if (s) s.events.push(ev); }
function counts() {
  return { online: sessions.size, waiting: waiting.filter(id => sessions.has(id)).length };
}
function peerOf(s) { return s.partner ? sessions.get(s.partner) : null; }
function sessionByMe(me) {
  if (!me) return null;
  // a browser can leave an older session behind; the freshest one is the tab that is really open
  let best = null;
  for (const [, s] of sessions) if (s.me === me && (!best || s.lastSeen > best.lastSeen)) best = s;
  return best;
}
function pair(a, b) {
  waiting = waiting.filter(id => id !== a.id && id !== b.id);
  a.partner = b.id; b.partner = a.id;
  a.game = b.game = null;
  a.peerOffline = b.peerOffline = false;
  a.lastSeen = b.lastSeen = Date.now();
  a.role = 'x'; b.role = 'o';
  emit(a, { type: 'matched', role: 'x', peerMe: b.me, peerName: b.alias, peerOnline: true, ...counts() });
  emit(b, { type: 'matched', role: 'o', peerMe: a.me, peerName: a.alias, peerOnline: true, ...counts() });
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
  s.peerOffline = other.peerOffline = false;
  other.lastSeen = Date.now();
  emit(s, { type: 'matched', role: 'x', peerMe: other.me, peerName: other.alias, peerOnline: true, ...counts() });
  emit(other, { type: 'matched', role: 'o', peerMe: s.me, peerName: s.alias, peerOnline: true, ...counts() });
}
function unpair(s, reason) {
  const p = s.partner ? sessions.get(s.partner) : null;
  if (p) { p.partner = null; p.game = null; emit(p, { type: 'partner_left', reason: reason || 'left' }); }
  s.partner = null; s.game = null;
  s.offers.clear();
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
function replyOf(body) {
  const r = body.reply;
  if (!r || typeof r !== 'object') return null;
  const id = String(r.id || '').slice(0, 40);
  if (!id) return null;
  return {
    id,
    text: String(r.text || '').slice(0, 200),
    // flip the side: what is "mine" to the sender is "theirs" to the receiver
    who: r.who === 'in' ? 'out' : 'in'
  };
}

function handleAction(s, body) {
  const p = peerOf(s);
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
      const id = mid();
      emit(p, { type: 'message', id, text, at: now, reply: replyOf(body) });
      return { ok: true, id, text, at: now, masked };
    }
    case 'react': {
      if (!p) return { error: 'no_partner' };
      const msgId = String(body.msg_id || '').slice(0, 40);
      const emoji = String(body.emoji || '').slice(0, 12);
      if (!msgId) return { error: 'bad_message' };
      emit(p, { type: 'reaction', msg_id: msgId, emoji, at: Date.now() });
      return { ok: true };
    }
    case 'receipt': {
      const ids = Array.isArray(body.ids) ? body.ids.slice(0, 60).map(String) : [];
      const status = body.status === 'read' ? 'read' : 'delivered';
      if (p && ids.length) emit(p, { type: 'receipt', ids, status, at: Date.now() });
      return { ok: true };
    }
    case 'typing': if (p) emit(p, { type: 'typing' }); return { ok: true };
    case 'offer': {
      if (!p) return { error: 'no_partner' };
      const platform = cleanId(body.platform) || 'other';
      const handle = String(body.handle || '').slice(0, 120).trim();
      if (!handle) return { error: 'empty' };
      const offerId = mid();
      s.offers.set(offerId, { platform, handle, at: Date.now() });
      emit(p, { type: 'offer', offer_id: offerId, platform, at: Date.now() });
      return { ok: true, offer_id: offerId };
    }
    case 'offer_answer': {
      if (!p) return { error: 'no_partner' };
      const offerId = String(body.offer_id || '');
      const offer = p.offers.get(offerId);
      if (!offer) return { error: 'no_offer' };
      p.offers.delete(offerId);
      if (body.accept) {
        emit(p, { type: 'offer_accepted', offer_id: offerId, at: Date.now() });
        return { ok: true, platform: offer.platform, handle: offer.handle };
      }
      emit(p, { type: 'offer_declined', offer_id: offerId, at: Date.now() });
      return { ok: true };
    }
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
  return s.role || 'x';
}
function publicGame(s) {
  const g = s.game; if (!g) return null;
  const out = { kind: g.kind, scores: g.scores || null, winner: g.winner || null, result: g.result || null };
  if (g.kind === 'ttt') { out.board = g.board; out.turn = g.turn; }
  if (g.kind === 'wyr') { out.question = g.question; }
  if (g.picks) {
    const both = g.picks.x !== undefined && g.picks.o !== undefined;
    out.myPick = g.picks[roleOf(s)] ?? null;
    out.picks = both ? g.picks : null; // hidden until both chose
  }
  out.myRole = roleOf(s);
  return out;
}

/* ---------- friend requests (no live session needed to send or accept) ---------- */
function friendRequest(me, to, name) {
  if (!me || !to || me === to) return { error: 'bad_target' };
  const open = friends.find(f => f.from === me && f.to === to && f.status === 'pending');
  if (open) return { ok: true, req_id: open.id, already: true };
  const req = { id: mid(), from: me, fromName: String(name || '').slice(0, 40), to, at: Date.now(), status: 'pending' };
  friends.push(req);
  saveFriends();
  const target = sessionByMe(to);
  if (target) emit(target, { type: 'friend_request', req_id: req.id, from: me, fromName: req.fromName, at: req.at });
  return { ok: true, req_id: req.id };
}
function friendAccept(me, reqId) {
  const req = friends.find(f => f.id === String(reqId || ''));
  if (!req || req.to !== me) return { error: 'no_request' };
  req.status = 'accepted';
  req.acceptedAt = Date.now();
  saveFriends();
  const asker = sessionByMe(req.from);
  const accepter = sessionByMe(me);
  if (asker && accepter && asker.id !== accepter.id && !asker.partner && !accepter.partner) {
    pair(asker, accepter);
    return { ok: true, paired: true, name: req.fromName || '' };
  }
  if (asker && asker.partner) {
    emit(asker, { type: 'friend_accepted', req_id: req.id, name: accepter ? accepter.alias : '', at: Date.now() });
    return { ok: true, paired: false, reason: 'busy', name: req.fromName || '' };
  }
  return { ok: true, paired: false, reason: 'offline', name: req.fromName || '' };
}
function friendList(me) {
  const now = Date.now();
  const mine = friends.filter(f => (f.to === me || f.from === me) && now - f.at < FRIEND_TTL);
  return {
    incoming: mine.filter(f => f.to === me && f.status === 'pending')
      .map(f => ({ id: f.id, from: f.from, fromName: f.fromName, at: f.at })),
    outgoing: mine.filter(f => f.from === me && f.status === 'pending')
      .map(f => ({ id: f.id, to: f.to, toName: f.toName, at: f.at })),
    accepted: mine.filter(f => f.status === 'accepted')
      .map(f => ({ id: f.id, from: f.from, fromName: f.fromName, at: f.at, acceptedAt: f.acceptedAt }))
  };
}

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
      s.me = cleanId(body.me);
      s.alias = String(body.alias || '').slice(0, 40);
      if (!body.solo) tryMatch(s);
      return sendJson(res, 200, { id: s.id, me: s.me, ...counts() });
    }
    if (url.pathname === '/api/friends') {
      return sendJson(res, 200, friendList(cleanId(body.me)));
    }
    if (url.pathname === '/api/friend') {
      const me = cleanId(body.me);
      if (body.action === 'request') return sendJson(res, 200, friendRequest(me, cleanId(body.to), body.name));
      if (body.action === 'accept') return sendJson(res, 200, friendAccept(me, body.req_id));
      if (body.action === 'decline') {
        const r = friends.find(f => f.id === String(body.req_id || '') && f.to === me);
        if (r) { r.status = 'declined'; saveFriends(); }
        return sendJson(res, 200, { ok: true });
      }
      return sendJson(res, 400, { error: 'bad_action' });
    }
    const s = sessions.get(body.id);
    if (!s) return sendJson(res, 404, { error: 'session_gone' });
    s.lastSeen = Date.now();
    if (url.pathname === '/api/poll') {
      const events = s.events.splice(0);
      const p = peerOf(s);
      return sendJson(res, 200, {
        events, matched: !!s.partner, ...counts(),
        peer: p ? { online: Date.now() - p.lastSeen <= OFFLINE_MS, lastSeen: p.lastSeen } : null
      });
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

// partner presence: tell each side when the other stops (or starts) answering
setInterval(() => {
  const now = Date.now();
  for (const [, s] of sessions) {
    const p = peerOf(s);
    if (!p) continue;
    const off = now - p.lastSeen > OFFLINE_MS;
    if (off && !s.peerOffline) {
      s.peerOffline = true;
      emit(s, { type: 'presence', online: false, lastSeen: p.lastSeen });
    } else if (!off && s.peerOffline) {
      s.peerOffline = false;
      emit(s, { type: 'presence', online: true });
    }
  }
}, 3000).unref();

// cleanup idle sessions (messages live only in memory and die with the session)
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (now - s.lastSeen > IDLE_MS) { unpair(s, 'timeout'); sessions.delete(id); }
  }
  waiting = waiting.filter(id => sessions.has(id));
}, 15000).unref();

if (require.main === module) {
  server.listen(PORT, () => console.log('Ghariban listening on http://localhost:' + PORT));
}
module.exports = { server, sessions };
