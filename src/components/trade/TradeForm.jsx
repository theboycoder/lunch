import { useEffect, useState } from "react";
import { getOrders, cancelOrder } from "../../contracts/api";
import { CARD, CARD2, CARD3, BORDER, BSOFT, TEXT, MUTED, DIM, GREEN, GREENL, RED, REDL, BLUE, SF, BRAND_TINT, BRAND } from '../../constants/theme';
import Segmented from '../common/Segmented';
import LiquidSlider from '../common/LiquidSlider';
import UsdcPanel from '../wallet/UsdcPanel';
import InfoTip from '../common/InfoTip';
import { money } from '../social/CallRow';
import { motion } from 'motion/react';
import { CoachIcon } from '../agents/Coach';

export default function TradeForm({side,setSide,orderType,setOrderType,tradeMode,setTradeMode,amt,setAmt,yPct,nPct,wallet,onTrade,onConnect,isMobile,usdcBalance,me,onMe,targetDir,resolved,closed,stop,quote,onAutopilot}){
  const actPct   = side==="up"?yPct:nPct;
  // The engine's fill for this amount from the round's pool (house edge included); a plain estimate until it loads.
  const toWin    = quote?.(side, Math.floor(amt)) ?? (actPct>0 ? amt/(actPct/100) : 0);
  const dispAmt  = amt ? +amt.toFixed(2) === Math.floor(amt) ? Math.floor(amt).toLocaleString("en-US") : amt.toLocaleString("en-US",{minimumFractionDigits:0,maximumFractionDigits:2}) : "";
  const amtFontSize = dispAmt.length > 12 ? 26 : dispAmt.length > 9 ? 32 : dispAmt.length > 6 ? 38 : 42;
  // A limit order's price: the most the chosen side may cost, in cents. Starts a few cents under the price now.
  const [limitPx, setLimitPx] = useState(Math.max(5, actPct - 3));
  // Re-aim at the price now whenever the side or the order type changes, so it never opens far from the market.
  useEffect(() => { setLimitPx(Math.max(5, Math.min(94, actPct - 3))); }, [side, orderType]); // eslint-disable-line react-hooks/exhaustive-deps
  const isLimit = orderType==="limit";

  // A call is 1 to 5 whole USDC (the book's limit per wallet per round), and never more than you can spend now.
  const PER_ROUND=5;
  // ...and never more than the book can pay out: a call wins at most MAX_PAY (the contract's max_pay), so long shots take smaller stakes.
  const MAX_PAY=20, EDGE=200;
  const pricePx=isLimit?limitPx:actPct;
  const payCap=pricePx>0?Math.max(1,Math.floor(MAX_PAY*pricePx*100/(10000-EDGE))):PER_ROUND;
  const effectiveMax=Math.min(payCap,wallet&&usdcBalance!=null?Math.min(PER_ROUND,Math.floor(usdcBalance)):PER_ROUND);
  const needsUsdc=!!wallet&&!!me&&(me.usdc==null||me.usdc<1||!me.lunch);
  const handleAmt = e => {
    const raw = e.target.value.replace(/[^0-9]/g,"");
    if(raw===""){setAmt(0);return;}
    const n = parseInt(raw,10)||0;
    setAmt(Math.min(effectiveMax, Math.max(0, n)));
  };

  // ── Resolved past market — show outcome instead of trade controls ──
  if(resolved){
    return(
      <div style={{fontFamily:SF,width:"100%",padding:"40px 0",textAlign:"center",display:"flex",flexDirection:"column",alignItems:"center",gap:16}}>
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
          <circle cx="24" cy="24" r="24" fill={GREEN}/>
          <path d="M15 25L21 31L33 19" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <div style={{fontSize:16,fontWeight:800,color:TEXT,letterSpacing:"-0.02em"}}>Market Resolved</div>
        <p style={{fontSize:12,color:MUTED,lineHeight:1.5,maxWidth:240,margin:0}}>
          This market window has ended. Browse live or upcoming windows to trade.
        </p>
      </div>
    );
  }

  return(
    <div style={{fontFamily:SF,width:"100%"}}>

      {/* ── Buy/Sell + Market/Limit: selling early and limit orders are not built yet ── */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:18}}>
        <Segmented options={[["market","Market"],["limit","Limit"]]} value={orderType} onChange={setOrderType} size={14}/>
      </div>

      {/* ── Up / Down, with what a win pays under each ── */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:22}}>
        {[["up","Up",yPct,GREEN,"#fff",GREEN],["down","Down",nPct,RED,"#fff",RED]].map(([k,l,pct,c,ink,tc])=>(
          <div key={k} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:8}}>
            <button onClick={()=>setSide(k)} style={{
              width:"100%",padding:"15px 8px",borderRadius:999,fontFamily:SF,fontSize:16,fontWeight:600,
              cursor:"pointer",border:"none",transition:"all 0.13s",letterSpacing:"-0.01em",
              background:side===k?c:CARD2,color:side===k?ink:TEXT,fontVariantNumeric:"tabular-nums",
            }}>
              {l} {pct}%
            </button>
            <span style={{fontSize:13,fontWeight:600,color:side===k?tc:MUTED,fontFamily:SF,fontVariantNumeric:"tabular-nums"}}>{pct>=95?"No fill":pct>0?((quote?.(k,10000)??10000*100/pct)/10000).toFixed(2)+"x":"\u2014"}</span>
          </div>
        ))}
      </div>

      {/* ── Limit Panel — only in limit mode ── */}
      {isLimit&&(
        <div style={{marginBottom:18}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12}}>
            <div style={{minWidth:0}}>
              <div style={{fontSize:15,fontWeight:600,color:TEXT,letterSpacing:"-0.01em"}}>{side==="up"?"Up":"Down"} at most</div>
              <div style={{fontSize:12,color:MUTED,marginTop:2}}>Now {actPct}%. Waits for your price, then calls once.</div>
            </div>
            <div style={{display:"flex",alignItems:"center",border:"1px solid "+BORDER,borderRadius:12,overflow:"hidden",background:CARD,flexShrink:0}}>
              {[["\u2212",-1],["+",1]].map(([l,d],i)=>(
                <button key={l} aria-label={d<0?"Lower the limit price":"Raise the limit price"} onClick={()=>setLimitPx(p=>Math.max(5,Math.min(94,p+d)))} style={{
                  order:i===0?0:2,width:40,height:40,border:"none",background:"transparent",fontSize:20,color:MUTED,cursor:"pointer",fontFamily:SF,
                }}>{l}</button>
              ))}
              <span style={{order:1,minWidth:56,textAlign:"center",fontSize:15,fontWeight:700,color:TEXT,fontFamily:SF,lineHeight:"40px",
                borderLeft:"1px solid "+BORDER,borderRight:"1px solid "+BORDER,fontVariantNumeric:"tabular-nums"}}>{limitPx}%</span>
            </div>
          </div>
          {limitPx>=actPct&&<div style={{fontSize:12,color:MUTED,marginTop:8}}>That's at or above the price now, so it fills right away.</div>}
        </div>
      )}

      {/* ── Amount — label row then big number row SEPARATE ── */}
      {needsUsdc&&(
        <div style={{border:"1px solid "+BORDER,borderRadius:16,padding:14,marginBottom:14,background:CARD}}>
          <div style={{fontSize:14,fontWeight:750,color:TEXT,marginBottom:10}}>{me.usdc==null||me.usdc<1?"Get testnet USDC to play":"Set your lunch money"}</div>
          <UsdcPanel me={me} onMe={onMe} compact />
        </div>
      )}
      <div style={{marginBottom:6}}>
        <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",marginBottom:10}}>
          <span style={{fontSize:15,fontWeight:600,color:TEXT,letterSpacing:"-0.01em"}}>Amount</span>
          {!wallet&&<span style={{fontSize:13,color:MUTED}}>Log in to play</span>}
        </div>
        <label style={{
          display:"flex",alignItems:"center",padding:"14px 22px",borderRadius:999,
          border:"1px solid "+BORDER,background:CARD,cursor:"text",
        }}>
          <span style={{
            fontSize:30,fontWeight:500,lineHeight:1,letterSpacing:"-0.02em",
            color:amt?TEXT:"#c0c0c8",fontFamily:SF,marginRight:1,
            flexShrink:0,
          }}></span>
          <input
            type="text" inputMode="decimal"
            value={dispAmt} onChange={handleAmt} placeholder="0"
            style={{
              fontSize:30,fontWeight:500,letterSpacing:"-0.02em",lineHeight:1,
              color:amt?TEXT:"#c0c0c8",background:"transparent",
              border:"none",outline:"none",fontFamily:SF,flex:1,minWidth:0,
            }}
          />
          <span style={{fontSize:17,fontWeight:500,color:MUTED,fontFamily:SF,flexShrink:0}}>USDC</span>
        </label>
        {/* USDC available */}
        {wallet&&(
          <div style={{display:"flex",alignItems:"center",gap:5,marginTop:6}}>
            <span style={{fontSize:12,color:amt>0&&usdcBalance!=null&&amt>usdcBalance?RED:MUTED,fontWeight:500}}>
              {usdcBalance!=null?money(usdcBalance)+" ready to call, "+(payCap<PER_ROUND?"up to $"+payCap+" at "+pricePx+"% (a call wins $"+MAX_PAY+" at most)":"up to $5 a round"):"Loading\u2026"}
            </span>
            {amt>0&&usdcBalance!=null&&amt>usdcBalance&&(
              <span style={{fontSize:12,color:RED,fontWeight:700}}>Not enough lunch money</span>
            )}
          </div>
        )}
      </div>

      {/* ── Quick add ── */}
      {tradeMode==="sell"?(
        <div style={{display:"flex",gap:8,marginBottom:20,justifyContent:"flex-end"}}>
          {["25%","50%","Max"].map(v=>(
            <button key={v} onClick={()=>{
              if(v==="Max") setAmt(effectiveMax);
              else if(v==="50%") setAmt(+(effectiveMax*0.5).toFixed(2));
              else setAmt(+(effectiveMax*0.25).toFixed(2));
            }} style={{
              padding:"9px 16px",borderRadius:10,fontFamily:SF,fontSize:13,fontWeight:600,
              cursor:"pointer",border:"1px solid "+BORDER,background:CARD2,
              color:DIM,transition:"background 0.1s",letterSpacing:"-0.01em",
            }}
            onMouseEnter={e=>e.currentTarget.style.background=CARD3}
            onMouseLeave={e=>e.currentTarget.style.background=CARD2}>
              {v}
            </button>
          ))}
        </div>
      ):(
        <div style={{margin:"18px 4px 20px"}}>
          <LiquidSlider label="Amount"
            value={effectiveMax?Math.min(100,(parseFloat(amt)||0)/effectiveMax*100):0}
            onChange={v=>setAmt(Math.round(effectiveMax*v/100))}/>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginTop:10}}>
            {[1,2,3,5].map(v=>{
              const on=(parseFloat(amt)||0)===v;
              return(
              <button key={v} className="nav-item" disabled={v>effectiveMax} onClick={()=>setAmt(v)} style={{opacity:v>effectiveMax?0.4:1,
                border:"1px solid "+(on?TEXT:BORDER),background:on?TEXT:CARD2,color:on?"#fff":DIM,
                padding:"9px 0",borderRadius:12,textAlign:"center",
                fontSize:13,fontWeight:600,fontFamily:SF,cursor:"pointer",fontVariantNumeric:"tabular-nums",
                transition:"background 0.15s, color 0.15s, border-color 0.15s",
              }}>${v}</button>
            );})}
          </div>
        </div>
      )}

      {/* ── Divider ── */}
      <div style={{height:1,background:BORDER,marginBottom:16}}/>

      {/* ── To win — only when amt > 0 ── */}
      {amt>0&&(
        <div style={{
          display:"flex",
          flexDirection:isMobile?"column":"row",
          justifyContent:isMobile?"center":"space-between",
          alignItems:isMobile?"center":"flex-start",
          textAlign:isMobile?"center":"left",
          marginBottom:20,gap:isMobile?4:8,
        }}>
          <div style={{flexShrink:0}}>
            <div style={{fontSize:14,fontWeight:700,color:TEXT,marginBottom:4,letterSpacing:"-0.01em"}}>To win</div>
            <div style={{fontSize:12,fontWeight:500,color:MUTED,display:"flex",alignItems:"center",justifyContent:isMobile?"center":"flex-start",gap:4}}>
              {isLimit ? "At least, if it fills" : "Odds "+actPct+"%"}
              <InfoTip text="What this call pays if you're right, after the 2% house edge. The odds are set a few seconds after you confirm, at the price then, so it can move a little." />
            </div>
          </div>
          <div style={{
            fontSize:toWin>=100000?20:toWin>=10000?24:toWin>=1000?28:32,
            fontWeight:800,lineHeight:1,letterSpacing:"-0.03em",
            color:GREEN,fontFamily:SF,
            textAlign:isMobile?"center":"right",
            flexShrink:1,minWidth:0,
            overflowWrap:"break-word",wordBreak:"break-word",
            maxWidth:isMobile?"100%":"160px",
          }}>
            {money(isLimit ? (quote?.(side, Math.floor(amt), [limitPx*100, limitPx*100]) ?? toWin) : toWin)}
          </div>
        </div>
      )}

      {/* ── CTA ── */}
      {!closed&&!isLimit&&Math.max(yPct,nPct)>=95?(
        <div style={{width:"100%",padding:"14px 16px",borderRadius:14,background:CARD2,textAlign:"center",fontFamily:SF}}>
          <div style={{fontSize:15,fontWeight:700,color:TEXT,letterSpacing:"-0.01em"}}>Round all but decided</div>
          <div style={{fontSize:12.5,color:MUTED,marginTop:3}}>One side is at 95%, so neither side can be called. The next round opens soon.</div>
        </div>
      ):closed?(
        <div style={{width:"100%",padding:"14px 16px",borderRadius:14,background:CARD2,textAlign:"center",fontFamily:SF}}>
          <div style={{fontSize:15,fontWeight:700,color:TEXT,letterSpacing:"-0.01em"}}>Betting closed</div>
          <div style={{fontSize:12.5,color:MUTED,marginTop:3}}>Calls stop {stop} seconds before the end. The next round opens right after.</div>
        </div>
      ):wallet?(
        <button onClick={()=>onTrade(isLimit?limitPx:undefined)} style={{
          width:"100%",padding:"16px",borderRadius:14,fontFamily:SF,
          fontSize:16,fontWeight:700,cursor:"pointer",border:"none",
          background:BLUE,color:"#fff",letterSpacing:"-0.01em",
          boxShadow:"0 2px 8px rgba(36,92,60,0.28)",
          transition:"opacity 0.13s,transform 0.1s",
        }}
        onMouseEnter={e=>e.currentTarget.style.opacity="0.88"}
        onMouseLeave={e=>e.currentTarget.style.opacity="1"}
        onMouseDown={e=>e.currentTarget.style.transform="scale(0.99)"}
        onMouseUp={e=>e.currentTarget.style.transform="scale(1)"}>
          {isLimit?"Place limit order":"Trade"}
        </button>
      ):(
        /* Log in: the washed brand green, so it reads as the app, not as a bet */
        <button onClick={onConnect} style={{
          width:"100%",padding:"16px",borderRadius:14,fontFamily:SF,
          fontSize:16,fontWeight:700,cursor:"pointer",border:"1px solid rgba(36,92,60,0.16)",
          background:BRAND_TINT,color:BRAND,letterSpacing:"-0.01em",
          display:"flex",alignItems:"center",justifyContent:"center",gap:8,
          transition:"opacity 0.13s,transform 0.1s",
        }}
        onMouseEnter={e=>e.currentTarget.style.opacity="0.88"}
        onMouseLeave={e=>e.currentTarget.style.opacity="1"}
        onMouseDown={e=>e.currentTarget.style.transform="scale(0.99)"}
        onMouseUp={e=>e.currentTarget.style.transform="scale(1)"}>
          Log in
        </button>
      )}

      {me&&<Orders/>}

      {onAutopilot&&(
        /* A quiet way in to agents: one friendly row, not a panel */
        <motion.button type="button" onClick={onAutopilot} whileHover={{y:-2}} whileTap={{scale:0.98}}
          style={{width:"100%",marginTop:14,display:"flex",alignItems:"center",gap:12,padding:"10px 14px 10px 10px",border:"none",borderRadius:16,
            background:"#f4f4f6",cursor:"pointer",textAlign:"left",fontFamily:SF}}>
          <CoachIcon size={40}/>
          <span style={{flex:1,minWidth:0}}>
            <span style={{display:"block",fontSize:14,fontWeight:750,color:TEXT}}>Let Jerry play for you</span>
            <span style={{display:"block",fontSize:12.5,color:MUTED,marginTop:1}}>Playbooks call rounds while you're away</span>
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={BRAND} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><path d="M9 6l6 6-6 6"/></svg>
        </motion.button>
      )}

      <p style={{textAlign:"center",fontSize:12,fontWeight:400,color:MUTED,marginTop:10}}>Testnet USDC. No real money.</p>
    </div>
  );
}

