import { useState, useEffect } from "react";
import { toast } from "../common/Toast";
import { CARD, CARD2, CARD3, BORDER, BSOFT, TEXT, MUTED, DIM, BLUE, SF } from '../../constants/theme';
import { USDC_LOGO, AQUA_LOGO } from '../../constants/config';
import CopyBtn from '../common/CopyBtn';
import { fmtUSD, haptic } from '../../utils';

export default function DepositModal({wallet,onDeposit,onClose}){
  const [rawAmt,setRawAmt]=useState(""); // raw numeric string, no commas
  const parsed=parseFloat(rawAmt.replace(/,/g,""))||0;
  const fmtInput=v=>{
    // format with commas, preserve decimal
    if(!v)return "";
    const [int,dec]=v.split(".");
    const intFmt=int.replace(/\B(?=(\d{3})+(?!\d))/g,",");
    return dec!==undefined?intFmt+"."+dec:intFmt;
  };
  const handleDepositAmt=e=>{
    const raw=e.target.value.replace(/[^0-9.]/g,"");
    // only one decimal point
    const parts=raw.split(".");
    const clean=parts.length>2?parts[0]+"."+parts.slice(1).join(""):raw;
    // cap at 999,999,999
    if(parseFloat(clean)>999999999)return;
    // cap integer part at 9 digits
    if(parts[0]&&parts[0].length>9)return;
    setRawAmt(clean);
  };
  useEffect(()=>{
    const esc=e=>{if(e.key==="Escape")onClose();};
    window.addEventListener("keydown",esc);
    return()=>window.removeEventListener("keydown",esc);
  },[onClose]);
  return(
    <div role="dialog" aria-modal="true" aria-label="Deposit USDC" style={{position:"fixed",inset:0,zIndex:700,display:"flex",alignItems:"center",justifyContent:"center",
      background:"rgba(0,0,0,0.4)",backdropFilter:"blur(6px)",fontFamily:SF}} onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{
        background:CARD,borderRadius:22,width:"min(400px,92vw)",
        boxShadow:"0 24px 64px rgba(0,0,0,0.14)",overflow:"hidden",
        animation:"modalIn 0.22s cubic-bezier(0.34,1.36,0.64,1)",
      }}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"18px 20px 0"}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <img src={USDC_LOGO} style={{width:32,height:32}} alt="USDC"/>
            <span style={{fontSize:16,fontWeight:800,color:TEXT,letterSpacing:"-0.02em"}}>Deposit USDC</span>
          </div>
          <button onClick={onClose} aria-label="Close" style={{width:28,height:28,borderRadius:"50%",border:"none",padding:0,background:CARD2,color:MUTED,fontSize:15,lineHeight:1,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>{"\u00D7"}</button>
        </div>
        <div style={{padding:"18px 20px 0"}}>
          <div style={{fontSize:12,color:MUTED,marginBottom:14,lineHeight:1.5}}>
            Send USDC on Stellar network to your wallet address below. Deposits typically confirm in under 5 seconds.
          </div>
          <div style={{background:CARD2,borderRadius:12,padding:"12px 14px",marginBottom:16}}>
            <div style={{fontSize:10,color:MUTED,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:6}}>Your Stellar Wallet</div>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <div style={{flex:1,fontSize:12,fontWeight:600,color:TEXT,wordBreak:"break-all",letterSpacing:"0.01em",lineHeight:1.5}}>{wallet}</div>
              <CopyBtn text={wallet} onCopied={()=>toast.success("Address copied")}/>
            </div>
          </div>
          {/* ── Aquarius swap ── */}
          <div style={{background:CARD2,borderRadius:12,padding:"14px",marginBottom:16,border:"1px solid "+BORDER}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
              <img src={AQUA_LOGO} style={{width:26,height:26,flexShrink:0}} alt="Aquarius"/>
              <div>
                <div style={{fontSize:13,fontWeight:700,color:TEXT,letterSpacing:"-0.01em"}}>Swap XLM for USDC</div>
                <div style={{fontSize:10,color:MUTED,marginTop:1}}>via Aquarius DEX on Stellar</div>
              </div>
            </div>
            <a href="https://aqua.network/swap" target="_blank" rel="noopener noreferrer" style={{
              display:"flex",alignItems:"center",justifyContent:"center",gap:6,
              padding:"10px 14px",borderRadius:9,
              background:TEXT,
              color:"#fff",fontSize:13,fontWeight:700,textDecoration:"none",
              letterSpacing:"-0.01em",
            }}>
              Open Aquarius Swap {"\u2197"}
            </a>
          </div>
          <div style={{marginBottom:14}}>
            <div style={{fontSize:13,fontWeight:600,color:TEXT,marginBottom:6}}>Amount</div>
            <div style={{display:"flex",alignItems:"center",border:"1px solid "+BORDER,borderRadius:12,overflow:"hidden",background:CARD}}>
              <img src={USDC_LOGO} style={{width:20,height:20,margin:"0 10px",flexShrink:0}} alt="USDC"/>
              <input type="text" inputMode="decimal" placeholder="0.00" value={fmtInput(rawAmt)}
                onChange={handleDepositAmt}
                style={{flex:1,padding:"12px 4px",border:"none",outline:"none",fontSize:16,fontWeight:700,
                  background:"transparent",fontFamily:SF,color:TEXT}}/>
              <span style={{padding:"0 12px",fontSize:12,fontWeight:700,color:MUTED}}>USDC</span>
            </div>
          </div>
          {[100,500,1000].map(v=>(
            <button key={v} onClick={()=>setRawAmt(r=>{
              const cur=parseFloat(r)||0;
              return String(+(cur+v).toFixed(2));
            })} style={{
              marginRight:8,marginBottom:14,padding:"6px 14px",borderRadius:8,
              border:"1px solid "+BORDER,background:CARD2,color:DIM,
              fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:SF,
            }}>+${v}</button>
          ))}
        </div>
        <div style={{padding:"0 20px 20px",display:"grid",gridTemplateColumns:"1fr 2fr",gap:10}}>
          <button onClick={onClose} style={{padding:"14px",borderRadius:12,fontFamily:SF,fontSize:15,fontWeight:700,cursor:"pointer",border:"1px solid "+BORDER,background:CARD2,color:DIM,letterSpacing:"-0.01em"}}>Cancel</button>
          <button onClick={()=>{if(parsed>0){haptic.success();onDeposit(parsed);onClose();}else{haptic.error();}}} style={{
            padding:"14px",borderRadius:12,fontFamily:SF,fontSize:14,fontWeight:700,
            cursor:"pointer",border:"none",minWidth:0,overflow:"hidden",
            background:parsed>0?BLUE:CARD3,color:parsed>0?"#fff":MUTED,
            letterSpacing:"-0.01em",transition:"background 0.15s",
            whiteSpace:"nowrap",textOverflow:"ellipsis",display:"block",width:"100%",
          }}>Deposit{parsed>0?" "+fmtUSD(parsed):""}</button>
        </div>
      </div>
    </div>
  );
}
