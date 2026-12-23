// Ekranai ir mygtukai.
import * as N from './net.js';
import { ROLES, suggested, townCount, roleProblem, MIN_PLAYERS, MAX_PLAYERS, VERSION } from './engine.js';
import { runHost } from './host.js';
import * as V from './voice.js';
import { qrcode } from '../vendor/lib.js';

const $app = document.getElementById('app'), $banner = document.getElementById('banner');
const store = {
  get: k => { try { return localStorage.getItem('mafija.' + k) || ''; } catch { return ''; } },
  set: (k, v) => { try { v ? localStorage.setItem('mafija.' + k, v) : localStorage.removeItem('mafija.' + k); } catch { /* privatus langas */ } },
};
const linkCode = (new URLSearchParams(location.search).get('k') || '').toUpperCase().slice(0, 4);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

let room = null, unwatch = null, host = null, hostStarting = false;
let busy = false, error = '', pick = null, sentKey = null, shownKey = null, note = '';

// ——— Pagalbiniai ———
const isHost = () => room?.host === N.uid;
const name = u => esc(room.players?.[u]?.name || 'Žaidėjas');
const list = x => (Array.isArray(x) ? x : Object.values(x || {})); // Firebase tuščių sąrašų nesaugo
const alive = () => list(room.pub.alive).includes(N.uid);
const roleName = r => `<span class="${r === 'mafia' ? 'evil' : ''}">${ROLES[r].name}</span>`;
const plural = role => (room.pub.counts?.[role] || 0) > 1;
// Kūrėjo nustatytas vaidmenų skaičius. Kol nekeista, siūlomas pagal žaidėjų skaičių.
const customCounts = () => { try { return JSON.parse(store.get('roles') || 'null'); } catch { return null; } };
const roleCounts = () => customCounts() || suggested(Math.max(MIN_PLAYERS, lobbyOrder().length));
const lobbyOrder = () => Object.entries(room.players || {}).sort((a, b) => a[1].joinedAt - b[1].joinedAt).map(e => e[0]);
const timer = (small = '') => (room.pub.endsAt ? `<div class="timer ${small}" data-timer role="timer"></div>` : '');
const btn = (act, text, cls = '', attr = '') => `<button type="button" class="${cls}" data-act="${act}" ${attr}>${text}</button>`;

function roleCard() {
  const s = room.secret;
  if (!s) return '';
  const mates = list(s.mates);
  const open = holding ? 'open' : ''; // kortelė visiems vienodos spalvos, kad iš tolo nieko neišduotų
  const inside = holding ? `<h2>${ROLES[s.role].name}</h2>
      <span>${ROLES[s.role].help}</span>
      ${mates.length ? `<span>Kartu su tavimi: <b>${mates.map(name).join(', ')}</b></span>` : ''}`
    : '<span><h2>Tavo vaidmuo</h2>Palaikyk pirštą, kad pamatytum. Pasisaugok, kad nematytų kiti.</span>';
  return `<button type="button" class="hold ${open}" data-hold>${inside}</button>`;
}

function picker(targets, confirm, marks = {}) {
  return `<div class="picks">${targets.map(u => `<button type="button" data-act="pick" data-uid="${esc(u)}" aria-pressed="${pick === u}">
      ${name(u)}${u === N.uid ? ' (tu)' : ''}${marks[u] ? `<small>${marks[u]}</small>` : ''}</button>`).join('')}</div>
    ${btn('confirm', confirm, 'push', pick ? '' : 'disabled')}`;
}

const aliveList = () => `<ul class="people">${list(room.pub.order).map(u => {
  const d = list(room.pub.dead).find(x => x.uid === u);
  return `<li class="${d ? 'gone' : ''}"><span>${name(u)}${u === N.uid ? ' (tu)' : ''}</span>${d ? roleName(d.role) : ''}</li>`;
}).join('')}</ul>`;

