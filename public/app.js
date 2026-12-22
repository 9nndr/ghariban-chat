'use strict';
const $ = (s, r = document) => r.querySelector(s);
const AR = '٠١٢٣٤٥٦٧٨٩';
const ar = n => String(n).replace(/[0-9]/g, d => AR[+d]);
const pad2 = n => (n < 10 ? '0' + n : '' + n);
const clock = ms => { const d = new Date(ms || Date.now()); return ar(pad2(d.getHours()) + ':' + pad2(d.getMinutes())); };
const dayMonth = ms => { const d = new Date(ms || Date.now()); return ar(pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1)); };
const sameDay = (a, b) => {
  const x = new Date(a || 0), y = new Date(b || 0);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
};
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const el = {
  state: $('#state'), stateText: $('#stateText'), dot: $('#dot'),
  title: $('#title'), logo: $('#logo'), backBtn: $('#backBtn'), menuBtn: $('#menuBtn'), netbar: $('#netbar'),
  list: $('#list'), chats: $('#chats'), listEmpty: $('#listEmpty'), newChat: $('#newChat'),
  landing: $('#landing'), waiting: $('#waiting'), chat: $('#chat'), transcript: $('#transcript'), tmsgs: $('#tmsgs'),
  adult: $('#adult'), start: $('#start'), waitInfo: $('#waitInfo'), cancelWait: $('#cancelWait'),
  msgs: $('#msgs'), empty: $('#empty'), emptyChips: $('#emptyChips'),
  typing: $('#typing'), text: $('#text'), composer: $('#composer'), promptsBtn: $('#promptsBtn'),
  menuSheet: $('#menuSheet'), menuTitle: $('#menuTitle'), promptSheet: $('#promptSheet'),
  scrim: $('#scrim'), gameTray: $('#gameTray'), gameBody: $('#gameBody'), gameName: $('#gameName'),
  gameClose: $('#gameClose'), resumeGame: $('#resumeGame'), starterChips: $('#starterChips'),
  dialog: $('#dialog'), dlgTitle: $('#dlgTitle'), dlgText: $('#dlgText'), dlgYes: $('#dlgYes'), dlgNo: $('#dlgNo'),
  toast: $('#toast'), replybar: $('#replybar'), rbName: $('#rbName'), rbText: $('#rbText'), rbClose: $('#rbClose'),
  reactBar: $('#reactBar'), rxReply: $('#rxReply'), rxWho: $('#rxWho'), reqs: $('#reqs'), skipBtn: $('#skipBtn'),
  exSheet: $('#exSheet'), exPlat: $('#exPlat'), exForm: $('#exForm'), exHandle: $('#exHandle'), exSend: $('#exSend')
};

const GAMES = { ttt: 'إكس أو', rps: 'حجر ورقة مقص', wyr: 'لو خيّروك' };
const STARTERS = [
  'سلام، عامل إيه؟', 'إنت منين؟', 'إيه أحسن حاجة حصلتلك النهاردة؟',
  'لو تسافر بكرة، تروح فين؟', 'إيه آخر حاجة ضحكتك؟', 'بتحب القهوة ولا الشاي؟'
];

/* ---------- history store (this device only) ---------- */
const KEY = 'ghariban.chats.v1';
const ADULT_KEY = 'ghariban.adult';
const ME_KEY = 'ghariban.me';
const ALIAS_KEY = 'ghariban.alias';

/* one stable, anonymous identity per browser: friend requests are addressed to it */
const me = (() => {
  try {
    let v = localStorage.getItem(ME_KEY);
    if (!v || !/^[A-Za-z0-9_-]{8,40}$/.test(v)) {
      v = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      localStorage.setItem(ME_KEY, v);
    }
    return v;
  } catch { return 'b' + Math.random().toString(36).slice(2, 12); }
})();
const myAlias = (() => {
  try {
    let v = localStorage.getItem(ALIAS_KEY);
    if (!v) { v = 'غريب ' + ar(100 + Math.floor(Math.random() * 900)); localStorage.setItem(ALIAS_KEY, v); }
    return v;
  } catch { return 'غريب ' + ar(100 + Math.floor(Math.random() * 900)); }
})();
const MAX_CHATS = 40, MAX_MSGS = 400;
const REASON = {
  left: 'الغريب مشي من المحادثة',
  end: 'أنت أنهيت المحادثة',
  skip: 'أنت خطيت الغريب',
  report: 'أنت أبلغت وحظرت الغريب',
  session: 'انتهت المحادثة',
  timeout: 'انتهت المحادثة'
};

let chats = loadChats();
let activeId = null;      // the live conversation, if any
let viewingId = null;     // the conversation open in the transcript screen
let current = 'list';
let saveTimer = null;

function cleanMsg(m) {
  const out = {
    id: String(m.id || uid('m')),
    who: ['in', 'sys', 'offer'].includes(m.who) ? m.who : 'out',
    text: String(m.text == null ? '' : m.text).slice(0, 2000),
    at: +m.at || Date.now(),
    reply: null, rx: []
  };
  if (m.reply && typeof m.reply === 'object' && m.reply.id) {
    out.reply = { id: String(m.reply.id), text: String(m.reply.text || '').slice(0, 200), who: m.reply.who === 'in' ? 'in' : 'out' };
  }
  if (Array.isArray(m.rx)) out.rx = m.rx.filter(r => r && r.emoji).map(r => ({ emoji: String(r.emoji).slice(0, 12), by: r.by === 'them' ? 'them' : 'me' }));
  if (out.who === 'out' && m.status) out.status = ['sent', 'delivered', 'read'].includes(m.status) ? m.status : 'sent';
  if (out.who === 'in' && m.ack) out.ack = m.ack === 'read' ? 'read' : 'delivered';
  if (out.who === 'offer') {
    out.dir = m.dir === 'in' ? 'in' : 'out';
    out.platform = String(m.platform || 'other').slice(0, 20);
    out.handle = String(m.handle || '').slice(0, 120);
    out.status = ['pending', 'accepted', 'declined'].includes(m.status) ? m.status : 'pending';
    out.offerId = String(m.offerId || '');
    out.text = out.text || 'تبادل حساب';
  }
  return out;
}
function loadChats() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(c => c && typeof c.id === 'string' && Array.isArray(c.msgs))
      .map(c => ({
        id: c.id, name: String(c.name || 'غريب'), startedAt: +c.startedAt || Date.now(),
        endedAt: c.endedAt ? +c.endedAt : null, reason: c.reason || null,
        unread: +c.unread || 0,
        msgs: c.msgs.filter(m => m && typeof m.text === 'string').map(cleanMsg)
      }))
      .slice(0, MAX_CHATS);
  } catch { return []; }
}
function writeStore() {
  try {
    localStorage.setItem(KEY, JSON.stringify(chats.slice(0, MAX_CHATS).map(c => ({ ...c, msgs: c.msgs.slice(-MAX_MSGS) }))));
    return true;
  } catch {
    try { localStorage.setItem(KEY, JSON.stringify(chats.slice(0, 8).map(c => ({ ...c, msgs: c.msgs.slice(-60) })))); } catch {}
    return false;
  }
}
function saveChats(now) {
  clearTimeout(saveTimer);
  if (now) { writeStore(); return; }
  saveTimer = setTimeout(writeStore, 350);
}
const activeChat = () => chats.find(c => c.id === activeId) || null;
const chatById = id => chats.find(c => c.id === id) || null;
function findMsg(mid) {
  const c = activeChat();
  if (!c || !mid) return null;
  return c.msgs.find(m => m.id === mid) || null;
}
function strangerName() {
  return 'غريب ' + ar(100 + Math.floor(Math.random() * 900));
}

