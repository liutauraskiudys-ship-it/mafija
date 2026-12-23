import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import { STORIES } from '../js/stories.js';

const ids = n => Array.from({ length: n }, (_, i) => 'p' + i);
const C = t => ({ t, c: true });
function game(roles) {
  const count = r => roles.filter(x => x === r).length;
  const s = E.startGame(ids(roles.length), 0, { mafia: count('mafia'), doctor: count('doctor'), detective: count('detective') });
  return { ...s, roles: Object.fromEntries(roles.map((r, i) => ['p' + i, r])) };
}
const seven = ['mafia', 'mafia', 'doctor', 'detective', 'town', 'town', 'town'];
const late = s => E.step(s, {}, s.endsAt);
const until = (s, stage) => { for (let i = 0; i < 30 && s.stage !== stage; i++) s = s.endsAt ? late(s) : E.command(s, 'next', {}, 0); assert.equal(s.stage, stage); return s; };
const all = (s, t) => Object.fromEntries(E.actors(s).map(u => [u, C(typeof t === 'function' ? t(u) : t)]));

test('vaidmenų skaičius 4–12 žaidėjų', () => {
  for (let n = 4; n <= 12; n++) {
    const r = Object.values(E.startGame(ids(n), 0).roles);
    assert.equal(r.length, n);
    assert.equal(r.filter(x => x === 'mafia').length, n <= 6 ? 1 : n <= 9 ? 2 : 3);
    assert.equal(r.filter(x => x === 'doctor').length, 1);
    assert.equal(r.filter(x => x === 'detective').length, 1);
  }
  assert.throws(() => E.startGame(ids(3), 0));
});

test('pirma naktis: mafija jau gali žudyti, o daktaras saugoti', () => {
  let s = game(seven); const seen = [];
  while (s.stage !== 'day') { seen.push(s.stage); s = s.endsAt ? late(s) : E.command(s, 'next', {}, 0); }
  assert.deepEqual(seen, ['roles', 'sleep', 'mafia', 'mafiaClose', 'doctor', 'doctorClose', 'detective', 'detectiveResult', 'detectiveClose', 'dawn']);
  s = until(game(seven), 'mafia');
  assert.equal(s.round, 1);
  assert.equal(until(E.step(s, all(s, 'p4'), 0), 'dawn').news.uid, 'p4');
  assert.deepEqual(E.secretView(s, 'p0').mates, ['p1'], 'bendrininkus mafija mato be susipažinimo');
});

test('mafija turi sutarti ir patvirtinti', () => {
  let s = until(game(seven), 'day'); s = until(s, 'mafia');
  assert.equal(E.step(s, { p0: C('p4'), p1: C('p5') }, 0).stage, 'mafia');
  assert.equal(E.step(s, { p0: C('p4'), p1: { t: 'p4', c: false } }, 0).stage, 'mafia');
  assert.equal(E.step(s, { p0: C('p1'), p1: C('p1') }, 0).stage, 'mafia', 'savų rinktis negalima');
  const d = E.step(s, { p0: C('p4'), p1: C('p4') }, 0);
  assert.equal(d.night.kill, 'p4');
  const dawn = until(d, 'dawn');
  assert.deepEqual(dawn.dead.map(x => [x.uid, x.role]), [['p4', 'town']]);
  assert.equal(until(E.step(s, { p0: C("p4"), p1: C("p5") }, s.endsAt), 'dawn').alive.length, 7, 'nesutarė – niekas nežūsta');
});

test('daktaras išgelbsti, bet ne tą patį dukart iš eilės', () => {
  let s = until(until(game(seven), 'day'), 'mafia');
  s = E.step(s, all(s, 'p4'), 0); s = until(s, 'doctor');
  s = E.step(s, { p2: C('p4') }, 0);
  s = until(s, 'dawn');
  assert.equal(s.news.uid, null); assert.deepEqual(s.lastSaved, { p2: 'p4' });
  s = until(until(s, 'day'), 'doctor');
  assert.ok(!E.targets(s, 'p2').includes('p4'));
  assert.ok(E.targets(s, 'p2').includes('p2'));
  s = E.step(s, { p2: C('p2') }, 0); s = until(until(s, 'day'), 'doctor');
  assert.ok(E.targets(s, 'p2').includes('p4'));
});

