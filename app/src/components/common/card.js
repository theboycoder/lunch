// The picture you get when a call or a trade ends: the way the price went as one fat sticker, the coin at its tip. On a win somebody takes a bite.
import { BRAND, NIGHT, SF } from "../../constants/theme";
import { ASSET_LOGO, COINS, XLM_LOGO } from "../../constants/config";
import { drawName } from "./Wordmark";

export const W = 1080,
  H = 1350; // as it's shared; on screen it's the same picture, smaller
const EDGE = 72,
  R = 118,
  WHITE = 20,
  RIM = 13; // the coin, the sticker's paper edge and the line round that
const COIN = { btc: [ASSET_LOGO, "#f7a01b"], xlm: [XLM_LOGO, "#17181a"], hype: [COINS.HYPE.logo, "#0f3933"] };
const WON = {
    paper: "#bff3d1",
    ink: BRAND,
    soft: "#3f6b52",
    line: "#5fbf83",
    rim: BRAND,
    dot: "36,92,60",
    tag: NIGHT.number,
  },
  LOST = {
    paper: "#eeeef1",
    ink: "#26262b",
    soft: "#5f5f69",
    line: "#d98a84",
    rim: "#4a4a52",
    dot: "60,60,70",
    tag: "#fff",
  };
const cash = n => "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** What was made or lost, against what went in: "+46%", "-2.4%". */
export const pctOf = (made, put) => {
  const n = Math.abs((made / put) * 100);
  return n < 0.05
    ? "0%"
    : `${made < 0 ? "-" : "+"}${n >= 100 ? Math.round(n).toLocaleString("en-US") : n.toFixed(1).replace(/\.0$/, "")}%`;
};

const sheet = (w, h, f) => {
  const l = Object.assign(document.createElement("canvas"), { width: w, height: h });
  f(l.getContext("2d"));
  return l;
};
const disc = (c, x, y, r, ink) => {
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = ink;
  c.fill();
};
const pill = (c, x, y, w, h, r, ink) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = ink;
  c.fill();
};
const MOUTH = [
  [[0.4, -1.02, 0.27]],
  [
    [0.72, -0.78, 0.33],
    [0.95, -0.95, 0.4],
  ],
  [[1, -0.48, 0.3]],
]; // three chomps, as parts of the coin
const CRUMBS = [
  [1.02, -1.0, 0.13, 0.4],
  [1.36, -0.68, 0.09, 1],
  [0.74, -1.36, 0.08, 0.1],
  [1.3, -1.2, 0.06, 2],
];

/** Everything that's the same on every frame, drawn once: the paper, and the coin before and after each chomp. big: how large the coin is. */
export async function artOf(coin, won, big = 1) {
  const look = won ? WON : LOST,
    r = R * big,
    pad = Math.ceil((WHITE + RIM + 4) * Math.sqrt(big)),
    n = 2 * (r + pad),
    o = n / 2,
    white = WHITE * Math.sqrt(big),
    rim = white + RIM * Math.sqrt(big),
    [src, crumb] = COIN[coin];
  const logo = new Image();
  logo.src = src;
  await logo.decode().catch(() => {});
  const eaten = (l, bites) => {
    l.globalCompositeOperation = "destination-out";
    for (const [x, y, q] of MOUTH.slice(0, bites).flat()) disc(l, o + x * r, o + y * r, q * r, "#000");
    l.globalCompositeOperation = "source-over";
  };
  const states = [0, 1, 2, 3].map(bites => {
    const flat = ink =>
        sheet(n, n, l => {
          disc(l, o, o, r, ink);
          eaten(l, bites);
        }),
      grown = (ink, by) =>
        sheet(n, n, l => {
          const f = flat(ink);
          for (let i = 0; i < 60; i++)
            l.drawImage(f, Math.cos((i / 60) * 6.2832) * by, Math.sin((i / 60) * 6.2832) * by);
        });
    return {
      rim: grown(look.rim, rim),
      white: grown("#fff", white),
      face: sheet(n, n, l => {
        l.save();
        l.beginPath();
        l.arc(o, o, r, 0, 7);
        l.clip();
        l.drawImage(logo, o - r, o - r, 2 * r, 2 * r);
        l.restore();
        eaten(l, bites);
      }),
    };
  });
  const paper = sheet(W, H, c => {
    c.fillStyle = look.paper;
    c.fillRect(0, 0, W, H);
    for (let j = 0; j < 34; j++)
      for (let i = 0; i < 28; i++) disc(c, i * 40 + (j % 2) * 20, 560 + j * 40, 1 + j * 0.42, `rgba(${look.dot},.085)`);
  });
  return { look, r, o, white, states, paper, crumb, big };
}

/** The line in ten steps, each the average of its stretch, so it's the same shape without the noise. The two ends are exact. */
function pathOf(line, entry) {
  const [t0, t1] = [line[0][0], line.at(-1)[0]],
    N = 10,
    pts = [line[0]];
  for (let i = 1; i < N - 1; i++) {
    const l = line.filter(
      ([t]) => t >= t0 + ((t1 - t0) * (i - 0.5)) / (N - 1) && t < t0 + ((t1 - t0) * (i + 0.5)) / (N - 1),
    );
    if (l.length) pts.push([t0 + ((t1 - t0) * i) / (N - 1), l.reduce((s, p) => s + p[1], 0) / l.length]);
  }
  pts.push(line.at(-1));
  const vs = pts.map(p => p[1]),
    lo = Math.min(...vs),
    hi = Math.max(...vs),
    span = Math.max(hi - lo, Math.abs(entry) * 0.0002, 1e-9),
    mid = (hi + lo) / 2;
  return pts.map(([t, v]) => [150 + (t1 > t0 ? (t - t0) / (t1 - t0) : 1) * 660, 888 - ((v - mid) / span) * 290]);
}

