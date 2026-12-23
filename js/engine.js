// Žaidimo taisyklės. Grynos funkcijos be tinklo ir ekrano, kad būtų lengva testuoti.
// Variklį suka lobby kūrėjo telefonas.

import { STORIES } from './stories.js';

// Padidink pakeitęs etapus ar ekranus: telefonas su senesne versija pats persikraus.
export const VERSION = 11;

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 12;

export const ROLES = {
  mafia: { name: 'Mafija', team: 'mafia', help: 'Naktį kartu su bendrininkais renkiesi auką. Dieną neišsiduok.' },
  doctor: { name: 'Daktaras', team: 'town', help: 'Naktį saugai vieną žaidėją. Gali saugoti save, bet ne tą patį žmogų dvi naktis iš eilės.' },
  detective: { name: 'Detektyvas', team: 'town', help: 'Naktį patikrini vieną žaidėją ir sužinai, ar jis mafija. Dieną pats nuspręsi, ar kam nors apie tai sakyti.' },
  town: { name: 'Miestietis', team: 'town', help: 'Ypatingų galių neturi. Dieną diskutuok ir balsuok, kad rastum mafiją.' },
};

// Kiek sekundžių trunka kiekvienas etapas. null: laukiama žaidėjų.
// Trumpi etapai turi būti ilgesni už savo balso įrašą (1,5–4 s), kad frazė nenutrūktų.
export const SECONDS = {
  roles: null, sleep: 6,
  mafia: 75, mafiaClose: 4,
  doctor: 45, doctorClose: 4,
  detective: 45, detectiveResult: 6, detectiveClose: 4,
  dawn: 9, lastWord: 30, day: 180, vote: null, voteResult: 10, defend: 30, over: null,
};
// Tiek ilgiau rodomas rytas ir balsavimo rezultatas, kai yra mirties istorija, kad visi spėtų perskaityti.
export const STORY_SECONDS = { dawn: 7, voteResult: 4 };

// Siūlomas vaidmenų skaičius. Kūrėjas gali nustatyti savo, miestiečiai visada yra likę žaidėjai.
export const suggested = n => ({ mafia: n <= 6 ? 1 : n <= 9 ? 2 : 3, doctor: 1, detective: 1 });
const special = c => c.mafia + c.doctor + c.detective;
export const townCount = (c, n) => Math.max(0, n - special(c));
export const roleSet = (n, c = suggested(n)) =>
  ['mafia', 'doctor', 'detective', 'town'].flatMap(r => Array(r === 'town' ? townCount(c, n) : c[r]).fill(r));

// Kodėl su tokiais vaidmenimis žaisti negalima (null: galima).
export function roleProblem(c, n) {
  if (special(c) > n) return `Vaidmenų per daug: jų ${special(c)}, o žaidėjų ${n}.`;
  if (c.mafia < 1) return 'Reikia bent vieno mafijos nario.';
  if (c.mafia * 2 >= n) return 'Mafijos turi būti mažiau nei kitų žaidėjų, kitaip ji iškart laimi.';
  return null;
}

