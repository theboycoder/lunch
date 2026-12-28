import { useEffect, useMemo, useState } from "react";
import Face from "../common/Face";
import Status, { Worn } from "../common/Status";
import Cast from "../looks/Cast";
import { PackRow } from "../looks/Pack";
import { BSOFT, CARD2, DIM, MUTED, SF, TEXT } from "../../constants/theme";
import { cache, getAgents } from "../../contracts/api";
import { AnimatePresence } from "motion/react";
import { Finished, InPlay, OpenList, useFinished, useWorth } from "../open/Open";
import { Past } from "../perps/Past";
import { Live } from "../perps/live";
import { signed, tone } from "../agents/AgentCard";
import { Book, collected, Shelf, useEarned } from "../agents/Stickers";
import { haptic } from "../../utils";
import { money } from "../social/CallRow";
import FadeIn from "../common/FadeIn";
import Segmented from "../common/Segmented";
import CopyBtn from "../common/CopyBtn";
import useWide from "../../hooks/useWide";

const DAY = 86400000, SPANS = [["1d", "1D", "today"], ["1w", "1W", "this week"], ["1m", "1M", "this month"], ["all", "All", "in all"]], cents = n => Math.round(n * 100) / 100;
const quiet = { minHeight: 40, padding: 0, border: "none", background: "none", fontFamily: SF, fontSize: 15, fontWeight: 600, color: MUTED, cursor: "pointer" };
const Head = ({ children, right }) => <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 44, margin: "26px 0 6px" }}><h2 style={{ fontSize: 20, fontWeight: 750, letterSpacing: "-0.03em", color: TEXT }}>{children}</h2>{right}</div>;

