import { useRef, useEffect } from "react";
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, RED, REDL, SF } from '../../constants/theme';
import { USDC_LOGO } from '../../constants/config';

export default function WalletMenu({wallet,onDisconnect,onDeposit,onClose}){
  const ref=useRef(null);
  useEffect(()=>{
    const h=e=>{if(ref.current&&!ref.current.contains(e.target))onClose();};
    setTimeout(()=>document.addEventListener("mousedown",h),0);
    return()=>document.removeEventListener("mousedown",h);
  },[onClose]);

  return(
    <div ref={ref} style={{
      position:"absolute",top:"calc(100% + 8px)",right:0,
      background:CARD,border:"1px solid "+BORDER,borderRadius:14,
      boxShadow:"0 8px 32px rgba(0,0,0,0.12)",zIndex:400,
      minWidth:220,overflow:"hidden",
      animation:"modalIn 0.16s cubic-bezier(0.34,1.4,0.64,1)",
      fontFamily:SF,
    }}>
      <div style={{padding:"12px 14px 8px"}}>
        <div style={{fontSize:10,color:MUTED,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:4}}>Connected</div>
        <div style={{fontSize:12,fontWeight:600,color:TEXT,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{wallet}</div>
      </div>
      <div style={{height:1,background:BSOFT}}/>
      <button className="nav-item" onClick={onDeposit} style={{
        width:"100%",padding:"12px 14px",border:"none",background:"transparent",
        display:"flex",alignItems:"center",gap:10,cursor:"pointer",
        fontSize:13,fontWeight:600,color:TEXT,textAlign:"left",fontFamily:SF,
        transition:"background 0.1s",
      }}
      onMouseEnter={e=>e.currentTarget.style.background=CARD2}
      onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
        <img src={USDC_LOGO} style={{width:20,height:20,flexShrink:0}} alt="USDC"/>
        Deposit USDC
      </button>
      <div style={{height:1,background:BSOFT}}/>
      <button className="nav-item" onClick={onDisconnect} style={{
        width:"100%",padding:"12px 14px",border:"none",background:"transparent",
        display:"flex",alignItems:"center",gap:10,cursor:"pointer",
        fontSize:13,fontWeight:600,color:RED,textAlign:"left",fontFamily:SF,
        transition:"background 0.1s",
      }}
      onMouseEnter={e=>e.currentTarget.style.background=REDL}
      onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={RED} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        Disconnect Wallet
      </button>
    </div>
  );
}