// ——— Ekranai: grąžina [nuotaika, html] ———
function home() {
  const err = error ? `<p class="error" role="alert">${esc(error)}</p>` : '';
  const nameField = `<label>Tavo vardas<input name="name" maxlength="16" autocomplete="given-name" value="${esc(store.get('name'))}" required></label>`;
  const dis = busy ? 'disabled' : '';
  if (linkCode) return ['poster', `<h1 class="logo">Mafija</h1><form class="stack push" data-form="join">${err}
      ${nameField}<input type="hidden" name="code" value="${esc(linkCode)}">
      <button ${dis}>Prisijungti prie ${esc(linkCode)}</button></form><a class="soft" href="./">Kurti savo žaidimą</a>`];
  return ['poster', `<h1 class="logo">Mafija</h1><p>Telefonas atstoja vedėją. Reikia ${MIN_PLAYERS}–${MAX_PLAYERS} žaidėjų ir interneto.</p>
    <form class="stack push" data-form="any">${err}${nameField}
      <button name="go" value="create" ${dis}>Kurti žaidimą</button><hr>
      <label>Žaidimo kodas<input class="codein" name="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
      <button name="go" value="join" class="ghost" ${dis}>Prisijungti</button></form>`];
}

const joinUrl = () => {
  const u = new URL(location.href), emu = u.searchParams.has('emu');
  u.search = '?k=' + room.code + (emu ? '&emu' : ''); u.hash = '';
  return u.href;
};

function lobby() {
  const order = lobbyOrder(), n = order.length, ok = n >= MIN_PLAYERS && n <= MAX_PLAYERS;
  const qr = qrcode(0, 'M'); qr.addData(joinUrl()); qr.make();
  const counts = roleCounts(), problem = ok ? roleProblem(counts, n) : null;
  const sum = counts.mafia + counts.doctor + counts.detective;
  const step = (r, d, off) => `<button type="button" class="step" data-act="role" data-role="${r}" data-d="${d}" ${off ? 'disabled' : ''} aria-label="${ROLES[r].name}: ${d > 0 ? 'daugiau' : 'mažiau'}">${d > 0 ? '+' : '−'}</button>`;
  const setup = !isHost() ? '' : `<div><h2>Vaidmenys</h2><ul class="roles">${['mafia', 'doctor', 'detective'].map(r => `<li><span>${ROLES[r].name}</span>
      ${step(r, -1, counts[r] <= (r === 'mafia' ? 1 : 0))}<b data-count="${r}">${counts[r]}</b>${step(r, 1, sum >= MAX_PLAYERS)}</li>`).join('')}
      <li><span>${ROLES.town.name}<small>Visi likę žaidėjai</small></span><b data-count="town">${townCount(counts, n)}</b></li></ul>
      ${customCounts() ? btn('rolesReset', 'Grąžinti siūlomus', 'link') : ''}</div>`;
  return ['poster', `<div><h2>Žaidimo kodas</h2><div class="code">${esc(room.code)}</div></div>
    <div class="qr" role="img" aria-label="QR kodas prisijungti">${qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div>
    ${btn('share', note || 'Siųsti nuorodą', 'ghost')}
    <div><h2>Žaidėjai: ${n}</h2><ul class="people">${order.map(u => `<li class="${room.players[u].on ? '' : 'off'}">
      <span>${name(u)}${u === N.uid ? ' (tu)' : ''}</span>${u === room.host ? '<span class="soft">Kūrėjas</span>'
    : isHost() ? btn('kick', 'Pašalinti', 'link', `data-uid="${esc(u)}" aria-label="Pašalinti: ${name(u)}"`) : ''}</li>`).join('')}</ul></div>
    <p class="soft">${n < MIN_PLAYERS ? `Dar reikia bent ${MIN_PLAYERS - n}.` : n > MAX_PLAYERS ? `Daugiausia gali žaisti ${MAX_PLAYERS}.`
    : isHost() ? 'Žaidėjų užtenka.' : ''}</p>
    ${setup}${problem && isHost() ? `<p class="error" role="alert">${problem}</p>` : ''}
    <div class="stack push">${isHost() ? `<p>Pagarsink šį telefoną: vedėjo balsas skambės tik iš jo.</p>
      ${btn('start', 'Pradėti žaidimą', '', ok && host && !problem ? '' : 'disabled')}` : '<p>Laukiam, kol kūrėjas pradės žaidimą.</p>'}
      ${btn('leave', isHost() ? 'Uždaryti žaidimą' : 'Išeiti', 'link')}</div>`];
}

