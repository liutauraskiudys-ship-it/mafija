// Žaidimo taisyklės. Grynos funkcijos be tinklo ir ekrano, kad būtų lengva testuoti.
// Variklį suka lobby kūrėjo telefonas.

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 12;

export const ROLES = {
  mafia: { name: 'Mafija', team: 'mafia', help: 'Naktį kartu su bendrininkais renkiesi auką. Dieną neišsiduok.' },
  doctor: { name: 'Daktaras', team: 'town', help: 'Naktį saugai vieną žaidėją. Gali saugoti save, bet ne tą patį žmogų dvi naktis iš eilės.' },
  detective: { name: 'Detektyvas', team: 'town', help: 'Naktį gali įtarti vieną žaidėją. Ryte jis turės pasiteisinti, o tu nuspręsi: paleisti jį ar uždaryti.' },
  town: { name: 'Miestietis', team: 'town', help: 'Ypatingų galių neturi. Dieną diskutuok ir balsuok, kad rastum mafiją.' },
};

// Kiek sekundžių trunka kiekvienas etapas. null: laukiama žaidėjų.
export const SECONDS = {
  roles: null, sleep: 7,
  mafiaMeet: 12, mafiaMeetClose: 5,
  mafia: 75, mafiaClose: 5,
  doctor: 45, doctorClose: 5,
  detective: 45, detectiveClose: 5,
  dawn: 11, hearing: 60, verdict: null, verdictResult: 12, day: 180, vote: null, voteResult: 20, over: null,
};

export const roleSet = n => {
  const mafia = n <= 6 ? 1 : n <= 9 ? 2 : 3;
  return [...Array(mafia).fill('mafia'), 'doctor', 'detective', ...Array(n - mafia - 2).fill('town')];
};