/* ---------- chrome ---------- */
function setState(text, cls) {
  el.stateText.textContent = text;
  el.state.className = 'state' + (cls ? ' ' + cls : '');
}
function countsText() {
  return 'متصلين ' + ar(counts.online) + ' · منتظرين ' + ar(counts.waiting);
}
function chatState() {
  if (!matched) return countsText();
  if (peer.typing) return 'بيكتب…';
  if (peer.online) return 'متصل الآن';
  return peer.lastSeen ? 'آخر ظهور ' + clock(peer.lastSeen) : 'مش متصل';
}
function show(name) {
  current = name;
  for (const k of ['list', 'landing', 'waiting', 'chat', 'transcript']) el[k].classList.toggle('on', k === name);
  chrome();
  if (name === 'list') { renderList(); refreshFriends(); }
}
function chrome() {
  const c = activeChat();
  const v = viewingId ? chatById(viewingId) : null;
  const home = current === 'list';
  el.logo.hidden = !home && current !== 'landing' && current !== 'waiting';
  el.menuBtn.hidden = !(current === 'chat' || current === 'transcript');
  el.skipBtn.hidden = current !== 'chat';
  el.backBtn.hidden = !(current === 'chat' || current === 'transcript' || (current === 'landing' && chats.length > 0));
  if (current === 'chat' && c) {
    el.title.textContent = c.name;
    setState(chatState(), matched && peer.online && !peer.typing ? 'on' : (peer.typing ? 'busy' : ''));
  } else if (current === 'transcript' && v) {
    el.title.textContent = v.name;
    setState('انتهت المحادثة · ' + dayMonth(v.endedAt || v.startedAt), '');
  } else if (current === 'waiting') {
    el.title.textContent = 'غريبان';
    setState(countsText(), 'busy');
  } else {
    el.title.textContent = 'غريبان';
    setState(countsText(), 'live');
  }
}
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.toast.hidden = true; }, 2600);
}
function setNet(kind) {
  if (!kind) { el.netbar.hidden = true; return; }
  el.netbar.hidden = false;
  el.netbar.textContent = kind === 'offline' ? 'مفيش نت خالص… أول ما يرجع هنكمّل'
    : kind === 'down' ? 'الاتصال قطع… بنحاول نرجع'
    : 'النت ضعيف… بنحاول نكمّل';
}

/* ---------- chats list ---------- */
function preview(c) {
  for (let i = c.msgs.length - 1; i >= 0; i--) {
    const m = c.msgs[i];
    if (m.who === 'sys') continue;
    if (m.who === 'offer') return 'تبادل حساب';
    return (m.who === 'out' ? 'أنت: ' : '') + m.text;
  }
  if (c.id === activeId) return 'محادثة شغالة دلوقتي';
  const last = c.msgs[c.msgs.length - 1];
  return last ? last.text : 'محادثة من غير رسايل';
}
function hueOf(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return h;
}
function renderList() {
  el.chats.innerHTML = '';
  el.listEmpty.hidden = chats.length > 0;
  el.chats.hidden = chats.length === 0;
  for (const c of chats) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'crow' + (c.unread ? ' unread' : '') + (c.id === activeId ? ' live' : '');
    row.dataset.chat = c.id;

    const av = document.createElement('span');
    av.className = 'av';
    av.style.setProperty('--av', hueOf(c.id));
    av.innerHTML = '<svg class="ic"><use href="#i-person"/></svg>';

    const body = document.createElement('span');
    body.className = 'cbody';

    const l1 = document.createElement('span');
    l1.className = 'cline1';
    const name = document.createElement('b');
    name.className = 'cname';
    name.textContent = c.name;
    const time = document.createElement('span');
    time.className = 'ctime';
    const lastAt = c.msgs.length ? c.msgs[c.msgs.length - 1].at : c.startedAt;
    time.textContent = sameDay(lastAt, Date.now()) ? clock(lastAt) : dayMonth(lastAt);
    l1.append(name, time);

    const l2 = document.createElement('span');
    l2.className = 'cline2';
    const prev = document.createElement('span');
    prev.className = 'cprev';
    prev.textContent = preview(c);
    l2.append(prev);
    if (c.unread) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = ar(c.unread > 9 ? '9+' : c.unread);
      l2.append(badge);
    }

    body.append(l1, l2);
    row.append(av, body);
    el.chats.append(row);
  }
}
el.chats.addEventListener('click', e => {
  const row = e.target.closest('[data-chat]');
  if (!row) return;
  const c = chatById(row.dataset.chat);
  if (!c) return;
  if (c.id === activeId) { openLive(); return; }
  openTranscript(c);
});

function openLive() {
  const c = activeChat();
  if (!c) { show('list'); return; }
  c.unread = 0;
  saveChats();
  renderLive(c);
  show('chat');
  sendReceipt(c.msgs.filter(m => m.who === 'in'), 'read');
  el.text.value = '';
  el.text.focus();
}
function openTranscript(c) {
  viewingId = c.id;
  c.unread = 0;
  saveChats(true);
  renderTranscript(c);
  show('transcript');
  el.tmsgs.scrollTop = el.tmsgs.scrollHeight;
}
function renderTranscript(c) {
  el.tmsgs.innerHTML = '';
  for (const m of c.msgs) {
    if (m.who === 'sys') el.tmsgs.append(sysNode(m.text));
    else if (m.who === 'offer') el.tmsgs.append(offerNode(m));
    else el.tmsgs.append(bubbleNode(m));
  }
  restyleIn(el.tmsgs);
  const note = document.createElement('div');
  note.className = 'tnote';
  const why = REASON[c.reason] || REASON.session;
  note.textContent = why + ' · ' + dayMonth(c.endedAt || c.startedAt) + ' ' + clock(c.endedAt || c.startedAt)
    + '\nالمحادثة دي محفوظة على الجهاز ده بس.';
  note.style.whiteSpace = 'pre-line';
  el.tmsgs.append(note);
}
function renderLive(c) {
  [...el.msgs.querySelectorAll('.bubble, .sys, .offer')].forEach(n => n.remove());
  el.empty.hidden = c.msgs.length > 0;
  for (const m of c.msgs) {
    if (m.who === 'sys') el.msgs.append(sysNode(m.text));
    else if (m.who === 'offer') el.msgs.append(offerNode(m));
    else el.msgs.append(bubbleNode(m));
  }
  restyleIn(el.msgs);
  el.msgs.scrollTop = el.msgs.scrollHeight;
}