// Your limit orders: the open ones with Cancel, and what happened to the last few.
const SAY = { open: "Waiting", filling: "Filling", filled: "Filled", expired: "Didn't fill", cancelled: "Cancelled", failed: "Didn't fill" };
function Orders() {
  const [list, setList] = useState([]);
  useEffect(() => {
    let on = true;
    const pull = () => getOrders().then(r => on && setList(Object.values(r || {}).filter(o => o?.id))).catch(() => {});
    pull();
    const id = setInterval(pull, 4000);
    return () => { on = false; clearInterval(id); };
  }, []);
  const shown = list.filter(o => o.state === "open" || o.state === "filling" || Date.now() - (o.filled?.time ?? o.created) < 10 * 60000).slice(0, 4);
  if (!shown.length) return null;
  const cancel = async id => {
    try { const o = await cancelOrder(id); setList(l => l.map(x => x.id === id ? o : x)); } catch (e) { /* the next pull shows the real state */ }
  };
  return (
    <div style={{ marginTop: 14, border: "1px solid " + BORDER, borderRadius: 14, overflow: "hidden", fontFamily: SF }}>
      <div style={{ padding: "10px 14px", fontSize: 13, fontWeight: 700, color: TEXT, borderBottom: "1px solid " + BORDER }}>Your limit orders</div>
      {shown.map(o => (
        <div key={o.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderTop: "1px solid " + BSOFT }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 650, color: TEXT }}>
              <span style={{ color: o.side === "Up" ? GREEN : RED }}>{o.side}</span> at {Math.round(o.maxChance / 100)}% or less, {money(o.amount)}
            </div>
            <div style={{ fontSize: 12, color: MUTED, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {o.round} round, {SAY[o.state] ?? o.state}{o.state === "filled" && o.filled?.chance ? " at " + Math.round(o.filled.chance / 100) + "%" : ""}{o.note && o.state !== "open" ? ": " + o.note : ""}
            </div>
          </div>
          {o.state === "open" && (
            <button onClick={() => cancel(o.id)} style={{ border: "1px solid " + BORDER, background: CARD2, color: TEXT, borderRadius: 10, padding: "6px 10px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: SF }}>Cancel</button>
          )}
        </div>
      ))}
    </div>
  );
}
