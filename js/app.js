// Ekranai ir mygtukai.
import * as N from './net.js';
import { ROLES, suggested, townCount, roleProblem, MIN_PLAYERS, MAX_PLAYERS, VERSION } from './engine.js';
import { STORIES } from './stories.js';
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
// Kūrėjo nustatytas vaidmenų skaičius. Kol nekeista, siūlomas pagal žaidėjų skaičių.
const customCounts = () => { try { return JSON.parse(store.get('roles') || 'null'); } catch { return null; } };
const roleCounts = () => customCounts() || suggested(Math.max(MIN_PLAYERS, lobbyOrder().length));
const lobbyOrder = () => Object.entries(room.players || {}).sort((a, b) => a[1].joinedAt - b[1].joinedAt).map(e => e[0]);
// Žaidėjo ženkliukas: spalva pagal eilę, su vaidmeniu nesusijusi.
const COLORS = ['#2f6fb0', '#a8700c', '#3c8a5a', '#8b4fa3', '#c2541f', '#23807f', '#b0447a', '#5f7030', '#6a5acd', '#97502b', '#46748f', '#857219'];
const av = u => (u === 'none' ? '<i class="av none" aria-hidden="true">–</i>'
  : `<i class="av" aria-hidden="true" style="--c:${COLORS[Math.max(0, list(room.pub?.order || lobbyOrder()).indexOf(u)) % 12]}">${esc([...(room.players?.[u]?.name || '?')][0].toUpperCase())}</i>`);
const story = d => `<p class="story">${(STORIES[d.how]?.[d.story] || '').replaceAll(' –', '\u00a0–')}</p>`;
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
      ${av(u)}<span>${u === 'none' ? 'Už nieką' : name(u)}${u === N.uid ? ' (tu)' : ''}${marks[u] ? `<small>${marks[u]}</small>` : ''}</span></button>`).join('')}</div>
    ${btn('confirm', confirm, 'push', pick ? '' : 'disabled')}`;
}

const skull = ' <span role="img" aria-label="Iškrito">💀</span>';
const aliveList = () => `<ul class="people">${list(room.pub.order).map(u => {
  const d = list(room.pub.dead).find(x => x.uid === u);
  return `<li class="${d ? 'gone' : ''}"><span class="who">${av(u)}<span><span>${name(u)}</span>${u === N.uid ? ' (tu)' : ''}${d ? skull : ''}</span></span></li>`;
}).join('')}</ul>`;

