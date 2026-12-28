import { useState, useEffect, useRef, useCallback } from "react";
import { CARD, CARD2, CARD3, BORDER, BSOFT, TEXT, MUTED, DIM, GREEN, GREENL, RED, REDL, SF } from '../../constants/theme';
import { ASSET_LOGO } from '../../constants/config';
import { fmtUSD, haptic } from '../../utils';
import { money } from '../social/CallRow';
import { chanceOf } from '../../hooks/useLive';
import { cache } from '../../contracts/api';
import { titleFor } from '../agents/plays';
import Orb from '../common/Orb';
import Reveal from '../common/Reveal';
import { eitherWay, worth } from '../../utils/quote';
import { Rows } from '../perps/Ticket';
import { Cell } from '../perps/Held';
import { solid } from '../agents/AgentCard';
import Busy, { Usdc } from '../common/Busy';

const GOOD = "#15803d"; // the green that reads on white at this size

// What a call says right now: ahead or behind while its round runs, then who won the moment it closes. feed: { rounds, price }.
export function status(p, feed, now) {
  const at = `${p.side === "up" ? "Up" : "Down"} at ${Math.round(p.entryPct)}%`, prize = `${money(p.toWin - p.amt)} on ${money(p.amt)}`;
  if (p.placing) return { main: "Placing it", sub: at, color: TEXT, busy: true };
  if (p.pricing) return { main: "Matched", sub: `${at}. Pays ${money(p.toWin)}`, color: GOOD };
  if (!p.ended) {
    const round = Object.values(feed?.rounds ?? {}).flatMap(r => [r, r.next]).find(r => r?.question === p.question), chance = chanceOf(round, feed?.price, now)?.[p.side === "up" ? 0 : 1];
    const early = round && round.open * 1000 > now;
    if (chance == null || early || !round.openPrice) return { main: at, sub: `Pays ${prize}`, color: TEXT };
    return { main: chance > 5000 ? "Winning" : "Losing", sub: `${at}. ${Math.round(chance / 100)}% to win ${prize}`, color: chance > 5000 ? GOOD : RED };
  }
  if (!p.lean) return { main: "Getting the result", sub: at, color: MUTED, busy: true, dots: true };
  if (p.lean === "tie") return { main: "Tie", sub: "Half back, " + money(p.toWin / 2), color: MUTED };
  return p.lean === p.side ? { main: "Won " + money(p.toWin - p.amt), sub: `${at}. Paying ${money(p.toWin)} now`, color: GOOD } : { main: "Lost " + money(p.amt), sub: at, color: RED };
}

/** What a call is worth right now, which is what closing it brings in. `late`: it's too close to the end to close it. */
export function saleOf(p, feed, now) {
  const round = !p.placing && !p.pricing && !p.ended && Object.values(feed?.rounds ?? {}).flatMap(r => [r, r.next]).find(r => r?.question === p.question);
  if (!round) return { value: null, late: false };
  const late = now >= round.stops * 1000;
  return { late, value: worth(round, p.side, p.toWin, chanceOf(round, feed.price, now, true)) };
}

const left = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** What to call an agent of yours beside something it did: its own name, or "Agent" (the market is already said there). */
export const tagOf = a => titleFor(a).replace(/^(Bitcoin and XLM|Bitcoin|XLM) agent/, "Agent");
/** The agent of yours that made this call, or null when you did. */
export function callerOf(p) {
  if (!p.agentName) return null;
  const a = cache.agents?.find(a => a.id === p.agent);
  return { name: a ? tagOf(a) : "Agent", face: a?.face ?? p.agent };
}

const inkOf = n => (n > 0 ? GOOD : n < 0 ? RED : TEXT), plus = n => (n > 0 ? "+" : "") + money(n);