/* ---------- messages ---------- */
function nearBottom(box) {
  return box.scrollHeight - box.scrollTop - box.clientHeight < 90;
}
function restyleIn(box) {
  const bs = [...box.querySelectorAll('.bubble')];
  bs.forEach((b, i) => {
    const isIn = b.classList.contains('in');
    const same = x => !!x && x.classList.contains('in') === isIn;
    b.classList.toggle('tail', !same(bs[i + 1]));
    b.classList.toggle('grp', same(bs[i - 1]));
  });
}
function fillBubble(b, m) {
  b.className = 'bubble ' + (m.who === 'out' ? 'out' : 'in');
  b.dataset.mid = m.id || '';
  b.innerHTML = '';
  if (m.reply) {
    const q = document.createElement('button');
    q.type = 'button';
    q.className = 'quote';
    q.dataset.jump = m.reply.id || '';
    const qn = document.createElement('b');
    qn.textContent = m.reply.who === 'out' ? 'أنت' : 'الغريب';
    const qt = document.createElement('span');
    qt.textContent = m.reply.text || '';
    q.append(qn, qt);
    b.append(q);
  }
  const p = document.createElement('p');
  p.className = 'txt';
  p.textContent = m.text;
  const meta = document.createElement('span');
  meta.className = 'meta';
  const t = document.createElement('span');
  t.className = 'time';
  t.textContent = clock(m.at);
  meta.append(t);
  if (m.who === 'out') {
    const two = m.status === 'delivered' || m.status === 'read';
    meta.insertAdjacentHTML('beforeend',
      '<svg class="tick' + (m.status === 'read' ? ' read' : '') + '"><use href="#' + (two ? 'i-ticks' : 'i-tick') + '"/></svg>');
  }
  b.append(p, meta);
  if (m.rx && m.rx.length) {
    const rx = document.createElement('span');
    rx.className = 'rx';
    const counts2 = {};
    for (const r of m.rx) counts2[r.emoji] = (counts2[r.emoji] || 0) + 1;
    for (const emoji of Object.keys(counts2)) {
      const pill = document.createElement('span');
      pill.className = 'rxitem' + (m.rx.some(r => r.emoji === emoji && r.by === 'me') ? ' mine' : '');
      pill.textContent = emoji + (counts2[emoji] > 1 ? ' ' + ar(counts2[emoji]) : '');
      rx.append(pill);
    }
    b.append(rx);
  }
}
function bubbleNode(m) {
  const b = document.createElement('div');
  fillBubble(b, m);
  return b;
}
function sysNode(text) {
  const d = document.createElement('div');
  d.className = 'sys';
  d.textContent = text;
  return d;
}
function refreshBubble(mid) {
  const m = findMsg(mid);
  if (!m || current !== 'chat') return;
  const node = el.msgs.querySelector('.bubble[data-mid="' + mid + '"]');
  if (!node) return;
  fillBubble(node, m);
  restyleIn(el.msgs);
}
function addBubble(m) {
  const go = nearBottom(el.msgs);
  el.empty.hidden = true;
  el.msgs.append(bubbleNode(m));
  restyleIn(el.msgs);
  if (go) el.msgs.scrollTop = el.msgs.scrollHeight;
}
const PLATFORM = { telegram: 'تليجرام', whatsapp: 'واتساب', instagram: 'إنستجرام', other: 'حساب' };
function offerMsg(offerId) {
  const c = activeChat();
  return c && offerId ? c.msgs.find(m => m.who === 'offer' && m.offerId === offerId) || null : null;
}
function offerNode(m) {
  const d = document.createElement('div');
  d.className = 'offer ' + m.dir + ' ' + m.status;
  d.dataset.offer = m.offerId || '';
  const head = document.createElement('div');
  head.className = 'of-head';
  head.innerHTML = '<svg class="ic"><use href="#i-' + (m.status === 'accepted' ? 'check' : 'lock') + '"/></svg>';
  const ht = document.createElement('b');
  ht.textContent = 'تبادل حساب · ' + (PLATFORM[m.platform] || PLATFORM.other);
  head.append(ht);
  const p = document.createElement('p');
  if (m.status === 'pending') p.textContent = m.dir === 'in'
    ? 'الغريب عايز يبادلك حسابه. الحساب مش هيظهر غير لما تقبل.'
    : 'طلبت تبادل حساب. مستني موافقته.';
  else if (m.status === 'declined') p.textContent = m.dir === 'in' ? 'رفضت التبادل.' : 'الغريب رفض التبادل.';
  else p.textContent = m.dir === 'in' ? 'قبلت التبادل. حسابه:' : 'قبل التبادل. الحساب اللي بعته:';
  d.append(head, p);
  if (m.status === 'accepted') {
    const h = document.createElement('div');
    h.className = 'of-handle';
    h.textContent = m.handle || '';
    d.append(h);
  }
  if (m.status === 'pending' && m.dir === 'in') {
    const btns = document.createElement('div');
    btns.className = 'of-btns';
    const yes = document.createElement('button');
    yes.type = 'button'; yes.className = 'cta sm'; yes.dataset.offerAct = 'accept'; yes.textContent = 'قبول';
    const no = document.createElement('button');
    no.type = 'button'; no.className = 'ghost sm'; no.dataset.offerAct = 'decline'; no.textContent = 'رفض';
    btns.append(yes, no);
    d.append(btns);
  }
  return d;
}
function addOffer(m) {
  const go = nearBottom(el.msgs);
  el.empty.hidden = true;
  el.msgs.append(offerNode(m));
  if (go) el.msgs.scrollTop = el.msgs.scrollHeight;
}
function refreshOffer(m) {
  const n = el.msgs.querySelector('.offer[data-offer="' + (m.offerId || '') + '"]');
  if (n && current === 'chat') n.replaceWith(offerNode(m));
}
async function answerOffer(btn) {
  const node = btn.closest('.offer');
  const c = activeChat();
  const m = node && c ? c.msgs.find(x => x.who === 'offer' && x.offerId === node.dataset.offer) : null;
  if (!m) return;
  const accept = btn.dataset.offerAct === 'accept';
  const r = await action('offer_answer', { offer_id: m.offerId, accept }).catch(() => null);
  if (!r || !r.ok) { toast('مش عارف أوصل للطلب'); return; }
  m.status = accept ? 'accepted' : 'declined';
  if (accept) m.handle = r.handle || '';
  saveChats();
  refreshOffer(m);
}
function addSys(text) {
  const go = nearBottom(el.msgs);
  el.empty.hidden = true;
  el.msgs.append(sysNode(text));
  if (go) el.msgs.scrollTop = el.msgs.scrollHeight;
}
function addMsg(m) {
  const c = activeChat();
  if (!c) return null;
  c.msgs.push(m);
  if (m.who === 'in' && current !== 'chat') c.unread = (c.unread || 0) + 1;
  saveChats();
  if (current === 'list') renderList();
  return m;
}
function showTyping(on) {
  clearTimeout(typingTimer);
  peer.typing = !!on;
  el.typing.hidden = !on;
  if (on) typingTimer = setTimeout(() => { peer.typing = false; el.typing.hidden = true; chrome(); }, 3000);
  if (on && nearBottom(el.msgs)) el.msgs.scrollTop = el.msgs.scrollHeight;
  if (current === 'chat') chrome();
}

