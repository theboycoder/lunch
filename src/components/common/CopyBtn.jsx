import { useState } from "react";
import { CARD, BORDER, MUTED, SF } from '../../constants/theme';

export default function CopyBtn({text,onCopied}){
  const [done,setDone]=useState(false);

  const copy=()=>{
    /* Always show visual feedback immediately */
    setDone(true);
    setTimeout(()=>setDone(false),2000);
    if(onCopied)onCopied();

    /* Try clipboard API first, fall back to execCommand */
    const tryClipboard=()=>{
      if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).catch(()=>execFallback());
      } else {
        execFallback();
      }
    };
    const execFallback=()=>{
      try{
        const el=document.createElement("textarea");
        el.value=text;
        el.style.cssText="position:fixed;top:-9999px;left:-9999px;opacity:0";
        document.body.appendChild(el);
        el.focus();el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }catch(e){}
    };
    tryClipboard();
  };

  return(
    <button onClick={copy} style={{
      flexShrink:0,padding:"5px 10px",borderRadius:7,border:"1px solid "+BORDER,
      background:CARD,color:MUTED,
      fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:SF,
      whiteSpace:"nowrap",
    }}>{done?"✓ Copied":"Copy"}</button>
  );
}