/** All you have, with the line your results drew under it, edge to edge. Slide along it and the number is what this stretch had made by then. done: newest first. */
function Money({ done, mobile, big, pad, ...of }) {
  const { all, today } = useWorth(of), dawn = new Date().setHours(0, 0, 0, 0), [span, setSpan] = useState(() => (done.some(p => p.closedAt >= dawn) ? "1d" : "all")), [at, setAt] = useState(null);
  const from = { "1d": dawn, "1w": Date.now() - 7 * DAY, "1m": Date.now() - 30 * DAY, all: 0 }[span], list = useMemo(() => done.filter(p => p.closedAt >= from).toReversed(), [done, span]); // eslint-disable-line react-hooks/exhaustive-deps
  const riding = cents(today - done.reduce((s, p) => s + (p.closedAt >= dawn ? p.pnl : 0), 0)), line = Math.abs(riding) >= 0.01 ? [...list.map(p => p.pnl), riding] : list.map(p => p.pnl), net = cents(line.reduce((s, x) => s + x, 0)), p = at && list[at.n - 1], shown = at ? cents(at.sum) : net;
  return (
    <section aria-label="Account value" style={{ fontVariantNumeric: "tabular-nums" }}>
      <div style={{ fontSize: big ? 76 : mobile ? 52 : 60, fontWeight: 780, letterSpacing: "-0.055em", lineHeight: 1.08, whiteSpace: "nowrap", color: at ? tone(shown) : TEXT }}>{at ? signed(shown) : <Live value={all} format={money} />}</div>
      <div style={{ minHeight: 22, marginTop: 5, fontSize: 16, fontWeight: 650, color: at ? DIM : tone(net) }}>{at ? <span style={{ fontWeight: 500 }}>{p ? <>{new Date(p.closedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}, <b style={{ fontWeight: 650, color: tone(p.pnl) }}>{signed(p.pnl)}</b></> : "With what's open now"}</span> : (done.length > 0 || net !== 0) && <>{signed(net)} <span style={{ fontWeight: 500, color: MUTED }}>{SPANS.find(([k]) => k === span)[2]}</span></>}</div>
      {/* Always a line: before the first result it's level, at what you have. */}
      <div style={{ marginTop: 6 }}><Past key={span} list={line} net={net} one="result" bare={!line.length} pad={pad} height={!line.length ? 120 : big ? 320 : mobile ? 150 : 200} least={Math.max(4, list.reduce((s, x) => s + x.amt, 0) / (list.length || 1) * 0.8)} onAt={setAt} /></div>
      {done.length > 0 && <div style={{ display: "flex", gap: 6 }}>{SPANS.map(([k, name]) => <button key={k} aria-pressed={span === k} onClick={() => { haptic.select(); setAt(null); setSpan(k); }} style={{ flex: 1, minHeight: 40, border: "none", borderRadius: 999, background: span === k ? CARD2 : "none", fontFamily: SF, fontSize: 14.5, fontWeight: 650, color: span === k ? TEXT : MUTED, cursor: "pointer", transition: "background .2s, color .2s" }}>{name}</button>)}</div>}
    </section>
  );
}
/** Where it is: cash, or what your agents have. */
const Place = ({ name, value }) => <span><span style={{ display: "block", fontSize: 14.5, color: DIM }}>{name}</span><b style={{ display: "block", marginTop: 2, fontSize: 19, fontWeight: 700, letterSpacing: "-0.025em", color: TEXT }}><Live value={value} format={money} /></b></span>;

/** Your page, as plain as it gets: who you are, what you have and the line it drew, your pack, your stickers, what's open and what happened. Agents have a page of their own. */
export default function ProfileView({ open, openGo, onResult, wallet, walletInfo, me, closedPositions: calls, mobile, signIn, play, onMove, onPack, onLook, onAgent, onSettings, onLogin }) {
  const [shown, setShown] = useState(10), [who, setWho] = useState("all"), [book, setBook] = useState(false), [mine, setMine] = useState(() => cache.agents ?? null), pad = mobile ? 16 : 0;
  useEffect(() => { if (!me?.address) return setMine(null); let on = true; const load = () => getAgents().then(l => on && setMine(l), () => {}); load(); const t = setInterval(load, 15_000); return () => { on = false; clearInterval(t); }; }, [me?.address]);
  useEarned(mine);
  const done = useFinished(calls, wallet, open.perps.length), won = done.filter(p => p.pnl > 0).length, lost = done.filter(p => p.pnl < 0).length, got = collected(mine);
  const theirs = done.some(p => p.agent), listed = who === "all" || !theirs ? done : done.filter(p => !!p.agent === (who === "agents")), big = useWide(1000), size = big ? 132 : 84, held = me ? (me.pot ?? 0) + (me.held ?? 0) + open.copies.reduce((s, c) => s + c.worth, 0) : 0;

  const stickers = <><Head right={<button style={quiet} onClick={() => setBook(true)}>See all</button>}>Stickers</Head><Shelf got={got} most={big ? 6 : mobile ? 2 : 3} onOpen={() => setBook(true)} /></>;
  const places = me && <div style={{ display: "flex", alignItems: "center", gap: big ? 48 : 28, marginTop: big ? 20 : 14, padding: "14px 0", borderTop: "1px solid " + BSOFT, borderBottom: "1px solid " + BSOFT, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}><Place name="Cash" value={me.cash} />{held > 0 && <Place name="Agents" value={held} />}<button className="soft" onClick={onMove} style={{ minHeight: 46, marginLeft: "auto", padding: "0 20px", border: "none", borderRadius: 999, background: CARD2, fontFamily: SF, fontSize: 15, fontWeight: 650, color: TEXT, cursor: "pointer" }}>Move money</button></div>;
  const now = open.count > 0 && <><Head right={<InPlay open={open} feed={openGo.feed} />}>Open now</Head><OpenList open={open} {...openGo} /></>;
  const past = done.length > 0 && <>
    <Head right={theirs && <Segmented options={[["all", "All"], ["you", "You"], ["agents", "Agents"]]} value={who} onChange={v => { haptic.select(); setShown(10); setWho(v); }} />}>Activity</Head>
    {listed.length ? listed.slice(0, shown).map((p, i) => <Finished key={p.id + "_" + i} p={p} first={!i} onOpen={onResult} />) : <div style={{ padding: "14px 0 20px", fontSize: 15, color: DIM }}>Nothing yet</div>}
    {listed.length > shown && <button className="soft" onClick={() => setShown(n => n + 20)} style={{ width: "100%", minHeight: 50, marginTop: 8, border: "none", borderRadius: 999, background: CARD2, fontFamily: SF, fontSize: 15, fontWeight: 650, color: TEXT, cursor: "pointer" }}>Show more</button>}
  </>;
  const live = !done.length && <><Head>Live now</Head>{play}</>;

  return (
    <div style={{ fontFamily: SF, color: TEXT, minHeight: "60vh", maxWidth: big ? undefined : 680, margin: "0 auto", padding: mobile ? "2px 2px 0" : 0 }}>
      {walletInfo ? (
        <FadeIn><header style={{ display: "flex", alignItems: "center", gap: big ? 24 : 16, padding: big ? "10px 0 30px" : "10px 0 22px" }}>
          <button className="soft" onClick={() => { haptic.light(); onLook(); }} aria-label="Change your look" title="Change your look" style={{ position: "relative", padding: 0, border: "none", borderRadius: Math.round(size * 0.29), background: "none", cursor: "pointer" }}><Face seed={walletInfo.address} size={size} /><Worn who={walletInfo.address} size={size} /></button>
          <div style={{ flex: 1, minWidth: 0, fontVariantNumeric: "tabular-nums" }}>
            <h1 style={{ display: "flex", alignItems: "center", minHeight: 30, fontSize: big ? 34 : 23, fontWeight: 780, letterSpacing: "-0.035em", lineHeight: 1.1, whiteSpace: "nowrap" }}><span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{me?.name ? "@" + me.name : wallet}</span><CopyBtn text={walletInfo.address || ""} size={16} style={{ color: DIM, margin: "-8px 0" }} /></h1>
            <div style={{ display: "flex", marginTop: big ? 4 : 0 }}><Status who={walletInfo.address} h={big ? 32 : 26} /></div>
            {done.length > 0 && <div style={{ marginTop: big ? 8 : 5, fontSize: big ? 18 : 15.5, color: MUTED, whiteSpace: "nowrap" }}><b style={{ fontWeight: 700, color: TEXT }}>{won}</b> won<b style={{ marginLeft: 14, fontWeight: 700, color: TEXT }}>{lost}</b> lost</div>}
          </div>
          {onSettings && <button className="nav-item" onClick={onSettings} aria-label="Settings" title="Settings" style={{ display: "grid", placeItems: "center", width: 44, height: 44, marginRight: -10, borderRadius: 999, border: "none", background: "none", color: TEXT, cursor: "pointer", flexShrink: 0 }}><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h9.5M18.5 7H20M4 17h1.5M10.5 17H20" /><circle cx="16" cy="7" r="2.5" /><circle cx="8" cy="17" r="2.5" /></svg></button>}
        </header></FadeIn>
      ) : (
        <Cast mobile={mobile} big={big} onLogin={onLogin} />
      )}

      {me && <Money {...{ me, open, calls, done, mobile, big, pad }} feed={openGo.feed} />}{walletInfo && !me && signIn}{places}{walletInfo && <><PackRow me={me} onOpen={onPack} style={{ marginTop: 18 }} />{stickers}</>}{now}{live}{past}
      <AnimatePresence>{book && <Book key="book" got={got} onAgent={onAgent && (id => { setBook(false); onAgent(id); })} onClose={() => setBook(false)} />}</AnimatePresence>
    </div>
  );
}