test('vedėjas kviečia ir iškritusius, o jų vaidmuo neišduodamas', () => {
  let s = { ...until(game(seven), 'day'), alive: ['p0', 'p1', 'p4', 'p5', 'p6'], dead: [{ uid: 'p2', role: 'doctor', how: 'vote', round: 1 }] };
  const waits = [], seen = []; s = E.command(s, 'next', {}, 0);
  do {
    s = s.endsAt ? late(s) : E.command(s, 'next', {}, 0); seen.push(s.stage);
    assert.ok(!/"role"/.test(JSON.stringify(E.publicView(s, {}))), 'vaidmuo neišduodamas');
    if (['doctor', 'detective'].includes(s.stage)) {
      const from = s.endsAt - E.SECONDS[s.stage] * 1000; waits.push(s.skipAt - from);
      assert.equal(E.publicView(s, {}).skipAt, undefined, 'niekas nemato, kad kvietimas netikras');
      assert.deepEqual(E.secretView(s, 'p2').targets, [], 'iškritęs nesirenka');
      assert.equal(E.step(s, { p2: C('p4'), p3: C('p4') }, from + 7000), s, 'laukiama');
      assert.equal(E.step(s, {}, from + 20001).stage, s.stage === 'doctor' ? 'doctorClose' : 'detectiveResult');
    }
  } while (s.stage !== 'day');
  assert.deepEqual(seen, ['voteResult', 'sleep', 'mafia', 'mafiaClose', 'doctor', 'doctorClose', 'detective', 'detectiveResult', 'detectiveClose', 'dawn', 'day']);
  assert.ok(waits.every(w => w >= 8000 && w <= 20000) && waits[0] !== waits[1]);
});

test('likęs gyvas daktaras renkasi įprastai, o daugiskaita nesikeičia', () => {
  let s = until(game(['mafia', 'doctor', 'doctor', 'town', 'town', 'town']), 'day');
  s = until({ ...s, alive: s.alive.filter(u => u !== 'p2') }, 'doctor');
  assert.equal(s.skipAt, null); assert.equal(s.voice, 'doctors');
  s = E.step(s, { p1: C('p3') }, 0); assert.equal(s.stage, 'doctorClose'); assert.equal(s.voice, 'doctorsClose');
  assert.equal(late(s).stage, 'dawn', 'nesančio vaidmens nekviečia');
});

test('balsavimas: dauguma, lygiosios, pakartotinės lygiosios', () => {
  let s = until(game(seven), 'vote');
  let r = E.step(s, all(s, u => (u === 'p0' ? 'p1' : 'p0')), 0);
  assert.equal(r.news.uid, 'p0'); assert.equal(r.dead[0].role, 'mafia');
  assert.deepEqual(r.news.tally, { p0: 6, p1: 1 }); assert.ok(!('ballots' in E.publicView(r, {}).news), 'kas už ką balsavo, neskelbiama');
  const tie = { p0: C('p4'), p1: C('p4'), p2: C('p4'), p3: C('p0'), p4: C('p0'), p5: C('p0'), p6: C('p5') };
  r = E.step(s, tie, 0);
  assert.deepEqual(r.news.tie, ['p0', 'p4']); assert.equal(r.alive.length, 7);
  for (const [u, voice] of [['p0', 'defend'], ['p4', 'defendNext']]) {
    r = late(r); assert.deepEqual([r.stage, r.speaker, r.voice], ['defend', u, voice]);
    assert.equal(E.publicView(r, {}).speaker, u);
  }
  assert.equal(E.step(r, { p0: C('ok') }, 0), r, 'baigti gali tik kalbantysis');
  r = E.step(r, { p4: C('ok') }, 0); assert.deepEqual([r.stage, r.voice, r.speaker], ['vote', 'revote', null]);
  assert.deepEqual(E.targets(r, 'p0'), ['p4', 'none']);
  assert.equal(E.step(r, { ...tie, p6: C('p5') }, 0).stage, 'vote', 'už ne kandidatą balsuoti negalima');
  r = E.command(r, 'next', { p0: C('p4'), p4: C('p0') }, 0);
  assert.equal(r.news.uid, null); assert.equal(r.news.tie, null);
  assert.equal(late(r).stage, 'sleep');
});

