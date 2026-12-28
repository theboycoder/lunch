// Lightweight synthesized sound effects using Web Audio API
// No external audio files needed — generates sounds procedurally

const STORAGE_KEY = "stellar_sfx_muted";

let ctx;
function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  return ctx;
}

// Starting the sound system holds the page still for about 0.2 s, so it's done early, while nothing is moving, not on the first tap.
if (typeof window !== "undefined")
  setTimeout(
    () =>
      (window.requestIdleCallback ?? setTimeout)(() => {
        try {
          if (!isMuted()) getCtx();
        } catch {
          /* no Web Audio */
        }
      }),
    1500,
  );

export function isMuted() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(muted) {
  try {
    localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
  } catch {}
}

function play(fn) {
  try {
    if (isMuted()) return;
    // Nothing sounds before the first tap: a browser would hold it and play it late.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    const c = getCtx();
    if (c.state === "suspended") c.resume();
    fn(c);
  } catch (e) {
    /* silent fail on browsers without Web Audio */
  }
}

// One soft note: from one pitch to another, with a quick start and a fading end.
function note(c, from, to, at, length, gain) {
  const t = c.currentTime + at,
    o = c.createOscillator(),
    g = c.createGain();
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + length);
}

/** Picking a side: the note goes the way you're calling. */
export const sfxPick = side =>
  play(c => (side === "up" ? note(c, 520, 780, 0, 0.09, 0.07) : note(c, 520, 350, 0, 0.09, 0.07)));

/** The price to beat is in and the round is open for calls: two quiet notes, like a small bell. */
export const sfxOpen = () =>
  play(c => {
    note(c, 880, 880, 0, 0.16, 0.045);
    note(c, 1175, 1175, 0.09, 0.28, 0.045);
  });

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

// A breath of noise through a band, for paper and foil.
function rasp(c, at, length, gain, from, to) {
  const t = c.currentTime + at,
    b = c.createBuffer(1, Math.ceil(c.sampleRate * length), c.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.25 ? 1 : 0.45);
  const s = c.createBufferSource(),
    f = c.createBiquadFilter(),
    g = c.createGain();
  s.buffer = b;
  f.type = "bandpass";
  f.Q.value = 0.8;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  s.connect(f).connect(g).connect(c.destination);
  s.start(t);
}
/** One tooth of a tear. p: how far along it is. */
export const sfxRip = p =>
  play(c => rasp(c, 0, 0.055 + Math.random() * 0.03, 0.09, 2400 + p * 1800, 5200 + Math.random() * 1500));
/** The strip comes off. */
export const sfxOff = () =>
  play(c => {
    rasp(c, 0, 0.2, 0.13, 3200, 900);
    note(c, 240, 130, 0.02, 0.16, 0.12);
  });
/** Something hops out: a little higher each time. The last one gets a chord. */
export const sfxOut = (n, best) =>
  play(c => {
    note(c, 420 + n * 90, 760 + n * 130, 0, 0.12, 0.06);
    if (best) [660, 880, 1320].forEach((f, i) => note(c, f, f, 0.1 + i * 0.07, 0.5, 0.05));
  });
/** Before the best one: a low roll. */
export const sfxRoll = () =>
  play(c => {
    for (let i = 0; i < 9; i++) note(c, 70 + i * 6, 58, i * 0.115, 0.13, 0.05 + i * 0.012);
  });
