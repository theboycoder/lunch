import { useState, useEffect } from "react";
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, DIM, GREEN, GREENL, RED, REDL, SF } from '../../constants/theme';
import { ASSET_LOGO } from '../../constants/config';
import { money } from '../social/CallRow';
import { fmtUSD } from '../../utils';

export default function ConfirmModal({order,onConfirm,onCancel,tradeMode,roundLabel}){
  const {side,amt,actPct,toWin,atLeast,maxChance,entryPrice}=order;
  const isUp=side==="up";
  const [pressed,setPressed]=useState(false);

  useEffect(()=>{
    const esc=e=>{if(e.key==="Escape")onCancel();};
    window.addEventListener("keydown",esc);
    return()=>window.removeEventListener("keydown",esc);
  },[onCancel]);

  return(
    <div role="dialog" aria-modal="true" aria-label="Confirm Order" style={{
      position:"fixed",inset:0,zIndex:600,
      display:"flex",alignItems:"center",justifyContent:"center",
      background:"rgba(0,0,0,0.38)",backdropFilter:"blur(6px)",
      fontFamily:SF,
    }} onClick={onCancel}>
      <div onClick={e=>e.stopPropagation()} style={{
        background:CARD,borderRadius:22,width:"min(420px,92vw)",
        boxShadow:"0 24px 64px rgba(0,0,0,0.14),0 4px 16px rgba(0,0,0,0.08)",
        overflow:"hidden",
        animation:"modalIn 0.22s cubic-bezier(0.34,1.36,0.64,1)",
      }}>
        <style>{`@keyframes modalIn{from{opacity:0;transform:scale(0.93) translateY(12px)}to{opacity:1;transform:none}}`}</style>

        {/* Header */}
        <div style={{
          display:"flex",alignItems:"center",justifyContent:"space-between",
          padding:"18px 20px 0",
        }}>
          <span style={{fontSize:15,fontWeight:700,color:TEXT,letterSpacing:"-0.02em"}}>Confirm Order</span>
          <button onClick={onCancel} aria-label="Close" style={{
            width:28,height:28,borderRadius:"50%",border:"none",
            background:CARD2,color:MUTED,fontSize:16,fontWeight:400,
            cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
            lineHeight:1,
          }}>{"\u00D7"}</button>
        </div>

        {/* Market row */}
        <div style={{padding:"14px 20px 0",display:"flex",alignItems:"center",gap:10}}>
          <img src={ASSET_LOGO} style={{width:34,height:34,borderRadius:"50%",objectFit:"contain",background:"#fff",border:"1px solid "+BSOFT}} alt="XLM"/>
          <div>
            <div style={{fontSize:13,fontWeight:700,color:TEXT,letterSpacing:"-0.01em",fontFamily:SF}}>BTC Up or Down, {roundLabel}</div>
            <div style={{fontSize:11,color:MUTED,marginTop:1}}>Market order</div>
          </div>
          <div style={{marginLeft:"auto"}}>
            <span style={{
              padding:"4px 12px",borderRadius:999,fontSize:13,fontWeight:800,
              background:isUp?GREENL:REDL,color:isUp?GREEN:RED,
              letterSpacing:"-0.01em",
            }}>{isUp?"\u2191 Up":"\u2193 Down"}</span>
          </div>
        </div>

        {/* Divider */}
        <div style={{height:1,background:BSOFT,margin:"14px 20px"}}/>

        {/* Details grid */}
        <div style={{padding:"0 20px",display:"flex",flexDirection:"column",gap:10}}>
          {[
            ["Odds",          actPct+"%"],
            ["You call with", money(amt)],
            ["Pays if right", money(toWin)],
            ...(atLeast ? [["At least", money(atLeast)]] : []),
            ["BTC now",       fmtUSD(entryPrice)],
          ].map(([l,v])=>(
            <div key={l} style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span style={{fontSize:13,color:MUTED,fontWeight:500}}>{l}</span>
              <span style={{fontSize:13,fontWeight:700,color:TEXT,letterSpacing:"-0.01em"}}>{v}</span>
            </div>
          ))}
        </div>

        {/* Disclaimer */}
        <div style={{
          margin:"14px 20px 0",padding:"10px 12px",
          background:CARD2,borderRadius:10,
          fontSize:11,color:MUTED,lineHeight:1.5,
        }}>
          {maxChance
            ? "Odds lock a few seconds after you confirm. If " + (isUp ? "Up" : "Down") + " gets dearer than " + Math.round(maxChance / 100) + "% first, your USDC comes straight back."
            : "Odds lock a few seconds after you confirm."} Testnet USDC.
        </div>

        {/* Buttons */}
        <div style={{padding:"14px 20px 20px",display:"grid",gridTemplateColumns:"1fr 2fr",gap:10}}>
          <button onClick={onCancel} style={{
            padding:"14px",borderRadius:12,fontFamily:SF,fontSize:15,fontWeight:700,
            cursor:"pointer",border:"1px solid "+BORDER,background:CARD2,color:DIM,
            letterSpacing:"-0.01em",
          }}>Cancel</button>
          <button disabled={pressed} onClick={()=>{setPressed(true);setTimeout(onConfirm,120);}} style={{
            padding:"14px",borderRadius:12,fontFamily:SF,fontSize:15,fontWeight:700,
            cursor:pressed?"wait":"pointer",border:"none",
            background:isUp?GREEN:RED,color:"#fff",
            letterSpacing:"-0.01em",
            boxShadow:`0 2px 12px ${isUp?"rgba(22,163,74,0.35)":"rgba(220,38,38,0.35)"}`,
            transform:pressed?"scale(0.97)":"scale(1)",
            opacity:pressed?0.7:1,
            transition:"transform 0.1s,opacity 0.1s",
          }}>{pressed?"Confirming\u2026":"Confirm "+(isUp?"Up \u2191":"Down \u2193")}</button>
        </div>
      </div>
    </div>
  );
}