test('iškritęs žaidėjas taria paskutinį žodį', () => {
  let s = until(E.step(until(game(seven), 'mafia'), { p0: C('p4'), p1: C('p4') }, 0), 'dawn');
  s = late(s); assert.deepEqual([s.stage, s.speaker, s.voice], ['lastWord', 'p4', 'lastWord']);
  assert.ok(!/"role"/.test(JSON.stringify(E.publicView(s, {}))));
  assert.equal(E.step(s, { p0: C('ok') }, 0), s, 'kitas už jį baigti negali');
  assert.equal(late(s).stage, 'day'); assert.equal(E.command(s, 'next', {}, 0).stage, 'day');
  s = E.step(s, { p4: C('ok') }, 0); assert.equal(s.stage, 'day'); assert.equal(s.speaker, null);
  s = late(E.step(until(s, 'vote'), { p0: C('p5'), p1: C('p5'), p2: C('p5'), p3: C('p5'), p5: C('p0'), p6: C('p5') }, 0));
  assert.deepEqual([s.stage, s.speaker], ['lastWord', 'p5']); assert.equal(late(s).stage, 'sleep');
  s = until({ ...game(seven), alive: ['p0', 'p2', 'p3', 'p4'] }, 'vote');
  s = late(E.step(s, all(s, u => (u === 'p0' ? 'p2' : 'p0')), 0)); assert.equal(s.stage, 'over', 'pasibaigus partijai žodžio nebereikia');
});

test('detektyvas sužino, ar žaidėjas mafija, o kiti to nemato', () => {
  let s = until(game(seven), 'detective');
  assert.deepEqual(E.targets(s, 'p3'), ['p0', 'p1', 'p2', 'p4', 'p5', 'p6']);
  s = E.step(s, { p3: C('p0') }, 0);
  assert.equal(s.stage, 'detectiveResult'); assert.equal(s.voice, null);
  assert.equal(E.secretView(s, 'p3').result, 'p0');
  assert.deepEqual(E.secretView(s, 'p3').checks, [{ uid: 'p0', mafia: true }]);
  for (const u of ['p0', 'p2', 'p4']) { const v = E.secretView(s, u); assert.equal(v.result, null); assert.deepEqual(v.checks, []); }
  const pub = E.publicView(s, {}); assert.equal(pub.checks, undefined); assert.equal(pub.night, undefined);
  s = late(s); assert.equal(s.stage, 'detectiveClose'); assert.equal(E.secretView(s, 'p3').result, null);
  s = until(s, 'dawn'); assert.equal(late(s).stage, 'day', 'ryte apie patikrinimą nieko nesakoma');
  s = until(until(s, 'day'), 'detective');
  assert.ok(!E.targets(s, 'p3').includes('p0'), 'to paties antrąkart tikrinti nesiūloma');
  s = E.step(s, { p3: C('p4') }, 0);
  assert.deepEqual(s.checks, { p3: [{ uid: 'p0', mafia: true }, { uid: 'p4', mafia: false }] });
});

test('nespėjęs detektyvas nieko nesužino, o viską patikrinęs gali tikrinti iš naujo', () => {
  let s = late(until(game(seven), 'detective'));
  assert.equal(s.stage, 'detectiveResult'); assert.equal(E.secretView(s, 'p3').result, 'none'); assert.deepEqual(s.checks, {});
  s = until(game(seven), 'detective');
  s = { ...s, checks: { p3: s.alive.filter(u => u !== 'p3').map(uid => ({ uid, mafia: false })) } };
  assert.equal(E.targets(s, 'p3').length, 6);
  assert.equal(E.step(s, { p3: C('p4') }, 0).checks.p3.length, 6);
});