/* ---------- api ---------- */
async function api(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
const action = (type, extra = {}) => api('/api/action', Object.assign({ id, type }, extra));

/* ---------- receipts ---------- */
function sendReceipt(list, status) {
  const up = (list || []).filter(m => m && m.who === 'in' && m.id && m.ack !== 'read' && m.ack !== status);
  if (!up.length || !matched) return;
  for (const m of up) m.ack = status;
  saveChats();
  action('receipt', { ids: up.map(m => m.id), status }).catch(() => {});
}

/* ---------- reply / reactions ---------- */
let replyTo = null;
let reactTarget = null;

function setReply(m) {
  replyTo = { id: m.id, text: m.text, who: m.who };
  el.rbName.textContent = m.who === 'out' ? 'أنت' : 'الغريب';
  el.rbText.textContent = m.text;
  el.replybar.hidden = false;
  el.text.focus();
}
function clearReply() {
  replyTo = null;
  el.replybar.hidden = true;
}
el.rbClose.addEventListener('click', clearReply);

function haptic(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch {} }
function openReactBar(bubble, m) {
  reactTarget = m;
  el.reactBar.hidden = false;
  const mine = (m.rx || []).find(x => x.by === 'me');
  const them = (m.rx || []).find(x => x.by === 'them');
  for (const b of el.reactBar.querySelectorAll('[data-emoji]')) b.classList.toggle('on', !!mine && mine.emoji === b.dataset.emoji);
  const who = [mine ? 'أنت ' + mine.emoji : '', them ? 'الغريب ' + them.emoji : ''].filter(Boolean).join(' · ');
  el.rxWho.textContent = who;
  el.rxWho.hidden = !who;
  const r = bubble.getBoundingClientRect();
  const bw = el.reactBar.offsetWidth, bh = el.reactBar.offsetHeight;
  let top = r.top - bh - 10;
  if (top < 60) top = Math.min(r.bottom + 10, window.innerHeight - bh - 96);
  let left = r.left + r.width / 2 - bw / 2;
  left = Math.max(8, Math.min(left, window.innerWidth - bw - 8));
  el.reactBar.style.top = top + 'px';
  el.reactBar.style.left = left + 'px';
}
function closeReactBar() {
  el.reactBar.hidden = true;
  reactTarget = null;
}
function jumpTo(mid) {
  const node = document.querySelector('.bubble[data-mid="' + mid + '"]');
  if (!node) { toast('الرسالة الأصلية مش في المحادثة دي'); return; }
  node.scrollIntoView({ block: 'center', behavior: 'smooth' });
  node.classList.remove('flash');
  void node.offsetWidth;
  node.classList.add('flash');
  setTimeout(() => node.classList.remove('flash'), 1300);
}
async function reactTo(m, emoji) {
  if (!m) return;
  const mine = (m.rx || []).find(r => r.by === 'me');
  const same = !!mine && mine.emoji === emoji;
  m.rx = (m.rx || []).filter(r => r.by !== 'me');
  if (!same) m.rx.push({ emoji, by: 'me' });
  saveChats();
  refreshBubble(m.id);
  closeReactBar();
  if (matched) action('react', { msg_id: m.id, emoji: same ? '' : emoji }).catch(() => {});
}
el.reactBar.addEventListener('click', e => {
  const b = e.target.closest('[data-emoji]');
  if (b && reactTarget) { reactTo(reactTarget, b.dataset.emoji); return; }
  if (e.target.closest('#rxReply') && reactTarget) {
    const m = reactTarget;
    closeReactBar();
    setReply(m);
  }
});
document.addEventListener('click', e => {
  if (el.reactBar.hidden) return;
  if (e.target.closest('#reactBar') || e.target.closest('.bubble')) return;
  closeReactBar();
}, true);
el.msgs.addEventListener('scroll', () => { if (!el.reactBar.hidden) closeReactBar(); }, { passive: true });

let pressTimer = null;
let drag = null;
let suppressClick = false;
const SWIPE_ARM = 54, SWIPE_MAX = 92;
function cancelPress() { clearTimeout(pressTimer); pressTimer = null; }

el.msgs.addEventListener('pointerdown', e => {
  if (current !== 'chat') return;
  if (e.target.closest('.quote') || e.target.closest('.rxitem')) return;
  const bubble = e.target.closest('.bubble');
  if (!bubble) return;
  const m = findMsg(bubble.dataset.mid);
  if (!m) return;
  drag = { bubble, m, x: e.clientX, y: e.clientY, dx: 0, active: false };
  cancelPress();
  pressTimer = setTimeout(() => {
    if (drag && !drag.active) { openReactBar(bubble, m); haptic(10); }
  }, 420);
});
el.msgs.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.active) {
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      drag.active = true;
      cancelPress();
      drag.bubble.classList.add('swiping');
      if (!drag.bubble.querySelector('.swarw')) {
        drag.bubble.insertAdjacentHTML('beforeend', '<svg class="ic swarw"><use href="#i-reply"/></svg>');
      }
    } else return;
  }
  const d = Math.max(-SWIPE_MAX, Math.min(SWIPE_MAX, dx));
  drag.dx = d;
  drag.bubble.style.transform = 'translateX(' + d + 'px)';
  drag.bubble.classList.toggle('armed', Math.abs(d) >= SWIPE_ARM);
});
function endDrag(fire) {
  if (!drag) return;
  const { bubble, m, dx, active } = drag;
  cancelPress();
  if (active) {
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 400);
    bubble.style.transform = '';
    bubble.classList.remove('swiping', 'armed');
    const arrow = bubble.querySelector('.swarw');
    if (arrow) arrow.remove();
    if (fire && Math.abs(dx) >= SWIPE_ARM && matched) { haptic(14); setReply(m); }
  }
  drag = null;
}
window.addEventListener('pointerup', () => endDrag(true));
window.addEventListener('pointercancel', () => endDrag(false));
document.addEventListener('contextmenu', e => {
  if (e.target.closest('.msgs, .bubble, .offer, .sys, .tnote, .crow')) e.preventDefault();
});
document.addEventListener('selectstart', e => {
  if (e.target.closest('.msgs, .bubble, .offer, .sys, .tnote, .crow, .topbar')) e.preventDefault();
});

