import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { CARD, BORDER, BSOFT, TEXT, MUTED, SF } from '../../constants/theme';
import { getExplore, who } from '../../contracts/api';
import CallRow, { Avatar, money } from './CallRow';
import Segmented from '../common/Segmented';
import Skeleton from '../common/Skeleton';
import LiveFloor from '../agents/LiveFloor';

const OUT = [0.22, 1, 0.36, 1];
const box = { background: CARD, border: "1px solid " + BORDER, borderRadius: 24, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" };

/** Explore: everyone's calls as the engine took them, the biggest wins, and the leaderboard. */
export default function ExploreView({ mobile, onPerson, onAgent, me }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("calls");

  useEffect(() => {
    let alive = true;
    const load = () => getExplore().then(d => { if (alive) { setData(d); setError(null); } }).catch(e => alive && setError(e.message));
    load();
    const id = setInterval(load, 5000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const empty = msg => <div style={{ padding: "28px 22px", fontSize: 14, color: MUTED }}>{msg}</div>;
  const list = tab === "calls" ? data?.calls : data?.wins;

  return (
    <div style={{ fontFamily: SF, maxWidth: 1100, margin: "0 auto", padding: mobile ? "16px 14px 56px" : "28px 28px 72px" }}>
      <h1 style={{ fontSize: 28, fontWeight: 650, color: TEXT, letterSpacing: "-0.02em" }}>Explore</h1>
      <div style={{ fontSize: 14, color: MUTED, margin: "6px 0 22px" }}>Every call traders and their agents make, as it happens.</div>
      {error && !data && <div style={{ ...box, ...{ padding: "22px", fontSize: 14, color: MUTED } }}>{error}</div>}
      {onAgent && <LiveFloor floor={data?.agents ?? (data ? [] : null)} mine={me?.address} mobile={mobile} onAgent={onAgent} />}

      <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "minmax(0,1.6fr) minmax(0,1fr)", gap: 18, alignItems: "start" }}>
        <motion.section initial={false}>
          <div style={{ marginBottom: 12 }}>
            <Segmented options={[["calls", "Live calls"], ["wins", "Biggest wins"]]} value={tab} onChange={setTab} />
          </div>
          <div style={box}>
            {!data && !error && [0, 1, 2, 3].map(i => <div key={i} style={{ padding: "16px 22px", borderTop: i ? "1px solid " + BSOFT : "none" }}><Skeleton w="70%" h={14} /></div>)}
            {data && !list.length && empty(tab === "calls" ? "No calls yet. They show up here the moment someone makes one." : "No settled wins yet. Rounds settle a minute after they end.")}
            {list?.map((c, i) => <CallRow key={c.time + c.account + i} c={c} i={i} mobile={mobile} onPerson={onPerson} />)}
          </div>
        </motion.section>

        {!!data?.leaders?.length && (
        <motion.section initial={false}>
          <h2 style={{ fontSize: 17, fontWeight: 650, color: TEXT, margin: "6px 2px 12px" }}>Leaderboard</h2>
          <div style={box}>
            {data && !data.leaders.length && empty("Nobody on the board yet. It counts USDC won in settled rounds.")}
            {data?.leaders.map((l, i) => (
              <button key={l.account} className="arow" onClick={() => onPerson(l.name || l.account)}
                style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "12px 18px", border: "none", borderTop: i ? "1px solid " + BSOFT : "none", background: "transparent", cursor: "pointer", fontFamily: SF, textAlign: "left" }}>
                <span style={{ width: 22, fontSize: 13, fontWeight: 650, color: MUTED, fontVariantNumeric: "tabular-nums" }}>{i + 1}</span>
                <Avatar row={l} size={30} />
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: TEXT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{who(l)}</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: TEXT, fontVariantNumeric: "tabular-nums" }}>{money(l.value)}</span>
              </button>
            ))}
          </div>
        </motion.section>
        )}
      </div>
    </div>
  );
}