/** Several calls on one round, yours and your agents', as the one bet they add up to. */
function Both({ calls }) {
  const [up, down] = eitherWay(calls), cell = (label, n) => <div style={{ flex: 1, padding: "14px 18px 15px" }}><div style={{ fontSize: 14, color: MUTED }}>{label}</div><div style={{ fontSize: 24, fontWeight: 760, letterSpacing: "-0.035em", color: inkOf(n), marginTop: 2 }}>{plus(n)}</div></div>;
  return <div style={{ display: "flex", borderBottom: "1px solid " + BSOFT }}>{cell("If Up wins", up)}<div style={{ width: 1, background: BSOFT }} />{cell("If Down wins", down)}</div>;
}

// Your calls on their round's page: how much each is up or down, and closing it, the same way a trade on XLM works.
// With several, your agents' among them, each is one line that opens, under what the round makes you either way.
// wide: there's a ticket beside the chart, so each is one row across the page.
function LiveCalls({ positions, feed, onSell, wide }) {
  const [now, setNow] = useState(Date.now()), [open, setOpen] = useState(null), many = positions.length > 1, on = positions.filter(p => !p.ended && !p.placing && !p.pricing);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  return (
    <section style={{ marginTop: 20, fontFamily: SF, fontVariantNumeric: "tabular-nums" }}>
      <h2 style={{ fontSize: 18, fontWeight: 700, color: TEXT, letterSpacing: "-0.02em", margin: "0 2px 10px" }}>{positions.length > 1 ? "Your calls" : "Your call"}</h2>
      <div style={{ background: CARD, border: "1px solid " + BORDER, borderRadius: 24, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
        <Reveal show={on.length > 1}><Both calls={on} /></Reveal>
        {positions.map((p, i) => {
          const s = status(p, feed, now), { value, late } = saleOf(p, feed, now), made = value === null ? null : Math.round((value - p.amt) * 100) / 100, side = p.side === "up" ? "Up" : "Down";
          const by = callerOf(p), tone = made === null ? s.color : inkOf(made), result = made === null ? s.busy ? <Busy dots={s.dots}>{s.main}</Busy> : s.main : plus(made), time = p.settlesAt > now && (p.start > now ? "Starts in " + left((p.start - now) / 1000) : left((p.settlesAt - now) / 1000));
          const face = by ? <Orb seed={by.face} size={36} pace={p.ended ? "on" : "busy"} /> : <img src={ASSET_LOGO} alt="" style={{ width: 36, height: 36, borderRadius: "50%", flexShrink: 0 }} />;
          if (wide) return (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, minHeight: 82, padding: "12px 14px 12px 18px", borderTop: i ? "1px solid " + BSOFT : "none", whiteSpace: "nowrap", boxSizing: "border-box" }}>
              {face}
              <span style={{ flex: "0 0 auto", minWidth: 128 }}><span style={{ display: "block", fontSize: 16, fontWeight: 650, letterSpacing: "-0.015em", color: TEXT }}>{side} {money(p.amt).replace(".00", "")}</span><span style={{ display: "block", marginTop: 3, fontSize: 13.5, color: MUTED }}>{by ? by.name : "You"}</span></span>
              {s.busy || p.ended || p.pricing ? <span style={{ flex: 1, minWidth: 0, fontSize: 15, color: MUTED, overflow: "hidden", textOverflow: "ellipsis" }}>{s.sub}</span> : <>
                <Cell k="Called at">{Math.round(p.entryPct)}%</Cell><Cell k={`Pays if ${side}`}>{money(p.toWin)}</Cell><Cell k={p.start > now ? "Starts in" : "Ends in"}>{left(Math.max(0, ((p.start > now ? p.start : p.settlesAt) - now) / 1000))}</Cell>
              </>}
              {made === null || p.ended ? <span style={{ fontSize: 16, fontWeight: 700, color: tone, paddingRight: 6 }}>{result}</span> : <Cell k="Profit" ink={tone}>{result}</Cell>}
              {!(s.busy || p.ended || p.pricing) && (late ? <span style={{ minWidth: 148, fontSize: 14, color: MUTED, textAlign: "center" }}>Too late to close</span>
                : <button disabled={p.selling || value === null} onClick={() => onSell({ pos: p, value })} style={{ ...solid, minWidth: 148, minHeight: 46, padding: "0 16px", borderRadius: 999, fontSize: 15, fontWeight: 700, flexShrink: 0 }}>{p.selling ? <Busy>Closing it</Busy> : value === null ? "Close it" : `Close for ${money(value)}`}</button>)}
            </div>);
          const more = <>
            <Reveal show={!!(p.ended || p.placing || p.pricing)}><div style={{ fontSize: 14, color: MUTED, paddingTop: 3 }}>{s.sub}{by && !many ? `, by ${by.name.replace(/^Agent\b/, "your agent")}` : ""}</div></Reveal>
            <Reveal show={!(p.ended || p.placing || p.pricing)}><>
              <div style={{ margin: "10px 0 14px" }}><Rows rows={[[by ? "It called" : "You called", `${side} at ${Math.round(p.entryPct)}%`], by && !many && ["Called by", by.name.replace(/^Agent\b/, "Your agent")], [by ? "It put in" : "You put in", money(p.amt)], [`Pays if ${side}`, money(p.toWin)]]} /></div>
              {late ? <div style={{ fontSize: 14, color: MUTED, textAlign: "center", padding: "6px 0" }}>Too late to close. The result is almost in.</div>
                : <button disabled={p.selling || value === null} onClick={() => onSell({ pos: p, value })} style={{ ...solid, width: "100%", minHeight: 54, borderRadius: 18, fontSize: 16.5, fontWeight: 700 }}>
                  {p.selling ? <Busy>Closing it</Busy> : value === null ? "Close it" : <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>Close for <Usdc size={19} />{money(value)}</span>}</button>}
            </></Reveal>
          </>;
          return (
            <div key={i /* the same card from placing it to its result, so it grows instead of being swapped */} style={{ padding: many ? "0 18px" : 18, borderTop: i ? "1px solid " + BSOFT : "none" }}>
              {many ? <>
                <button aria-expanded={open === p.id} onClick={() => { haptic.light(); setOpen(o => (o === p.id ? null : p.id)); }} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 68, padding: 0, border: "none", background: "none", fontFamily: SF, textAlign: "left", cursor: "pointer", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                  {face}
                  <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontSize: 15.5, fontWeight: 700, letterSpacing: "-0.01em", color: TEXT }}>{side} {money(p.amt).replace(".00", "")}</span><span style={{ display: "block", fontSize: 14, color: MUTED, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis" }}>{by ? by.name.replace(/^./, l => l.toUpperCase()) : "You"}</span></span>
                  <span style={{ fontSize: 17, fontWeight: 750, letterSpacing: "-0.02em", color: tone, transition: "color .35s" }}>{result}</span>
                </button>
                <Reveal show={open === p.id}><div style={{ paddingBottom: 16 }}>{more}</div></Reveal>
              </> : <>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, whiteSpace: "nowrap" }}>
                  <span style={{ fontSize: made === null ? 24 : 32, fontWeight: 760, letterSpacing: "-0.035em", color: tone, transition: "color .35s" }}>{result}</span>
                  {time && <span style={{ fontSize: 15.5, fontWeight: 650, color: MUTED }}>{time}</span>}
                </div>
                {more}
              </>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function PositionsPanel({positions,feed,yPct,nPct,onClose,onCashOut,mobile,wide}){
  const [activeIdx,setActiveIdx]=useState(0);
  const [swipeOffset,setSwipeOffset]=useState(0);
  const [swipeDir,setSwipeDir]=useState(0);
  const [exiting,setExiting]=useState(false);
  const [entering,setEntering]=useState(false);
  const animRef=useRef(false);
  const touchStartX=useRef(null);
  const touchStartY=useRef(null);
  const isDragHoriz=useRef(false);
  const dragLocked=useRef(false);

  const COUNT=positions.length;
  const loopIdx=i=>((i%COUNT)+COUNT)%COUNT;
  const safeIdx=loopIdx(activeIdx);

  const doGo=useCallback((dir)=>{
    if(animRef.current||COUNT<2)return;
    haptic.select();
    animRef.current=true;
    setSwipeDir(dir);
    setExiting(true);
    setTimeout(()=>{
      setActiveIdx(i=>loopIdx(i+dir));
      setExiting(false);
      setSwipeOffset(0);
      setEntering(true);
      setTimeout(()=>{
        setEntering(false);
        animRef.current=false;
      },380);
    },300);
  },[COUNT]);

  useEffect(()=>{
    if(!mobile)return;
    const kh=e=>{
      if(e.key==="ArrowLeft")doGo(-1);
      if(e.key==="ArrowRight")doGo(1);
    };
    window.addEventListener("keydown",kh);
    return()=>window.removeEventListener("keydown",kh);
  },[doGo,mobile]);

  const onTouchStart=e=>{
    if(animRef.current)return;
    touchStartX.current=e.touches[0].clientX;
    touchStartY.current=e.touches[0].clientY;
    isDragHoriz.current=false;
    dragLocked.current=false;
  };
  const onTouchMove=e=>{
    if(animRef.current||touchStartX.current===null)return;
    const dx=e.touches[0].clientX-touchStartX.current;
    const dy=e.touches[0].clientY-touchStartY.current;
    if(!dragLocked.current){
      if(Math.abs(dx)>6||Math.abs(dy)>6){
        isDragHoriz.current=Math.abs(dx)>Math.abs(dy);
        dragLocked.current=true;
      }
      return;
    }
    if(!isDragHoriz.current)return;
    e.stopPropagation();
    e.preventDefault();
    setSwipeOffset(dx);
  };
  const onTouchEnd=e=>{
    if(!isDragHoriz.current||touchStartX.current===null){
      touchStartX.current=null;touchStartY.current=null;
      isDragHoriz.current=false;dragLocked.current=false;
      return;
    }
    e.stopPropagation();
    const dx=swipeOffset;
    if(Math.abs(dx)>52)doGo(dx<0?1:-1);
    else setSwipeOffset(0);
    touchStartX.current=null;touchStartY.current=null;
    isDragHoriz.current=false;dragLocked.current=false;
  };

  if(!COUNT)return null;
  if(positions[0].question!=null)return <LiveCalls wide={wide} positions={positions} feed={feed} onSell={onCashOut}/>;

  /* ── Desktop: table layout ── */
  if(!mobile){
    const TN={fontVariantNumeric:"tabular-nums"};
    return(
      <div style={{marginTop:16}}>
        <div style={{fontSize:11,fontWeight:700,color:MUTED,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:10}}>Your Positions</div>
        <div style={{background:CARD,border:"1px solid "+BORDER,borderRadius:14,overflow:"hidden",fontFamily:SF}}>
          {positions.map((pos,i)=>{
            const isUp=pos.side==="up";
            const curPct=isUp?yPct:nPct;
            const shares=pos.amt/pos.entryPct;
            const curVal=shares*curPct;
            const pnl=curVal-pos.amt;
            const profit=pnl>=0;
            return(
              <div key={pos.id} className="arow" style={{display:"flex",alignItems:"center",padding:"10px 14px",borderBottom:i<COUNT-1?"1px solid "+BSOFT:"none",gap:10}}>
                {/* Side badge */}
                <span style={{width:62,textAlign:"center",padding:"4px 0",borderRadius:999,fontSize:11,fontWeight:800,background:isUp?GREENL:REDL,color:isUp?GREEN:RED,whiteSpace:"nowrap",flexShrink:0}}>
                  {isUp?"\u2191 Up":"\u2193 Down"}
                </span>
                {/* Market + entry info */}
                <div style={{flex:"1 1 0",minWidth:0,display:"flex",alignItems:"center",gap:6}}>
                  <img src={ASSET_LOGO} style={{width:16,height:16,borderRadius:"50%",flexShrink:0}} alt="Bitcoin"/>
                  <span style={{fontSize:13,fontWeight:700,color:TEXT,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>BTC</span>
                  <span style={{fontSize:11,color:MUTED,fontWeight:500,whiteSpace:"nowrap"}}>{pos.entryPct}{"\u00A2"} {"\u2192"} {curPct}{"\u00A2"}</span>
                </div>
                {/* Value + PnL */}
                <div style={{flexShrink:0,textAlign:"right"}}>
                  <div style={{fontSize:13,fontWeight:800,color:TEXT,...TN}}>{fmtUSD(curVal)}</div>
                  <div style={{fontSize:11,fontWeight:700,color:profit?GREEN:RED,...TN}}>
                    {profit?"+":""}{fmtUSD(pnl)} ({profit?"+":""}{((pnl/pos.amt)*100).toFixed(1)}%)
                  </div>
                </div>
                {/* Cash Out */}
                <button onClick={()=>onCashOut&&onCashOut({pos})} style={{
                  padding:"8px 14px",borderRadius:10,fontFamily:SF,fontSize:12,fontWeight:700,
                  cursor:"pointer",border:"none",background:TEXT,color:"#fff",letterSpacing:"-0.01em",
                  whiteSpace:"nowrap",flexShrink:0,
                }}>Cash Out</button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* ── Mobile: swipeable card deck ── */
  const pos=positions[safeIdx];
  const nextPos=COUNT>1?positions[loopIdx(safeIdx+(swipeOffset<0||swipeDir>0?1:-1))]:null;
  const isUp=pos.side==="up";
  const curPct=isUp?yPct:nPct;
  const shares=pos.amt/pos.entryPct;
  const curVal=shares*curPct;
  const pnl=curVal-pos.amt;
  const profit=pnl>=0;

  const isDragging=touchStartX.current!==null&&isDragHoriz.current;
  const tiltDeg=isDragging?(swipeOffset/320)*5:0;
  let cardTransform;
  if(exiting){
    cardTransform=`translateX(${swipeDir*110}%) rotate(${swipeDir*6}deg)`;
  } else if(entering){
    cardTransform=`translateX(0) rotate(0deg)`;
  } else {
    cardTransform=`translateX(${swipeOffset*0.9}px) rotate(${tiltDeg}deg)`;
  }

  const renderCard=(p,extraStyle={})=>{
    const isCardUp=p.side==="up";
    const cardPct=isCardUp?yPct:nPct;
    const cardShares=p.amt/p.entryPct;
    const cardVal=cardShares*cardPct;
    const cardPnl=cardVal-p.amt;
    const cardProfit=cardPnl>=0;
    return(
      <div style={{
        background:CARD,border:"1px solid "+BORDER,borderRadius:14,
        padding:"14px 14px 12px",boxShadow:"0 2px 12px rgba(0,0,0,0.08)",
        ...extraStyle,
      }}>
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
          <span style={{padding:"3px 10px",borderRadius:999,fontSize:12,fontWeight:800,
            background:isCardUp?GREENL:REDL,color:isCardUp?GREEN:RED,flexShrink:0}}>
            {isCardUp?"\u2191 Up":"\u2193 Down"}
          </span>
          <span style={{fontSize:12,color:MUTED,flex:1}}>{p.entryPct}{"\u00A2"} Entry{p.avgCount>1?` \u00B7 Avg \u00D7${p.avgCount}`:""}</span>
          <span style={{
            fontSize:12,fontWeight:700,color:cardProfit?GREEN:RED,
            padding:"4px 9px",borderRadius:6,background:cardProfit?GREENL:REDL,
            display:"flex",alignItems:"center",gap:5,
          }}>
            <span>{cardProfit?"+":"-"}{fmtUSD(Math.abs(cardPnl))}</span>
            <span style={{opacity:0.75,fontSize:10,fontWeight:600}}>{cardProfit?"+":""}{((cardPnl/p.amt)*100).toFixed(1)}%</span>
          </span>
        </div>
        <div style={{height:4,borderRadius:99,background:CARD2,marginBottom:12,overflow:"hidden"}}>
          <div style={{height:"100%",borderRadius:99,width:cardPct+"%",
            background:isCardUp?GREEN:RED,
            transition:"width 0.6s ease"}}/>
        </div>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
          <div>
            <div style={{fontSize:9,color:MUTED,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:2}}>Trade</div>
            <div style={{fontSize:13,fontWeight:700,color:TEXT,letterSpacing:"-0.01em"}}>{fmtUSD(p.amt)}</div>
          </div>
          <div style={{textAlign:"center"}}>
            <div style={{fontSize:9,color:MUTED,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:2}}>Odds</div>
            <div style={{fontSize:13,fontWeight:700,color:TEXT}}>{cardPct}{"\u00A2"}</div>
          </div>
          <div style={{textAlign:"right"}}>
            <div style={{fontSize:9,color:MUTED,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:2}}>Value</div>
            <div style={{fontSize:13,fontWeight:700,color:cardProfit?GREEN:RED,letterSpacing:"-0.01em"}}>{fmtUSD(cardVal)}</div>
          </div>
        </div>
        <button onClick={()=>onCashOut&&onCashOut({pos:p})} style={{
          width:"100%",padding:"10px",borderRadius:10,fontFamily:SF,fontSize:13,fontWeight:700,
          cursor:"pointer",border:"none",background:TEXT,color:"#fff",letterSpacing:"-0.01em",
        }}>Cash Out {fmtUSD(cardVal)}</button>
      </div>
    );
  };

  return(
    <div style={{marginTop:16,userSelect:"none"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
        <div style={{fontSize:11,fontWeight:700,color:MUTED,textTransform:"uppercase",letterSpacing:"0.08em"}}>Your Positions</div>
        {COUNT>1&&<span style={{fontSize:11,color:MUTED,fontWeight:600}}>{safeIdx+1} / {COUNT}</span>}
      </div>

      <div
        onTouchStart={COUNT>1?onTouchStart:undefined}
        onTouchMove={COUNT>1?onTouchMove:undefined}
        onTouchEnd={COUNT>1?onTouchEnd:undefined}
        style={{
          position:"relative",
          touchAction:"pan-y",
        }}
      >
        {nextPos&&COUNT>1&&(
          <div style={{
            position:"absolute",top:0,left:0,right:0,zIndex:1,
            transform:exiting?"translateY(0) scale(1)":"translateY(8px) scale(0.96)",
            opacity:exiting?1:0.45,
            transition:exiting?"transform 0.32s ease-out,opacity 0.28s ease-out":"none",
            pointerEvents:"none",
          }}>
            {renderCard(nextPos)}
          </div>
        )}

        <div style={{
          position:"relative",zIndex:2,
          transform:cardTransform,
          opacity:exiting?0:1,
          transition:isDragging?"none":
            exiting?"transform 0.30s cubic-bezier(0.4,0,0.8,0.6),opacity 0.22s ease-in":
            entering?"transform 0.38s cubic-bezier(0.22,1,0.36,1)":
            "transform 0.30s cubic-bezier(0.22,1,0.36,1)",
          willChange:"transform",
        }}>
          {renderCard(pos)}
        </div>
      </div>

      {COUNT>1&&(
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,marginTop:14}}>
          <button onClick={()=>doGo(-1)} style={{
            width:28,height:28,borderRadius:"50%",border:"1px solid "+BORDER,
            background:CARD2,color:DIM,cursor:"pointer",fontSize:14,padding:0,
            display:"flex",alignItems:"center",justifyContent:"center",
          }}>{"\u2039"}</button>
          {positions.map((_,i)=>(
            <button key={i} onClick={()=>{haptic.select();setActiveIdx(i);}} style={{
              width:i===safeIdx?18:7,height:7,borderRadius:999,border:"none",
              background:i===safeIdx?TEXT:CARD3,cursor:"pointer",padding:0,
              transition:"width 0.2s ease,background 0.2s",
            }}/>
          ))}
          <button onClick={()=>doGo(1)} style={{
            width:28,height:28,borderRadius:"50%",border:"1px solid "+BORDER,
            background:CARD2,color:DIM,cursor:"pointer",fontSize:14,padding:0,
            display:"flex",alignItems:"center",justifyContent:"center",
          }}>{"\u203A"}</button>
        </div>
      )}
    </div>
  );
}