export function shuffle(list, random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const cryptoRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export function startGame(uids, now, counts = suggested(uids.length), random = cryptoRandom, tales = {}) {
  if (uids.length < MIN_PLAYERS || uids.length > MAX_PLAYERS) throw new Error('Netinkamas žaidėjų skaičius');
  const problem = roleProblem(counts, uids.length);
  if (problem) throw new Error(problem);
  const deck = shuffle(roleSet(uids.length, counts), random);
  const s = {
    id: Math.floor(random() * 1e9).toString(36), seq: 0, round: 0,
    order: uids, counts: { ...counts, town: townCount(counts, uids.length) }, roles: Object.fromEntries(uids.map((u, i) => [u, deck[i]])),
    alive: [...uids], dead: [], lastSaved: {},
    night: {}, checks: {}, vote: null, news: null, winner: null,
    tales, // dar nerodytų istorijų eilė: iš partijos į partiją nesikartoja, kol neparodytos visos
  };
  return enter(s, 'roles', now, 'roles');
}

export const aliveWith = (s, role) => s.alive.filter(u => s.roles[u] === role);
export const stageKey = s => `${s.id}-${s.seq}`;

function enter(s, stage, now, voice = null, extra = {}) {
  const sec = SECONDS[stage] && SECONDS[stage] + (extra.news?.uid ? STORY_SECONDS[stage] : 0);
  return { ...s, skipAt: null, speaker: null, ...extra, stage, voice, seq: s.seq + 1, endsAt: sec ? now + sec * 1000 : null };
}

// Ką detektyvas jau patikrino. Kiekvienas detektyvas tikrina atskirai.
const checksOf = (s, uid) => s.checks[uid] || [];

// Kas šiame etape turi veikti ir ką gali pasirinkti.
export function actors(s) {
  switch (s.stage) {
    case 'roles': case 'vote': return s.stage === 'vote' ? s.alive : s.order;
    case 'mafia': return aliveWith(s, 'mafia');
    case 'doctor': return aliveWith(s, 'doctor');
    case 'detective': return aliveWith(s, 'detective');
    case 'lastWord': case 'defend': return [s.speaker];
    default: return [];
  }
}

export function targets(s, uid) {
  switch (s.stage) {
    case 'mafia': return s.alive.filter(u => s.roles[u] !== 'mafia');
    case 'doctor': return s.alive.filter(u => u !== s.lastSaved[uid]); // kiekvienas daktaras saugo atskirai
    case 'detective': {
      const others = s.alive.filter(u => u !== uid), fresh = others.filter(u => !checksOf(s, uid).some(c => c.uid === u));
      return fresh.length ? fresh : others; // jau patikrintų nesiūlom
    }
    case 'vote': return [...(s.vote?.candidates || s.alive).filter(u => u !== uid), 'none'];
    default: return [];
  }
}

// Vedėjo frazė: „Daktaras…“ arba „Daktarai…“. Kviečiama taip, lyg niekas nebūtų iškritęs.
const call = (s, role, end = '') => role + (s.counts[role] > 1 ? 's' : '') + end;
// Po kiek sekundžių baigti netikrą kvietimą. Kaskart vis kitaip, kad neatpažintų pagal laiką.
const pretend = () => 8 + cryptoRandom() * 12;

const nightOrder = ['mafia', 'doctor', 'detective'];

function nextNight(s, after, now) {
  const from = nightOrder.indexOf(after) + 1;
  for (const role of nightOrder.slice(from)) {
    if (!s.counts[role]) continue; // šioje partijoje tokio vaidmens nėra
    const nobody = !aliveWith(s, role).length; // iškritusį vis tiek kviečia, kad niekas nesuprastų
    return enter(s, role, now, role === 'mafia' ? role : call(s, role), nobody ? { skipAt: now + pretend() * 1000 } : {});
  }
  return dawn(s, now);
}

function kill(s, uid, how) {
  const all = STORIES[how], left = (s.tales?.[how] || []).filter(i => i < all.length);
  const [story, ...rest] = left.length ? left : shuffle([...all.keys()], cryptoRandom);
  return {
    ...s, alive: s.alive.filter(u => u !== uid), tales: { ...s.tales, [how]: rest },
    dead: [...s.dead, { uid, role: s.roles[uid], how, round: s.round, story }],
  };
}

function dawn(s, now) {
  const { kill: victim, saves = {} } = s.night;
  const died = victim && !Object.values(saves).includes(victim) ? victim : null;
  const next = died ? kill(s, died, 'night') : s;
  return enter(next, 'dawn', now, died ? 'dawnDeath' : 'dawnPeace',
    { news: { type: 'dawn', uid: died }, lastSaved: saves });
}

export function winnerOf(s) {
  const m = aliveWith(s, 'mafia').length;
  return m === 0 ? 'town' : m >= s.alive.length - m ? 'mafia' : null;
}

const orOver = (s, now, otherwise) => {
  const winner = winnerOf(s);
  return winner ? enter(s, 'over', now, winner === 'town' ? 'winTown' : 'winMafia', { winner }) : otherwise();
};

const startNight = (s, now) => enter(s, 'sleep', now, 'sleep', { round: s.round + 1, night: {}, vote: null });
const startDay = (s, now) => enter(s, 'day', now, 'day');

const startVote = (s, now, candidates = null) =>
  enter(s, 'vote', now, candidates ? 'revote' : 'vote', { vote: { candidates } });

// Iškritęs žaidėjas (jei toks yra) dar taria paskutinį žodį, tada einama toliau.
const lastWord = (s, now, otherwise) => (s.news.uid ? enter(s, 'lastWord', now, 'lastWord', { speaker: s.news.uid }) : otherwise());

// Per lygiąsias kandidatai paeiliui teisinasi, tada balsuojama dar kartą.
const defend = (s, now, i = 0) => (i < s.news.tie.length
  ? enter(s, 'defend', now, i ? 'defendNext' : 'defend', { speaker: s.news.tie[i] }) : startVote(s, now, s.news.tie));

function countVotes(s, ballots, now) {
  const tally = {};
  for (const t of Object.values(ballots)) tally[t] = (tally[t] || 0) + 1;
  const { none = 0, ...votes } = tally, top = Math.max(0, ...Object.values(votes));
  const skip = none > 0 && none >= top; // „už nieką“ surinko bent tiek pat, kiek pirmaujantis
  const leaders = s.order.filter(u => top && !skip && votes[u] === top);
  const tie = leaders.length > 1 && !s.vote.candidates;
  const out = leaders.length === 1 ? leaders[0] : null;
  // Skelbiamas tik balsų skaičius, o ne kas už ką balsavo.
  const news = { type: 'vote', uid: out, tally, tie: tie ? leaders : null, skip };
  return enter(out ? kill(s, out, 'vote') : s, 'voteResult', now, out ? 'voteOut' : tie ? 'tie' : 'voteNone', { news });
}

// Etapas baigėsi (laikas arba visi atliko veiksmą): kas toliau?
function advance(s, acts, now) {
  switch (s.stage) {
    case 'roles': return startNight(s, now);
    case 'sleep': return nextNight(s, null, now);
    case 'mafiaClose': return nextNight(s, 'mafia', now);
    case 'mafia': return enter(s, 'mafiaClose', now, 'mafiaClose', { night: { ...s.night, kill: agreed(s, acts, 'mafia') } });
    case 'doctor': return enter(s, 'doctorClose', now, call(s, 'doctor', 'Close'), { night: { ...s.night, saves: valid(s, acts, true) } });
    case 'doctorClose': return nextNight(s, 'doctor', now);
    case 'detective': {
      const checked = valid(s, acts, true), checks = { ...s.checks };
      for (const [u, t] of Object.entries(checked)) checks[u] = [...checksOf(s, u).filter(c => c.uid !== t), { uid: t, mafia: s.roles[t] === 'mafia' }];
      // Rezultatą mato tik detektyvas. Etapas būna visada, kad iš trukmės nieko nesuprastų kiti.
      return enter(s, 'detectiveResult', now, null, { night: { ...s.night, checked }, checks });
    }
    case 'detectiveResult': return enter(s, 'detectiveClose', now, call(s, 'detective', 'Close'));
    case 'detectiveClose': return nextNight(s, 'detective', now);
    case 'dawn': return orOver(s, now, () => lastWord(s, now, () => startDay(s, now)));
    case 'lastWord': return s.news.type === 'dawn' ? startDay(s, now) : startNight(s, now);
    case 'day': return startVote(s, now);
    case 'vote': return countVotes(s, valid(s, acts, true), now);
    case 'voteResult': return s.news.tie ? defend(s, now) : orOver(s, now, () => lastWord(s, now, () => startNight(s, now)));
    case 'defend': return defend(s, now, s.news.tie.indexOf(s.speaker) + 1);
    default: return s;
  }
}

// Leistini pasirinkimai {uid: taikinys}. Klaidingi ar svetimi veiksmai ignoruojami.
export function valid(s, acts, confirmedOnly = false) {
  const out = {};
  for (const u of actors(s)) {
    const a = acts?.[u];
    if (a && (a.c || !confirmedOnly) && targets(s, u).includes(a.t)) out[u] = a.t;
  }
  return out;
}

function agreed(s, acts, role) {
  const picks = valid(s, acts, true), team = aliveWith(s, role);
  const first = picks[team[0]];
  return first && team.every(u => picks[u] === first) ? first : null;
}

function ready(s, acts) {
  const who = actors(s);
  if (!who.length) return false;
  if (['roles', 'lastWord', 'defend'].includes(s.stage)) return who.every(u => acts?.[u]?.c);
  if (s.stage === 'mafia') return !!agreed(s, acts, 'mafia');
  return Object.keys(valid(s, acts, true)).length === who.length;
}

export function step(s, acts, now) {
  if (s.stage === 'over') return s;
  return ready(s, acts) || (s.endsAt && now >= s.endsAt) || (s.skipAt && now >= s.skipAt) ? advance(s, acts, now) : s;
}

// Lobby kūrėjo mygtukai.
export function command(s, cmd, acts, now) {
  if (cmd === 'next' && ['roles', 'lastWord', 'day', 'vote', 'defend'].includes(s.stage)) return advance(s, acts, now);
  if (cmd === 'minute' && s.stage === 'day') return { ...s, endsAt: Math.max(s.endsAt, now) + 60000 };
  return s;
}

// Ką mato visi.
export function publicView(s, acts) {
  const who = actors(s), open = ['roles', 'vote'].includes(s.stage);
  return {
    v: VERSION, key: stageKey(s), stage: s.stage, round: s.round, endsAt: s.endsAt, order: s.order,
    alive: s.alive, dead: s.dead.map(({ role, ...d }) => d), news: s.news, winner: s.winner, counts: s.counts,
    speaker: s.speaker, candidates: s.stage === 'vote' ? s.vote.candidates : null,
    // Naktį skaičiaus nerodom: jis išduotų, kad kažkas dar renkasi.
    done: open ? who.filter(u => acts?.[u]?.c).length : null, need: open ? who.length : null,
    roles: s.stage === 'over' ? s.roles : null,
  };
}

// Ką mato tik konkretus žaidėjas.
export function secretView(s, uid, acts) {
  const role = s.roles[uid], team = role === 'mafia' ? s.order.filter(u => s.roles[u] === role) : []; // bendrininkus mato tik mafija
  const act = actors(s).includes(uid), sleuth = role === 'detective' && s.alive.includes(uid);
  return {
    role, mates: team.filter(u => u !== uid),
    targets: act && s.stage !== 'vote' ? targets(s, uid) : [],
    checks: sleuth ? checksOf(s, uid) : [], result: sleuth && s.stage === 'detectiveResult' ? s.night.checked[uid] || 'none' : null,
    picks: s.stage === 'mafia' && act
      ? Object.fromEntries(aliveWith(s, s.stage).filter(u => acts?.[u]).map(u => [u, { t: acts[u].t, c: !!acts[u].c }])) : {},
  };
}