test('galima nebalsuoti už nieką', () => {
  const s = until(game(seven), 'vote'), votes = l => Object.fromEntries(l.map((t, i) => ['p' + i, C(t)]));
  let r = E.step(s, votes(['none', 'none', 'none', 'none', 'p0', 'p0', 'p0']), 0);
  assert.equal(r.news.uid, null); assert.equal(r.news.skip, true); assert.equal(late(r).stage, 'sleep');
  r = E.step(s, votes(['p4', 'p4', 'p4', 'none', 'none', 'none', 'p5']), 0);
  assert.equal(r.news.uid, null, 'po lygiai su „už nieką“ – niekas neiškrenta'); assert.equal(r.news.tie, null);
  r = E.step(s, votes(['p4', 'p4', 'p4', 'p4', 'none', 'none', 'none']), 0);
  assert.equal(r.news.uid, 'p4');
  r = E.step(s, votes(['p4', 'p4', 'p4', 'p0', 'p0', 'p0', 'none']), 0);
  assert.deepEqual(r.news.tie, ['p0', 'p4']);
});

test('keturių žaidėjų partija', () => {
  let s = until(game(['mafia', 'doctor', 'detective', 'town']), 'vote');
  s = until(E.step(s, all(s, u => (u === 'p3' ? 'p0' : 'p3')), 0), 'mafia');
  assert.equal(s.alive.length, 3);
  s = until(E.step(s, { p0: C('p2') }, 0), 'dawn');
  assert.equal(late(s).winner, 'mafia');
});

test('kūrėjas gali nustatyti vaidmenų skaičių', () => {
  const s = E.startGame(ids(9), 0, { mafia: 2, doctor: 0, detective: 3 }), r = Object.values(s.roles);
  assert.deepEqual(s.counts, { mafia: 2, doctor: 0, detective: 3, town: 4 });
  for (const [role, k] of Object.entries(s.counts)) assert.equal(r.filter(x => x === role).length, k);
  assert.equal(E.roleProblem({ mafia: 2, doctor: 2, detective: 1 }, 5), null);
  assert.match(E.roleProblem({ mafia: 0, doctor: 1, detective: 1 }, 7), /bent vieno mafijos/);
  assert.match(E.roleProblem({ mafia: 3, doctor: 0, detective: 0 }, 6), /mažiau/);
  assert.match(E.roleProblem({ mafia: 2, doctor: 2, detective: 2 }, 5), /per daug/);
  assert.throws(() => E.startGame(ids(5), 0, { mafia: 3, doctor: 0, detective: 0 }));
});

const many = ['mafia', 'mafia', 'doctor', 'doctor', 'detective', 'detective', 'detective', 'town', 'town'];

test('keli daktarai saugo atskirai', () => {
  let s = until(until(game(many), 'day'), 'mafia');
  s = until(E.step(s, all(s, 'p7'), 0), 'doctor');
  assert.equal(s.voice, 'doctors');
  s = E.step(s, { p2: C('p8'), p3: C('p7') }, 0);
  assert.equal(s.voice, 'doctorsClose');
  s = until(s, 'dawn');
  assert.equal(s.news.uid, null);
  s = until(until(s, 'day'), 'doctor');
  assert.ok(!E.targets(s, 'p2').includes('p8') && E.targets(s, 'p2').includes('p7'));
  assert.ok(!E.targets(s, 'p3').includes('p7') && E.targets(s, 'p3').includes('p8'));
});

test('keli detektyvai tikrina atskirai, o vieni kitų nežino', () => {
  let s = until(game(many), 'detective');
  assert.equal(s.voice, 'detectives');
  assert.ok(E.targets(s, 'p4').includes('p5'), 'sąrašas neišduoda kito detektyvo');
  assert.deepEqual(E.secretView(s, 'p4', { p5: C('p7') }).picks, {});
  assert.equal(E.step(s, { p4: C('p0'), p5: C('p7') }, 0).stage, 'detective', 'laukiama visų');
  s = E.step(s, { p4: C('p0'), p5: C('p7'), p6: C('p1') }, 0);
  assert.deepEqual(['p4', 'p5', 'p6'].map(u => E.secretView(s, u).result), ['p0', 'p7', 'p1']);
  assert.deepEqual(E.secretView(s, 'p5').checks, [{ uid: 'p7', mafia: false }], 'svetimų patikrinimų nemato');
});