function game() {
  const p = room.pub, s = room.secret, sent = sentKey === p.key;
  const targets = list(s?.targets), role = s?.role;
  const control = (cmd, text, cls = 'ghost') => (isHost() ? btn('cmd', text, cls, `data-cmd="${cmd}"`) : '');
  const shut = () => (alive()
    ? ['shut', `<div class="shut"><h1>Užsimerk</h1><p>Klausyk vedėjo balso.</p></div>`]
    : ['shut', `<div class="shut"><h1>Tu iškritai</h1><p>Gali stebėti, bet nieko neišduok.</p></div>`]);

  const team = list(s?.mates).some(u => list(p.alive).includes(u)); // ar yra gyvų bendrininkų
  const marks = {}, picks = s?.picks || {};
  for (const m of list(s?.mates)) if (picks[m]) marks[picks[m].t] = [marks[picks[m].t], `${name(m)}${picks[m].c ? ' patvirtino' : ' siūlo'}`].filter(Boolean).join(', ');
  const agreedMine = t => sent && picks[N.uid]?.c && (!t || picks[N.uid].t === t);

  switch (p.stage) {
    case 'roles': return ['night', `<h1>Pasižiūrėk vaidmenį</h1>${roleCard()}
      <p class="soft">Šioje partijoje: ${Object.keys(ROLES).filter(r => p.counts?.[r]).map(r => `${ROLES[r].name.toLowerCase()} ${p.counts[r]}`).join(', ')}.</p>
      ${sent ? `<p class="soft push">Laukiam kitų: ${p.done || 0} iš ${p.need}.</p>` : btn('ok', 'Įsiminiau', 'push')}
      ${sent ? control('next', 'Pradėti nelaukiant kitų', 'link') : ''}`];
    case 'mafiaMeet':
      if (role !== 'mafia') return shut();
      return ['night', `<h1>Susipažinkite</h1><p>Mafija šioje partijoje:</p><ul class="people">${[N.uid, ...list(s.mates)].map(u => `<li><span>${name(u)}${u === N.uid ? ' (tu)' : ''}</span></li>`).join('')}</ul>${timer('small')}`];
    case 'mafia': {
      if (!targets.length) return shut();
      return ['night', `<h1>Rinkitės auką</h1><p>${team ? 'Susitarkite ženklais. Visi turite patvirtinti tą patį žaidėją.' : 'Pasirink ir patvirtink.'}</p>
        ${timer('small')}${picker(targets, agreedMine() ? 'Patvirtinta' : 'Patvirtinti', marks)}`];
    }
    case 'doctor': case 'detective':
      if (!targets.length) return shut();
      if (sent && (p.stage === 'doctor' || !team)) return ['night', '<div class="shut"><h1>Pasirinkta</h1></div>'];
      if (p.stage === 'doctor') return ['night', `<h1>Ką saugosi?</h1>${team ? '<p>Kiekvienas daktaras saugo atskirai.</p>' : ''}${timer('small')}${picker(targets, 'Patvirtinti')}`];
      return ['night', `<h1>Ką įtari?</h1><p>${team ? 'Susitarkite ženklais. Visi turite patvirtinti tą patį pasirinkimą.' : 'Ryte šis žaidėjas turės pasiteisinti, o visi balsuos, ar jis įtikino.'}</p>
        ${timer('small')}${picker(targets.filter(u => u !== 'none'), agreedMine() && !agreedMine('none') ? 'Patvirtinta' : 'Įtarti', marks)}
        ${btn('choose', `Nieko neįtarti${agreedMine('none') ? ': patvirtinta' : ''}${marks.none ? `<small>${marks.none}</small>` : ''}`, 'ghost', 'data-t="none"')}`];
    case 'hearing': return ['day', `${p.suspect === N.uid
      ? '<p>Tave įtaria</p><h1>Pasiteisink</h1><p>Pasakyk, kas esi, ir įtikink, kad nesi mafija.</p>'
      : `<p>Įtariamas žaidėjas</p><h1>${name(p.suspect)}</h1><p>Išklausykite, kaip šis žaidėjas teisinasi. Galite klausinėti.</p>`}${timer()}
      ${isHost() ? `<div class="row push">${control('minute', 'Dar 1 minutė')}${control('next', 'Spręsti', '')}</div>` : ''}`];
    case 'verdict': {
      const wait = `<p class="soft push">Balsavo ${p.done || 0} iš ${p.need}.</p>${isHost() && (sent || !alive() || p.suspect === N.uid) ? control('next', 'Baigti nelaukiant kitų') : ''}`;
      if (p.suspect === N.uid) return ['day', `<h1>Sprendžiama</h1><p>Visi balsuoja, ar tave paleisti.</p>${wait}`];
      if (!alive()) return ['day', `<h1>Sprendžiama</h1><p>Tu iškritai, todėl nebalsuoji.</p>${wait}`];
      if (sent) return ['day', `<h1>Balsas priimtas</h1>${wait}`];
      return ['day', `<h1>Ar ${name(p.suspect)} įtikino?</h1><p>Balsuoja visi ir lemia dauguma. Jei balsų bus po lygiai, lems ${plural('detective') ? 'detektyvų balsai' : 'detektyvo balsas'}.</p>
        <div class="stack push">${btn('choose', 'Įtikino: paleisti', 'ghost', 'data-t="free"')}${btn('choose', 'Įtartinas: uždaryti', 'ghost', 'data-t="jail"')}</div>`];
    }
    case 'verdictResult': {
      const n = p.news || {}, out = list(p.dead).find(d => d.uid === n.uid), tie = n.jail > 0 && n.jail === n.free;
      const score = `<p>Įtikino: <b>${n.free || 0}</b>, neįtikino: <b>${n.jail || 0}</b>.${tie ? ` Balsai pasidalijo po lygiai, todėl lėmė ${plural('detective') ? 'detektyvų balsai' : 'detektyvo balsas'}.` : ''}</p>`;
      return ['day', `${out ? `<p>Neįtikino ir uždaromas</p><h1>${name(out.uid)}</h1><h2>Vaidmuo: ${roleName(out.role)}</h2>`
        : `<p>Įtikino ir paleidžiamas</p><h1>${name(p.suspect)}</h1>`}${score}`];
    }
    case 'dawn': {
      const out = list(p.dead).find(d => d.uid === p.news?.uid);
      return ['day', out ? `<p>Šiąnakt žuvo</p><h1>${name(out.uid)}</h1><h2>Vaidmuo: ${roleName(out.role)}</h2>` : '<h1>Šiąnakt niekas nežuvo</h1>'];
    }
    case 'voteResult': {
      const n = p.news || {}, out = list(p.dead).find(d => d.uid === n.uid);
      const title = out ? `<div class="out"><p>Išbalsuotas žaidėjas</p><h1>${name(out.uid)}</h1><h2>Vaidmuo: ${ROLES[out.role].name}</h2></div>`
        : n.tie ? `<h1>Lygiosios</h1><p>Balsuosite dar kartą: ${list(n.tie).map(name).join(', ')}.</p>` : `<h1>Niekas neiškrito</h1><p>${n.skip ? 'Miestas nusprendė nieko neišvaryti.' : 'Miestas nesutarė.'}</p>`;
      const by = {};
      for (const [who, whom] of Object.entries(n.ballots || {})) (by[whom] ??= []).push(who);
      const rows = Object.entries(by).sort((a, b) => b[1].length - a[1].length);
      return ['day', `${title}${rows.length ? `<div><h2>Kas už ką balsavo</h2><ul class="tally">${rows.map(([u, who]) => `<li class="${u === n.uid ? 'top' : ''}">
        <span class="count" aria-label="Balsų: ${who.length}">${who.length}</span><div><p><b>${u === 'none' ? 'Už nieką' : name(u)}</b></p><p>${u === 'none' ? 'Taip balsavo' : 'Šį žaidėją rinko'}: ${who.map(w => name(w) + (w === N.uid ? ' (tu)' : '')).join(', ')}</p></div></li>`).join('')}</ul></div>` : ''}`];
    }
    case 'day': return ['day', `<h1>Diskusija</h1>${timer()}${aliveList()}
      <div class="stack push">${alive() ? '' : '<p>Tu iškritai. Klausykis, bet nieko neišduok.</p>'}
      ${isHost() ? `<div class="row">${control('minute', 'Dar 1 minutė')}${control('next', 'Balsuoti', '')}</div>${btn('abort', 'Nutraukti partiją', 'link')}` : ''}</div>`];
    case 'vote': {
      const wait = `<p class="soft push">Balsavo ${p.done || 0} iš ${p.need}.</p>${isHost() && (sent || !alive()) ? control('next', 'Baigti nelaukiant kitų') : ''}`;
      if (!alive()) return ['day', `<h1>Balsuojama</h1><p>Tu iškritai, todėl nebalsuoji.</p>${wait}`];
      if (sent) return ['day', `<h1>Balsas priimtas</h1>${wait}`];
      const can = list(p.candidates || p.alive).filter(u => u !== N.uid);
      return ['day', `<h1>${p.candidates ? 'Balsuok dar kartą' : 'Kas mafija?'}</h1><p>Išrink, ką išvaryti. Kas už ką balsavo, visi pamatys po balsavimo.</p>${picker(can, 'Balsuoti')}
        ${btn('choose', 'Už nieką nebalsuoti', 'ghost', 'data-t="none"')}`];
    }
    case 'over': return [p.winner === 'mafia' ? 'poster' : 'day', `<p>Žaidimas baigtas</p><h1>Laimėjo ${p.winner === 'mafia' ? 'mafija' : 'miestas'}</h1>
      <ul class="people">${list(p.order).map(u => `<li class="${list(p.alive).includes(u) ? '' : 'gone'}"><span>${name(u)}</span><span>${ROLES[p.roles[u]].name}</span></li>`).join('')}</ul>
      <div class="stack push">${isHost() ? btn('again', 'Žaisti dar kartą') : '<p>Kūrėjas gali pradėti naują partiją.</p>'}${btn('leave', isHost() ? 'Uždaryti žaidimą' : 'Išeiti', 'link')}</div>`];
    default: return shut(); // sleep ir visi „užsimerkia“ etapai
  }
}

