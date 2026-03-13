// Lightweight synthesized sound effects using Web Audio API
// No external audio files needed — generates sounds procedurally

const STORAGE_KEY = "stellar_sfx_muted";

let ctx;
function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  return ctx;
}

export function isMuted() {
  try { return localStorage.getItem(STORAGE_KEY) === "1"; } catch { return false; }
}

export function setMuted(muted) {
  try { localStorage.setItem(STORAGE_KEY, muted ? "1" : "0"); } catch {}
}

function play(fn) {
  try {
    if (isMuted()) return;
    const c = getCtx();
    if (c.state === "suspended") c.resume();
    fn(c);
  } catch (e) { /* silent fail on browsers without Web Audio */ }
}

/** Quick click/tap sound */
export function sfxClick() {
  play(c => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(1200, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(800, c.currentTime + 0.06);
    g.gain.setValueAtTime(0.08, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.06);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 0.06);
  });
}

/** Success / win chime — ascending two-note arpeggio */
export function sfxWin() {
  play(c => {
    const t = c.currentTime;
    // Note 1
    const o1 = c.createOscillator();
    const g1 = c.createGain();
    o1.type = "sine";
    o1.frequency.setValueAtTime(523, t); // C5
    g1.gain.setValueAtTime(0.12, t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o1.connect(g1).connect(c.destination);
    o1.start(t);
    o1.stop(t + 0.2);

    // Note 2
    const o2 = c.createOscillator();
    const g2 = c.createGain();
    o2.type = "sine";
    o2.frequency.setValueAtTime(659, t + 0.1); // E5
    g2.gain.setValueAtTime(0.001, t);
    g2.gain.setValueAtTime(0.12, t + 0.1);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o2.connect(g2).connect(c.destination);
    o2.start(t + 0.1);
    o2.stop(t + 0.35);

    // Note 3 — high
    const o3 = c.createOscillator();
    const g3 = c.createGain();
    o3.type = "sine";
    o3.frequency.setValueAtTime(784, t + 0.2); // G5
    g3.gain.setValueAtTime(0.001, t);
    g3.gain.setValueAtTime(0.1, t + 0.2);
    g3.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o3.connect(g3).connect(c.destination);
    o3.start(t + 0.2);
    o3.stop(t + 0.5);
  });
}

/** Loss / error — descending low tone */
export function sfxLoss() {
  play(c => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(350, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(180, c.currentTime + 0.25);
    g.gain.setValueAtTime(0.1, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.3);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 0.3);
  });
}

/** Trade placed — short affirmative blip */
export function sfxTrade() {
  play(c => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(880, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(1100, c.currentTime + 0.08);
    g.gain.setValueAtTime(0.1, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.1);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 0.1);
  });
}
