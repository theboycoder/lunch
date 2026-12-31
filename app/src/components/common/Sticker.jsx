import { useId } from "react";
import { useReducedMotion } from "motion/react";
import { BRAND } from "../../constants/theme";
import { GLYPHS } from "./Wordmark";

// A sticker in lunch's own lettering: the logo's thick strokes, cut out with a coloured edge, something round stuck on beside the words, and a tag across it.
const MINT = "#a6f4c0",
  SIDE = "#5fbf83";

// The ones from packs. The rarer it is the louder it gets: bright ink, then glitter that flickers like an old GIF, then gold and rainbow chrome.
// ink: the letters, from top to bottom. line: a thin dark edge that keeps them easy to read. sheet and rim: the paper, and what it's cut out with.
const SKINS = {
  pink: { ink: ["#ff8cc6", "#ff2e93"], line: "#8f0d50", sheet: "#fff", rim: "#ff2e93" },
  blue: { ink: ["#7cd0ff", "#0a8bff"], line: "#083f86", sheet: "#fff", rim: "#0a8bff" },
  orange: { ink: ["#ffc15c", "#ff6a13"], line: "#8a2f00", sheet: "#fff", rim: "#ff6a13" },
  purple: { ink: ["#c9a0ff", "#7c35ff"], line: "#36108a", sheet: "#fff", rim: "#7c35ff" },
  red: { ink: ["#ff8a80", "#e8182f"], line: "#7a0614", sheet: "#fff", rim: "#e8182f" },
  lime: { ink: ["#d3f75a", "#5fc400"], line: "#1f5a00", sheet: "#fff", rim: "#5fc400" },
  fire: { ink: ["#ffe45c", "#ff9a1f", "#f2410c"], line: "#5a1200", sheet: "#fff", rim: "#2b0d06" },
  pinkglitter: {
    glitter: ["#ff2e93", "#ff62b0", "#d9107a", "#ffb3da", "#ffffff"],
    line: "#6d0540",
    sheet: "#ffe3f2",
    rim: "#ff2e93",
    twinkle: "#fff",
  },
  blueglitter: {
    glitter: ["#1f7bff", "#4aa8ff", "#0b55d9", "#a9dcff", "#ffffff"],
    line: "#052a70",
    sheet: "#dff1ff",
    rim: "#1f7bff",
    twinkle: "#fff",
  },
  silver: {
    glitter: ["#9aa6bd", "#c3ccdc", "#7683a0", "#eef3fb", "#ffffff"],
    line: "#1d2740",
    sheet: "#2b3757",
    rim: "#c3ccdc",
    twinkle: "#fff",
  },
  purpleglitter: {
    glitter: ["#8a3bff", "#b06bff", "#6413de", "#e0c4ff", "#ffffff"],
    line: "#2c0673",
    sheet: "#f0e4ff",
    rim: "#8a3bff",
    twinkle: "#fff",
  },
  party: {
    glitter: ["#ff3f9e", "#ffb11f", "#22b8ff", "#8a4bff", "#2fd16b", "#ffffff"],
    line: "#1a1440",
    sheet: "#1a1440",
    rim: "#ff7cc4",
    twinkle: "#fff",
  },
  diva: {
    glitter: ["#ff2e93", "#ff62b0", "#d9107a", "#ffb3da", "#ffffff"],
    line: "#6d0540",
    sheet: "#fff",
    rim: ["#fff3a8", "#ffc21a", "#b87400", "#ffe066"],
    twinkle: "#fff6c8",
  },
  gold: {
    ink: ["#fffbd6", "#ffe066", "#ffc21a", "#a86400", "#ffd84d", "#fff0a3"],
    line: "#4a2800",
    sheet: "#4a2800",
    rim: ["#fff3a8", "#ffc21a", "#a86400", "#ffe066"],
    twinkle: "#fff",
  },
  holo: {
    ink: ["#ff8ae2", "#ffd98a", "#9dffc4", "#7fd4ff", "#cda6ff", "#ff8ae2"],
    line: "#1c1246",
    sheet: "#1c1246",
    rim: ["#ff8ae2", "#ffd98a", "#9dffc4", "#7fd4ff", "#cda6ff", "#ff8ae2"],
    runs: true,
    twinkle: "#fff",
  },
};
const tiles = {};
/** A little square of glitter in these colors: the first few are most of it, the last ones only catch the light. */
const glitterOf = colors =>
  (tiles[colors] ??= (() => {
    const c = Object.assign(document.createElement("canvas"), { width: 26, height: 26 }),
      g = c.getContext("2d");
    let s = 9;
    const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 676; i++) {
      g.fillStyle = colors[Math.floor(r() ** 1.55 * colors.length)];
      g.fillRect(i % 26, (i / 26) | 0, 1, 1);
    }
    return c.toDataURL();
  })());
