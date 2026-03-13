import { useState, useEffect } from "react";
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, GREEN, GREENL, RED, REDL, BLUE, SF } from '../../constants/theme';
import { XLM_LOGO, USDC_LOGO } from '../../constants/config';
import PnlLineChart from '../charts/PnlLineChart';
import Skeleton from '../common/Skeleton';
import { fmtUSD, haptic } from '../../utils';
import FadeIn from '../common/FadeIn';

export default function ProfileView({wallet,positions,closedPositions,yPct,nPct,usdcBalance,onCashOut,onClose,mobile,onShare}){
  const [loading,setLoading]=useState(false);
  const [tab,setTab]=useState("active");
  const [pnlPeriod,setPnlPeriod]=useState("all");
  const [balHover,setBalHover]=useState(false);

  const totalPnl=closedPositions.reduce((a,p)=>a+p.pnl,0);
  const biggestWin=closedPositions.filter(p=>p.won).reduce((a,p)=>Math.max(a,p.pnl),0);
  const winRate=closedPositions.length?Math.round(closedPositions.filter(p=>p.won).length/closedPositions.length*100):0;

  const noPosMsg=(msg)=>(
    <div style={{padding:"40px 16px",textAlign:"center",fontFamily:SF}}>
      <div style={{color:MUTED,fontSize:13,fontWeight:500}}>{msg}</div>
    </div>
  );

  if(loading) return(
    <div style={{fontFamily:SF,minHeight:"60vh"}}>
      {/* Header skeleton */}
      <div style={{background:CARD,border:"1px solid "+BORDER,borderRadius:16,padding:"20px",marginBottom:12}}>
        <div style={{display:"flex",alignItems:"center",gap:14,marginBottom:18}}>
          <Skeleton w={52} h={52} r={26}/>
          <div style={{flex:1}}>
            <Skeleton w="50%" h={15} style={{marginBottom:6}}/>
            <Skeleton w="30%" h={12}/>
          </div>
        </div>
        <div style={{display:"flex",gap:16,borderTop:"1px solid "+BSOFT,paddingTop:14}}>
          {[0,1,2].map(i=><div key={i} style={{flex:1}}><Skeleton w={60} h={10} style={{marginBottom:6}}/><Skeleton w={80} h={14}/></div>)}
        </div>
      </div>
      {/* PnL skeleton */}
      <div style={{background:CARD,border:"1px solid "+BORDER,borderRadius:16,padding:"18px 20px",marginBottom:12}}>
        <Skeleton w={90} h={10} style={{marginBottom:8}}/>
        <Skeleton w={140} h={30} style={{marginBottom:6}}/>
        <Skeleton w={120} h={12} style={{marginBottom:16}}/>
        <Skeleton w="100%" h={100} r={10}/>
      </div>
      {/* Positions skeleton */}
      <div style={{background:CARD,border:"1px solid "+BORDER,borderRadius:16,overflow:"hidden"}}>
        <div style={{display:"flex",gap:16,padding:"12px 16px",borderBottom:"1px solid "+BSOFT}}>
          <Skeleton w={60} h={14}/><Skeleton w={60} h={14}/>
        </div>
        {[0,1,2].map(i=>(
          <div key={i} style={{display:"flex",alignItems:"center",gap:16,padding:"12px 16px",borderBottom:"1px solid "+BSOFT}}>
            <Skeleton w="40%" h={14}/><Skeleton w="15%" h={14}/><Skeleton w="15%" h={14}/><Skeleton w="20%" h={14}/>
          </div>
        ))}
      </div>
    </div>
  );

  return(
    <div style={{fontFamily:SF,minHeight:"60vh"}}>
      {/* ── Header card ── */}
      <FadeIn>
      <div style={{background:CARD,border:"1px solid "+BORDER,borderRadius:16,padding:"20px",marginBottom:12,boxShadow:"0 1px 4px rgba(0,0,0,0.05)"}}>
        <div style={{display:"flex",alignItems:"center",gap:14,marginBottom:18}}>
          {/* Avatar — plain initials */}
          <div style={{width:52,height:52,borderRadius:"50%",background:CARD2,border:"1px solid "+BORDER,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"}}>
            <span style={{fontSize:18,fontWeight:800,color:TEXT,fontFamily:SF}}>{wallet?wallet.slice(0,2):"?"}</span>
          </div>
          <div style={{minWidth:0}}>
            <div style={{fontSize:15,fontWeight:800,color:TEXT,letterSpacing:"-0.02em",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontFamily:SF}}>{wallet||"Not connected"}</div>
            <div style={{fontSize:12,color:MUTED,marginTop:2,fontFamily:SF}}>{closedPositions.length} trades {"\u00B7"} {positions.length} open</div>
          </div>
        </div>
        {mobile?(
          /* Mobile: Balance full-width top, then Biggest Win + Win Rate side-by-side below */
          <div style={{borderTop:"1px solid "+BSOFT,paddingTop:14,display:"flex",flexDirection:"column",gap:12}}>
            <div style={{position:"relative"}} onMouseEnter={()=>setBalHover(true)} onMouseLeave={()=>setBalHover(false)}>
              <div style={{fontSize:10,fontWeight:700,color:MUTED,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:3,fontFamily:SF}}>Balance</div>
              <div style={{fontSize:14,fontWeight:800,color:TEXT,letterSpacing:"-0.02em",fontFamily:SF,cursor:"default"}}>{fmtUSD(usdcBalance)}</div>
              {balHover&&<div style={{position:"absolute",top:"100%",left:0,marginTop:6,background:CARD,border:"1px solid "+BORDER,borderRadius:10,padding:"8px 12px",boxShadow:"0 8px 24px rgba(0,0,0,0.10)",zIndex:10,whiteSpace:"nowrap"}}>
                <div style={{display:"flex",alignItems:"center",gap:6,fontSize:13,fontWeight:700,color:TEXT,fontFamily:SF}}><img src={USDC_LOGO} style={{width:16,height:16,borderRadius:"50%"}} alt="USDC"/>USDC <span style={{marginLeft:"auto",fontVariantNumeric:"tabular-nums"}}>{fmtUSD(usdcBalance)}</span></div>
              </div>}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:0,borderTop:"1px solid "+BSOFT,paddingTop:12}}>
              {[
                {l:"Biggest Win",v:biggestWin>0?fmtUSD(biggestWin):"\u2014"},
                {l:"Win Rate",v:closedPositions.length?winRate+"%":"\u2014"},
              ].map((s,i)=>(
                <div key={s.l} style={{paddingLeft:i>0?12:0,borderLeft:i>0?"1px solid "+BSOFT:"none"}}>
                  <div style={{fontSize:10,fontWeight:700,color:MUTED,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:3,fontFamily:SF}}>{s.l}</div>
                  <div style={{fontSize:14,fontWeight:800,color:TEXT,letterSpacing:"-0.02em",fontFamily:SF}}>{s.v}</div>
                </div>
              ))}
            </div>
          </div>
        ):(
          /* Desktop: all 3 in one row */
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:0,borderTop:"1px solid "+BSOFT,paddingTop:14}}>
            {[
              {l:"Balance",v:fmtUSD(usdcBalance),hover:true},
              {l:"Biggest Win",v:biggestWin>0?fmtUSD(biggestWin):"\u2014"},
              {l:"Win Rate",v:closedPositions.length?winRate+"%":"\u2014"},
            ].map((s,i)=>(
              <div key={s.l} style={{paddingLeft:i>0?12:0,borderLeft:i>0?"1px solid "+BSOFT:"none",position:"relative"}}
                {...(s.hover?{onMouseEnter:()=>setBalHover(true),onMouseLeave:()=>setBalHover(false)}:{})}>
                <div style={{fontSize:10,fontWeight:700,color:MUTED,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:3,fontFamily:SF}}>{s.l}</div>
                <div style={{fontSize:14,fontWeight:800,color:TEXT,letterSpacing:"-0.02em",fontFamily:SF,cursor:s.hover?"default":undefined}}>{s.v}</div>
                {s.hover&&balHover&&<div style={{position:"absolute",top:"100%",left:0,marginTop:6,background:CARD,border:"1px solid "+BORDER,borderRadius:10,padding:"8px 12px",boxShadow:"0 8px 24px rgba(0,0,0,0.10)",zIndex:10,whiteSpace:"nowrap"}}>
                  <div style={{display:"flex",alignItems:"center",gap:6,fontSize:13,fontWeight:700,color:TEXT,fontFamily:SF}}><img src={USDC_LOGO} style={{width:16,height:16,borderRadius:"50%"}} alt="USDC"/>USDC <span style={{marginLeft:"auto",fontVariantNumeric:"tabular-nums"}}>{fmtUSD(usdcBalance)}</span></div>
                </div>}
              </div>
            ))}
          </div>
        )}
      </div>
      </FadeIn>

      {/* ── P&L card with bklit-style line chart ── */}
      <FadeIn delay={0.1}>
      <div style={{background:CARD,border:"1px solid "+BORDER,borderRadius:16,padding:"18px 20px",marginBottom:12,boxShadow:"0 1px 4px rgba(0,0,0,0.05)"}}>
        <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",marginBottom:14}}>
          <div>
            <div style={{fontSize:10,fontWeight:700,color:closedPositions.length===0?MUTED:totalPnl>0?GREEN:totalPnl<0?RED:MUTED,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:4,fontFamily:SF,display:"flex",alignItems:"center",gap:4}}>
              {closedPositions.length===0
                ? <span style={{display:"inline-block",width:10,height:2,background:MUTED,borderRadius:1,verticalAlign:"middle"}}/>
                : totalPnl>0
                  ? <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M5 3L8.2 7.8H1.8L5 3Z" fill={GREEN} stroke={GREEN} strokeWidth="1" strokeLinejoin="round"/></svg>
                  : totalPnl<0
                    ? <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M5 7L8.2 2.2H1.8L5 7Z" fill={RED} stroke={RED} strokeWidth="1" strokeLinejoin="round"/></svg>
                    : <span style={{display:"inline-block",width:10,height:2,background:MUTED,borderRadius:1,verticalAlign:"middle"}}/>
              }
              Profit / Loss
            </div>
            <div style={{fontSize:30,fontWeight:800,color:TEXT,letterSpacing:"-0.04em",fontFamily:SF}}>
              {totalPnl>=0?"+":""}{fmtUSD(totalPnl)}
            </div>
            <div style={{fontSize:12,color:MUTED,marginTop:2,fontFamily:SF}}>All-Time {"\u00B7"} {closedPositions.length} closed trades</div>
          </div>
          {/* Period tabs */}
          <div style={{display:"flex",gap:4,marginTop:4}}>
            {[["1d","1D"],["1w","1W"],["1m","1M"],["all","All"]].map(([v,l])=>(
              <button key={v} onClick={()=>setPnlPeriod(v)} style={{
                padding:"3px 10px",borderRadius:6,border:"none",fontFamily:SF,
                fontSize:11,fontWeight:pnlPeriod===v?700:500,cursor:"pointer",
                background:pnlPeriod===v?TEXT:"transparent",color:pnlPeriod===v?"#fff":MUTED,
                transition:"all 0.12s",
              }}>{l}</button>
            ))}
          </div>
        </div>
        <PnlLineChart closedPositions={closedPositions} period={pnlPeriod}/>
      </div>
      </FadeIn>

      {/* ── Positions tabs ── */}
      <FadeIn delay={0.2}>
      <div style={{background:CARD,border:"1px solid "+BORDER,borderRadius:16,overflow:"hidden",boxShadow:"0 1px 4px rgba(0,0,0,0.05)"}}>
        <div style={{display:"flex",borderBottom:"1px solid "+BORDER,padding:"0 16px",gap:16}}>
          {[["active","Active"],["closed","Closed"]].map(([k,l])=>(
            <button key={k} className={"tab"+(tab===k?" on":"")} onClick={()=>{haptic.select();setTab(k);}}>
              {l}
              {k==="active"&&positions.length>0&&(
                <span style={{marginLeft:5,padding:"1px 6px",borderRadius:999,background:BLUE,color:"#fff",fontSize:10,fontWeight:800,verticalAlign:"middle"}}>{positions.length}</span>
              )}
            </button>
          ))}
        </div>

        {tab==="active"&&(
          positions.length===0?noPosMsg("No active positions"):
          <div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 60px 60px 100px",padding:"7px 16px",fontSize:10,color:MUTED,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em",borderBottom:"1px solid "+BSOFT,background:"rgba(0,0,0,0.015)",fontFamily:SF}}>
              <span>Market</span><span style={{textAlign:"center"}}>Avg</span><span style={{textAlign:"center"}}>Now</span><span style={{textAlign:"right"}}>Value</span>
            </div>
            {positions.map(pos=>{
              const isUp=pos.side==="up";
              const curPct=isUp?yPct:nPct;
              const shares=pos.amt/pos.entryPct;
              const curVal=shares*curPct;
              const pnl=curVal-pos.amt;
              const profit=pnl>=0;
              return(
                <div key={pos.id} className="arow" style={{display:"grid",gridTemplateColumns:"1fr 60px 60px 100px",padding:"10px 16px",borderBottom:"1px solid "+BSOFT,alignItems:"center",fontFamily:SF}}>
                  <div>
                    <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:2}}>
                      <img src={XLM_LOGO} style={{width:14,height:14,borderRadius:"50%"}} alt="XLM"/>
                      <span style={{fontSize:12,fontWeight:700,color:TEXT,fontFamily:SF}}>XLM Up or Down</span>
                      <span style={{fontSize:10,color:MUTED,fontFamily:SF,fontWeight:500}}>{"\u00B7"} 15 Min</span>
                    </div>
                    <span style={{padding:"2px 7px",borderRadius:999,fontSize:10,fontWeight:800,background:isUp?GREENL:REDL,color:isUp?GREEN:RED,fontFamily:SF}}>
                      {isUp?"\u2191 Up":"\u2193 Down"} {pos.entryPct}{"\u00A2"}{pos.avgCount>1?" \u00B7 Avg":""}
                    </span>
                  </div>
                  <div style={{textAlign:"center",fontSize:12,fontWeight:600,color:MUTED,fontFamily:SF}}>{pos.entryPct}{"\u00A2"}</div>
                  <div style={{textAlign:"center",fontSize:12,fontWeight:600,color:TEXT,fontFamily:SF}}>{curPct}{"\u00A2"}</div>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:12,fontWeight:800,color:TEXT,fontFamily:SF,whiteSpace:"nowrap"}}>{fmtUSD(curVal)}</div>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"flex-end",gap:4,whiteSpace:"nowrap"}}>
                      <span style={{fontSize:10,fontWeight:700,color:profit?GREEN:RED,fontFamily:SF}}>{profit?"+":""}{fmtUSD(pnl)}</span>
                      <span style={{fontSize:10,fontWeight:600,color:profit?GREEN:RED,fontFamily:SF,opacity:0.8}}>({profit?"+":""}{((pnl/pos.amt)*100).toFixed(1)}%)</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab==="closed"&&(
          closedPositions.length===0?noPosMsg("No closed positions yet"):
          <div style={{overflowX:"auto",WebkitOverflowScrolling:"touch"}}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 42px auto auto 36px",gap:0,fontFamily:SF,minWidth:520}}>
            {/* Header */}
            <span style={{padding:"7px 0 7px 16px",fontSize:10,color:MUTED,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em",borderBottom:"1px solid "+BSOFT,background:"rgba(0,0,0,0.015)"}}>Market</span>
            <span style={{padding:"7px 10px",fontSize:10,color:MUTED,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em",borderBottom:"1px solid "+BSOFT,background:"rgba(0,0,0,0.015)",textAlign:"center"}}>Entry</span>
            <span style={{padding:"7px 10px",fontSize:10,color:MUTED,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em",borderBottom:"1px solid "+BSOFT,background:"rgba(0,0,0,0.015)",textAlign:"right"}}>Collected</span>
            <span style={{padding:"7px 10px",fontSize:10,color:MUTED,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em",borderBottom:"1px solid "+BSOFT,background:"rgba(0,0,0,0.015)",textAlign:"right"}}>P&L</span>
            <span style={{padding:"7px 16px 7px 0",borderBottom:"1px solid "+BSOFT,background:"rgba(0,0,0,0.015)"}}/>
            {/* Rows */}
            {closedPositions.map((pos,i)=>{
              const isUp=pos.side==="up";
              const profit=pos.pnl>=0;
              const cellBorder={borderBottom:"1px solid "+BSOFT};
              return(
                <div key={pos.id+"_"+i} className="arow" style={{display:"contents"}}>
                  <div style={{...cellBorder,padding:"10px 0 10px 16px",display:"flex",flexDirection:"column",justifyContent:"center"}}>
                    <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:2}}>
                      <img src={XLM_LOGO} style={{width:14,height:14,borderRadius:"50%"}} alt="XLM"/>
                      <span style={{fontSize:12,fontWeight:700,color:TEXT,fontFamily:SF}}>XLM Up or Down</span>
                      <span style={{fontSize:10,color:MUTED,fontFamily:SF,fontWeight:500}}>{"\u00B7"} 15 Min</span>
                    </div>
                    <div style={{display:"flex",alignItems:"center",gap:5}}>
                      <span style={{padding:"2px 7px",borderRadius:999,fontSize:10,fontWeight:800,background:isUp?GREENL:REDL,color:isUp?GREEN:RED,fontFamily:SF}}>{isUp?"\u2191 Up":"\u2193 Down"}</span>
                      {pos.settled&&<span style={{fontSize:10,color:MUTED,fontFamily:SF}}>Settled</span>}
                    </div>
                  </div>
                  <div style={{...cellBorder,padding:"10px",textAlign:"center",fontSize:12,fontWeight:600,color:MUTED,fontFamily:SF,display:"flex",alignItems:"center",justifyContent:"center"}}>{pos.entryPct}{"\u00A2"}</div>
                  <div style={{...cellBorder,padding:"10px",textAlign:"right",fontSize:13,fontWeight:800,color:TEXT,fontFamily:SF,whiteSpace:"nowrap",display:"flex",alignItems:"center",justifyContent:"flex-end"}}>{fmtUSD(pos.collectedVal)}</div>
                  <div style={{...cellBorder,padding:"10px",textAlign:"right",display:"flex",flexDirection:"column",justifyContent:"center",alignItems:"flex-end"}}>
                    <div style={{fontSize:12,fontWeight:800,color:profit?GREEN:RED,fontFamily:SF,whiteSpace:"nowrap"}}>{profit?"+":"-"}{fmtUSD(Math.abs(pos.pnl))}</div>
                    <div style={{fontSize:10,color:profit?GREEN:RED,fontWeight:600,fontFamily:SF,opacity:0.8,whiteSpace:"nowrap"}}>{profit?"+":""}{((pos.pnl/pos.amt)*100).toFixed(1)}%</div>
                  </div>
                  <div style={{...cellBorder,padding:"10px 16px 10px 0",display:"flex",alignItems:"center",justifyContent:"flex-end"}}>
                    <button onClick={()=>{haptic.select();onShare?.(pos);}} style={{
                      width:28,height:28,borderRadius:8,border:"1px solid "+BSOFT,background:CARD2,
                      display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",padding:0,
                    }}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={MUTED} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          </div>
        )}
      </div>
      </FadeIn>
    </div>
  );
}