function onBubbleClick(e) {
  if (suppressClick) return;
  const quote = e.target.closest('.quote');
  if (quote) { jumpTo(quote.dataset.jump); return; }
  const bubble = e.target.closest('.bubble');
  if (!bubble) return;
  if (current !== 'chat') return;
  const m = findMsg(bubble.dataset.mid);
  if (!m) return;
  openReactBar(bubble, m);
}

/* ---------- session ---------- */
let id = null, matched = false, counts = { online: 0, waiting: 0 };
let peer = { online: false, lastSeen: null, typing: false };
let game = null, trayClosed = false, dlgResolve = null, toastTimer = null, typingTimer = null, typingSent = 0;
let pollTimer = null, pollFails = 0, pollBusy = false;

el.adult.addEventListener('change', () => {
  el.start.disabled = !el.adult.checked;
});
el.newChat.addEventListener('click', () => {
  if (activeId && matched) { openLive(); return; }
  if (id) { action('requeue').catch(() => {}); show('waiting'); return; }
  try {
    if (sessionStorage.getItem(ADULT_KEY) === '1') { join(); return; }
  } catch {}
  el.adult.checked = false;
  el.start.disabled = true;
  show('landing');
});
el.start.addEventListener('click', () => {
  if (!el.adult.checked) return;
  try { sessionStorage.setItem(ADULT_KEY, '1'); } catch {}
  if (pendingFriend) { const p = pendingFriend; pendingFriend = null; acceptFriend(p); return; }
  join();
});
async function openSession(solo) {
  let r = null;
  try { r = await api('/api/join', { adult: true, me, alias: myAlias, solo: !!solo }); } catch {}
  if (!r || r.error) return null;
  id = r.id;
  counts = { online: r.online || 0, waiting: r.waiting || 0 };
  pollFails = 0;
  setNet(null);
  return r;
}
async function join() {
  el.start.disabled = true;
  const r = await openSession(false);
  el.start.disabled = !el.adult.checked;
  if (!r) { toast('لازم تأكد إنك فوق ١٨ سنة'); return; }
  show('waiting');
  startPolling();
}
el.cancelWait.addEventListener('click', async () => {
  await action('end').catch(() => {});
  stopSession();
  show('list');
});
function stopSession() {
  clearTimeout(pollTimer);
  pollTimer = null;
  id = null;
  matched = false;
  game = null;
  trayClosed = false;
  peer = { online: false, lastSeen: null, typing: false };
  el.gameTray.hidden = true;
  el.typing.hidden = true;
  el.replybar.hidden = true;
  replyTo = null;
  closeReactBar();
  setNet(null);
}
function startPolling() {
  clearTimeout(pollTimer);
  pollBusy = false;
  tick();
}
function schedulePoll(ms) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(tick, ms);
}
async function tick() {
  if (!id) return;
  if (pollBusy) { schedulePoll(600); return; }
  pollBusy = true;
  let r = null;
  try { r = await api('/api/poll', { id }); }
  catch {
    pollBusy = false;
    pollFails++;
    setNet(navigator.onLine === false ? 'offline' : (pollFails >= 3 ? 'down' : 'weak'));
    schedulePoll(Math.min(800 * Math.pow(1.7, pollFails), 8000));
    return;
  }
  pollBusy = false;
  pollFails = 0;
  setNet(null);
  if (!r || r.error) {
    finalize('session');
    stopSession();
    show('list');
    toast('الجلسة انتهت، ابدأ محادثة جديدة');
    return;
  }
  counts = { online: r.online || 0, waiting: r.waiting || 0 };
  if (r.peer) { peer.online = !!r.peer.online; peer.lastSeen = r.peer.lastSeen || peer.lastSeen; }
  if (current === 'chat') chrome();
  else if (current === 'waiting') {
    setState(countsText(), 'busy');
    el.waitInfo.textContent = 'متصلين دلوقتي ' + ar(counts.online) + '، أول ما حد يدخل هتتوصل بيه.';
  } else if (current === 'list' || current === 'landing') setState(countsText(), 'live');
  for (const ev of (r.events || [])) handle(ev);
  schedulePoll(600);
}
function beginChat(ev) {
  const c = {
    id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: (ev && ev.peerName) || strangerName(), peerMe: (ev && ev.peerMe) || '',
    startedAt: Date.now(), endedAt: null, reason: null, unread: 0, msgs: []
  };
  chats.unshift(c);
  activeId = c.id;
  matched = true;
  game = null;
  trayClosed = false;
  peer = { online: true, lastSeen: null, typing: false };
  el.gameTray.hidden = true;
  el.typing.hidden = true;
  el.empty.hidden = false;
  clearReply();
  closeReactBar();
  [...el.msgs.querySelectorAll('.bubble, .sys, .offer')].forEach(n => n.remove());
  saveChats(true);
  show('chat');
}
function finalize(reason, sysText) {
  const c = activeChat();
  if (!c) { activeId = null; matched = false; return; }
  if (sysText) c.msgs.push({ who: 'sys', text: sysText, at: Date.now(), id: uid('s') });
  c.endedAt = Date.now();
  c.reason = reason;
  const said = c.msgs.some(m => m.who !== 'sys');
  if (!said) chats = chats.filter(x => x.id !== c.id);
  activeId = null;
  matched = false;
  clearReply();
  closeReactBar();
  saveChats(true);
}
function handle(ev) {
  if (ev.type === 'waiting') {
    matched = false;
    if (!activeId && current !== 'list') show('waiting');
    el.waitInfo.textContent = 'متصلين دلوقتي ' + ar(ev.online || 0) + '، أول ما حد يدخل هتتوصل بيه.';
  } else if (ev.type === 'matched') {
    beginChat(ev);
    if (ev.peerOnline === false) { peer.online = false; chrome(); }
  } else if (ev.type === 'message') {
    showTyping(false);
    const m = addMsg({ id: String(ev.id || uid('m')), who: 'in', text: ev.text, at: ev.at || Date.now(), reply: ev.reply || null, rx: [] });
    if (current === 'chat') {
      if (m) addBubble(m);
      sendReceipt([m], 'read');
    } else if (m) sendReceipt([m], 'delivered');
  } else if (ev.type === 'typing') {
    showTyping(true);
  } else if (ev.type === 'presence') {
    peer.online = !!ev.online;
    if (ev.lastSeen) peer.lastSeen = ev.lastSeen;
    if (!ev.online) showTyping(false);
    if (current === 'chat') chrome();
  } else if (ev.type === 'reaction') {
    const m = findMsg(ev.msg_id);
    if (!m) return;
    m.rx = (m.rx || []).filter(r => r.by !== 'them');
    if (ev.emoji) m.rx.push({ emoji: ev.emoji, by: 'them' });
    saveChats();
    refreshBubble(m.id);
  } else if (ev.type === 'receipt') {
    const ids = ev.ids || [];
    let touched = false;
    for (const mid of ids) {
      const m = findMsg(mid);
      if (!m || m.who !== 'out') continue;
      const rank = { sent: 1, delivered: 2, read: 3 };
      if ((rank[ev.status] || 0) > (rank[m.status] || 0)) { m.status = ev.status; touched = true; }
    }
    if (touched) { saveChats(); for (const mid of ids) refreshBubble(mid); }
  } else if (ev.type === 'offer') {
    const m = addMsg({ id: uid('o'), who: 'offer', dir: 'in', platform: ev.platform, status: 'pending', offerId: ev.offer_id, text: 'تبادل حساب', at: ev.at || Date.now(), rx: [] });
    if (m) {
      if (current === 'chat') addOffer(m);
      else toast('الغريب عايز يبادلك حسابه');
    }
  } else if (ev.type === 'offer_accepted' || ev.type === 'offer_declined') {
    const m = offerMsg(ev.offer_id);
    if (m && m.dir === 'out') {
      m.status = ev.type === 'offer_accepted' ? 'accepted' : 'declined';
      saveChats();
      refreshOffer(m);
    }
  } else if (ev.type === 'friend_request') {
    toast('طلب صداقة من ' + (ev.fromName || 'حد'));
    refreshFriends();
  } else if (ev.type === 'friend_accepted') {
    toast((ev.name || 'الغريب') + ' قبل طلب الصداقة');
  } else if (ev.type === 'partner_left') {
    finalize('left', 'الغريب مشي');
    el.gameTray.hidden = true;
    game = null;
    peer = { online: false, lastSeen: Date.now(), typing: false };
    if (current === 'chat' || current === 'transcript') show('waiting');
    else show(current);
    action('requeue').catch(() => {});
  } else if (ev.type === 'game') {
    renderGame(ev.game);
  } else if (ev.type === 'game_waiting_pick') {
    if (current === 'chat') { addSys('الغريب اختار، مستني اختيارك في اللعبة'); openTray(); }
  }
}

