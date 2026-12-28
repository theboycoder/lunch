const WALLETS = ["GD7K...F2A", "GCRY...B3D", "GDRM...C1E", "0xcf...91d", "GXYZ...8FA", "GBE2...D1C"];
export { WALLETS };

let _aid = 0;

const MIN_PRICE = 0.0001;
const DRIFT_BIAS = 0.499;

export const calcYes = p => Math.min(96, Math.max(4, Math.round(50 + 50 * Math.tanh(p * 5))));

// Price at time t: the last point at or before t (the first point if t is older than the history).
export function priceAt(data, t) {
  let lo = 0, hi = data.length - 1;
  if (!data.length) return null;
  if (t < data[0].t) return data[0].v;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (data[m].t <= t) lo = m; else hi = m - 1; }
  return data[lo].v;
}

// Two hours of history, so the hour round has a past round to show.
export function seedHistory(base, n = 7500) {
  let p = base, t = Date.now() - n * 1000;
  const pts = Array.from({ length: n }, () => {
    p = Math.max(MIN_PRICE, p + (Math.random() - DRIFT_BIAS) * base * 0.00022);
    t += 1000;
    return { t, v: p };
  });
  // Shift the walk so it ends at the current price: no jump where live ticks begin.
  const shift = base - pts[pts.length - 1].v;
  return pts.map(x => ({ t: x.t, v: +(x.v + shift).toFixed(7) }));
}

// TODO: Replace mkAct with real trade events from Stellar Horizon API or Soroban contract events.
export const mkAct = yp => ({
  id: _aid++,
  w: WALLETS[~~(Math.random() * WALLETS.length)],
  up: Math.random() < yp / 100,
  amt: +(Math.random() * 490 + 10).toFixed(0),
  s: ~~(Math.random() * 55 + 2),
});