export function shuffle(list, random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const cryptoRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export function startGame(uids, now, random = cryptoRandom) {
  if (uids.length < MIN_PLAYERS || uids.length > MAX_PLAYERS) throw new Error('Netinkamas žaidėjų skaičius');
  const deck = shuffle(roleSet(uids.length), random);
  const s = {
    id: Math.floor(random() * 1e9).toString(36), seq: 0, round: 0,
    order: uids, roles: Object.fromEntries(uids.map((u, i) => [u, deck[i]])),
    alive: [...uids], dead: [], lastSaved: null,
    night: {}, suspect: null, vote: null, news: null, winner: null,
  };
  return enter(s, 'roles', now, 'roles');
}

export const aliveWith = (s, role) => s.alive.filter(u => s.roles[u] === role);
export const stageKey = s => `${s.id}-${s.seq}`;

function enter(s, stage, now, voice = null, extra = {}) {
  const sec = SECONDS[stage];
  return { ...s, ...extra, stage, voice, seq: s.seq + 1, endsAt: sec ? now + sec * 1000 : null };
}

// Kas šiame etape turi veikti ir ką gali pasirinkti.
export function actors(s) {
  switch (s.stage) {
    case 'roles': case 'vote': return s.stage === 'vote' ? s.alive : s.order;
    case 'mafia': return aliveWith(s, 'mafia');
    case 'doctor': return aliveWith(s, 'doctor');
    case 'detective': return aliveWith(s, 'detective');
    // Spaudžia visi, kad niekas nesuprastų, kas detektyvas. Lemia tik jo pasirinkimas.
    case 'verdict': return s.alive.filter(u => u !== s.suspect);
    default: return [];
  }
}

export function targets(s, uid) {
  switch (s.stage) {
    case 'mafia': return s.alive.filter(u => s.roles[u] !== 'mafia');
    case 'doctor': return s.alive.filter(u => u !== s.lastSaved);
    case 'detective': return [...s.alive.filter(u => u !== uid), 'none'];
    case 'verdict': return ['free', 'jail'];
    case 'vote': return (s.vote?.candidates || s.alive).filter(u => u !== uid);
    default: return [];
  }
}

const nightOrder = ['mafia', 'doctor', 'detective'];

function nextNight(s, after, now) {
  const from = nightOrder.indexOf(after) + 1;
  for (const role of nightOrder.slice(from)) {
    if (!aliveWith(s, role).length) continue;        // iškritusio vaidmens vedėjas nebekviečia
    if (s.round === 1 && role === 'doctor') continue; // pirmą naktį niekas nežūsta
    if (s.round === 1 && role === 'mafia') {
      if (aliveWith(s, 'mafia').length < 2) continue;
      return enter(s, 'mafiaMeet', now, 'mafiaMeet');
    }
    return enter(s, role, now, role);
  }
  return dawn(s, now);
}

const kill = (s, uid, how) => ({
  ...s, alive: s.alive.filter(u => u !== uid),
  dead: [...s.dead, { uid, role: s.roles[uid], how, round: s.round }],
});

function dawn(s, now) {
  const { kill: victim, save } = s.night;
  const died = victim && victim !== save ? victim : null;
  const next = died ? kill(s, died, 'night') : s;
  return enter(next, 'dawn', now, died ? 'dawnDeath' : 'dawnPeace',
    { news: { type: 'dawn', uid: died }, lastSaved: save || null });
}

export function winnerOf(s) {
  const m = aliveWith(s, 'mafia').length;
  return m === 0 ? 'town' : m >= s.alive.length - m ? 'mafia' : null;
}

const orOver = (s, now, otherwise) => {
  const winner = winnerOf(s);
  return winner ? enter(s, 'over', now, winner === 'town' ? 'winTown' : 'winMafia', { winner }) : otherwise();
};

const startNight = (s, now) => enter(s, 'sleep', now, 'sleep', { round: s.round + 1, night: {}, suspect: null, vote: null });
const startDay = (s, now) => enter(s, 'day', now, 'day', { suspect: null });

// Įtariamasis teisinasi, jei po nakties gyvas ir jis, ir detektyvas.
function afterDawn(s, now) {
  const suspect = s.night.suspect;
  if (!suspect || !s.alive.includes(suspect) || !aliveWith(s, 'detective').length) return startDay(s, now);
  return enter(s, 'hearing', now, 'hearing', { suspect });
}

function judge(s, verdict, now) {
  const out = verdict === 'jail' ? s.suspect : null; // nenusprendė – paleidžiamas
  return enter(out ? kill(s, out, 'jail') : s, 'verdictResult', now, out ? 'jailed' : 'freed', { news: { type: 'verdict', uid: out } });
}

const startVote = (s, now, candidates = null) =>
  enter(s, 'vote', now, candidates ? 'tie' : 'vote', { vote: { candidates } });

function countVotes(s, ballots, now) {
  const tally = {};
  for (const t of Object.values(ballots)) tally[t] = (tally[t] || 0) + 1;
  const top = Math.max(0, ...Object.values(tally));
  const leaders = s.order.filter(u => top && tally[u] === top);
  const tie = leaders.length > 1 && !s.vote.candidates;
  const out = leaders.length === 1 ? leaders[0] : null;
  const news = { type: 'vote', uid: out, ballots, tie: tie ? leaders : null };
  return enter(out ? kill(s, out, 'vote') : s, 'voteResult', now, out ? 'voteOut' : tie ? null : 'voteNone', { news });
}

// Etapas baigėsi (laikas arba visi atliko veiksmą): kas toliau?
function advance(s, acts, now) {
  const single = role => valid(s, acts, true)[aliveWith(s, role)[0]] || null;
  switch (s.stage) {
    case 'roles': return startNight(s, now);
    case 'sleep': return nextNight(s, null, now);
    case 'mafiaMeet': return enter(s, 'mafiaMeetClose', now, 'mafiaClose');
    case 'mafiaMeetClose': case 'mafiaClose': return nextNight(s, 'mafia', now);
    case 'mafia': return enter(s, 'mafiaClose', now, 'mafiaClose', { night: { ...s.night, kill: agreed(s, acts) } });
    case 'doctor': return enter(s, 'doctorClose', now, 'doctorClose', { night: { ...s.night, save: single('doctor') } });
    case 'doctorClose': return nextNight(s, 'doctor', now);
    case 'detective': {
      const t = single('detective');
      return enter(s, 'detectiveClose', now, 'detectiveClose', { night: { ...s.night, suspect: t === 'none' ? null : t } });
    }
    case 'detectiveClose': return nextNight(s, 'detective', now);
    case 'dawn': return orOver(s, now, () => afterDawn(s, now));
    case 'hearing': return enter(s, 'verdict', now, 'verdict');
    case 'verdict': return judge(s, single('detective'), now);
    case 'verdictResult': return orOver(s, now, () => startDay(s, now));
    case 'day': return startVote(s, now);
    case 'vote': return countVotes(s, valid(s, acts, true), now);
    case 'voteResult': return s.news.tie ? startVote(s, now, s.news.tie) : orOver(s, now, () => startNight(s, now));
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

function agreed(s, acts) {
  const picks = valid(s, acts, true), team = aliveWith(s, 'mafia');
  const first = picks[team[0]];
  return first && team.every(u => picks[u] === first) ? first : null;
}

function ready(s, acts) {
  const who = actors(s);
  if (!who.length) return false;
  if (s.stage === 'roles') return who.every(u => acts?.[u]?.c);
  if (s.stage === 'mafia') return !!agreed(s, acts);
  return Object.keys(valid(s, acts, true)).length === who.length;
}

export function step(s, acts, now) {
  if (s.stage === 'over') return s;
  return ready(s, acts) || (s.endsAt && now >= s.endsAt) ? advance(s, acts, now) : s;
}

// Lobby kūrėjo mygtukai.
export function command(s, cmd, acts, now) {
  if (cmd === 'next' && ['roles', 'hearing', 'verdict', 'day', 'vote'].includes(s.stage)) return advance(s, acts, now);
  if (cmd === 'minute' && ['hearing', 'day'].includes(s.stage)) return { ...s, endsAt: Math.max(s.endsAt, now) + 60000 };
  return s;
}

// Ką mato visi.
export function publicView(s, acts) {
  const who = actors(s), open = ['roles', 'verdict', 'vote'].includes(s.stage);
  return {
    key: stageKey(s), stage: s.stage, round: s.round, endsAt: s.endsAt, order: s.order,
    alive: s.alive, dead: s.dead, news: s.news, winner: s.winner, suspect: s.suspect,
    candidates: s.stage === 'vote' ? s.vote.candidates : null,
    // Naktį skaičiaus nerodom: jis išduotų, kad kažkas dar renkasi.
    done: open ? who.filter(u => acts?.[u]?.c).length : null, need: open ? who.length : null,
    roles: s.stage === 'over' ? s.roles : null,
  };
}

// Ką mato tik konkretus žaidėjas.
export function secretView(s, uid, acts) {
  const role = s.roles[uid], team = role === 'mafia' ? s.order.filter(u => s.roles[u] === 'mafia') : [];
  const act = actors(s).includes(uid);
  return {
    role, mates: team.filter(u => u !== uid),
    targets: act && !['verdict', 'vote'].includes(s.stage) ? targets(s, uid) : [],
    picks: s.stage === 'mafia' && act
      ? Object.fromEntries(aliveWith(s, 'mafia').filter(u => acts?.[u]).map(u => [u, { t: acts[u].t, c: !!acts[u].c }])) : {},
  };
}