/* ---------- composer ---------- */
el.composer.addEventListener('submit', async e => {
  e.preventDefault();
  const t = el.text.value.trim();
  if (!t || !matched) return;
  el.text.value = '';
  const r = await action('message', { text: t, reply: replyTo ? { id: replyTo.id, text: replyTo.text.slice(0, 200), who: replyTo.who } : null });
  if (r && r.ok) {
    const m = addMsg({
      id: r.id || uid('m'), who: 'out', text: r.text, at: r.at || Date.now(), status: 'sent',
      reply: replyTo ? { id: replyTo.id, text: replyTo.text.slice(0, 200), who: replyTo.who } : null, rx: []
    });
    if (current === 'chat' && m) addBubble(m);
    clearReply();
    if (r.masked) {
      const s = addMsg({ id: uid('s'), who: 'sys', text: 'اتحجب رقم أو رابط من رسالتك', at: Date.now(), rx: [] });
      if (current === 'chat' && s) addSys(s.text);
    }
  } else if (r && r.error === 'rate_limited') {
    if (current === 'chat') addSys('هدّي شوية، بتبعت بسرعة');
  } else if (r && r.error === 'no_partner') {
    matched = false;
    finalize('left', 'الغريب مشي');
    show('list');
  }
});
el.text.addEventListener('input', () => {
  if (!matched) return;
  const now = Date.now();
  if (now - typingSent > 2000) { typingSent = now; action('typing').catch(() => {}); }
});

/* ---------- sheets ---------- */
function closeSheets() {
  el.scrim.hidden = true;
  el.menuSheet.hidden = true;
  el.promptSheet.hidden = true;
  el.exSheet.hidden = true;
}
function openSheet(node) {
  closeSheets();
  el.scrim.hidden = false;
  node.hidden = false;
}
function openMenu() {
  const live = current === 'chat';
  el.menuTitle.textContent = live ? 'المحادثة' : 'المحادثة المحفوظة';
  const c = viewingId ? chatById(viewingId) : null;
  for (const row of el.menuSheet.querySelectorAll('[data-act]')) {
    const act = row.dataset.act;
    if (live) row.hidden = !['exchange', 'skip', 'report', 'end'].includes(act);
    else if (act === 'friend') row.hidden = !c || !c.peerMe || !!c.friendSent;
    else row.hidden = act !== 'delete';
  }
  openSheet(el.menuSheet);
}
el.menuBtn.addEventListener('click', openMenu);
el.skipBtn.addEventListener('click', async () => {
  if (!matched) return;
  if (!(await ask('غريب تاني؟', 'المحادثة دي هتتحفظ في القايمة، وندور لك على غريب جديد.', 'غريب تاني'))) return;
  finalize('skip', 'تخطيت الغريب');
  el.gameTray.hidden = true;
  game = null;
  show('waiting');
  await action('skip').catch(() => {});
});
el.promptsBtn.addEventListener('click', () => {
  el.resumeGame.hidden = !game;
  openSheet(el.promptSheet);
});
el.scrim.addEventListener('click', closeSheets);