/** The whole picture. k: how much of the line is drawn, 0 to 1. bite: how far the biting has got, 0 to 1. */
export function paint(c, r, art, k = 1, bite = 1) {
  const { look } = art,
    won = r.amount > 0,
    text = (s, x, y, w, z, ink, a = "left") => {
      c.font = `${w} ${z}px ${SF}`;
      c.textAlign = a;
      c.fillStyle = ink;
      c.fillText(s, x, y);
      return c.measureText(s).width;
    };
  c.drawImage(art.paper, 0, 0);
  c.textBaseline = "alphabetic";
  c.lineCap = c.lineJoin = "round";
  drawName(c, EDGE - 2, 62, 72, look.ink);
  text("Testnet", W - EDGE, 118, 550, 34, look.soft, "right");
  // The number is as big as it fits, so a huge one is smaller instead of cut off. Its size is set by where it ends up, not by the count on the way.
  const sign = won ? "+" : r.amount < 0 ? "-" : "";
  let z = 236;
  const spaced = () => {
    c.font = `800 ${z}px ${SF}`;
    c.letterSpacing = -z * 0.045 + "px";
  };
  spaced();
  const wide = c.measureText(sign + cash(r.amount)).width;
  if (wide > W - 2 * EDGE) {
    z *= (W - 2 * EDGE) / wide;
    spaced();
  }
  c.textAlign = "left";
  c.fillStyle = look.ink;
  c.fillText(
    (Math.abs(r.amount * k) < 0.005 ? "" : sign) + cash(r.amount * k),
    EDGE - z * 0.06,
    376 - (236 - z) * 0.16,
  );
  c.letterSpacing = "0px";
  const pct = pctOf(r.amount, r.put);
  c.font = `750 42px ${SF}`;
  const tag = c.measureText(pct).width + 44;
  pill(c, EDGE, 432, tag, 68, 34, look.ink);
  text(pct, EDGE + tag / 2, 481, 750, 42, look.tag, "center");
  c.font = `650 44px ${SF}`;
  const room = W - EDGE * 2 - tag - 22,
    size = Math.min(44, (44 * room) / c.measureText(r.title).width);
  text(r.title, EDGE + tag + 22, 481, 650, size, look.ink);
  if (r.note) text(r.note, EDGE, 552, 550, 36, look.soft);

  const stage = won ? Math.min(3, Math.floor(bite * 3.999)) : 0,
    s = art.states[stage];
  let tip = [540, 880],
    line = null;
  if (r.line?.length > 1) {
    const P = pathOf(r.line, r.entry),
      far = P[0][0] + (P.at(-1)[0] - P[0][0]) * k,
      on = P.filter(p => p[0] <= far),
      next = P[on.length],
      last = on.at(-1);
    if (next) {
      const f = (far - last[0]) / (next[0] - last[0]);
      on.push([far, last[1] + (next[1] - last[1]) * f]);
    }
    tip = on.at(-1);
    line = (w, ink) => {
      c.beginPath();
      c.moveTo(...on[0]);
      for (let i = 1; i < on.length - 1; i++)
        c.quadraticCurveTo(...on[i], (on[i][0] + on[i + 1][0]) / 2, (on[i][1] + on[i + 1][1]) / 2);
      c.lineTo(...tip);
      c.lineWidth = w;
      c.strokeStyle = ink;
      c.stroke();
    };
  }
  const put = (im, turn = 0) => {
    c.save();
    c.translate(...tip);
    c.rotate(turn);
    c.drawImage(im, -art.o, -art.o);
    c.restore();
  };
  if (line) {
    c.save();
    c.translate(0, 14);
    c.globalAlpha = 0.14;
    line(118, look.rim);
    c.restore();
    line(112, look.rim);
  }
  put(s.rim);
  line?.(88, "#fff");
  put(s.white);
  line?.(46, look.line);
  put(s.white);
  put(s.face, (k - 1) * 7.5); // it rolls up the line, and is upright when it gets there
  if (stage)
    for (const [i, [x, y, q, turn]] of CRUMBS.entries()) {
      const e = Math.min(1, Math.max(0, (bite * 1.25 - 0.22 - i * 0.05) * 1.6)),
        out = 1 - (1 - e) ** 3;
      if (!e) continue;
      c.save();
      c.translate(tip[0] + (0.72 + (x - 0.72) * out) * art.r, tip[1] + (-0.72 + (y + 0.72) * out) * art.r);
      c.rotate(turn * (1 + (1 - out) * 3));
      c.scale(out, out);
      const a = q * art.r;
      for (const [g, ink] of [
        [art.white * 0.42 + 6, look.rim],
        [art.white * 0.42, "#fff"],
        [0, art.crumb],
      ])
        pill(c, -a - g, -a * 0.8 - g, 2 * a + 2 * g, 1.6 * a + 2 * g, a * 0.7 + g * 0.6, ink);
      c.restore();
    }
  text(r.fromLabel, EDGE, 1238, 550, 32, look.soft);
  text(r.from, EDGE, 1288, 700, 44, look.ink);
  text(r.toLabel, W - EDGE, 1238, 550, 32, look.soft, "right");
  text(r.to, W - EDGE, 1288, 700, 44, look.ink, "right");
  if (r.after > 0.005 && r.after !== true) {
    text("Fees", W / 2, 1238, 550, 32, look.soft, "center");
    text(cash(r.after), W / 2, 1288, 700, 44, look.ink, "center");
  }
}
