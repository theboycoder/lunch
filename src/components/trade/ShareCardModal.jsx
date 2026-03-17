import { useEffect, useRef, useState, useMemo } from "react";
import html2canvas from "html2canvas";
import { toast } from 'sonner';
import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, DIM, GREEN, GREENL, RED, REDL, SF } from '../../constants/theme';
import { XLM_LOGO } from '../../constants/config';
import { fmtUSD, fmtD, fmtT, haptic } from '../../utils';
import Confetti from '../common/Confetti';

/* Dashed receipt separator — extends to card edges */
const Dash = ({m=14}) => (
  <div style={{borderBottom:"1.5px dashed "+BORDER,margin:`${m}px -22px`}}/>
);

/* Dotted-leader receipt line item */
const ReceiptLine = ({label,value}) => (
  <div style={{display:"flex",alignItems:"baseline",padding:"5px 0",gap:6}}>
    <span style={{fontSize:12,color:MUTED,fontFamily:SF,whiteSpace:"nowrap"}}>{label}</span>
    <span style={{flex:1,borderBottom:"1px dotted "+BSOFT,minWidth:16,position:"relative",top:-3}}/>
    <span style={{fontSize:13,fontWeight:700,color:TEXT,fontFamily:SF,fontVariantNumeric:"tabular-nums",whiteSpace:"nowrap"}}>{value}</span>
  </div>
);

