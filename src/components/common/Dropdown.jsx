import { useState, useEffect, useRef } from "react";
import { CARD, CARD2, BORDER, TEXT, MUTED, BLUE, SF } from '../../constants/theme';

export default function Dropdown({value,onChange,options}){
  const [open,setOpen]=useState(false);
  const ref=useRef(null);
  useEffect(()=>{
    const h=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};
    document.addEventListener("mousedown",h);
    return()=>document.removeEventListener("mousedown",h);
  },[]);
  const cur=options.find(o=>o.value===value)||options[0];
  return(
    <div ref={ref} style={{position:"relative",userSelect:"none"}}>
      <button className="nav-item" onClick={()=>setOpen(v=>!v)} style={{
        display:"flex",alignItems:"center",gap:5,padding:"5px 8px 5px 10px",
        background:"transparent",border:"none",fontFamily:SF,
        fontSize:14,fontWeight:600,color:TEXT,cursor:"pointer",borderRadius:8,
        transition:"background 0.12s",
      }}>
        {cur.label}
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none" style={{opacity:0.4,transition:"transform 0.15s",transform:open?"rotate(180deg)":"none",flexShrink:0}}>
          <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>
      {open&&(
        <div style={{
          position:"absolute",top:"100%",right:0,marginTop:6,
          background:CARD,border:"1px solid "+BORDER,borderRadius:14,
          zIndex:400,boxShadow:"0 4px 24px rgba(0,0,0,0.1)",
          padding:5,minWidth:160,
        }}>
          {options.map(o=>{
            const active=o.value===value;
            return(
              <button key={o.value} className="nav-item" onClick={()=>{onChange(o.value);setOpen(false);}} style={{
                display:"flex",alignItems:"center",gap:8,width:"100%",textAlign:"left",
                padding:"9px 12px",borderRadius:10,
                fontFamily:SF,fontSize:13,fontWeight:active?700:500,
                color:active?TEXT:MUTED,
                background:"transparent",
                border:"none",cursor:"pointer",transition:"background 0.1s",
              }}
              onMouseEnter={e=>e.currentTarget.style.background=CARD2}
              onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                <div style={{flex:1}}>
                  {o.label}
                  {o.desc&&<div style={{fontSize:11,color:MUTED,marginTop:1,fontWeight:400}}>{o.desc}</div>}
                </div>
                {active&&(
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={BLUE} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0}}>
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
