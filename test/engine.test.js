import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';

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
  assert.deepEqual(seen, ['roles', 'sleep', 'mafia', 'mafiaClose', 'doctor', 'doctorClose', 'detective', 'detectiveClose', 'dawn']);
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

test('iškritusio daktaro ir detektyvo nebekviečia', () => {
  let s = until(game(seven), 'day');
  s = { ...s, alive: ['p0', 'p1', 'p4', 'p5', 'p6'] };
  const seen = []; s = E.command(s, 'next', {}, 0);
  do { s = s.endsAt ? late(s) : E.command(s, 'next', {}, 0); seen.push(s.stage); } while (s.stage !== 'day');
  assert.deepEqual(seen, ['voteResult', 'sleep', 'mafia', 'mafiaClose', 'dawn', 'day']);
});

test('balsavimas: dauguma, lygiosios, pakartotinės lygiosios', () => {
  let s = until(game(seven), 'vote');
  let r = E.step(s, all(s, u => (u === 'p0' ? 'p1' : 'p0')), 0);
  assert.equal(r.news.uid, 'p0'); assert.equal(r.dead[0].role, 'mafia');
  const tie = { p0: C('p4'), p1: C('p4'), p2: C('p4'), p3: C('p0'), p4: C('p0'), p5: C('p0'), p6: C('p5') };
  r = E.step(s, tie, 0);
  assert.deepEqual(r.news.tie, ['p0', 'p4']); assert.equal(r.alive.length, 7);
  r = until(r, 'vote'); assert.deepEqual(E.targets(r, 'p0'), ['p4', 'none']);
  assert.equal(E.step(r, { ...tie, p6: C('p5') }, 0).stage, 'vote', 'už ne kandidatą balsuoti negalima');
  r = E.command(r, 'next', { p0: C('p4'), p4: C('p0') }, 0);
  assert.equal(r.news.uid, null); assert.equal(r.news.tie, null);
  assert.equal(late(r).stage, 'sleep');
});

const suspecting = t => { const s = until(game(seven), 'detective'); return E.step(s, { p3: C(t) }, 0); };

test('įtariamasis teisinasi, lemia dauguma, o per lygiąsias detektyvas', () => {
  let s = suspecting('p4');
  assert.equal(s.stage, 'detectiveClose');
  assert.equal(E.publicView(s, {}).suspect, null, 'naktį įtarimas neskelbiamas');
  s = until(s, 'hearing');
  assert.equal(E.publicView(s, {}).suspect, 'p4');
  s = until(s, 'verdict');
  assert.ok(!E.actors(s).includes('p4'));
  assert.equal(E.step(s, { p3: C('jail') }, 0).stage, 'verdict', 'laukiama visų');
  const jail = E.step(s, all(s, u => (u === 'p3' || u === 'p0' ? 'free' : 'jail')), 0); // 4 prieš 2, nors detektyvas už paleidimą
  assert.equal(jail.stage, 'verdictResult');
  assert.deepEqual(jail.dead.map(d => [d.uid, d.role, d.how]), [['p4', 'town', 'jail']]);
  assert.equal(late(jail).stage, 'day');
  const free = E.step(s, all(s, u => (u === 'p3' ? 'jail' : 'free')), 0);
  assert.equal(free.alive.length, 7); assert.equal(free.news.uid, null);
  const tie = det => E.step(s, all(s, u => (u === 'p3' ? det : ['p0', 'p1'].includes(u) ? det : det === 'jail' ? 'free' : 'jail')), 0).news;
  assert.deepEqual(tie('jail'), { type: 'verdict', uid: 'p4', jail: 3, free: 3 });
  assert.deepEqual(tie('free'), { type: 'verdict', uid: null, jail: 3, free: 3 });
  assert.equal(E.command(s, 'next', {}, 0).alive.length, 7, 'niekam nebalsavus paleidžiama');
});

test('teisinimosi nėra, jei niekas neįtartas arba įtariamasis ar detektyvas žuvo', () => {
  assert.equal(late(until(suspecting('none'), 'dawn')).stage, 'day');
  for (const victim of ['p3', 'p4']) {
    let s = until(until(game(seven), 'day'), 'mafia');
    s = until(E.step(s, all(s, victim), 0), 'detective');
    s = until(E.step(s, { p3: C('p4') }, 0), 'dawn');
    assert.equal(s.news.uid, victim); assert.equal(late(s).stage, 'day');
  }
});

test('uždarius paskutinį mafijos narį miestas laimi', () => {
  let s = until(suspecting('p1'), 'verdict');
  s = { ...s, alive: s.alive.filter(u => u !== 'p0') };
  s = E.step(s, all(s, 'jail'), 0);
  assert.equal(late(s).winner, 'town');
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

test('keli detektyvai turi sutarti, o per lygiąsias lemia jų dauguma', () => {
  let s = until(game(many), 'detective');
  assert.equal(s.voice, 'detectives');
  assert.deepEqual(E.secretView(s, 'p4', { p5: { t: 'p7', c: false } }).picks, { p5: { t: 'p7', c: false } });
  assert.ok(!E.targets(s, 'p4').includes('p5'), 'kito detektyvo įtarti negalima');
  assert.equal(E.step(s, { p4: C('p7'), p5: C('p7'), p6: C('p8') }, 0).stage, 'detective');
  assert.equal(late(until(E.step(s, { p4: C('p7'), p5: C('p7'), p6: C('p8') }, s.endsAt), 'dawn')).stage, 'day', 'nesutarė – nieko neįtaria');
  s = until(E.step(s, all(s, 'p7'), 0), 'verdict');
  const by = (a, b, c, rest) => { const r = E.step(s, all(s, u => ({ p4: a, p5: b, p6: c, ...rest }[u] || 'jail')), 0).news; assert.equal(r.jail, r.free); return r.uid; };
  assert.equal(by('jail', 'jail', 'free', { p0: 'free', p1: 'free', p2: 'free' }), 'p7');
  assert.equal(by('jail', 'free', 'free', { p0: 'free', p1: 'free' }), null);
  assert.equal(E.command(s, 'next', { p4: C('jail'), p5: C('free') }, 0).news.uid, null, 'lygiosios – paleidžiamas');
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
      const common = ['mafia', 'detective'].includes(s.stage) ? pick(E.targets(s, null)) : null;
      const acts = Object.fromEntries(E.actors(s).map(u => [u, C(common || pick(E.targets(s, u)) || 'ok')]));
      s = E.step(s, acts, now += 200000);
      assert.equal(s.alive.length + s.dead.length, s.order.length);
    }
    assert.equal(E.winnerOf(s), s.winner); wins[s.winner]++;
  }
  assert.ok(wins.town && wins.mafia);
});
