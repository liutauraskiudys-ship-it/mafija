// Ryšys su Firebase: prisijungimas, lobby ir duomenų klausymas.
import * as F from '../vendor/lib.js';
import { firebaseConfig } from './config.js';

const LETTERS = 'ABCDEFGHJKLMNPRSTUVZ23456789';
const emulator = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emu');
export const configured = emulator || !!(firebaseConfig.apiKey && firebaseConfig.databaseURL);

let db, offset = 0;
export let uid = null;
export const serverNow = () => Date.now() + offset;
export const at = path => F.ref(db, path);
export const { get, set, update, remove, onValue } = F;

export async function connect() {
  const app = F.initializeApp(emulator ? { apiKey: 'demo', projectId: 'demo-mafija', databaseURL: 'http://127.0.0.1:9000?ns=demo-mafija-default-rtdb' } : firebaseConfig);
  const auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence, F.inMemoryPersistence] });
  db = F.getDatabase(app);
  if (emulator) {
    F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    F.connectDatabaseEmulator(db, '127.0.0.1', 9000);
  }
  await auth.authStateReady();
  uid = (auth.currentUser || (await F.signInAnonymously(auth)).user).uid;
  onValue(at('.info/serverTimeOffset'), s => { offset = s.val() || 0; });
}

export class UserError extends Error {}

const player = name => ({ name, joinedAt: F.serverTimestamp(), on: true });

export async function createRoom(name) {
  for (let i = 0; i < 5; i++) {
    const code = [...crypto.getRandomValues(new Uint8Array(4))].map(b => LETTERS[b % LETTERS.length]).join('');
    try {
      await set(at('rooms/' + code), { host: uid, createdAt: F.serverTimestamp(), players: { [uid]: player(name) } });
      return code;
    } catch (e) { if (!/PERMISSION_DENIED/i.test(e.code + e.message)) throw e; } // kodas užimtas, bandom kitą
  }
  throw new UserError('Nepavyko sukurti žaidimo. Patikrink, ar Firebase įkeltos duomenų bazės taisyklės.');
}

export async function joinRoom(code, name) {
  const host = await get(at(`rooms/${code}/host`));
  if (!host.exists()) throw new UserError('Tokio žaidimo nėra. Patikrink kodą.');
  const [players, pub] = await Promise.all([get(at(`rooms/${code}/players`)), get(at(`rooms/${code}/public/stage`))]);
  const all = players.val() || {};
  if (all[uid]) return; // grįžtam į savo vietą
  if (pub.exists()) throw new UserError('Šis žaidimas jau prasidėjo. Palauk kitos partijos.');
  if (Object.values(all).some(p => p.name.toLowerCase() === name.toLowerCase())) throw new UserError('Toks vardas jau yra. Pasirink kitą.');
  await set(at(`rooms/${code}/players/${uid}`), player(name));
}

export async function stillIn(code) {
  return (await get(at(`rooms/${code}/players/${uid}`))).exists();
}

// Klauso visko, ką šis žaidėjas turi teisę matyti. Grąžina atsijungimo funkciją.
export function watchRoom(code, change) {
  const room = { code, host: null, players: null, pub: null, secret: null, online: true };
  const on = (path, key) => onValue(at(path), s => { room[key] = s.val(); change(room); }, () => {});
  const me = `rooms/${code}/players/${uid}`;
  const offs = [
    on(`rooms/${code}/host`, 'host'), on(`rooms/${code}/players`, 'players'),
    on(`rooms/${code}/public`, 'pub'), on(`rooms/${code}/secret/${uid}`, 'secret'),
    onValue(at('.info/connected'), async s => {
      room.online = !!s.val(); change(room);
      if (!room.online) return;
      await F.onDisconnect(at(me + '/on')).set(false).catch(() => {});
      set(at(me + '/on'), true).catch(() => {}); // pašalintam žaidėjui taisyklės neleis
    }),
  ];
  return () => { offs.forEach(f => f()); F.onDisconnect(at(me + '/on')).cancel().catch(() => {}); };
}

export const act = (code, key, t, c = true) => set(at(`rooms/${code}/actions/${key}/${uid}`), { t, c });
export const kick = (code, who) => remove(at(`rooms/${code}/players/${who}`));
export const closeRoom = code => remove(at('rooms/' + code));