// ——— Piešimas ———
let last = '', holding = false;
function render() {
  if (room?.pub && room.pub.key !== shownKey) { shownKey = room.pub.key; pick = null; holding = false; scrollTo(0, 0); }
  const [mood, html] = !N.configured
    ? ['poster', '<h1 class="logo">Mafija</h1><p>Programėlė dar neprijungta prie Firebase. Įrašyk projekto duomenis faile js/config.js. Žingsniai yra README.md.</p>']
    : !N.uid && !error ? ['poster', '<h1 class="logo">Mafija</h1><p class="push">Jungiamasi…</p>']
      : !room?.players ? home() : room.pub ? game() : lobby();
  document.body.dataset.mood = mood;
  if (html !== last) { last = html; $app.innerHTML = html; }
  const b = !room ? '' : !room.online ? 'Nėra ryšio. Jungiamasi…'
    : V.blocked ? 'Bakstelėk ekraną, kad įjungtum vedėjo balsą'
      : room.pub && !isHost() && room.players?.[room.host] && !room.players[room.host].on ? 'Kūrėjo telefonas atsijungė. Žaidimas laukia.' : '';
  $banner.hidden = !b; $banner.textContent = b;
  drawTimer();
}
function drawTimer() {
  const el = $app.querySelector('[data-timer]');
  if (!el || !room?.pub?.endsAt) return;
  const t = Math.max(0, Math.ceil((room.pub.endsAt - N.serverNow()) / 1000));
  el.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
setInterval(drawTimer, 250);
V.onBlocked(render);

// ——— Lobby gyvavimas ———
// Kūrėjo telefone naujesnė žaidimo versija: vieną kartą persikraunam, vieta žaidime išlieka.
function newer(v) {
  try {
    if (sessionStorage.getItem('mafija.v') === String(v)) return false;
    sessionStorage.setItem('mafija.v', v);
  } catch { return false; }
  location.reload(); return true;
}
function enter(code) {
  store.set('room', code); error = ''; let seen = false;
  unwatch = N.watchRoom(code, r => {
    room = r;
    if (r.pub?.v > VERSION && newer(r.pub.v)) return;
    if (r.players?.[N.uid]) seen = true;
    if (seen && r.online && !r.players?.[N.uid]) return exit(r.players ? 'Kūrėjas tave pašalino iš žaidimo.' : 'Kūrėjas uždarė žaidimą.');
    if (isHost() && !host && !hostStarting) {
      hostStarting = true; V.preload();
      runHost(code).then(h => { if (room) { host = h; render(); } else h.stop(); }).finally(() => { hostStarting = false; });
    }
    render();
  });
}
function exit(message = '') {
  const w = unwatch, h = host; unwatch = host = room = null; pick = sentKey = shownKey = null;
  h?.stop(); w?.(); store.set('room', ''); error = message; render();
}

const explain = e => (e instanceof N.UserError ? e.message : (console.error(e), 'Nepavyko prisijungti. Patikrink internetą ir bandyk dar kartą.'));
async function guarded(f) {
  if (busy) return;
  busy = true; error = ''; render();
  try { await f(); } catch (e) { error = explain(e); } finally { busy = false; render(); }
}

let lock = null;
async function keepAwake() {
  if (!room || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* nepalaikoma */ }
}
document.addEventListener('visibilitychange', keepAwake);
document.addEventListener('click', () => { keepAwake(); if (isHost()) V.unlock(); }, true);

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target), who = f.get('name').trim().replace(/\s+/g, ' ');
  const go = e.submitter?.value === 'create' ? 'create' : 'join', code = (f.get('code') || '').trim().toUpperCase();
  if (!who) return;
  store.set('name', who);
  guarded(async () => {
    if (go === 'join' && !/^[A-Z0-9]{4}$/.test(code)) throw new N.UserError('Įrašyk 4 ženklų žaidimo kodą.');
    if (go === 'join') await N.joinRoom(code, who);
    enter(go === 'join' ? code : await N.createRoom(who)); keepAwake();
  });
});