export default function ShareCardModal({pos,onClose}){
  const cardRef=useRef(null);
  const [copying,setCopying]=useState(false);
  const [downloading,setDownloading]=useState(false);
  const [showConfetti,setShowConfetti]=useState(pos.won);

  const isUp=pos.side==="up";
  const profit=pos.pnl>=0;
  const pnlPct=((pos.pnl/pos.amt)*100);

  useEffect(()=>{
    if(pos.won)haptic.success();
    const esc=e=>{if(e.key==="Escape")onClose();};
    window.addEventListener("keydown",esc);
    return()=>window.removeEventListener("keydown",esc);
  },[onClose,pos.won]);

  const shareText=useMemo(()=>{
    const dir=isUp?"Up":"Down";
    const result=profit?"won":"lost";
    return `I just ${result} ${profit?"+":""}${fmtUSD(pos.pnl)} (${pnlPct>=0?"+":""}${pnlPct.toFixed(1)}%) trading XLM ${dir} on @StellarFun`;
  },[pos,isUp,profit,pnlPct]);

  const shareUrl=useMemo(()=>{
    const p=new URLSearchParams({
      s:pos.side,a:pos.amt.toFixed(2),p:pos.pnl.toFixed(2),
      e:pos.entryPct,w:pos.won?"1":"0",
    });
    return "https://stellar.fun/share?"+p;
  },[pos]);

  const copyLink=async()=>{
    haptic.select();
    try{
      await navigator.clipboard.writeText(shareUrl);
    }catch{
      const ta=document.createElement("textarea");
      ta.value=shareUrl;ta.style.position="fixed";ta.style.opacity="0";
      document.body.appendChild(ta);ta.select();document.execCommand("copy");document.body.removeChild(ta);
    }
    setCopying(true);
    toast.success("Link copied");
    setTimeout(()=>setCopying(false),2000);
  };

  const shareToX=async()=>{
    haptic.select();
    // Generate image and copy to clipboard so user can paste into tweet
    if(cardRef.current){
      try{
        const el=cardRef.current;
        const imgs=el.querySelectorAll("img");
        const origSrcs=[];
        for(const img of imgs){
          origSrcs.push(img.src);
          if(!img.src.startsWith("data:")){
            try{
              const c=document.createElement("canvas");
              c.width=img.naturalWidth||img.width;c.height=img.naturalHeight||img.height;
              c.getContext("2d").drawImage(img,0,0);
              img.src=c.toDataURL("image/png");
            }catch{}
          }
        }
        const canvas=await html2canvas(el,{
          scale:2,backgroundColor:"#ffffff",logging:false,
          onclone(doc,clonedEl){
            clonedEl.style.setProperty("color",TEXT);
            clonedEl.style.setProperty("border-color",BORDER);
            const root=doc.documentElement;
            root.style.setProperty("--background","#ffffff");
            root.style.setProperty("--foreground","#0a0a0a");
            root.style.setProperty("--border","#e5e5e5");
            root.style.setProperty("--input","#e5e5e5");
            root.style.setProperty("--ring","#737373");
            root.style.setProperty("--muted","#f5f5f5");
            root.style.setProperty("--muted-foreground","#737373");
            root.style.setProperty("--card","#ffffff");
            root.style.setProperty("--card-foreground","#0a0a0a");
            root.style.setProperty("--destructive","#dc2626");
          },
        });
        imgs.forEach((img,i)=>{img.src=origSrcs[i];});
        const blob=await new Promise(r=>canvas.toBlob(r,"image/png"));
        if(blob&&navigator.clipboard?.write){
          await navigator.clipboard.write([new ClipboardItem({"image/png":blob})]);
          toast.success("Image copied — paste into your post");
        }
      }catch(e){
        console.error("Copy image for X:",e);
      }
    }
    const url=`https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;
    window.open(url,"_blank","noopener,noreferrer");
  };

  const downloadImage=async()=>{
    if(!cardRef.current||downloading)return;
    haptic.select();
    setDownloading(true);
    try{
      const el=cardRef.current;
      // Convert images to inline base64 before capture to avoid CORS/taint issues
      const imgs=el.querySelectorAll("img");
      const origSrcs=[];
      for(const img of imgs){
        origSrcs.push(img.src);
        if(!img.src.startsWith("data:")){
          try{
            const c=document.createElement("canvas");
            c.width=img.naturalWidth||img.width;c.height=img.naturalHeight||img.height;
            c.getContext("2d").drawImage(img,0,0);
            img.src=c.toDataURL("image/png");
          }catch{}
        }
      }
      const canvas=await html2canvas(el,{
        scale:2,backgroundColor:"#ffffff",logging:false,
        onclone(doc,clonedEl){
          // html2canvas doesn't support oklch() — strip CSS vars that use it
          clonedEl.style.setProperty("color",TEXT);
          clonedEl.style.setProperty("border-color",BORDER);
          // Override root oklch vars with hex fallbacks on the cloned element
          const root=doc.documentElement;
          root.style.setProperty("--background","#ffffff");
          root.style.setProperty("--foreground","#0a0a0a");
          root.style.setProperty("--border","#e5e5e5");
          root.style.setProperty("--input","#e5e5e5");
          root.style.setProperty("--ring","#737373");
          root.style.setProperty("--muted","#f5f5f5");
          root.style.setProperty("--muted-foreground","#737373");
          root.style.setProperty("--card","#ffffff");
          root.style.setProperty("--card-foreground","#0a0a0a");
          root.style.setProperty("--destructive","#dc2626");
        },
      });
      // Restore original srcs
      imgs.forEach((img,i)=>{img.src=origSrcs[i];});
      const blob=await new Promise((resolve,reject)=>{
        canvas.toBlob(b=>b?resolve(b):reject(new Error("toBlob failed")),"image/png");
      });

      if(navigator.share){
        const file=new File([blob],"stellar-fun-trade.png",{type:"image/png"});
        try{
          if(navigator.canShare&&navigator.canShare({files:[file]})){
            await navigator.share({files:[file],title:"My trade on Stellar.Fun"});
            toast.success("Image shared");
            haptic.success();
            setDownloading(false);
            return;
          }
        }catch(e){
          if(e.name==="AbortError"){setDownloading(false);return;}
        }
      }

      const url=URL.createObjectURL(blob);
      const a=document.createElement("a");
      a.href=url;a.download=`stellar-fun-${pos.side}-${pos.won?"win":"loss"}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      toast.success("Image saved");
      haptic.success();
    }catch(e){
      console.error("Save image error:",e);
      toast.error("Could not save image");
    }
    setDownloading(false);
  };

  return(
    <div role="dialog" aria-modal="true" aria-label="Share Trade" style={{
      position:"fixed",inset:0,zIndex:650,
      display:"flex",alignItems:"center",justifyContent:"center",
      background:"rgba(0,0,0,0.42)",backdropFilter:"blur(8px)",fontFamily:SF,
    }} onClick={onClose}>
      {showConfetti&&<Confetti onDone={()=>setShowConfetti(false)}/>}

      <div onClick={e=>e.stopPropagation()} style={{
        background:CARD,borderRadius:22,width:"min(420px,92vw)",
        boxShadow:"0 24px 64px rgba(0,0,0,0.16),0 4px 16px rgba(0,0,0,0.08)",
        overflow:"hidden",
        animation:"modalIn 0.22s cubic-bezier(0.34,1.36,0.64,1)",
      }}>
        {/* Close button */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"16px 20px 0"}}>
          <span style={{fontSize:14,fontWeight:700,color:MUTED,letterSpacing:"-0.01em"}}>Share Trade</span>
          <button onClick={onClose} aria-label="Close" style={{
            width:28,height:28,borderRadius:"50%",border:"none",padding:0,
            background:CARD2,color:MUTED,fontSize:15,lineHeight:1,cursor:"pointer",
            display:"flex",alignItems:"center",justifyContent:"center",
          }}>{"\u00D7"}</button>
        </div>

        {/* ── Capturable Receipt Card ── */}
        <style>{`@keyframes receiptPrint{from{max-height:0;opacity:0}to{max-height:700px;opacity:1}}`}</style>
        <div style={{overflow:"hidden",margin:"12px 16px 0",animation:"receiptPrint 0.7s cubic-bezier(0.22,0.61,0.36,1) 0.12s both"}}>
        <div ref={cardRef} style={{
          borderRadius:6,
          border:"1px solid "+BORDER,background:"#fff",
          overflow:"hidden",padding:"24px 22px 20px",
        }}>
          {/* Receipt Header */}
          <div style={{textAlign:"center",marginBottom:2}}>
            <div style={{fontSize:28,fontWeight:900,color:TEXT,letterSpacing:"-0.04em",fontFamily:"'SF Pro Rounded',SF Pro Display,-apple-system,system-ui,sans-serif",lineHeight:1}}>
              Stellar.Fun
            </div>
            <div style={{fontSize:9,fontWeight:700,color:MUTED,textTransform:"uppercase",letterSpacing:"0.18em",marginTop:8,fontFamily:SF}}>
              Trade Receipt
            </div>
          </div>

          <Dash/>

          {/* Market row */}
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <img src={XLM_LOGO} style={{width:28,height:28,borderRadius:"50%",background:"#fff",border:"1px solid "+BSOFT}} alt="XLM"/>
            <div>
              <div style={{fontSize:14,fontWeight:700,color:TEXT,letterSpacing:"-0.01em",fontFamily:SF}}>XLM Up or Down</div>
              <div style={{fontSize:11,color:MUTED,fontFamily:SF,marginTop:1}}>15 Min Market</div>
            </div>
            <span style={{
              marginLeft:"auto",padding:"5px 14px",borderRadius:999,
              fontSize:13,fontWeight:800,
              background:isUp?GREENL:REDL,color:isUp?GREEN:RED,fontFamily:SF,
            }}>
              {isUp?"\u2191 Up":"\u2193 Down"}
            </span>
          </div>

          <Dash/>

          {/* PnL Hero */}
          <div style={{textAlign:"center",padding:"6px 0"}}>
            <div style={{fontSize:10,fontWeight:700,color:profit?GREEN:RED,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:6,fontFamily:SF}}>
              {profit?"Profit":"Loss"}
            </div>
            <div style={{fontSize:36,fontWeight:800,color:profit?GREEN:RED,letterSpacing:"-0.03em",fontFamily:SF,lineHeight:1.1}}>
              {pos.pnl>=0?"+":"-"}{fmtUSD(Math.abs(pos.pnl))}
            </div>
            <div style={{fontSize:16,fontWeight:700,color:profit?GREEN:RED,marginTop:4,fontFamily:SF}}>
              {pnlPct>=0?"+":""}{pnlPct.toFixed(1)}%
            </div>
          </div>

          <Dash/>

          {/* Receipt line items */}
          <div style={{padding:"2px 0"}}>
            <ReceiptLine label="Trade Amount" value={fmtUSD(pos.amt)}/>
            <ReceiptLine label="Entry Odds" value={pos.entryPct+"\u00A2"}/>
            <ReceiptLine label="Collected" value={fmtUSD(pos.collectedVal)}/>
            <ReceiptLine label="Entry Price" value={"$"+(pos.entryPrice||0).toFixed(5)}/>
          </div>

          <Dash/>

          {/* Receipt Footer */}
          <div style={{textAlign:"center",padding:"2px 0 0"}}>
            <div style={{fontSize:11,color:MUTED,fontFamily:SF}}>
              {pos.closedAt?fmtD(new Date(pos.closedAt))+" \u00B7 "+fmtT(new Date(pos.closedAt)):""}
            </div>
            <div style={{fontSize:10,fontWeight:600,color:MUTED,fontFamily:SF,marginTop:8,opacity:0.55,letterSpacing:"0.04em"}}>
              Thank you for trading
            </div>
            <div style={{fontSize:10,color:MUTED,fontFamily:SF,opacity:0.35,marginTop:4}}>
              stellar.fun
            </div>
          </div>
        </div>
        </div>
        {/* end print wrapper */}

        {/* Action buttons */}
        <div style={{padding:"14px 16px 18px",display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
          <button onClick={copyLink} style={{
            padding:"13px 8px",borderRadius:12,fontFamily:SF,fontSize:13,fontWeight:700,
            cursor:"pointer",border:"1px solid "+BORDER,background:CARD2,color:DIM,
            letterSpacing:"-0.01em",display:"flex",alignItems:"center",justifyContent:"center",gap:6,
          }}>
            {copying?(
              <>{"\u2713"} Copied</>
            ):(
              <>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                Link
              </>
            )}
          </button>
          <button onClick={shareToX} style={{
            padding:"13px 8px",borderRadius:12,fontFamily:SF,fontSize:13,fontWeight:700,
            cursor:"pointer",border:"none",
            background:"#0f1419",color:"#fff",letterSpacing:"-0.01em",
            display:"flex",alignItems:"center",justifyContent:"center",gap:6,
          }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
            Post
          </button>
          <button onClick={downloadImage} disabled={downloading} style={{
            padding:"13px 8px",borderRadius:12,fontFamily:SF,fontSize:13,fontWeight:700,
            cursor:downloading?"wait":"pointer",border:"none",
            background:TEXT,color:"#fff",letterSpacing:"-0.01em",
            boxShadow:"0 2px 12px rgba(0,0,0,0.18)",opacity:downloading?0.7:1,
            display:"flex",alignItems:"center",justifyContent:"center",gap:6,
            transition:"opacity 0.15s",
          }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            {downloading?"Saving...":"Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