// ——— Ekranai: grąžina [nuotaika, html] ———
function home() {
  const err = error ? `<p class="error" role="alert">${esc(error)}</p>` : '';
  const nameField = `<label>Tavo vardas<input name="name" maxlength="16" autocomplete="given-name" value="${esc(store.get('name'))}" required></label>`;
  const dis = busy ? 'disabled' : '';
  if (linkCode) return ['home', `<h1 class="logo">Mafija</h1><div class="scene"></div><form class="stack ground" data-form="join">${err}
      ${nameField}<input type="hidden" name="code" value="${esc(linkCode)}">
      <button ${dis}>Prisijungti prie ${esc(linkCode)}</button><a href="./">Kurti savo žaidimą</a></form>`];
  return ['home', `<h1 class="logo">Mafija</h1><div class="scene"></div>
    <form class="stack ground" data-form="any">${err}${nameField}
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
  const setup = !isHost() ? '' : `<div class="panel"><h2>Vaidmenys</h2><ul class="roles">${['mafia', 'doctor', 'detective'].map(r => `<li><span>${ROLES[r].name}</span>
      ${step(r, -1, counts[r] <= (r === 'mafia' ? 1 : 0))}<b data-count="${r}">${counts[r]}</b>${step(r, 1, sum >= MAX_PLAYERS)}</li>`).join('')}
      <li><span>${ROLES.town.name}<small>Visi likę žaidėjai</small></span><b data-count="town">${townCount(counts, n)}</b></li></ul>
      ${customCounts() ? btn('rolesReset', 'Grąžinti siūlomus', 'link') : ''}</div>`;
  return ['poster', `<div class="ticket"><div><h2>Žaidimo kodas</h2><div class="code">${esc(room.code)}</div></div>
    <div class="qr" role="img" aria-label="QR kodas prisijungti">${qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</div></div>
    ${btn('share', note || 'Siųsti nuorodą', 'ghost')}
    <div class="panel"><h2>Žaidėjai: ${n}</h2><ul class="people">${order.map(u => `<li class="${room.players[u].on ? '' : 'off'}">
      <span class="who">${av(u)}<span>${name(u)}${u === N.uid ? ' (tu)' : ''}</span></span>${u === room.host ? '<span class="soft">Kūrėjas</span>'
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
  const agreedMine = () => sent && picks[N.uid]?.c;

  switch (p.stage) {
    case 'roles': return ['night', `<h1>Pasižiūrėk vaidmenį</h1>${roleCard()}
      <p class="soft">Šioje partijoje: ${Object.keys(ROLES).filter(r => p.counts?.[r]).map(r => `${ROLES[r].name.toLowerCase()} ${p.counts[r]}`).join(', ')}. Iškritusiųjų vaidmenys paaiškės tik pabaigoje.</p>
      ${sent ? `<p class="soft push">Laukiam kitų: ${p.done || 0} iš ${p.need}.</p>` : btn('ok', 'Įsiminiau', 'push')}
      ${sent ? control('next', 'Pradėti nelaukiant kitų', 'link') : ''}`];
    case 'mafia': {
      if (!targets.length) return shut();
      return ['night', `<h1>Rinkitės auką</h1><p>${team ? 'Susitarkite ženklais. Visi turite patvirtinti tą patį žaidėją.' : 'Pasirink ir patvirtink.'}</p>
        ${timer('small')}${picker(targets, agreedMine() ? 'Patvirtinta' : 'Patvirtinti', marks)}`];
    }
    case 'doctor': case 'detective':
      if (!targets.length) return shut();
      if (sent) return ['night', '<div class="shut"><h1>Pasirinkta</h1></div>'];
      if (p.stage === 'doctor') return ['night', `<h1>Ką saugosi?</h1>${timer('small')}${picker(targets, 'Patvirtinti')}`];
      return ['night', `<h1>Ką patikrinsi?</h1>${timer('small')}${picker(targets, 'Patikrinti')}
        ${list(s.checks).length ? `<p class="soft">Jau patikrinti: ${list(s.checks).map(c => `${name(c.uid)} – ${c.mafia ? 'mafija' : 'ne mafija'}`).join(', ')}.</p>` : ''}`];
    case 'detectiveResult': {
      if (!s?.result) return shut();
      const c = list(s.checks).find(x => x.uid === s.result); // spalva visada ta pati, kad iš tolo nieko neišduotų
      return ['night', c ? `<div class="shut"><p>${name(c.uid)}</p><h1>${c.mafia ? 'Mafija' : 'Ne mafija'}</h1></div>` : '<div class="shut"><h1>Nieko nepatikrinta</h1></div>'];
    }
    case 'dawn': {
      const out = list(p.dead).find(d => d.uid === p.news?.uid);
      return ['day', `<div class="paper ${out ? 'death' : ''}"><p class="mast">Miesto rytas</p>${out ? `<p>Šiąnakt žuvo</p><h1>${name(out.uid)}</h1>${story(out)}` : '<h1>Šiąnakt niekas nežuvo</h1>'}<div class="pic"></div>${out ? '' : '<div class="lines"></div>'}</div>`];
    }
    case 'lastWord': case 'defend': {
      const last = p.stage === 'lastWord';
      if (p.speaker === N.uid) return ['day', `<p>${last ? 'Tu iškritai' : 'Balsai pasidalijo po lygiai'}</p><h1>${last ? 'Tavo paskutinis žodis' : 'Pasiteisink'}</h1>${timer()}
        <p>${last ? 'Pasakyk, ką įtari. Vėliau nieko nebeišduok.' : 'Įtikink kitus, kad nesi mafija. Tada visi balsuos dar kartą.'}</p>${btn('ok', 'Baigiau', 'push', sent ? 'disabled' : '')}`];
      return ['day', `<p>${last ? 'Paskutinis žodis' : 'Teisinasi'}</p><h1>${name(p.speaker)}</h1>${timer()}<p>Išklausykite nepertraukdami.</p>
        <div class="push">${control('next', 'Tęsti nelaukiant', 'link')}</div>`];
    }
    case 'voteResult': {
      const n = p.news || {}, out = list(p.dead).find(d => d.uid === n.uid);
      const title = out ? `<div class="out"><p>Išbalsuotas žaidėjas</p><h1>${name(out.uid)}</h1>${story(out)}</div>`
        : n.tie ? `<h1>Lygiosios</h1><p>Prieš antrą balsavimą teisinsis: ${list(n.tie).map(name).join(', ')}.</p>` : `<h1>Niekas neiškrito</h1><p>${n.skip ? 'Miestas nusprendė nieko neišvaryti.' : 'Miestas nesutarė.'}</p>`;
      const rows = Object.entries(n.tally || {}).sort((a, b) => b[1] - a[1]);
      return ['day', `${title}${rows.length ? `<div><h2>Balsai</h2><ul class="tally">${rows.map(([u, k]) => `<li class="${u === n.uid ? 'top' : ''}">
        ${av(u)}<b>${u === 'none' ? 'Už nieką' : name(u)}${u === N.uid ? ' (tu)' : ''}</b><span class="count" aria-label="Balsų: ${k}">${k}</span><div class="bar" style="width:${k / rows[0][1] * 100}%"></div></li>`).join('')}</ul></div>` : ''}`];
    }
    case 'day': return ['day', `<h1>Diskusija</h1>${timer()}${aliveList()}
      <div class="stack push">${alive() ? '' : '<p>Tu iškritai. Klausykis, bet nieko neišduok.</p>'}
      ${isHost() ? `<div class="row">${control('minute', 'Dar 1 minutė')}${control('next', 'Balsuoti', '')}</div>${btn('abort', 'Nutraukti partiją', 'link')}` : ''}</div>`];
    case 'vote': {
      const wait = `<p class="soft push">Balsavo ${p.done || 0} iš ${p.need}.</p>${isHost() && (sent || !alive()) ? control('next', 'Baigti nelaukiant kitų') : ''}`;
      if (!alive()) return ['day', `<h1>Balsuojama</h1><p>Tu iškritai, todėl nebalsuoji.</p>${wait}`];
      if (sent) return ['day', `<h1>Balsas priimtas</h1>${wait}`];
      const can = list(p.candidates || p.alive).filter(u => u !== N.uid).concat('none');
      return ['day', `<h1>${p.candidates ? 'Balsuok dar kartą' : 'Kas mafija?'}</h1><p>Išrink, ką išvaryti.</p>${picker(can, 'Balsuoti')}`];
    }
    case 'over': return [p.winner === 'mafia' ? 'poster' : 'day', `${p.winner === 'mafia' ? '<div class="boss"></div>' : ''}<p>Žaidimas baigtas</p><h1>Laimėjo ${p.winner === 'mafia' ? 'mafija' : 'miestas'}</h1>
      <ul class="people">${list(p.order).map(u => `<li><span class="who">${av(u)}<span>${name(u)}${list(p.alive).includes(u) ? '' : skull}</span></span><span>${ROLES[p.roles[u]].name}</span></li>`).join('')}</ul>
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
  pick(el) { pick = el.dataset.uid; if (room.pub.stage === 'mafia') { sentKey = null; send(pick, false); } render(); },
  confirm() { sentKey = room.pub.key; send(pick, true); render(); },
  ok() { sentKey = room.pub.key; send('ok', true); render(); },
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
