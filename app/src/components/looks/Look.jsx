import { useEffect, useState } from "react";
import { KINDS, oneIn, thing } from "../../../../engine/looks.js";
import { BRAND, BRAND_TINT, CARD, CARD2, DIM, MUTED, SF, TEXT } from "../../constants/theme";
import { wearLook } from "../../contracts/api";
import { useMine } from "../../hooks/useLooks";
import { haptic } from "../../utils";
import { sfxPick } from "../../utils/sfx";
import Busy from "../common/Busy";
import { Pic, plainOf } from "../common/Face";
import { toast } from "../common/Toast";
import Room, { Figure, ready } from "./Room";
import Thing from "./Thing";
import { ALL as EARN, collected, near, One, Task, togo } from "../agents/Stickers";

const TABS = [
    ["Collectibles", ["pic"], 3],
    ["Accessories", ["hat", "shades", "mouth", "hand"], 3],
    ["Status", ["line"], 2],
    ["Sticker", ["sticker"], 3],
  ],
  WIDE = { pic: 62, hat: 68, shades: 72, mouth: 50, hand: 50, line: 136, sticker: 92 };
const None = () => (
  <svg
    width="26"
    height="26"
    viewBox="0 0 24 24"
    fill="none"
    stroke={DIM}
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="8.5" />
    <path d="M6.2 17.8 17.8 6.2" />
  </svg>
);

const SHEET = "min(57%, 440px)",
  STAGE = { top: "10px", bottom: `calc(${SHEET} + 6px)`, over: "40px", max: 400 }; // the figure stands above the sheet
/** Dressing up. You're on top and whatever you tap goes on you right there, each thing in its own place, so a hat, shades and a cig all stay on; tap one again and it comes off. What you don't have yet can be tried on too, but only a pack gives it to you.
 *  onPack: opens one. start: the kind of thing to open on. agents: yours, for the stickers they won and can still win, shown beside the ones from packs. onWon(k): opens one of those. */
