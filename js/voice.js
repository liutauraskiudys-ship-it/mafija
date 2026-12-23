// Vedėjo balsas. Įrašai yra aplanke audio/, juos galima pakeisti savais.
const LINES = ['roles', 'sleep', 'mafiaMeet', 'mafia', 'mafiaClose', 'doctor', 'doctorClose', 'doctors', 'doctorsClose',
  'detective', 'detectiveClose', 'detectives', 'detectivesClose',
  'dawnPeace', 'dawnDeath', 'hearing', 'verdict', 'jailed', 'freed', 'day', 'vote', 'tie', 'voteOut', 'voteNone', 'winTown', 'winMafia'];
const player = new Audio();
const files = {};
let unlocked = false, wanted = null;
export let blocked = false;
let notify = () => {};
export const onBlocked = f => { notify = f; };

export function preload() {
  for (const l of LINES) files[l] ??= fetch(`audio/${l}.mp3`).then(r => { if (!r.ok) throw 0; return r.blob(); })
    .then(b => { files[l] = URL.createObjectURL(b); }).catch(() => { files[l] = null; });
}

const src = l => (typeof files[l] === 'string' ? files[l] : `audio/${l}.mp3`);
const setBlocked = v => { if (v !== blocked) { blocked = v; notify(); } };

// Telefonai garsą leidžia tik po bakstelėjimo, todėl kviečiama iš mygtuko.
export function unlock() {
  if (unlocked) return;
  if (navigator.audioSession) navigator.audioSession.type = 'playback'; // iPhone: groti ir su nutildymo jungikliu
  player.src = src(wanted || 'sleep');
  player.muted = !wanted;
  player.play().then(() => {
    unlocked = true; setBlocked(false);
    if (player.muted) { player.pause(); player.muted = false; if (wanted) say(wanted); }
  }).catch(() => { player.muted = false; });
}

export function say(line) {
  wanted = line;
  if (!line) { player.pause(); return; }
  if (player.muted) return; // unlock() pats pagros
  player.src = src(line);
  player.play().then(() => setBlocked(false)).catch(e => { if (e.name === 'NotAllowedError') { unlocked = false; setBlocked(true); } });
}
player.addEventListener('ended', () => { wanted = null; });