const send = (t, c) => N.act(room.code, room.pub.key, t, c).catch(() => { sentKey = null; render(); });
const actions = {
  pick(el) { pick = el.dataset.uid; if (['mafia', 'detective'].includes(room.pub.stage)) { sentKey = null; send(pick, false); } render(); },
  confirm() { sentKey = room.pub.key; send(pick, true); render(); },
  ok() { sentKey = room.pub.key; send('ok', true); render(); },
  choose(el) { sentKey = room.pub.key; send(el.dataset.t, true); render(); },
  start() { host?.start(lobbyOrder(), roleCounts()); },
  role(el) {
    const c = roleCounts(), r = el.dataset.role;
    store.set('roles', JSON.stringify({ ...c, [r]: Math.max(0, c[r] + Number(el.dataset.d)) })); render();
  },
  rolesReset() { store.set('roles', ''); render(); },
  cmd(el) { host?.command(el.dataset.cmd); },
  again() { host?.reset(); },
  abort() { if (confirm('Nutraukti partiją ir grįžti į laukiamąjį?')) host?.reset(); },
  kick(el) { if (confirm('Pašalinti šį žaidėją?')) N.kick(room.code, el.dataset.uid); },
  async leave() {
    const { code } = room, owner = isHost();
    if (owner && !confirm('Uždaryti žaidimą visiems?')) return;
    const inGame = room.pub; exit();
    if (owner) await N.closeRoom(code); else if (!inGame) await N.kick(code, N.uid);
  },
  async share() {
    const url = joinUrl();
    try {
      if (navigator.share) await navigator.share({ title: 'Mafija', url });
      else { await navigator.clipboard.writeText(url); note = 'Nuoroda nukopijuota'; render(); setTimeout(() => { note = ''; render(); }, 2000); }
    } catch { /* atšaukta */ }
  },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && !el.disabled) actions[el.dataset.act]?.(el); });

// Vaidmuo matomas tik laikant pirštą (arba tarpą klaviatūroje).
const hold = v => { if (holding !== v) { holding = v; render(); } };
document.addEventListener('pointerdown', e => { if (e.target.closest('[data-hold]')) hold(true); });
for (const t of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(t, () => hold(false));
document.addEventListener('keydown', e => { if (e.key === ' ' && e.target.closest?.('[data-hold]')) { e.preventDefault(); hold(true); $app.querySelector('[data-hold]')?.focus(); } });
document.addEventListener('keyup', e => { if (e.key === ' ') hold(false); });
document.addEventListener('contextmenu', e => { if (e.target.closest('[data-hold]')) e.preventDefault(); });

render();
if (N.configured) (async () => {
  try {
    await N.connect();
    const old = store.get('room');
    if (old && (!linkCode || linkCode === old) && await N.stillIn(old)) enter(old);
    else if (linkCode && await N.stillIn(linkCode)) enter(linkCode);
  } catch (e) { error = 'Nepavyko prisijungti prie serverio. Perkrauk puslapį.'; console.error(e); }
  render();
})();
