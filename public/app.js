'use strict';
const $ = (s, r = document) => r.querySelector(s);
const AR = '٠١٢٣٤٥٦٧٨٩';
const ar = n => String(n).replace(/[0-9]/g, d => AR[+d]);
const pad2 = n => (n < 10 ? '0' + n : '' + n);
const clock = ms => { const d = new Date(ms || Date.now()); return ar(pad2(d.getHours()) + ':' + pad2(d.getMinutes())); };

const el = {
  state: $('#state'), stateText: $('#stateText'), dot: $('#dot'),
  landing: $('#landing'), waiting: $('#waiting'), chat: $('#chat'),
  adult: $('#adult'), start: $('#start'), waitInfo: $('#waitInfo'), cancelWait: $('#cancelWait'),
  msgs: $('#msgs'), empty: $('#empty'), emptyChips: $('#emptyChips'),
  typing: $('#typing'), text: $('#text'), composer: $('#composer'), promptsBtn: $('#promptsBtn'),
  menuBtn: $('#menuBtn'), menuSheet: $('#menuSheet'), promptSheet: $('#promptSheet'),
  scrim: $('#scrim'), gameTray: $('#gameTray'), gameBody: $('#gameBody'), gameName: $('#gameName'),
  gameClose: $('#gameClose'), resumeGame: $('#resumeGame'), starterChips: $('#starterChips'),
  dialog: $('#dialog'), dlgTitle: $('#dlgTitle'), dlgText: $('#dlgText'), dlgYes: $('#dlgYes'), dlgNo: $('#dlgNo'),
  toast: $('#toast')
};

const GAMES = { ttt: 'إكس أو', rps: 'حجر ورقة مقص', wyr: 'لو خيّروك' };
const STARTERS = [
  'سلام، عامل إيه؟', 'إنت منين؟', 'إيه أحسن حاجة حصلتلك النهاردة؟',
  'لو تسافر بكرة، تروح فين؟', 'إيه آخر حاجة ضحكتك؟', 'بتحب القهوة ولا الشاي؟'
];

let id = null, polling = null, matched = false, counts = { online: 0, waiting: 0 };
let game = null, trayClosed = false, dlgResolve = null, toastTimer = null, typingTimer = null, typingSent = 0;

/* ---------- chrome ---------- */
function setState(text, cls) {
  el.stateText.textContent = text;
  el.state.className = 'state' + (cls ? ' ' + cls : '');
}
function countsText() {
  return 'متصلين ' + ar(counts.online) + ' · منتظرين ' + ar(counts.waiting);
}
function show(name) {
  for (const k of ['landing', 'waiting', 'chat']) el[k].classList.toggle('on', k === name);
  if (name === 'chat') setState('متصل بغريب · ' + ar(counts.online) + ' متصلين', 'on');
  else if (name === 'waiting') setState(countsText(), 'busy');
  else setState(countsText(), 'live');
}
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.toast.hidden = true; }, 2600);
}

/* ---------- messages ---------- */
function nearBottom() {
  return el.msgs.scrollHeight - el.msgs.scrollTop - el.msgs.clientHeight < 90;
}
function scrollIf(go) {
  if (go) el.msgs.scrollTop = el.msgs.scrollHeight;
}
function restyle() {
  const bs = [...el.msgs.querySelectorAll('.bubble')];
  bs.forEach((b, i) => {
    const isIn = b.classList.contains('in');
    const same = x => !!x && x.classList.contains('in') === isIn;
    b.classList.toggle('tail', !same(bs[i + 1]));
    b.classList.toggle('grp', same(bs[i - 1]));
  });
}
function addBubble(text, who, at) {
  const go = nearBottom();
  el.empty.hidden = true;
  const b = document.createElement('div');
  b.className = 'bubble ' + who;
  const p = document.createElement('p');
  p.className = 'txt';
  p.textContent = text;
  const t = document.createElement('span');
  t.className = 'time';
  t.textContent = clock(at);
  b.append(p, t);
  el.msgs.appendChild(b);
  restyle();
  scrollIf(go);
}
function addSys(text) {
  const go = nearBottom();
  el.empty.hidden = true;
  const d = document.createElement('div');
  d.className = 'sys';
  d.textContent = text;
  el.msgs.appendChild(d);
  scrollIf(go);
}
function clearMessages() {
  [...el.msgs.querySelectorAll('.bubble, .sys')].forEach(n => n.remove());
  el.empty.hidden = false;
  el.msgs.scrollTop = 0;
}
function showTyping(on) {
  clearTimeout(typingTimer);
  el.typing.hidden = !on;
  if (on) typingTimer = setTimeout(() => { el.typing.hidden = true; }, 3000);
  if (on && nearBottom()) scrollIf(true);
}

