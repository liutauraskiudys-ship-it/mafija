// Vedėjas. Veikia tik lobby kūrėjo telefone: suka variklį ir skelbia būseną kitiems.
import * as E from './engine.js';
import { at, get, update, onValue, serverNow } from './net.js';
import { say } from './voice.js';

// Kurios mirties istorijos dar nerodytos, prisimena kūrėjo telefonas.
const TALES = 'mafija.tales';
const loadTales = () => { try { return JSON.parse(localStorage.getItem(TALES)) || {}; } catch { return {}; } };
const saveTales = t => { try { localStorage.setItem(TALES, JSON.stringify(t)); } catch { /* privatus langas */ } };

export async function runHost(code) {
  const room = at('rooms/' + code);
  const saved = await get(at(`rooms/${code}/engine`));
  let s = saved.exists() ? JSON.parse(saved.val()) : null;
  let acts = {}, offActs = null, listening = null, sent = '', stopped = false;

  function listen() {
    const key = s && E.stageKey(s);
    if (key === listening) return;
    offActs?.(); offActs = null; acts = {}; listening = key;
    if (key) offActs = onValue(at(`rooms/${code}/actions/${key}`), snap => {
      if (key !== listening) return;
      acts = snap.val() || {}; tick(); publish();
    });
  }

  function publish() {
    if (!s || stopped) return;
    const pub = E.publicView(s, acts), secret = Object.fromEntries(s.order.map(u => [u, E.secretView(s, u, acts)]));
    const text = JSON.stringify([pub, secret]);
    if (text === sent) return;
    sent = text;
    update(room, { engine: JSON.stringify(s), public: pub, secret }).catch(e => { sent = ''; console.error(e); });
  }

  function become(next) {
    if (next === s) return;
    const fresh = !s || next.seq !== s.seq || next.id !== s.id;
    s = next; listen(); publish();
    if (fresh) { say(s.voice); if (s.news?.uid) saveTales(s.tales); }
  }

  const tick = () => { if (s && !stopped) become(E.step(s, acts, serverNow())); };
  const timer = setInterval(tick, 400);
  listen(); publish();

  return {
    start: (uids, counts) => update(room, { actions: null }).then(() => become(E.startGame(uids, serverNow(), counts, undefined, loadTales()))),
    command: cmd => s && become(E.command(s, cmd, acts, serverNow())),
    reset() {
      s = null; sent = ''; listen(); say(null);
      return update(room, { engine: null, public: null, secret: null, actions: null });
    },
    stop() { stopped = true; clearInterval(timer); offActs?.(); say(null); },
  };
}