el.menuSheet.addEventListener('click', async e => {
  const row = e.target.closest('[data-act]');
  if (!row) return;
  const act = row.dataset.act;
  closeSheets();
  if (act === 'exchange') {
    if (!matched) { toast('مفيش غريب متصل دلوقتي'); return; }
    openExchange();
  } else if (act === 'friend') {
    await sendFriendRequest();
  } else if (act === 'skip') {
    if (!(await ask('غريب تاني؟', 'المحادثة دي هتتقفل وتتحفظ في القايمة، وندور لك على غريب جديد.', 'غريب تاني'))) return;
    finalize('skip', 'تخطيت الغريب');
    el.gameTray.hidden = true;
    game = null;
    show('waiting');
    await action('skip').catch(() => {});
  } else if (act === 'report') {
    if (!(await ask('إبلاغ وحظر؟', 'مش هتتقابلوا تاني، والمحادثة هتتحفظ في القايمة.', 'إبلاغ', true))) return;
    finalize('report', 'أبلغت وحظرت الغريب');
    el.gameTray.hidden = true;
    game = null;
    show('waiting');
    await action('report').catch(() => {});
  } else if (act === 'end') {
    if (!(await ask('إنهاء المحادثة؟', 'المحادثة هتتحفظ في القايمة وتقدر ترجع تقراها.', 'إنهاء'))) return;
    await action('end').catch(() => {});
    finalize('end', 'أنت أنهيت المحادثة');
    stopSession();
    show('list');
    toast('المحادثة اتحفظت في القايمة');
  } else if (act === 'delete') {
    const c = viewingId ? chatById(viewingId) : null;
    if (!c) return;
    if (!(await ask('مسح المحادثة؟', 'هتتمسح من الجهاز ده ومش هتقدر ترجعها.', 'امسح', true))) return;
    chats = chats.filter(x => x.id !== c.id);
    saveChats(true);
    viewingId = null;
    show('list');
    toast('اتمسحت');
  }
});

el.promptSheet.addEventListener('click', e => {
  const tile = e.target.closest('[data-game]');
  const chip = e.target.closest('[data-starter]');
  if (tile) {
    closeSheets();
    if (!matched) { toast('لسه مفيش غريب متصل'); return; }
    trayClosed = false;
    action('game_start', { game: tile.dataset.game }).catch(() => {});
  } else if (chip) {
    closeSheets();
    el.text.value = chip.dataset.starter;
    el.text.focus();
  }
});
el.resumeGame.addEventListener('click', () => {
  closeSheets();
  trayClosed = false;
  if (game) el.gameTray.hidden = false;
});
el.gameClose.addEventListener('click', () => { trayClosed = true; el.gameTray.hidden = true; });
el.msgs.addEventListener('click', e => {
  const chip = e.target.closest('[data-starter]');
  if (chip) { el.text.value = chip.dataset.starter; el.text.focus(); return; }
  const oa = e.target.closest('[data-offer-act]');
  if (oa) { answerOffer(oa); return; }
  onBubbleClick(e);
});
el.tmsgs.addEventListener('click', e => {
  const quote = e.target.closest('.quote');
  if (quote) jumpTo(quote.dataset.jump);
});
el.backBtn.addEventListener('click', () => {
  if (current === 'transcript') { viewingId = null; show('list'); return; }
  if (current === 'chat') { closeReactBar(); show('list'); return; }
  show('list');
});

/* ---------- contact exchange ---------- */
function openExchange() {
  el.exHandle.value = '';
  for (const t of el.exPlat.querySelectorAll('[data-platform]')) t.classList.toggle('on', t.dataset.platform === 'telegram');
  openSheet(el.exSheet);
  setTimeout(() => el.exHandle.focus(), 120);
}
el.exPlat.addEventListener('click', e => {
  const t = e.target.closest('[data-platform]');
  if (!t) return;
  for (const x of el.exPlat.querySelectorAll('[data-platform]')) x.classList.toggle('on', x === t);
});
el.exForm.addEventListener('submit', async e => {
  e.preventDefault();
  const handle = el.exHandle.value.trim();
  const plat = (el.exPlat.querySelector('.tile.on') || {}).dataset;
  const platform = plat ? plat.platform : 'other';
  if (!handle) { toast('اكتب حسابك الأول'); return; }
  if (!matched) { toast('مفيش غريب متصل دلوقتي'); return; }
  const r = await action('offer', { platform, handle }).catch(() => null);
  if (!r || !r.ok) { toast('مش عارف أبعت الطلب دلوقتي'); return; }
  closeSheets();
  const m = addMsg({ id: uid('o'), who: 'offer', dir: 'out', platform, handle, status: 'pending', offerId: r.offer_id, text: 'تبادل حساب', at: Date.now(), rx: [] });
  if (m && current === 'chat') addOffer(m);
});

/* ---------- friend requests ---------- */
let friendReqs = [];
let pendingFriend = null;

async function sendFriendRequest() {
  const c = viewingId ? chatById(viewingId) : null;
  if (!c || !c.peerMe) { toast('مش عارف أبعت طلب للي في المحادثة دي'); return; }
  const r = await api('/api/friend', { me, action: 'request', to: c.peerMe, name: myAlias }).catch(() => null);
  if (!r || !r.ok) { toast('مش عارف أبعت الطلب دلوقتي'); return; }
  c.friendSent = Date.now();
  saveChats(true);
  toast('الطلب اتبعت وبيفضل ٧ أيام. السيرفر المجاني لو اتعمله نشر جديد الطلبات بتضيع.');
}
async function refreshFriends() {
  let r = null;
  try { r = await api('/api/friends', { me }); } catch { return; }
  if (!r || !r.incoming) return;
  friendReqs = r.incoming;
  renderReqs();
}
function renderReqs() {
  el.reqs.innerHTML = '';
  el.reqs.hidden = !friendReqs.length;
  for (const q of friendReqs) {
    const card = document.createElement('div');
    card.className = 'req';
    const t = document.createElement('div');
    t.className = 'req-t';
    t.innerHTML = '<svg class="ic"><use href="#i-users"/></svg>';
    const b = document.createElement('b');
    b.textContent = q.fromName || 'غريب';
    const s = document.createElement('span');
    s.textContent = 'طلب صداقة';
    t.append(b, s);
    const btns = document.createElement('div');
    btns.className = 'req-b';
    const yes = document.createElement('button');
    yes.type = 'button'; yes.className = 'cta sm'; yes.textContent = 'قبول'; yes.dataset.reqAccept = q.id;
    const no = document.createElement('button');
    no.type = 'button'; no.className = 'ghost sm'; no.textContent = 'رفض'; no.dataset.reqDecline = q.id;
    btns.append(yes, no);
    card.append(t, btns);
    el.reqs.append(card);
  }
}
async function acceptFriend(reqId) {
  if (sessionStorage.getItem(ADULT_KEY) !== '1') { pendingFriend = reqId; show('landing'); return; }
  if (!id) {
    const r = await openSession(true);
    if (!r) { toast('مش عارف أفتح جلسة'); return; }
    startPolling();
  }
  const r = await api('/api/friend', { me, action: 'accept', req_id: reqId }).catch(() => null);
  if (!r || !r.ok) { toast('مش عارف أقبل الطلب'); return; }
  if (!r.paired) toast(r.reason === 'busy' ? 'قبلت الطلب، بس هو مشغول في محادثة دلوقتي' : 'قبلت الطلب، بس هو مش متصل دلوقتي');
  refreshFriends();
}
el.reqs.addEventListener('click', async e => {
  const a = e.target.closest('[data-req-accept]');
  const d = e.target.closest('[data-req-decline]');
  if (a) await acceptFriend(a.dataset.reqAccept);
  else if (d) {
    await api('/api/friend', { me, action: 'decline', req_id: d.dataset.reqDecline }).catch(() => {});
    refreshFriends();
  }
});