test('bendrininkus mato tik mafija', () => {
  const s = game(many);
  assert.deepEqual(E.secretView(s, 'p0').mates, ['p1']);
  for (const u of ['p2', 'p4', 'p7']) assert.deepEqual(E.secretView(s, u).mates, []);
});

test('be daktaro ir detektyvo naktis eina toliau', () => {
  let s = until(game(['mafia', 'town', 'town', 'town', 'town']), 'day'); const seen = [];
  s = E.command(s, 'next', {}, 0);
  do { s = s.endsAt ? late(s) : E.command(s, 'next', {}, 0); seen.push(s.stage); } while (s.stage !== 'day');
  assert.deepEqual(seen, ['voteResult', 'sleep', 'mafia', 'mafiaClose', 'dawn', 'day']);
});

test('vieši duomenys neišduoda vaidmenų iki pabaigos', () => {
  let s = until(game(seven), 'mafia');
  const t = JSON.stringify(E.publicView(s, { p0: C('p4') }));
  const roles = JSON.stringify({ ...JSON.parse(t), stage: '', counts: null });
  assert.ok(!/mafia|doctor|detective|town/.test(roles));
  assert.equal(E.publicView(s, {}).roles, null);
  assert.equal(E.secretView(s, 'p4').role, 'town');
  assert.deepEqual(E.secretView(s, 'p4').mates, []);
});

test('5000 atsitiktinių partijų visada baigiasi teisingai', () => {
  const wins = { town: 0, mafia: 0 };
  for (let g = 0; g < 5000; g++) {
    const n = 4 + (g % 9), rnd = k => Math.floor(Math.random() * k);
    const wish = { mafia: 1 + rnd(5), doctor: rnd(4), detective: rnd(4) };
    let s = E.startGame(ids(n), 0, E.roleProblem(wish, n) ? undefined : wish), now = 0;
    for (let i = 0; s.stage !== 'over'; i++) {
      assert.ok(i < 2000, 'partija nesibaigia');
      const pick = l => l[Math.floor(Math.random() * l.length)];
      const common = s.stage === 'mafia' ? pick(E.targets(s, null)) : null;
      const acts = Object.fromEntries(E.actors(s).map(u => [u, C(common || pick(E.targets(s, u)) || 'ok')]));
      s = E.step(s, acts, now += 200000);
      assert.equal(s.alive.length + s.dead.length, s.order.length);
    }
    assert.equal(E.winnerOf(s), s.winner); wins[s.winner]++;
  }
  assert.ok(wins.town && wins.mafia);
});

test('mirties istorijos tinka bet kuriam žaidėjui ir spėjamos perskaityti', () => {
  const every = [...STORIES.night, ...STORIES.vote];
  assert.equal(new Set(every).size, every.length);
  for (const t of every) {
    assert.ok(t.length <= 160, `per ilga (${t.length}): ${t}`);
    assert.ok(!/daktar|detektyv|miestiet|nekalt|kaltė/i.test(t), 'užsimena apie vaidmenį: ' + t);
  }
});

test('mirties istorija ta pati visiems ir nesikartoja, kol neparodytos visos', () => {
  const seen = { night: [], vote: [] }; let tales = {};
  for (let g = 0; g < 24; g++) {
    let s = E.startGame(ids(7), 0, undefined, undefined, tales);
    s = until({ ...s, roles: game(seven).roles }, 'mafia');
    s = until(E.step(s, all(s, 'p4'), 0), 'dawn');
    s = until(s, 'vote'); s = E.step(s, all(s, u => (u === 'p5' ? 'p6' : 'p5')), 0);
    assert.equal(s.stage, 'voteResult'); assert.equal(s.endsAt, (E.SECONDS.voteResult + E.STORY_SECONDS.voteResult) * 1000);
    const pub = E.publicView(s, {}); assert.ok(!('tales' in pub));
    for (const d of pub.dead) { assert.ok(STORIES[d.how][d.story]); seen[d.how].push(d.story); }
    tales = JSON.parse(JSON.stringify(s.tales));
  }
  for (const how of ['night', 'vote']) assert.equal(new Set(seen[how]).size, STORIES[how].length);
});
