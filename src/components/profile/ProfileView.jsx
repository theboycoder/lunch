import { useState, useEffect } from "react";
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, DIM, GREEN, RED, SF } from '../../constants/theme';
import { ASSET_LOGO } from '../../constants/config';
import PnlLineChart from '../charts/PnlLineChart';
import Skeleton from '../common/Skeleton';
import { haptic } from '../../utils';
import { money } from '../social/CallRow';
import FadeIn from '../common/FadeIn';

export default function ProfileView({wallet,walletInfo,positions,closedPositions,yPct,nPct,usdcBalance,onCashOut,onClose,mobile,onShare,agents,onSettings}){
  const [loading,setLoading]=useState(false);
  const [tab,setTab]=useState("active");
  const [pnlPeriod,setPnlPeriod]=useState("all");
  const [balHover,setBalHover]=useState(false);
  const [copied,setCopied]=useState(false);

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

  const entries=closedPositions.map(p=>p.entryPct).sort((x,y)=>x-y);
  const median=entries.length?(entries.length%2?entries[(entries.length-1)/2]:(entries[entries.length/2-1]+entries[entries.length/2])/2):null;
  const volume=closedPositions.reduce((a,p)=>a+p.amt,0)+positions.reduce((a,p)=>a+p.amt,0);
  const ago=t=>{if(!t)return"";const s=Math.max(1,Math.round((Date.now()-t)/1000));return s<60?s+"s ago":s<3600?Math.round(s/60)+"m ago":s<86400?Math.round(s/3600)+"h ago":Math.round(s/86400)+"d ago";};
  const card={background:CARD,border:"1px solid "+BORDER,borderRadius:24,boxShadow:"0 1px 4px rgba(0,0,0,0.05)",marginBottom:16};
  const statLabel={fontSize:14,fontWeight:500,color:MUTED,marginBottom:6};
  const statValue={fontSize:mobile?22:26,fontWeight:700,color:TEXT,letterSpacing:"-0.03em",fontVariantNumeric:"tabular-nums"};
  const pnlTone=closedPositions.length===0||totalPnl===0?TEXT:totalPnl>0?GREEN:RED;
  const copy=async()=>{try{await navigator.clipboard.writeText(walletInfo?.address||"");setCopied(true);setTimeout(()=>setCopied(false),1400);}catch{}};

  return(
    <div style={{fontFamily:SF,minHeight:"60vh",maxWidth:880,margin:"0 auto"}}>
      {/* Heading */}
      <FadeIn>
        <div style={{padding:mobile?"6px 2px 18px":"10px 4px 26px"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12}}>
            <h1 style={{fontSize:mobile?28:38,fontWeight:800,color:TEXT,letterSpacing:"-0.04em",lineHeight:1.1}}>Your wallet</h1>
            {onSettings&&<button className="nav-item" onClick={onSettings} aria-label="Settings" title="Settings" style={{display:"grid",placeItems:"center",width:40,height:40,borderRadius:12,border:"none",background:CARD2,color:TEXT,cursor:"pointer",flexShrink:0}}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            </button>}
          </div>
          {walletInfo?(
            <div style={{display:"flex",alignItems:"center",gap:8,marginTop:8,fontSize:mobile?14:16,color:MUTED,fontWeight:500}}>
              {walletInfo.icon&&<img src={walletInfo.icon} alt="" style={{width:18,height:18,borderRadius:5}}/>}
              <span>{walletInfo.name}</span>
              <span style={{fontVariantNumeric:"tabular-nums",color:DIM}}>{wallet}</span>
              <button className="nav-item" onClick={copy} aria-label="Copy address" style={{border:"none",background:"transparent",padding:2,color:copied?GREEN:MUTED,display:"flex"}}>
                {copied
                  ?<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                  :<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>}
              </button>
            </div>
          ):(
            <div style={{marginTop:8,fontSize:16,color:MUTED}}>Log in to keep track of your rounds.</div>
          )}
        </div>
      </FadeIn>

      {/* Profit */}
      <FadeIn delay={0.06}>
        <div style={{...card,padding:mobile?"20px 18px":"28px 32px"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12}}>
            <span style={{fontSize:16,fontWeight:700,color:TEXT}}>Profit</span>
            <div style={{display:"flex",gap:2,padding:4,borderRadius:999,background:CARD2}}>
              {[["1d","1D"],["1w","1W"],["1m","1M"],["all","All"]].map(([v,l])=>(
                <button key={v} className="nav-item" onClick={()=>{haptic.select();setPnlPeriod(v);}} style={{
                  padding:mobile?"6px 12px":"7px 16px",borderRadius:999,border:"none",fontSize:13,fontWeight:700,
                  background:pnlPeriod===v?CARD:"transparent",color:pnlPeriod===v?TEXT:MUTED,
                  boxShadow:pnlPeriod===v?"0 1px 3px rgba(0,0,0,0.10)":"none",transition:"all 0.15s",
                }}>{l}</button>
              ))}
            </div>
          </div>
          <div style={{fontSize:mobile?36:48,fontWeight:800,color:pnlTone,letterSpacing:"-0.045em",fontVariantNumeric:"tabular-nums",margin:"18px 0 10px"}}>
            {totalPnl>0?"+":totalPnl<0?"\u2212":""}{money(Math.abs(totalPnl))}
          </div>
          <PnlLineChart closedPositions={closedPositions} period={pnlPeriod} fmt={money}/>
        </div>
      </FadeIn>

      {/* Stats */}
      <FadeIn delay={0.12}>
        <div style={{...card,padding:mobile?"18px":"24px 32px",display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12}}>
          {[
            {l:"Win rate",v:closedPositions.length?winRate+"%":"\u2014"},
            {l:"Median odds",v:median!=null?Math.round(median)+"%":"\u2014"},
            {l:"Volume",v:money(volume)},
          ].map(x=>(
            <div key={x.l}><div style={statLabel}>{x.l}</div><div style={statValue}>{x.v}</div></div>
          ))}
        </div>
      </FadeIn>

      {/* Open positions */}
      {positions.length>0&&(
        <FadeIn delay={0.16}>
          <div style={{...card,overflow:"hidden"}}>
            <div style={{padding:mobile?"18px 18px 12px":"24px 32px 14px",fontSize:20,fontWeight:800,color:TEXT,letterSpacing:"-0.02em"}}>Open</div>
            {positions.map(pos=>{
              const isUp=pos.side==="up";

              return(
                <div key={pos.id} className="arow" style={{display:"flex",alignItems:"center",gap:12,padding:mobile?"14px 18px":"16px 32px",borderTop:"1px solid "+BSOFT}}>
                  <img src={ASSET_LOGO} alt="" style={{width:32,height:32,borderRadius:"50%",flexShrink:0}}/>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:16,fontWeight:700,color:TEXT}}>BTC, {pos.round || "2 min"}</div>
                    <div style={{fontSize:14,color:MUTED,marginTop:2}}>{isUp?"Up":"Down"}, staked {money(pos.amt)}</div>
                  </div>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:16,fontWeight:700,color:TEXT,fontVariantNumeric:"tabular-nums"}}>Pays {money(pos.toWin)}</div>
                    <div style={{fontSize:13,color:MUTED,marginTop:2}}>if it wins</div>
                  </div>
                </div>
              );
            })}
          </div>
        </FadeIn>
      )}

      {agents}

      {/* Activity */}
      <FadeIn delay={0.2}>
        <div style={{...card,overflow:"hidden"}}>
          <div style={{padding:mobile?"18px 18px 12px":"24px 32px 14px",fontSize:20,fontWeight:800,color:TEXT,letterSpacing:"-0.02em"}}>Activity</div>
          {closedPositions.length===0?(
            <div style={{padding:mobile?"16px 18px 26px":"18px 32px 30px",borderTop:"1px solid "+BSOFT,fontSize:14,color:MUTED}}>No rounds yet. Your settled rounds show up here.</div>
          ):closedPositions.map((pos,i)=>{
            const profit=pos.pnl>=0;
            return(
              <div key={pos.id+"_"+i} className="arow" style={{display:"flex",alignItems:"center",gap:12,padding:mobile?"14px 18px":"16px 32px",borderTop:"1px solid "+BSOFT}}>
                <img src={ASSET_LOGO} alt="" style={{width:32,height:32,borderRadius:"50%",flexShrink:0}}/>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:16,fontWeight:700,color:TEXT}}>BTC, {pos.round || "2 min"}</div>
                  <div style={{fontSize:14,color:MUTED,marginTop:2}}>{pos.side==="up"?"Up":"Down"} {pos.void?"void, refunded":pos.won?"won":"lost"}</div>
                </div>
                <div style={{textAlign:"right"}}>
                  <div style={{fontSize:16,fontWeight:700,color:profit?GREEN:RED,fontVariantNumeric:"tabular-nums"}}>{profit?"+":"\u2212"}{money(Math.abs(pos.pnl))}</div>
                  <div style={{fontSize:13,color:MUTED,marginTop:2}}>{ago(pos.closedAt)}</div>
                </div>
              </div>
            );
          })}
        </div>
      </FadeIn>
    </div>
  );
}