// A twinkle in square pixels, the way they were drawn on web pages in 2004: a dot, a cross, a bigger cross, and gone.
const PX = [
  "M-1-1h2v2h-2z",
  "M-1-3h2v2h2v2h-2v2h-2v-2h-2v-2h2z",
  "M-1-7h2v4h2v2h4v2h-4v2h-2v4h-2v-4h-2v-2h-4v-2h4v-2h2z",
];
const Twinkle = ({ x, y, s, at, ink }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill={ink}>
    {PX.map((d, i) => (
      <path key={i} d={d} className="twinkle" style={{ animationDelay: `${at + i * 0.13}s` }} />
    ))}
  </g>
);

/** Only what can be drawn: the letters are small ones, and not every letter has been. */
const drawable = word => [...word.toLowerCase()].filter(c => GLYPHS[c]).join("");
const widthOf = word => [...word].reduce((w, c) => w + GLYPHS[c][0], 0);
/** lines: what it says, two short words. fat: how thick the letters are. lead: from one line to the next. tag: a few more characters, on a block across the corner. ball: something round, given its size. inks: a colour for each line. day: for a pale card, with a dark edge instead of a mint one. skin: one of SKINS, for the rarer ones from packs. off: before the tag has been slapped on. width: how wide it's drawn, or less if it would get taller than high. */
export default function Sticker({
  lines: says,
  tag,
  ball,
  inks,
  off,
  day,
  skin,
  width: room = 240,
  high = Infinity,
  tilt = -4,
  fat: FAT = 12,
  lead: LEAD = 68,
  style,
}) {
  const key = "k" + useId().replace(/\W/g, ""),
    S = SKINS[skin],
    calm = useReducedMotion(),
    FACE = S ? `url(#${key})` : BRAND,
    SHEET = S?.sheet ?? "#fff",
    EDGE = S ? (Array.isArray(S.rim) ? `url(#${key}r)` : S.rim) : day ? BRAND : MINT;
  const stops = (list, id, runs) => (
    <linearGradient
      id={id}
      gradientUnits="userSpaceOnUse"
      x1="0"
      y1="-4"
      x2={runs ? 90 : 0}
      y2="64"
      spreadMethod={runs ? "repeat" : "pad"}
    >
      {list.map((c, i) => (
        <stop key={i} offset={i / (list.length - 1)} stopColor={c} />
      ))}
      {runs && !calm && (
        <animateTransform
          attributeName="gradientTransform"
          type="translate"
          from="0 0"
          to="90 68"
          dur="2.6s"
          repeatCount="indefinite"
        />
      )}
    </linearGradient>
  );
  const lines = says.map(drawable),
    wide = Math.max(...lines.map(widthOf)),
    last = widthOf(lines.at(-1)),
    R = 30,
    PAPER = FAT + 17,
    RIM = FAT + 30,
    W = Math.max(wide, last + (ball ? 2 * R - 2 : 0)) + 8,
    IN = Math.max(
      0,
      (W - 6 - last - (ball ? 2 * R : 0)) / 2,
    ) /* the last line and what's beside it, centred under the one above */,
    H = 60 + LEAD * (lines.length - 1),
    pad = 30,
    box = `${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}`,
    k = Math.min(room / (W + 2 * pad), high / (H + 2 * pad)),
    width = (W + 2 * pad) * k;
  const cx = IN + last + R + 3,
    cy = H - 27,
    words = (stroke, ink) => (
      <g fill="none" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
        {lines.map((word, l) => {
          let x = 4 + (l && l === lines.length - 1 ? IN : 0);
          return (
            <g
              key={l}
              stroke={ink ?? inks?.[l] ?? FACE}
              style={{ transition: "stroke .3s" }}
              transform={`translate(0 ${l * LEAD})`}
            >
              {[...word].map((c, i) => {
                const [adv, d, lean, lift] = GLYPHS[c],
                  at = x;
                x += adv;
                return d && <path key={i} d={d} transform={`translate(${at} ${lift}) rotate(${lean} ${adv / 2} 42)`} />;
              })}
            </g>
          );
        })}
      </g>
    );
  const tw = tag ? 20 + tag.length * 10.5 : 0,
    low = LEAD > 55 ? (ball ? 12 : 22) : 4 /* clear of the words */,
    block = { x: -tw / 2, y: -14, width: tw, height: 28, rx: 8 },
    spot = `translate(${W - tw / 2 + 14} ${H + low}) rotate(-7) skewX(-10)`;
  const edge = (more, ink) => (
    <>
      <g>{words(more, ink)}</g>
      {ball && <circle cx={cx} cy={cy} r={R + (more - FAT) / 2 - 1} fill={ink} />}
      {tag && (
        <g transform={spot}>
          <g style={slap}>
            <rect {...block} height={34} fill={ink} stroke={ink} strokeWidth={more - FAT} strokeLinejoin="round" />
          </g>
        </g>
      )}
    </>
  );
  const slap = {
    transform: off ? "scale(0)" : "none",
    transition: off ? "none" : "transform .34s cubic-bezier(.3,1.5,.5,1)",
  };
  const layer = { position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" };
  return (
    <span
      aria-hidden="true"
      style={{
        position: "relative",
        display: "block",
        width,
        height: (H + 2 * pad) * k,
        flexShrink: 0,
        transform: `rotate(${tilt}deg)`,
        ...style,
      }}
    >
      <svg viewBox={box} style={layer}>
        {S && (
          <defs>
            {S.ink && stops(S.ink, key, S.runs)}
            {Array.isArray(S.rim) && stops(S.rim, key + "r", S.runs)}
            {S.glitter && (
              <pattern id={key} patternUnits="userSpaceOnUse" width="78" height="78">
                <image href={glitterOf(S.glitter)} width="78" height="78" style={{ imageRendering: "pixelated" }} />
                {!calm && (
                  <animateTransform
                    attributeName="patternTransform"
                    type="translate"
                    calcMode="discrete"
                    values="0 0;27 51;60 18;12 36"
                    dur=".56s"
                    repeatCount="indefinite"
                  />
                )}
              </pattern>
            )}
          </defs>
        )}
        {edge(RIM, EDGE)}
        {edge(PAPER, SHEET)}
      </svg>
      {ball && (
        <span style={{ position: "absolute", left: (cx - R + pad) * k, top: (cy - R + pad) * k }}>
          {ball(2 * R * k)}
        </span>
      )}
      <svg viewBox={box} style={layer}>
        {S && words(FAT + 7, S.line)}
        {words(FAT)}
        {S?.twinkle &&
          [
            [0.06, 0.12, 2.3, 0],
            [0.93, 0.3, 1.8, 0.5],
            [0.5, 0.96, 1.6, 0.95],
            [0.72, 0.02, 1.4, 1.3],
          ].map(([x, y, s, at]) => <Twinkle key={x} x={x * W} y={y * H} s={s} at={at} ink={S.twinkle} />)}
        {tag && (
          <g transform={spot}>
            <g style={slap}>
              {Array.from({ length: 7 }, (_, i) => (
                <rect key={i} {...block} x={block.x + (6 - i) * 0.5} y={block.y + 6 - i} fill={i < 6 ? SIDE : MINT} />
              ))}
              <text
                y="6.5"
                textAnchor="middle"
                fill={BRAND}
                style={{ font: "850 18px Intern, sans-serif", letterSpacing: "-0.02em" }}
              >
                {tag}
              </text>
            </g>
          </g>
        )}
      </svg>
    </span>
  );
}