/* ---------- dialog ---------- */
function ask(title, text, okText, danger) {
  return new Promise(res => {
    el.dlgTitle.textContent = title;
    el.dlgText.textContent = text;
    el.dlgYes.textContent = okText;
    el.dlgYes.classList.toggle('danger', !!danger);
    el.dialog.hidden = false;
    dlgResolve = res;
  });
}
el.dlgYes.addEventListener('click', () => { el.dialog.hidden = true; const r = dlgResolve; dlgResolve = null; if (r) r(true); });
el.dlgNo.addEventListener('click', () => { el.dialog.hidden = true; const r = dlgResolve; dlgResolve = null; if (r) r(false); });

/* ---------- games ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const X_ICON = '<svg class="ic"><use href="#i-close"/></svg>';
const O_MARK = '<span class="omark"></span>';
const SHAPE = {
  rock: '<span class="shape rock"></span>',
  paper: '<span class="shape paper"></span>',
  scissors: '<svg class="ic"><use href="#i-scissors"/></svg>'
};
const RPS = { rock: 'حجر', paper: 'ورقة', scissors: 'مقص' };
const againBtn = k => `<div class="again"><button type="button" class="ghost sm" data-again="${k}"><svg class="ic"><use href="#i-refresh"/></svg><span>العب تاني</span></button></div>`;

function bodyFor(g) {
  const mine = g.myRole || 'x';
  const other = mine === 'x' ? 'o' : 'x';
  const sc = g.scores ? `<div class="score">أنت ${ar(g.scores[mine] || 0)} · الغريب ${ar(g.scores[other] || 0)}</div>` : '';
  if (g.kind === 'ttt') {
    const myTurn = g.turn === mine && !g.winner;
    const cells = (g.board || []).map((c, i) => {
      const mark = c === 'x' ? X_ICON : c === 'o' ? O_MARK : '';
      const off = c || !myTurn ? 'disabled' : '';
      return `<button type="button" class="cell" data-cell="${i}" ${off}>${mark}</button>`;
    }).join('');
    const line = g.winner
      ? (g.winner === 'draw' ? 'تعادل' : g.winner === mine ? 'كسبت الجولة' : 'الغريب كسب الجولة')
      : (myTurn ? 'دورك' : 'دور الغريب…');
    return `<div class="turn">${line}</div>${sc}<div class="board">${cells}</div>${g.winner ? againBtn('ttt') : ''}`;
  }
  if (g.kind === 'rps') {
    if (g.picks) {
      const r = g.result;
      const line = r === 'draw' ? 'تعادل' : r === mine ? 'كسبت الجولة' : 'الغريب كسب الجولة';
      return `<div class="turn">${line}</div>${sc}<div class="picks">
        <div class="pick on">${SHAPE[g.picks[mine]] || ''}<span>${RPS[g.picks[mine]] || ''}</span></div>
        <div class="pick">${SHAPE[g.picks[other]] || ''}<span>${RPS[g.picks[other]] || ''}</span></div>
      </div>${againBtn('rps')}`;
    }
    const btns = Object.keys(RPS).map(k =>
      `<button type="button" class="pick" data-pick="${k}" ${g.myPick ? 'disabled' : ''}>${SHAPE[k]}<span>${RPS[k]}</span></button>`
    ).join('');
    return `<div class="turn">${g.myPick ? 'اخترت، مستني الغريب…' : 'اختار'}</div>${sc}<div class="picks">${btns}</div>`;
  }
  if (g.kind === 'wyr') {
    const q = g.question || ['', ''];
    if (g.picks) {
      return `<div class="turn">${g.result === 'same' ? 'اخترتوا نفس الحاجة' : 'اخترتوا حاجتين مختلفتين'}</div>
        <div class="q">أنت: ${esc(q[g.picks[mine]])} · الغريب: ${esc(q[g.picks[other]])}</div>${againBtn('wyr')}`;
    }
    const picked = g.myPick !== null && g.myPick !== undefined;
    const btns = [0, 1].map(i =>
      `<button type="button" class="pick wide" data-pick="${i}" ${picked ? 'disabled' : ''}>${esc(q[i])}</button>`
    ).join('');
    return `<div class="turn">${picked ? 'اخترت، مستني الغريب…' : 'تختار إيه؟'}</div><div class="picks col">${btns}</div>`;
  }
  return '';
}

function openTray() {
  el.resumeGame.hidden = !game;
  openSheet(el.promptSheet);
}
function renderGame(g) {
  game = g;
  el.resumeGame.hidden = !g;
  if (!g) { el.gameTray.hidden = true; return; }
  el.gameName.textContent = GAMES[g.kind] || '';
  el.gameBody.innerHTML = bodyFor(g);
  if (!trayClosed && current === 'chat') el.gameTray.hidden = false;
}
el.gameBody.addEventListener('click', e => {
  const cell = e.target.closest('[data-cell]');
  const pick = e.target.closest('[data-pick]');
  const again = e.target.closest('[data-again]');
  if (cell && !cell.disabled) { action('ttt_move', { cell: Number(cell.dataset.cell) }).catch(() => {}); return; }
  if (pick && !pick.disabled) {
    const raw = pick.dataset.pick;
    const val = raw === '0' || raw === '1' ? Number(raw) : raw;
    action('pick', { pick: val }).catch(() => {});
    return;
  }
  if (again) action('game_start', { game: again.dataset.again }).catch(() => {});
});

/* ---------- init ---------- */
function fillStarters() {
  const mk = list => list.map(s => `<button type="button" class="chip" data-starter="${esc(s)}">${esc(s)}</button>`).join('');
  el.starterChips.innerHTML = mk(STARTERS);
  el.emptyChips.innerHTML = mk(STARTERS.slice(0, 2));
}
fillStarters();
show('list');
refreshFriends();
setInterval(() => { if (current === 'list' || current === 'landing') refreshFriends(); }, 8000);
window.addEventListener('offline', () => { if (id) setNet('offline'); });
window.addEventListener('online', () => { if (id) { pollFails = 0; schedulePoll(0); } });
fetch('/api/health').then(r => r.json()).then(r => {
  counts = { online: r.online || 0, waiting: r.waiting || 0 };
  if (current === 'list' || current === 'landing') setState(countsText(), 'live');
}).catch(() => {});
