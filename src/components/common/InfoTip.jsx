import { useState, useRef } from "react";
import { MUTED, SF } from '../../constants/theme';

export default function InfoTip({text}){
  const [vis,setVis]=useState(false);
  const ref=useRef(null);
  return(
    <div ref={ref} style={{position:"relative",display:"inline-flex",flexShrink:0}}
      onMouseEnter={()=>setVis(true)} onMouseLeave={()=>setVis(false)}
      onFocus={()=>setVis(true)} onBlur={()=>setVis(false)}>
      <span tabIndex={0} style={{
        width:15,height:15,borderRadius:"50%",border:"1.5px solid "+MUTED,
        display:"inline-flex",alignItems:"center",justifyContent:"center",
        fontSize:8,fontWeight:800,color:MUTED,cursor:"pointer",lineHeight:1,
        fontFamily:SF,outline:"none",userSelect:"none",
      }}>?</span>
      {vis&&(
        <div style={{
          position:"absolute",bottom:"calc(100% + 7px)",left:"50%",
          transform:"translateX(-50%)",
          background:"#1a1a22",color:"#fff",
          fontSize:11,fontWeight:400,lineHeight:1.5,
          padding:"9px 11px",borderRadius:10,
          width:220,zIndex:500,
          boxShadow:"0 4px 20px rgba(0,0,0,0.18)",
          pointerEvents:"none",fontFamily:SF,
        }}>
          {text}
          {/* little arrow */}
          <div style={{position:"absolute",top:"100%",left:"50%",transform:"translateX(-50%)",
            width:0,height:0,borderLeft:"6px solid transparent",borderRight:"6px solid transparent",
            borderTop:"6px solid #1a1a22"}}/>
        </div>
      )}
    </div>
  );
}
