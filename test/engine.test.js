import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';

const ids = n => Array.from({ length: n }, (_, i) => 'p' + i);
const C = t => ({ t, c: true });
function game(roles) {
  const s = E.startGame(ids(roles.length), 0);
  return { ...s, roles: Object.fromEntries(roles.map((r, i) => ['p' + i, r])) };
}
const seven = ['mafia', 'mafia', 'doctor', 'detective', 'town', 'town', 'town'];
const late = s => E.step(s, {}, s.endsAt);
const until = (s, stage) => { for (let i = 0; i < 30 && s.stage !== stage; i++) s = s.endsAt ? late(s) : E.command(s, 'next', {}, 0); assert.equal(s.stage, stage); return s; };
const all = (s, t) => Object.fromEntries(E.actors(s).map(u => [u, C(typeof t === 'function' ? t(u) : t)]));

test('vaidmenų skaičius 5–12 žaidėjų', () => {
  for (let n = 5; n <= 12; n++) {
    const r = Object.values(E.startGame(ids(n), 0).roles);
    assert.equal(r.length, n);
    assert.equal(r.filter(x => x === 'mafia').length, n <= 6 ? 1 : n <= 9 ? 2 : 3);
    assert.equal(r.filter(x => x === 'doctor').length, 1);
    assert.equal(r.filter(x => x === 'detective').length, 1);
  }
  assert.throws(() => E.startGame(ids(4), 0));
});

test('pirma naktis: mafija susipažįsta, detektyvas įtaria, niekas nežūsta', () => {
  let s = game(seven); const seen = [];
  while (s.stage !== 'day') { seen.push(s.stage); s = s.endsAt ? late(s) : E.command(s, 'next', {}, 0); }
  assert.deepEqual(seen, ['roles', 'sleep', 'mafiaMeet', 'mafiaMeetClose', 'detective', 'detectiveClose', 'dawn']);
  assert.equal(s.alive.length, 7);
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
  assert.equal(s.news.uid, null); assert.equal(s.lastSaved, 'p4');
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
  r = until(r, 'vote'); assert.deepEqual(E.targets(r, 'p0'), ['p4']);
  assert.equal(E.step(r, { ...tie, p6: C('p5') }, 0).stage, 'vote', 'už ne kandidatą balsuoti negalima');
  r = E.command(r, 'next', { p0: C('p4'), p4: C('p0') }, 0);
  assert.equal(r.news.uid, null); assert.equal(r.news.tie, null);
  assert.equal(late(r).stage, 'sleep');
});

const suspecting = t => { const s = until(game(seven), 'detective'); return E.step(s, { p3: C(t) }, 0); };

test('įtariamasis teisinasi, o jo likimą lemia tik detektyvas', () => {
  let s = suspecting('p4');
  assert.equal(s.stage, 'detectiveClose');
  assert.equal(E.publicView(s, {}).suspect, null, 'naktį įtarimas neskelbiamas');
  s = until(s, 'hearing');
  assert.equal(E.publicView(s, {}).suspect, 'p4');
  s = until(s, 'verdict');
  assert.ok(!E.actors(s).includes('p4'));
  assert.equal(E.step(s, { p3: C('jail') }, 0).stage, 'verdict', 'laukiama visų, kad detektyvas liktų slaptas');
  const jail = E.step(s, all(s, u => (u === 'p3' ? 'jail' : 'free')), 0);
  assert.equal(jail.stage, 'verdictResult');
  assert.deepEqual(jail.dead.map(d => [d.uid, d.role, d.how]), [['p4', 'town', 'jail']]);
  assert.equal(late(jail).stage, 'day');
  const free = E.step(s, all(s, u => (u === 'p3' ? 'free' : 'jail')), 0);
  assert.equal(free.alive.length, 7); assert.equal(free.news.uid, null);
  assert.equal(E.command(s, 'next', { p0: C('jail') }, 0).alive.length, 7, 'detektyvui nenusprendus paleidžiama');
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

test('vieši duomenys neišduoda vaidmenų iki pabaigos', () => {
  let s = until(game(seven), 'mafia');
  const t = JSON.stringify(E.publicView(s, { p0: C('p4') }));
  const roles = JSON.stringify({ ...JSON.parse(t), stage: '' });
  assert.ok(!/mafia|doctor|detective|town/.test(roles));
  assert.equal(E.publicView(s, {}).roles, null);
  assert.equal(E.secretView(s, 'p4').role, 'town');
  assert.deepEqual(E.secretView(s, 'p4').mates, []);
});

test('5000 atsitiktinių partijų visada baigiasi teisingai', () => {
  const wins = { town: 0, mafia: 0 };
  for (let g = 0; g < 5000; g++) {
    let s = E.startGame(ids(5 + (g % 8)), 0), now = 0;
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