/* ---------- api ---------- */
async function api(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
const action = (type, extra = {}) => api('/api/action', Object.assign({ id, type }, extra));

/* ---------- session ---------- */
el.adult.addEventListener('change', () => {
  el.start.disabled = !el.adult.checked;
});
el.start.addEventListener('click', async () => {
  if (!el.adult.checked) return;
  el.start.disabled = true;
  const r = await api('/api/join', { adult: true });
  el.start.disabled = !el.adult.checked;
  if (!r || r.error) { toast('لازم تأكد إنك فوق ١٨ سنة'); return; }
  id = r.id;
  counts = { online: r.online || 0, waiting: r.waiting || 0 };
  show('waiting');
  startPolling();
});
el.cancelWait.addEventListener('click', async () => {
  await action('end').catch(() => {});
  stopSession();
  show('landing');
});
function stopSession() {
  clearInterval(polling);
  polling = null;
  id = null;
  matched = false;
  game = null;
  trayClosed = false;
  el.gameTray.hidden = true;
  el.typing.hidden = true;
}
function startPolling() {
  clearInterval(polling);
  const tick = async () => {
    if (!id) return;
    let r;
    try { r = await api('/api/poll', { id }); } catch { return; }
    if (!r || r.error) {
      stopSession();
      show('landing');
      toast('الجلسة انتهت، ابدأ من جديد');
      return;
    }
    counts = { online: r.online || 0, waiting: r.waiting || 0 };
    if (el.chat.classList.contains('on')) setState('متصل بغريب · ' + ar(counts.online) + ' متصلين', 'on');
    else if (el.waiting.classList.contains('on')) {
      setState(countsText(), 'busy');
      el.waitInfo.textContent = 'متصلين دلوقتي ' + ar(counts.online) + '، أول ما حد يدخل هتتوصل بيه.';
    } else setState(countsText(), 'live');
    for (const ev of (r.events || [])) handle(ev);
  };
  tick();
  polling = setInterval(tick, 700);
}
function handle(ev) {
  if (ev.type === 'waiting') {
    matched = false;
    show('waiting');
    el.waitInfo.textContent = 'متصلين دلوقتي ' + ar(ev.online || 0) + '، أول ما حد يدخل هتتوصل بيه.';
  } else if (ev.type === 'matched') {
    matched = true;
    game = null;
    trayClosed = false;
    el.gameTray.hidden = true;
    el.typing.hidden = true;
    clearMessages();
    show('chat');
  } else if (ev.type === 'message') {
    showTyping(false);
    addBubble(ev.text, 'in', ev.at);
  } else if (ev.type === 'typing') {
    showTyping(true);
  } else if (ev.type === 'partner_left') {
    matched = false;
    el.gameTray.hidden = true;
    game = null;
    addSys('الغريب مشي، بندور لك على واحد تاني…');
    action('requeue').catch(() => {});
    show('waiting');
  } else if (ev.type === 'game') {
    renderGame(ev.game);
  } else if (ev.type === 'game_waiting_pick') {
    addSys('الغريب اختار، مستني اختيارك في اللعبة');
    openTray();
  }
}

/* ---------- composer ---------- */
el.composer.addEventListener('submit', async e => {
  e.preventDefault();
  const t = el.text.value.trim();
  if (!t || !matched) return;
  el.text.value = '';
  const r = await action('message', { text: t });
  if (r && r.ok) {
    addBubble(r.text, 'out', Date.now());
    if (r.masked) addSys('اتحجب رقم أو رابط من رسالتك');
  } else if (r && r.error === 'rate_limited') {
    addSys('هدّي شوية، بتبعت بسرعة');
  } else if (r && r.error === 'no_partner') {
    matched = false;
    addSys('مفيش حد متصل دلوقتي، بنجيب لك غريب…');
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
}
function openSheet(node) {
  closeSheets();
  el.scrim.hidden = false;
  node.hidden = false;
}
el.menuBtn.addEventListener('click', () => openSheet(el.menuSheet));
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
  if (act === 'skip') {
    if (!(await ask('غريب تاني؟', 'المحادثة دي هتتقفل، وندور لك على غريب جديد.', 'غريب تاني'))) return;
    matched = false; game = null; el.gameTray.hidden = true; show('waiting');
    await action('skip').catch(() => {});
  } else if (act === 'report') {
    if (!(await ask('إبلاغ وحظر؟', 'مش هتتقابلوا تاني، وهندور لك على غريب جديد.', 'إبلاغ', true))) return;
    matched = false; game = null; el.gameTray.hidden = true; show('waiting');
    await action('report').catch(() => {});
  } else if (act === 'end') {
    if (!(await ask('إنهاء المحادثة؟', 'الرسايل هتتمسح وترجع للبداية.', 'إنهاء'))) return;
    await action('end').catch(() => {});
    stopSession();
    show('landing');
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
  if (!chip) return;
  el.text.value = chip.dataset.starter;
  el.text.focus();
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

function renderGame(g) {
  game = g;
  el.resumeGame.hidden = !g;
  if (!g) { el.gameTray.hidden = true; return; }
  el.gameName.textContent = GAMES[g.kind] || '';
  el.gameBody.innerHTML = bodyFor(g);
  if (!trayClosed) el.gameTray.hidden = false;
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
setState(countsText(), 'live');
fetch('/api/health').then(r => r.json()).then(r => {
  counts = { online: r.online || 0, waiting: r.waiting || 0 };
  if (!el.chat.classList.contains('on')) setState(countsText(), 'live');
}).catch(() => {});