const NOBODY = { own: [], wear: {} };
export default function Look({ me, all, start, agents, onWon, onPack, onClose, z }) {
  const [its, keep] = useMine(me?.address),
    mine = me ? its : NOBODY,
    [draft, setDraft] = useState(null),
    [trying, setTrying] = useState(null),
    [tab, setTab] = useState(() =>
      Math.max(
        0,
        TABS.findIndex(([, kinds]) => kinds.includes(start)),
      ),
    ),
    [saving, setSaving] = useState(false);
  const own = mine?.own ?? [],
    wear = draft ?? mine?.wear ?? {},
    shown = trying ? { ...wear, [trying.kind]: trying.id } : wear,
    plain = plainOf(me?.address),
    [, kinds, across] = TABS[tab],
    id = shown.pic ?? plain,
    [at, setAt] = useState(id);
  useEffect(() => {
    let on = true;
    ready(id).then(() => on && setAt(id));
    return () => {
      on = false;
    };
  }, [id]);
  const change = mine
      ? Object.fromEntries(
          Object.keys(KINDS)
            .filter(k => (wear[k] ?? null) !== (mine.wear[k] ?? null))
            .map(k => [k, wear[k] ?? null]),
        )
      : {},
    changed = Object.keys(change).length > 0;
  const list = mine
      ? [
          { id: null, has: true, name: tab ? "Nothing" : "Plain" },
          ...kinds
            .flatMap(kind =>
              KINDS[kind].map(it => ({
                ...it,
                kind,
                has: own.includes(`${kind}:${it.id}`),
                odds: oneIn(kind, it.id, own, !me || mine.ready ? "free" : "paid" /* the next pack they'd open */),
              })),
            )
            .sort((a, b) => b.has - a.has || a.tier - b.tier),
        ]
      : [],
    bare = kinds.every(k => !shown[k]),
    named = tab < 2,
    tall = named ? 118 : tab === 2 ? 76 : 98; // a status or a sticker says what it is

  function tap(it) {
    const { kind, id } = it,
      off = id && shown[kind] === id;
    haptic.select();
    sfxPick(off || !id ? "down" : "up");
    if (!it.has) return setTrying(off ? null : { kind, id });
    if (!id || trying?.kind === kind) setTrying(null);
    const next = { ...wear };
    if (!id) kinds.forEach(k => delete next[k]);
    else if (off) delete next[kind];
    else next[kind] = id;
    setDraft(next);
  }
  async function save() {
    if (!changed) return onClose();
    setSaving(true);
    try {
      keep(await wearLook(change));
      haptic.success();
      onClose();
    } catch (e) {
      toast.error(e.message);
      setSaving(false);
    }
  }
  const btn = {
      flex: 1,
      minHeight: 54,
      border: "none",
      borderRadius: 999,
      background: BRAND,
      color: "#fff",
      fontFamily: SF,
      fontSize: 16.5,
      fontWeight: 700,
      letterSpacing: "-0.015em",
      whiteSpace: "nowrap",
      cursor: "pointer",
    },
    pack = trying && mine && !thing(trying.kind, trying.id).days && (all || mine.ready || mine.sells);
  const row = {
    gridColumn: "1 / -1",
    padding: "8px 4px 2px",
    fontFamily: SF,
    fontSize: 14,
    fontWeight: 650,
    color: DIM,
  };
  const got = collected(agents),
    far = near(agents),
    won = EARN.filter(s => got[s.k]),
    goals = togo(got, far),
    sticky = tab === 3 && !!agents;
  const earned = sticky && (
    <>
      {won.length > 0 && <span style={{ ...row, order: -4 }}>Won by your agents</span>}
      {won.map(s => (
        <button
          key={s.k}
          className="soft"
          aria-label={`${s.lines.join(" ")}. Earned`}
          onClick={() => {
            haptic.select();
            onWon(s.k);
          }}
          style={{
            order: -3,
            height: tall,
            display: "grid",
            placeItems: "center",
            minWidth: 0,
            padding: 2,
            border: "none",
            borderRadius: 20,
            background: CARD2,
            overflow: "hidden",
            cursor: "pointer",
          }}
        >
          <One s={s} got={got[s.k]} width={86} lean={-3} />
        </button>
      ))}
      {goals.length > 0 && <span style={{ ...row, order: -2 }}>Agent challenges</span>}
      {goals.map(s => (
        <span key={s.k} style={{ gridColumn: "1 / -1", order: -2 }}>
          <Task s={s} far={far[s.k]} onOpen={onWon} />
        </span>
      ))}
      <span style={{ ...row, order: -1 }}>From packs</span>
    </>
  );
  return (
    <Room id={at} label={all ? "What's inside" : "Your look"} onClose={onClose} z={z} stage={STAGE}>
      <div style={{ position: "relative", flex: 1, minHeight: 0, padding: `${STAGE.top} 0 6px` }}>
        <Figure id={at} wear={shown} signs max={STAGE.max} />
      </div>
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          height: SHEET,
          flexShrink: 0,
          borderRadius: "28px 28px 0 0",
          background: CARD,
        }}
      >
        <div role="tablist" style={{ display: "flex", gap: 2, padding: "12px 12px 10px" }}>
          {TABS.map(([name], i) => (
            <button
              key={name}
              role="tab"
              aria-selected={tab === i}
              onClick={() => {
                haptic.select();
                setTab(i);
              }}
              style={{
                flex: "1 1 auto",
                minHeight: 44,
                padding: "0 clamp(6px, 2vw, 12px)",
                border: "none",
                borderRadius: 999,
                background: tab === i ? BRAND_TINT : "none",
                color: tab === i ? BRAND : MUTED,
                fontFamily: SF,
                fontSize: "clamp(14px, 4vw, 15px)",
                fontWeight: 650,
                cursor: "pointer",
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div
          key={tab}
          className="hush"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            overscrollBehavior: "contain",
            display: "grid",
            gridTemplateColumns: `repeat(${across}, minmax(0,1fr))`,
            gap: 8,
            alignContent: "start",
            padding: "2px 16px 14px",
          }}
        >
          {list.map(it => {
            const on = it.id ? shown[it.kind] === it.id : bare;
            return (
              <button
                key={it.id ?? "none"}
                className="soft"
                aria-pressed={on}
                aria-label={
                  it.has ? it.name : `Try on ${it.name}, ${it.days ? `${it.days} day streak` : `1 in ${it.odds}`}`
                }
                onClick={() => tap(it)}
                style={{
                  height: tall,
                  display: "grid",
                  placeItems: "center",
                  alignContent: "center",
                  gap: 5,
                  minWidth: 0,
                  padding: 2,
                  border: "none",
                  borderRadius: 20,
                  background: CARD2,
                  boxShadow: on ? `inset 0 0 0 2.5px ${BRAND}` : "none",
                  overflow: "hidden",
                  fontFamily: SF,
                  cursor: "pointer",
                }}
              >
                <span style={{ display: "grid", placeItems: "center", opacity: it.has || on ? 1 : 0.5 }}>
                  {it.id ? (
                    <Thing kind={it.kind} it={it} w={WIDE[it.kind]} still={!it.has && !on} />
                  ) : !tab ? (
                    <Pic id={plain} size={WIDE.pic} />
                  ) : (
                    <None />
                  )}
                </span>
                <span style={{ fontSize: 13, fontWeight: 600, lineHeight: "16px", color: DIM, whiteSpace: "nowrap" }}>
                  {named && <span style={{ display: "block", color: TEXT, letterSpacing: "-0.01em" }}>{it.name}</span>}
                  {!it.has && (it.days ? `${it.days} day streak` : `1 in ${it.odds}`)}
                </span>
              </button>
            );
          })}
          {earned}
        </div>
        <div style={{ display: "flex", gap: 10, padding: "10px 16px calc(env(safe-area-inset-bottom, 0px) + 16px)" }}>
          {pack && (
            <button
              onClick={() => {
                haptic.light();
                onPack();
              }}
              style={{ ...btn, background: changed ? BRAND_TINT : BRAND, color: changed ? BRAND : "#fff" }}
            >
              {mine.ready ? "Open today's pack" : "Get a pack"}
            </button>
          )}
          {(!pack || changed) && (
            <button onClick={save} disabled={saving} style={{ ...btn, color: "#fff" }}>
              {saving ? <Busy>Saving</Busy> : changed ? "Save" : "Done"}
            </button>
          )}
        </div>
      </div>
      <span
        role="status"
        style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)", color: TEXT }}
      >
        {changed ? "Not saved yet" : ""}
      </span>
    </Room>
  );
}
