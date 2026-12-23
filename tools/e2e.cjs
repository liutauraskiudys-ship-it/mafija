// Visos partijos testas: 7 naršyklės, Firebase emuliatorius, sukčiavimo bandymai. Paleidimas: npm run e2e
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path'); const http = require('http'); const assert = require('assert');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(ROOT, path.normalize(new URL(q.url, 'http://x').pathname).replace(/[\\/]$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'text/plain' }); r.end(e ? '' : d); }); }).listen(8123, '127.0.0.1');
const OUT = __dirname + '/ekranai'; fs.mkdirSync(OUT, { recursive: true });
const U = 'http://localhost:8123/?emu'; const names = ['Rūta', 'Jonas', 'Eglė', 'Žygimantas', 'Močiutė Ona', 'Šarūnas', 'Ąžuolas'];
const errs = []; const t0 = Date.now(); const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const stale = new Set([6]); // šis telefonas pradeda su įsiminta sena versija
  const mk = async i => {
    const c = await b.newContext({ ...devices[i % 2 ? 'Pixel 7' : 'iPhone 13'] });  c.setDefaultTimeout(8000);
    await c.route('**/js/engine.js', async r => { const x = await r.fetch(); let t = await x.text(); if (stale.has(i)) t = t.replace(/VERSION = \d+/, 'VERSION = 0'); t = t.replace('now + sec * 1000', 'now + sec * (sec > 28 ? 400 : 280)').replace('pretend() * 1000', 'pretend() * 200'); r.fulfill({ response: x, body: t }); });
    const p = await c.newPage(); p.who = names[i];
    p.on('pageerror', e => errs.push(names[i] + ': ' + e)); p.on('console', m => m.type() === 'error' && errs.push(names[i] + ': ' + m.text()));
    p.on('dialog', d => d.accept()); return p;
  };
  const P = await Promise.all(names.map((_, i) => mk(i))); const host = P[0];
  const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.png` });
  await host.goto(U); await host.waitForSelector('[name=name]'); await shot(host, '01-home');
  await host.fill('[name=name]', names[0]); await host.click('[value=create]'); await host.waitForSelector('.code');
  const code = await host.textContent('.code'); log('kodas', code);
  await Promise.all(P.slice(1).map(async (p, i) => {
    await p.goto(i % 2 ? U : `${U}&k=${code}`); await p.waitForSelector('[name=name]');
    if (i === 0) await shot(p, '02-join');
    await p.fill('[name=name]', p.who); if (i % 2) { await p.fill('[name=code]', code.toLowerCase()); await p.click('[value=join]'); } else await p.click('form button');
    await p.waitForSelector('.people');
  }));
  await host.waitForFunction(() => document.querySelectorAll('.people li').length === 7); await host.screenshot({ path: OUT + '/03-lobby.png', fullPage: true });
  // vaidmenų skaičius: per daug mafijos neleidžiama, žaidžiam su dviem detektyvais
  const num = r => host.textContent(`[data-count=${r}]`), step = (r, d) => host.click(`[data-role=${r}][data-d="${d}"]`);
  await step('mafia', 1); await step('mafia', 1); assert(await host.isDisabled('[data-act=start]')); log('per daug mafijos:', await host.textContent('.error'));
  await host.click('[data-act=rolesReset]'); assert.equal(await num('mafia'), '2');
  await step('doctor', -1); assert.equal(await num('doctor'), '0'); await step('doctor', 1);
  await step('detective', 1); assert.equal(await num('town'), '2'); await host.screenshot({ path: OUT + '/03-roles.png', fullPage: true });
  // dublikatas
  const x = await mk(1); await x.goto(`${U}&k=${code}`); await x.fill('[name=name]', 'jonas'); await x.click('form button'); await x.waitForSelector('.error'); log('dublikatas:', await x.textContent('.error'));
  await host.evaluate(() => { window.played = []; const o = Audio.prototype.play; HTMLMediaElement.prototype.play = function () { window.played.push([this.muted]); return o.call(this); }; });
  let loads = 0; P.forEach(p => p.on('load', () => { loads++; })); const again = P[6].waitForEvent('load');
  stale.clear(); await host.click('[data-act=start]'); await again;
  await P[6].waitForFunction(() => import('./js/engine.js').then(m => m.VERSION > 0)); log('sena versija persikrovė pati');
  await Promise.all(P.map(p => p.waitForSelector('[data-hold]'))); assert.equal(loads, 1, 'persikrauti turi tik senas telefonas ir tik kartą');
  const st = p => p.evaluate(async () => { const N = await import('./js/net.js'); const c = localStorage.getItem('mafija.room'); const [a, s] = await Promise.all([N.get(N.at(`rooms/${c}/public`)), N.get(N.at(`rooms/${c}/secret/${N.uid}`))]); return { uid: N.uid, pub: a.val(), sec: s.val() }; });
  const S = await Promise.all(P.map(st)); P.forEach((p, i) => { p.uid = S[i].uid; p.role = S[i].sec.role; }); log('vaidmenys', P.map(p => p.who + ':' + p.role).join(' '));
  const by = u => P.find(p => p.uid === u), maf = P.filter(p => p.role === 'mafia'), doc = P.find(p => p.role === 'doctor'), dets = P.filter(p => p.role === 'detective'), det = dets[0], town = P.filter(p => p.role === 'town');
  // sukčiavimas
  const cheat = await town[town.length - 1].evaluate(async ([other, code]) => {
    const N = await import('./js/net.js'); const r = {}; const t = async (k, f) => { try { await f(); r[k] = 'LEISTA!'; } catch (e) { r[k] = 'atmesta'; } };
    const key = (await N.get(N.at(`rooms/${code}/public/key`))).val();
    await t('svetimas vaidmuo', () => N.get(N.at(`rooms/${code}/secret/${other}`))); await t('variklis', () => N.get(N.at(`rooms/${code}/engine`)));
    await t('visas kambarys', () => N.get(N.at(`rooms/${code}`))); await t('visi kambariai', () => N.get(N.at('rooms')));
    await t('svetimas veiksmas', () => N.set(N.at(`rooms/${code}/actions/${key}/${other}`), { t: 'x', c: true })); await t('senas etapas', () => N.set(N.at(`rooms/${code}/actions/senas/${N.uid}`), { t: 'x', c: true }));
    await t('keisti būseną', () => N.set(N.at(`rooms/${code}/public/stage`), 'over')); await t('pašalinti kitą', () => N.remove(N.at(`rooms/${code}/players/${other}`)));
    await t('perimti kambarį', () => N.set(N.at(`rooms/${code}/host`), N.uid)); await t('keisti vardą žaidime', () => N.set(N.at(`rooms/${code}/players/${N.uid}/name`), 'X')); return r;
  }, [maf[0].uid, code]).catch(e => String(e)); log(JSON.stringify(cheat)); errs.length = 0;
  // kortelė
  const h = maf[0].locator('[data-hold]'); await shot(maf[0], '04-role-hidden'); const bb = await h.boundingBox(); await maf[0].mouse.move(bb.x + 50, bb.y + 50); await maf[0].mouse.down(); await maf[0].waitForSelector('.hold.open'); await shot(maf[0], '05-role-shown'); await maf[0].mouse.up(); assert(!(await maf[0].locator('.hold.open').count())); for (const p of P) assert.deepEqual(list(S[P.indexOf(p)].sec.mates), p.role === 'mafia' ? maf.filter(x => x !== p).map(x => x.uid) : []);
  await Promise.all(P.map(p => p.click('[data-act=ok]')));
  const seen = []; let cur = '', checked, target, reloaded = false, victim2; const done = new Set();
  const choose = async (p, u) => { await p.click(`[data-uid="${u}"]`); };
  // mirties istorija: visų telefonuose ta pati ir partijoje nesikartoja
  const tales = new Set(), told = async (pub, how) => {
    const d = list(pub.dead).at(-1), texts = new Set(await Promise.all(P.map(p => p.textContent('.story'))));
    assert.equal(d.how, how); assert.equal(texts.size, 1); const [text] = texts; assert(text.length > 20 && !tales.has(text)); tales.add(text); log('istorija:', text);
  };
  while (Date.now() - t0 < 100000) {
    const { pub } = await st(P[1]); if (!pub) break; if (pub.key === cur) { await new Promise(r => setTimeout(r, 120)); continue; }
    cur = pub.key; seen.push(pub.stage); const al = pub.alive, A = l => l.filter(p => al.includes(p.uid)); await new Promise(r => setTimeout(r, 250));
    if (pub.stage !== 'over') { assert(!JSON.stringify(pub.dead || '').includes('role')); for (const p of P) assert(!(await p.textContent('#app')).includes('Vaidmuo:')); }
    if (pub.stage === 'sleep' && pub.round === 1) await shot(P[2], '06-sleep');
    if (pub.stage === 'mafia') { target = A(town)[0]?.uid || A([doc, det])[0].uid; const m = A(maf); await choose(m[0], target); if (m[1]) { await m[1].waitForSelector('.picks small'); await shot(m[1], '08-mafia'); await shot(town[0], '09-town-night'); await choose(m[1], target); await m[1].click('[data-act=confirm]'); } await m[0].click('[data-act=confirm]'); }
    if (pub.stage === 'doctor' && !al.includes(doc.uid)) { log('kviečiamas iškritęs daktaras'); assert((await doc.textContent('#app')).includes('Tu iškritai')); }
    else if (pub.stage === 'doctor') { const { sec } = await st(doc); await shot(doc, '10-doctor'); await choose(doc, list(sec.targets)[pub.round === 1 ? list(sec.targets).indexOf(target) : 0]); await doc.click('[data-act=confirm]'); }
    if (pub.stage === 'detective') {
      const t = [maf[0], doc, maf[1]].map(p => p.uid)[pub.round - 1]; checked = al.includes(t) ? t : list((await st(det)).sec.targets)[0];
      for (const d of dets) { const can = list((await st(d)).sec.targets); if (d === det) await shot(d, '11-detective' + pub.round); d.checked = can.includes(checked) ? checked : can[0]; await choose(d, d.checked); await d.click('[data-act=confirm]'); }
    }
    if (pub.stage === 'detectiveResult') {
      for (const d of dets) { const answer = by(d.checked).role === 'mafia' ? 'Mafija' : 'Ne mafija'; log(d.who, 'patikrino:', by(d.checked).who, answer); assert.equal(await d.textContent('#app h1'), answer); } await shot(det, '17-result' + pub.round);
      for (const p of P) if (!dets.includes(p)) assert(/Užsimerk|Tu iškritai/.test(await p.textContent('#app h1')), p.who + ' mato per daug');
    }
    if (pub.stage === 'dawn') { if (pub.news.uid) await told(pub, 'night'); log('rytas', pub.round, pub.news.uid ? 'žuvo ' + by(pub.news.uid).who : 'niekas'); await shot(P[1], '12-dawn' + pub.round); }
    if (pub.stage === 'day') { assert(!(await P[1].locator('[data-hold]').count())); await P[1].screenshot({ path: `${OUT}/13-day${pub.round}.png`, fullPage: true }); if (pub.round === 2 && !reloaded) { reloaded = true; await host.reload(); await host.waitForSelector('[data-cmd=next]'); log('vedėjas perkrautas ir grįžo'); await host.click('[data-cmd=minute]'); } await host.click('[data-cmd=next]'); }
    if (pub.stage === 'lastWord' || pub.stage === 'defend') {
      const who = by(pub.speaker); log(pub.stage === 'defend' ? 'teisinasi' : 'paskutinis žodis', who.who); await shot(who, `18-${pub.stage}-savo`); await shot(P.find(p => p !== who && p !== host), `18-${pub.stage}-kiti`);
      for (const p of P) assert.equal(await p.locator('[data-act=ok]').count(), p === who ? 1 : 0);
      if (pub.stage === 'defend' && who !== host && seen.at(-2) === 'defend') await host.click('[data-cmd=next]'); else await who.click('[data-act=ok]');
    }
    if (pub.stage === 'vote' && pub.round === 1 && !pub.candidates) { // lygiosios: daktaras ir mafija
      let k = 0; const two = [doc.uid, maf[0].uid];
      for (const p of P) { await choose(p, p === det ? 'none' : p === doc ? two[1] : p === maf[0] ? two[0] : two[k++ % 2]); await p.click('[data-act=confirm]'); }
    } else if (pub.stage === 'vote') { const out = pub.round === 1 ? doc.uid : A(maf)[0].uid; const other = list(pub.candidates || al).find(u => u !== out); if (pub.round === 1) await shot(P[3], '14-vote'); for (const p of A(P)) { await choose(p, p === det && pub.round === 1 ? 'none' : p.uid === out ? other : out); await p.click('[data-act=confirm]'); } }
    if (pub.stage === 'voteResult') assert.equal(Object.values(pub.news.tally).reduce((a, b) => a + b), await P[1].locator('.tally .count').allTextContents().then(l => l.reduce((a, b) => a + Number(b), 0)));
    if (pub.stage === 'voteResult' && pub.news.uid) await told(pub, 'vote');
    if (pub.stage === 'voteResult') await shot(P[1], '15-voted' + pub.round + (pub.news.tie ? '-lygu' : ''));
    if (pub.stage === 'over') { log('laimėjo', pub.winner); await host.waitForSelector('[data-act=again]'); assert.equal(await host.locator('.people [aria-label=Iškrito]').count(), P.length - al.length); await host.screenshot({ path: OUT + '/16-over.png', fullPage: true }); break; }
  }
  log(seen.join(' ')); assert.equal(seen.filter(x => x === 'doctor').length, 3); assert.equal(seen.filter(x => x === 'defend').length, 2); assert(seen.filter(x => x === 'lastWord').length >= 3);
  await host.click('[data-act=again]'); await P[2].waitForSelector('.code'); log('grįžta į lobby');
  await P[2].click('[data-act=leave]'); await host.waitForFunction(() => document.querySelectorAll('.people li').length === 6);
  await host.click('[data-act=kick]'); await host.waitForFunction(() => document.querySelectorAll('.people li').length === 5);
  await host.click('[data-act=leave]'); await P[5].waitForSelector('.error'); log('po uždarymo:', await P[5].textContent('.error'));
  log('klaidos:', errs.length ? [...new Set(errs)].slice(0, 8) : 'nėra'); await b.close(); server.close();
  assert(!errs.length && !JSON.stringify(cheat).includes('LEISTA'), 'yra klaidų arba saugumo spraga');
  function list(x) { return Array.isArray(x) ? x : Object.values(x || {}); }
})().catch(e => { console.log('FAIL', e.message.slice(0, 1200), [...new Set(errs)].slice(0, 5)); process.exit(1); });
