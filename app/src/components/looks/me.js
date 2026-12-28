// The picture of you that you can share: your avatar in its own place, your status and sticker, your name, and how you've done.
import { thing } from "../../../../engine/looks.js";
import { DIM, SF, TEXT } from "../../constants/theme";
import { cutOf, onOf, partsOf } from "../common/Face";
import { FLAME, LOOKS } from "../common/Status";
import { drawName } from "../common/Wordmark";
import { placeOf } from "./Room";

export const W = 1080,
  H = 1350;
const X = 40,
  IN = 1000,
  TALL = 890,
  FIG = 800,
  EDGE = 76; // the window onto the place, and how big the figure stands in it
const load = src =>
  new Promise(r => {
    const i = new Image();
    i.onload = () => r(i);
    i.onerror = () => r(null);
    i.src = src;
  });
/** A sticker that's on the page, as a picture: its layers in one, since the first holds the colors of the rest. el: what <Sticker> drew. */
const lift = el => {
  const [under, ...over] = el?.querySelectorAll("svg") ?? [];
  if (!under) return null;
  const s = under.cloneNode(true);
  for (const o of over) s.append(...o.cloneNode(true).childNodes);
  const [, , w, h] = s.getAttribute("viewBox").split(" ").map(Number);
  s.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  s.setAttribute("width", w * 3);
  s.setAttribute("height", h * 3);
  s.querySelectorAll(".twinkle").forEach((p, i) => i % 3 !== 1 && p.remove());
  return load("data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(s)));
};

/** Everything that's in it, loaded. wear: { pic, hat, line, sticker, … }, with a pic. sticker: the element it's drawn in. */
export async function artOf(wear, sticker) {
  const line = wear.line && thing("line", wear.line),
    look = line && LOOKS[line.look],
    strip = async s => ({ ...s, im: await load(s.src) });
  const [place, figure, paper, sky] = await Promise.all([
    load(placeOf(wear.pic)),
    Promise.all([cutOf(wear.pic, onOf(wear)), ...onOf(wear).flatMap(x => partsOf(x, wear.pic))].map(strip)),
    lift(sticker),
    look?.sky ? load(`/looks/sky-${line.look}.webp`) : null,
    document.fonts?.ready,
  ]);
  return { place, figure: figure.filter(s => s.im), paper, line, look, sky };
}

/** The status, on its pill. It hangs over the window's bottom edge. */
function pill(c, { line, look, sky }, x, y, h) {
  c.font = `720 ${h * 0.5}px ${SF}`;
  const w = c.measureText(line.text).width + h * 0.84,
    fire = line.look === "fire",
    box = () => {
      c.beginPath();
      c.roundRect(x, y, w, h, h * 0.36);
    };
  if (fire)
    for (const [tall, dx, flip, inks] of [
      [0.95, 0, 1, ["#ffb52e", "#ff5a12", "#c92a08"]],
      [0.62, 0.06, -1, ["#fff0a0", "#ffc53a", "#ff7a16"]],
    ]) {
      const g = c.createLinearGradient(0, 0, 0, 40);
      inks.forEach((k, i) => g.addColorStop(i / 2, k));
      c.save();
      c.translate(x + w * (flip > 0 ? 0.02 + dx : 0.98 - dx), y + h * 0.36 - h * tall);
      c.scale((flip * w * (0.96 - dx * 2)) / 100, (h * tall) / 40);
      c.fillStyle = g;
      c.fill(new Path2D(FLAME));
      c.restore();
    }
  const inks = (look.bg ?? "#17251e").match(/#[0-9a-f]{3,6}/g),
    across = line.look === "holo",
    g = c.createLinearGradient(x, y, across ? x + w : x, across ? y : y + h);
  inks.forEach((k, i) => g.addColorStop(inks.length > 1 ? i / (inks.length - 1) : 0, k));
  box();
  c.fillStyle = g;
  c.fill();
  if (sky) {
    const n = look.sky,
      s = sky.width / n,
      k = Math.max(w / s, h / sky.height);
    c.save();
    c.clip();
    c.drawImage(sky, 0, 0, s, sky.height, x + (w - s * k) / 2, y + (h - sky.height * k) / 2, s * k, sky.height * k);
    c.restore();
  }
  if (look.gloss) {
    const s = c.createLinearGradient(0, y + 5, 0, y + h * 0.36);
    s.addColorStop(0, "rgba(255,255,255,.75)");
    s.addColorStop(1, "rgba(255,255,255,.05)");
    c.beginPath();
    c.roundRect(x + h * 0.3, y + 6, w - h * 0.6, h * 0.3, 99);
    c.fillStyle = s;
    c.fill();
  }
  if (look.rim) {
    box();
    c.lineWidth = 4;
    c.strokeStyle = look.rim;
    c.stroke();
  }
  c.save();
  if (sky && !look.glow) {
    c.shadowColor = "rgba(0,0,20,.8)";
    c.shadowBlur = 12;
    c.shadowOffsetY = 2;
  }
  c.fillStyle = look.ink ?? "#fff";
  c.textAlign = "left";
  c.textBaseline = "middle";
  c.fillText(line.text, x + h * 0.42, y + h * 0.52);
  c.restore();
}

/** All of it. facts: [[number, what it counts], …]. t: ms since it opened, for the one that moves; left out, everybody looks at you. */
export function paint(c, art, name, facts, t) {
  c.fillStyle = "#fff";
  c.fillRect(0, 0, W, H);
  c.imageSmoothingQuality = "high";
  c.textBaseline = "alphabetic";
  c.save();
  c.beginPath();
  c.roundRect(X, X, IN, TALL, 64);
  c.clip();
  c.fillStyle = "#4f9df0";
  c.fillRect(X, X, IN, TALL);
  const cx = W / 2,
    cy = X + TALL / 2 + 26,
    k = Math.max(FIG / 480, IN / 1344, (TALL + 60) / 1152);
  if (art.place) c.drawImage(art.place, cx - 672 * k, cy - 576 * k, 1344 * k, 1152 * k);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, "rgba(8,24,20,.5)");
  g.addColorStop(1, "rgba(8,24,20,0)");
  c.save();
  c.translate(cx, cy + FIG * 0.385);
  c.scale(FIG * 0.3, FIG * 0.075);
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, 1, 0, 7);
  c.fill();
  c.restore();
  for (const s of art.figure) {
    const n = s.frames,
      w = s.im.width / n,
      f = ((s.at % n) + (t && !s.still && s.secs ? Math.floor((t / 1000 / s.secs) * n) : 0)) % n;
    c.drawImage(s.im, f * w, 0, w, s.im.height, cx - FIG / 2, cy - FIG / 2, FIG, FIG);
  }
  c.shadowColor = "rgba(0,30,60,.35)";
  c.shadowBlur = 18;
  drawName(c, X + 40, X + 34, 62, "#fff");
  c.font = `600 32px ${SF}`;
  c.fillStyle = "#fff";
  c.textAlign = "right";
  c.fillText("Testnet", W - X - 42, X + 82);
  c.restore();
  if (art.paper) {
    const p = art.paper,
      w = Math.min(300, (230 * p.width) / p.height),
      h = (w * p.height) / p.width;
    c.save();
    c.translate(X + 34 + w / 2, X + TALL * 0.6);
    c.rotate(-0.14);
    c.drawImage(p, -w / 2, -h / 2, w, h);
    c.restore();
  }
  if (art.line) pill(c, art, EDGE, X + TALL - 46, 84);
  let z = 84;
  c.textAlign = "left";
  c.fillStyle = TEXT;
  c.letterSpacing = "-3px";
  const set = () => {
    c.font = `800 ${z}px ${SF}`;
  };
  set();
  const room = W - 2 * EDGE,
    wide = c.measureText(name).width;
  if (wide > room) {
    z *= room / wide;
    set();
  }
  c.fillText(name, EDGE, 1090);
  c.letterSpacing = "0px";
  facts.forEach(([n, what], i) => {
    const x = EDGE + i * (room / 3);
    c.font = `760 58px ${SF}`;
    c.fillStyle = TEXT;
    c.fillText(String(n), x, 1212);
    c.font = `550 34px ${SF}`;
    c.fillStyle = DIM;
    c.fillText(what, x, 1264);
  });
}
