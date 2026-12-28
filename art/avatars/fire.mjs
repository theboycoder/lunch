// The streak's smiley in its fire, drawn like a GIF from 1999: big pixels, seven colors, hard edges, sixteen frames.
// node fire.mjs <folder>: streak-loop.png, all of it side by side, and streak.png, one of them.
import fs from "node:fs"; import { chromium } from "playwright-core"; // npm install playwright-core, and Chrome
const O = process.argv[2]; // where they go
const b = await chromium.launch({ channel: "chrome", headless: true }), p = await b.newPage(); p.on("pageerror", e => console.log(e.message));
const [loop, one] = await p.evaluate(() => {
  const N = 96, F = 16, c = Object.assign(document.createElement("canvas"), { width: N * F, height: N }), g = c.getContext("2d"), im = g.createImageData(N * F, N);
  const hash = (i, j, s) => { let n = (i * 374761393 + j * 668265263 + s * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, mod = (a, n) => ((a % n) + n) % n;
  const noise = (x, y, rows, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), d = v * v * (3 - 2 * v), h = (q, w) => hash(q, mod(w, rows), s); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - d) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * d; };
  const INK = [[176, 14, 20], [222, 34, 20], [244, 84, 14], [255, 138, 18], [255, 192, 30], [255, 232, 66], [255, 250, 170]], put = (x, y, f, [r, q, l]) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= N || y >= N) return; const o = (y * N * F + x + f * N) * 4; im.data[o] = r; im.data[o + 1] = q; im.data[o + 2] = l; im.data[o + 3] = 255; };
  // Tongues: each one is born at the foot, climbs, bends and thins to a point. They're born again every loop, so the last frame runs into the first.
  const T = (n, s, wide, tall) => Array.from({ length: n }, (_, i) => ({ x: (hash(i, 1, s) * 2 - 1) * wide, at: (i + hash(i, 2, s)) / n, big: 0.75 + hash(i, 3, s) * 0.5, way: hash(i, 4, s) * 6.28, tall: tall * (0.7 + hash(i, 5, s) * 0.5) }));
  const back = T(20, 7, 0.74, 0.94), front = T(14, 23, 0.8, 1);
  const roof = x => 1 - x * x * 0.95, brow = x => 0.13 + 0.3 * Math.min(1, Math.max(0, Math.abs(x) - 0.3) / 0.3);
  const heatOf = (set, sx, up, t, thick) => { let h = 0; for (const k of set) for (const turn of [0, 1]) { const age = (mod(t - k.at, 1) + turn) / 1.55; if (age > 1) continue; const top = k.tall * (set === front ? brow : roof)(k.x) * Math.min(1, age * 1.9), foot = Math.max(0, (age - 0.42) * 1.45) * k.tall * (set === front ? 0.2 : 1); if (up > top || top <= foot) continue; const q = (up - foot) / (top - foot); if (q < -0.12) continue;
      const mid = k.x * (1 - up * (set === front ? 0.1 : 0.62)) + Math.sin(up * 7.5 - t * 12.566 + k.way) * 0.085 * up * 1.6 + Math.sin(up * 15 - t * 18.85 + k.way * 2) * 0.03 * up, w = thick * k.big * (1 - age * 0.45) * Math.pow(Math.max(0, 1 - q), 0.75) * Math.min(1, (q + 0.12) * 4), d = Math.abs(sx - mid) / Math.max(0.004, w); if (d < 1) h += (1 - d * d) * (1.1 - q * 0.55) * (1 - age * 0.35); } return h; };
  const fire = (set, x, y, f, thick, base) => { const t = f / F, up = (N - 2 - y) / (N - 6), sx = (x + 0.5) / N * 2 - 1; if (up < 0) return;
    const streak = noise(sx * 13 + Math.sin(up * 6 - t * 6.283) * 0.7, up * 3.2 - t * 6, 6, 3), rough = noise(sx * 26, up * 11 - t * 22, 22, 4), bed = Math.abs(sx) > 0.8 ? 0 : base * Math.max(0, 1 - up / (0.19 * (1 - (sx / 0.84) ** 2))) * 1.5, h = heatOf(set, sx, up, t, thick) + bed; if (h <= 0) return;
    const k = h * (0.62 + streak * 0.75) + (rough - 0.5) * 0.3 - 0.2 - up * 0.13; if (k > 0) put(x, y, f, INK[Math.min(6, Math.floor(k * 5.2))]); };
  for (let f = 0; f < F; f++) { const t = f / F;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) fire(back, x, y, f, 0.3, 1);
    for (let i = 0; i < 9; i++) { const age = mod(t + hash(i, 6, 9), 1), up = 0.35 + age * 0.68, x = N / 2 + (hash(i, 7, 9) * 2 - 1) * 30 * (1 - age * 0.3) + Math.sin(age * 9 + i) * 4, y = N - 2 - up * (N - 6), s = age < 0.55 ? 2 : 1; for (let a = 0; a < s; a++) for (let e = 0; e < s; e++) put(x + a, y + e, f, INK[age < 0.4 ? 5 : age < 0.7 ? 3 : 1]); }
    const cx = N / 2 + Math.round(Math.sin(t * 6.283) * 1.2), cy = N - 29 - (Math.sin(t * 12.566) > 0.4 ? 1 : 0), R = 22, ink = [52, 18, 6];
    for (let y = -R - 1; y <= R + 1; y++) for (let x = -R - 1; x <= R + 1; x++) { const d = Math.hypot(x, y); if (d > R + 0.5) continue; const lit = y * 0.75 + d * 0.32 + (noise((x + 40) / 7, f, F, 8) - 0.5) * 9, l = -x * 0.5 - y * 0.8; put(cx + x, cy + y, f, d > R - 1 ? [142, 50, 4] : lit > 17.5 ? [255, 122, 14] : lit > 11 ? [255, 172, 20] : l > 15 && d < R - 3 ? [255, 254, 206] : [255, 222, 44]); }
    for (const s of [-1, 1]) for (let y = -6; y <= 5; y++) for (let x = -3; x <= 3; x++) if ((x / 2.8) ** 2 + ((y + 0.5) / 5.6) ** 2 <= 1) put(cx + s * 7.5 + x, cy - 5 + y, f, x === -1 && y < -2 ? [255, 255, 255] : ink);
    for (let a = 0.1; a <= Math.PI - 0.1; a += 0.02) for (const r of [12.4, 13.2, 14]) put(cx + Math.round(Math.cos(a) * r), cy + 1 + Math.round(Math.sin(a) * r * 0.84), f, ink);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) fire(front, x, y, f, 0.2, 0.55);
  }
  g.putImageData(im, 0, 0); const s = Object.assign(document.createElement("canvas"), { width: N * 2, height: N * 2 }), h = s.getContext("2d"); h.imageSmoothingEnabled = false; h.drawImage(c, 3 * N, 0, N, N, 0, 0, N * 2, N * 2); return [c.toDataURL("image/png"), s.toDataURL("image/png")];
}); for (const [name, url] of [["streak-loop", loop], ["streak", one]]) fs.writeFileSync(`${O}/${name}.png`, Buffer.from(url.split(",")[1], "base64"));
await b.close(); process.exit(0);
