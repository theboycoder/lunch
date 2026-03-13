const WALLETS = ["GD7K...F2A", "GCRY...B3D", "GDRM...C1E", "0xcf...91d", "GXYZ...8FA", "GBE2...D1C"];
export { WALLETS };

let _aid = 0;

const MIN_PRICE = 0.0001;
const PRICE_STEP = 0.000082;
const DRIFT_BIAS = 0.499;

export const calcYes = p => Math.min(96, Math.max(4, Math.round(50 + 50 * Math.tanh(p * 5))));

export function seedHistory(base, n = 300) {
  let p = base, t = Date.now() - n * 1000;
  return Array.from({ length: n }, () => {
    p = Math.max(MIN_PRICE, p + (Math.random() - DRIFT_BIAS) * PRICE_STEP);
    t += 1000;
    return { t, v: +p.toFixed(7) };
  });
}

// TODO: Replace mkAct with real trade events from Stellar Horizon API or Soroban contract events.
export const mkAct = yp => ({
  id: _aid++,
  w: WALLETS[~~(Math.random() * WALLETS.length)],
  up: Math.random() < yp / 100,
  amt: +(Math.random() * 490 + 10).toFixed(0),
  s: ~~(Math.random() * 55 + 2),
});
