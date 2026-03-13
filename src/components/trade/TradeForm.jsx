import { useState } from "react";
import { CARD, CARD2, CARD3, BORDER, BSOFT, TEXT, MUTED, DIM, GREEN, GREENL, RED, REDL, BLUE, SF } from '../../constants/theme';
import { MAX_AMT, USDC_LOGO } from '../../constants/config';
import Dropdown from '../common/Dropdown';
import InfoTip from '../common/InfoTip';
import { fmtUSD } from '../../utils';

export default function TradeForm({side,setSide,orderType,setOrderType,tradeMode,setTradeMode,amt,setAmt,yPct,nPct,wallet,onTrade,onConnect,isMobile,usdcBalance,targetDir,resolved}){
  const actPct   = side==="up"?yPct:nPct;
  const toWin    = actPct>0 ? amt/(actPct/100) : 0;
  const dispAmt  = amt ? +amt.toFixed(2) === Math.floor(amt) ? Math.floor(amt).toLocaleString("en-US") : amt.toLocaleString("en-US",{minimumFractionDigits:0,maximumFractionDigits:2}) : "";
  const amtFontSize = dispAmt.length > 12 ? 26 : dispAmt.length > 9 ? 32 : dispAmt.length > 6 ? 38 : 42;
  const [limitPx, setLimitPx] = useState(actPct);
  const [expiry,  setExpiry]  = useState(false);
  const [expiryDur, setExpiryDur] = useState("1h");
  const [customExpiryTime, setCustomExpiryTime] = useState("");
  const [customHour, setCustomHour] = useState(new Date().getHours());
  const [customMin,  setCustomMin]  = useState(0);
  const [customDay,  setCustomDay]  = useState(null); // null = today/auto
  const [customExpiryOpen, setCustomExpiryOpen] = useState(false);
  const getExpiryLabel = (v) => {
    const now = new Date();
    let d = null;
    if(v==="5m")       d=new Date(now.getTime()+5*60000);
    else if(v==="1h")  d=new Date(now.getTime()+3600000);
    else if(v==="12h") d=new Date(now.getTime()+43200000);
    else if(v==="24h") d=new Date(now.getTime()+86400000);
    else if(v==="eod") { d=new Date(now); d.setHours(23,59,0,0); if(d<=now) d.setDate(d.getDate()+1); }
    else if(v==="custom"&&customExpiryTime) {
      const [hh,mm]=customExpiryTime.split(":").map(Number);
      d=new Date(now); d.setHours(hh,mm,0,0); if(d<=now) d.setDate(d.getDate()+1);
    }
    if(!d) return null;
    return d.toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit",hour12:true});
  };
  const isLimit = orderType==="limit";

  const effectiveMax=usdcBalance!=null&&usdcBalance>0?usdcBalance:MAX_AMT;
  const handleAmt = e => {
    const raw = e.target.value.replace(/[^0-9.]/g,"");
    if(raw===""){setAmt(0);return;}
    const n = parseFloat(raw)||0;
    setAmt(Math.min(effectiveMax, Math.max(0, n)));
  };

  // ── Resolved past market — show outcome instead of trade controls ──
  if(resolved){
    const isUp=resolved==="up";
    return(
      <div style={{fontFamily:SF,width:"100%",padding:"40px 0",textAlign:"center"}}>
        <div style={{fontSize:11,fontWeight:700,color:MUTED,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:16}}>Market Resolved</div>
        <div style={{
          display:"inline-flex",alignItems:"center",gap:8,
          padding:"12px 28px",borderRadius:999,fontSize:18,fontWeight:900,
          background:isUp?GREEN:RED,color:"#fff",
          letterSpacing:"-0.01em",
        }}>
          {isUp?"\u2191 Up":"\u2193 Down"}
        </div>
        <p style={{fontSize:12,color:MUTED,marginTop:16,lineHeight:1.5,maxWidth:240,marginLeft:"auto",marginRight:"auto"}}>
          This market window has ended. Browse live or upcoming windows to trade.
        </p>
      </div>
    );
  }

  return(
    <div style={{fontFamily:SF,width:"100%"}}>

      {/* ── Buy/Sell + Market/Limit ── */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",borderBottom:"1px solid "+BORDER,marginBottom:18}}>
        <div style={{display:"flex"}}>
          {["buy","sell"].map(m=>(
            <button key={m} onClick={()=>setTradeMode(m)} style={{
              padding:"10px 16px 11px",fontFamily:SF,fontSize:15,fontWeight:700,
              cursor:"pointer",border:"none",background:"transparent",
              color:tradeMode===m?TEXT:MUTED,
              borderBottom:"2px solid "+(tradeMode===m?TEXT:"transparent"),
              transition:"all 0.14s",letterSpacing:"-0.01em",
            }}>
              {m[0].toUpperCase()+m.slice(1)}
            </button>
          ))}
        </div>
        <Dropdown
          value={orderType} onChange={setOrderType}
          options={[
            {value:"market",label:"Market",desc:"Best available price"},
            {value:"limit", label:"Limit", desc:"Set your own price"},
          ]}
        />
      </div>

      {/* ── Up / Down ── */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:22}}>
        <button onClick={()=>setSide("up")} style={{
          padding:"14px 8px",borderRadius:12,fontFamily:SF,fontSize:15,fontWeight:700,
          cursor:"pointer",border:"none",transition:"all 0.13s",letterSpacing:"-0.01em",
          background:side==="up"?GREEN:GREENL,
          color:side==="up"?"#fff":GREEN,
        }}>
          Up {yPct}{"\u00A2"}
        </button>
        <button onClick={()=>setSide("down")} style={{
          padding:"14px 8px",borderRadius:12,fontFamily:SF,fontSize:15,fontWeight:700,
          cursor:"pointer",border:"none",transition:"all 0.13s",letterSpacing:"-0.01em",
          background:side==="down"?RED:REDL,
          color:side==="down"?"#fff":RED,
        }}>
          Down {nPct}{"\u00A2"}
        </button>
      </div>

      {/* ── Limit Panel — only in limit mode ── */}
      {isLimit&&(
        <div style={{marginBottom:18}}>
          {/* Limit Price stepper */}
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
            <span style={{fontSize:15,fontWeight:600,color:TEXT,letterSpacing:"-0.01em"}}>Limit Price</span>
            <div style={{display:"flex",alignItems:"center",gap:0,border:"1px solid "+BORDER,borderRadius:12,overflow:"hidden",background:CARD}}>
              <button onClick={()=>setLimitPx(p=>Math.max(1,p-1))} style={{
                width:40,height:40,border:"none",background:"transparent",fontSize:20,fontWeight:400,
                color:MUTED,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:SF,transition:"background 0.1s",
              }}
              onMouseEnter={e=>e.currentTarget.style.background=CARD2}
              onMouseLeave={e=>e.currentTarget.style.background="transparent"}>{"\u2212"}</button>
              <span style={{
                minWidth:56,textAlign:"center",fontSize:15,fontWeight:700,
                color:limitPx>0?TEXT:MUTED,fontFamily:SF,letterSpacing:"-0.01em",
                padding:"0 4px",borderLeft:"1px solid "+BORDER,borderRight:"1px solid "+BORDER,
                lineHeight:"40px",
              }}>{limitPx}{"\u00A2"}</span>
              <button onClick={()=>setLimitPx(p=>Math.min(99,p+1))} style={{
                width:40,height:40,border:"none",background:"transparent",fontSize:20,fontWeight:400,
                color:MUTED,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:SF,transition:"background 0.1s",
              }}
              onMouseEnter={e=>e.currentTarget.style.background=CARD2}
              onMouseLeave={e=>e.currentTarget.style.background="transparent"}>+</button>
            </div>
          </div>
          <div style={{height:1,background:BSOFT,marginBottom:14}}/>
        </div>
      )}

      {/* ── Amount — label row then big number row SEPARATE ── */}
      <div style={{marginBottom:6}}>
        <span style={{fontSize:15,fontWeight:600,color:TEXT,letterSpacing:"-0.01em",display:"block",marginBottom:6}}>{isLimit?"Shares":"Amount"}</span>
        <div style={{
          display:"flex",alignItems:"center",
          justifyContent:isMobile?"center":"flex-start",
        }}>
          <span style={{
            fontSize:amtFontSize,fontWeight:800,lineHeight:1,letterSpacing:"-0.04em",
            color:amt?TEXT:"#c0c0c8",fontFamily:SF,marginRight:1,
            flexShrink:0,
          }}>$</span>
          <input
            type="text" inputMode="decimal"
            value={dispAmt} onChange={handleAmt} placeholder="0"
            style={{
              fontSize:amtFontSize,fontWeight:800,letterSpacing:"-0.04em",lineHeight:1,
              color:amt?TEXT:"#c0c0c8",background:"transparent",
              border:"none",outline:"none",fontFamily:SF,
              width:Math.min(Math.max(2,(dispAmt.length||1)+0.5),isMobile?14:14)+"ch",
              paddingRight:"4px",
            }}
          />
        </div>
        {/* USDC available */}
        {wallet&&(
          <div style={{display:"flex",alignItems:"center",gap:5,marginTop:6}}>
            <img src={USDC_LOGO} style={{width:14,height:14}} alt="USDC"/>
            <span style={{fontSize:11,color:amt>0&&usdcBalance!=null&&amt>usdcBalance?RED:MUTED,fontWeight:500}}>
              {usdcBalance!=null?usdcBalance.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})+" USDC available":"Loading\u2026"}
            </span>
            {amt>0&&usdcBalance!=null&&amt>usdcBalance&&(
              <span style={{fontSize:11,color:RED,fontWeight:700}}>{"\u00B7"} Insufficient</span>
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
      ):isLimit?(
        <div style={{display:"flex",gap:6,marginBottom:20,justifyContent:"flex-end"}}>
          {[[-100,"-100"],[-10,"-10"],[10,"+10"],[100,"+100"]].map(([delta,label])=>(
            <button key={label} onClick={()=>{
              const shareDelta = delta * (limitPx/100);
              setAmt(a=>Math.min(effectiveMax, Math.max(0, (parseFloat(a)||0) + shareDelta)));
            }} style={{
              flex:1,padding:"9px 0",borderRadius:10,fontFamily:SF,fontSize:13,fontWeight:600,
              cursor:"pointer",border:"1px solid "+BORDER,background:CARD2,
              color:DIM,transition:"background 0.1s",letterSpacing:"-0.01em",
            }}
            onMouseEnter={e=>e.currentTarget.style.background=CARD3}
            onMouseLeave={e=>e.currentTarget.style.background=CARD2}>
              {label}
            </button>
          ))}
        </div>
      ):(
        <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:6,marginBottom:20}}>
          {[1,5,10,100,"Max"].map(v=>(
            <button key={v} onClick={()=>{
              if(v==="Max"){setAmt(effectiveMax);}
              else{setAmt(a=>Math.min(effectiveMax,(+a||0)+v));}
            }} style={{
              padding:"9px 0",borderRadius:9,fontFamily:SF,fontSize:12,fontWeight:600,
              cursor:"pointer",border:"1px solid "+BORDER,background:CARD2,
              color:DIM,transition:"background 0.1s",letterSpacing:"-0.01em",
            }}
            onMouseEnter={e=>e.currentTarget.style.background=CARD3}
            onMouseLeave={e=>e.currentTarget.style.background=CARD2}>
              {v==="Max"?"Max":"+$"+v}
            </button>
          ))}
        </div>
      )}

      {/* ── Set Expiration (limit only) ── */}
      {isLimit&&(
        <div style={{marginBottom:14}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:expiry?10:0}}>
            <span style={{fontSize:14,fontWeight:500,color:MUTED,fontFamily:SF,letterSpacing:"-0.01em"}}>Set Expiration</span>
            <button onClick={()=>setExpiry(v=>!v)} style={{
              width:44,height:26,borderRadius:999,border:"none",cursor:"pointer",
              background:expiry?BLUE:CARD3,
              transition:"background 0.2s",position:"relative",padding:0,flexShrink:0,
            }}>
              <span style={{
                position:"absolute",top:3,left:expiry?20:3,
                width:20,height:20,borderRadius:"50%",
                background:"#fff",boxShadow:"0 1px 4px rgba(0,0,0,0.15)",
                transition:"left 0.18s cubic-bezier(0.34,1.56,0.64,1)",
              }}/>
            </button>
          </div>
          {expiry&&(
            <div>
              <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                {[["5m","5m"],["1h","1h"],["12h","12h"],["24h","24h"],["eod","End of day"],["custom","Custom"]].map(([v,l])=>(
                  <button key={v} onClick={()=>{
                    if(v==="custom"){setCustomExpiryOpen(true);}
                    else{setExpiryDur(v);}
                  }} style={{
                    flex:"1 1 calc(33% - 6px)",padding:"7px 0",borderRadius:8,border:"1px solid "+(expiryDur===v?BLUE:BORDER),
                    background:expiryDur===v?"rgba(59,130,246,0.07)":CARD2,
                    color:expiryDur===v?BLUE:MUTED,
                    fontSize:11,fontWeight:expiryDur===v?700:500,cursor:"pointer",fontFamily:SF,
                    transition:"all 0.12s",letterSpacing:"-0.01em",
                  }}>{l}</button>
                ))}
              </div>
              {expiryDur!=="custom"&&getExpiryLabel(expiryDur)&&(
                <div style={{marginTop:6,fontSize:11,color:MUTED,fontFamily:SF,textAlign:"right"}}>
                  Expires {getExpiryLabel(expiryDur)}
                </div>
              )}
              {expiryDur==="custom"&&customExpiryTime&&(
                <div style={{marginTop:6,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                  <span style={{fontSize:11,color:MUTED,fontFamily:SF}}>Expires {getExpiryLabel("custom")}</span>
                  <button onClick={()=>setCustomExpiryOpen(true)} style={{fontSize:11,color:BLUE,fontWeight:600,background:"none",border:"none",cursor:"pointer",fontFamily:SF}}>Edit</button>
                </div>
              )}
            </div>
          )}
          {/* ── Custom Expiry Modal ── */}
          {customExpiryOpen&&(()=>{
            const today=new Date();
            const days=Array.from({length:7},(_,i)=>{const d=new Date(today);d.setDate(today.getDate()+i);return d;});
            const selDay=customDay||days[0];
            const previewD=new Date(selDay);
            previewD.setHours(customHour,customMin,0,0);
            return(
            <div style={{position:"fixed",inset:0,zIndex:9999,display:"flex",alignItems:"center",justifyContent:"center",padding:"20px"}} onClick={()=>setCustomExpiryOpen(false)}>
              <div style={{position:"absolute",inset:0,background:"rgba(0,0,0,0.45)",backdropFilter:"blur(4px)"}}/>
              <div onClick={e=>e.stopPropagation()} style={{
                position:"relative",width:"100%",maxWidth:360,background:CARD,borderRadius:20,
                padding:"24px 22px 22px",boxShadow:"0 24px 60px rgba(0,0,0,0.2)",
              }}>
                {/* Header */}
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:20}}>
                  <div style={{fontSize:17,fontWeight:700,color:TEXT,fontFamily:SF,letterSpacing:"-0.02em"}}>Set Expiry</div>
                  <button onClick={()=>setCustomExpiryOpen(false)} style={{width:28,height:28,borderRadius:"50%",border:"none",background:CARD2,color:MUTED,fontSize:16,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>{"\u00D7"}</button>
                </div>

                {/* Day strip */}
                <div style={{fontSize:11,fontWeight:700,color:MUTED,textTransform:"uppercase",letterSpacing:"0.07em",fontFamily:SF,marginBottom:8}}>Date</div>
                <div style={{display:"flex",gap:6,marginBottom:20,overflowX:"auto",paddingBottom:2}}>
                  {days.map((d,i)=>{
                    const isSelected=selDay.toDateString()===d.toDateString();
                    const isToday=i===0;
                    return(
                      <button key={i} onClick={()=>setCustomDay(d)} style={{
                        flexShrink:0,display:"flex",flexDirection:"column",alignItems:"center",
                        padding:"8px 10px",borderRadius:12,border:"2px solid "+(isSelected?BLUE:BORDER),
                        background:isSelected?"rgba(59,130,246,0.08)":CARD2,
                        cursor:"pointer",fontFamily:SF,minWidth:50,
                        transition:"all 0.12s",
                      }}>
                        <span style={{fontSize:10,fontWeight:700,color:isSelected?BLUE:MUTED,textTransform:"uppercase",letterSpacing:"0.04em"}}>
                          {isToday?"Today":d.toLocaleDateString("en-US",{weekday:"short"})}
                        </span>
                        <span style={{fontSize:18,fontWeight:800,color:isSelected?BLUE:TEXT,lineHeight:1.2}}>
                          {d.getDate()}
                        </span>
                        <span style={{fontSize:10,color:isSelected?BLUE:MUTED}}>
                          {d.toLocaleDateString("en-US",{month:"short"})}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Time steppers */}
                <div style={{fontSize:11,fontWeight:700,color:MUTED,textTransform:"uppercase",letterSpacing:"0.07em",fontFamily:SF,marginBottom:8}}>Time</div>
                <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:10,marginBottom:16,background:CARD2,borderRadius:14,padding:"14px 12px",border:"1px solid "+BORDER}}>
                  {/* Hour */}
                  <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>
                    <button onClick={()=>setCustomHour(h=>(h+1)%24)} style={{width:36,height:36,borderRadius:9,border:"1px solid "+BORDER,background:CARD,fontSize:18,color:MUTED,cursor:"pointer"}}>+</button>
                    <div style={{width:64,textAlign:"center",fontSize:32,fontWeight:800,color:TEXT,fontFamily:SF,letterSpacing:"-0.04em"}}>
                      {String(customHour).padStart(2,"0")}
                    </div>
                    <button onClick={()=>setCustomHour(h=>(h+23)%24)} style={{width:36,height:36,borderRadius:9,border:"1px solid "+BORDER,background:CARD,fontSize:18,color:MUTED,cursor:"pointer"}}>{"\u2212"}</button>
                    <span style={{fontSize:10,fontWeight:600,color:MUTED,fontFamily:SF}}>HR</span>
                  </div>
                  <div style={{fontSize:28,fontWeight:800,color:MUTED,paddingBottom:24,fontFamily:SF}}>:</div>
                  {/* Minute */}
                  <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>
                    <button onClick={()=>setCustomMin(m=>(m+15)%60)} style={{width:36,height:36,borderRadius:9,border:"1px solid "+BORDER,background:CARD,fontSize:18,color:MUTED,cursor:"pointer"}}>+</button>
                    <div style={{width:64,textAlign:"center",fontSize:32,fontWeight:800,color:TEXT,fontFamily:SF,letterSpacing:"-0.04em"}}>
                      {String(customMin).padStart(2,"0")}
                    </div>
                    <button onClick={()=>setCustomMin(m=>(m+45)%60)} style={{width:36,height:36,borderRadius:9,border:"1px solid "+BORDER,background:CARD,fontSize:18,color:MUTED,cursor:"pointer"}}>{"\u2212"}</button>
                    <span style={{fontSize:10,fontWeight:600,color:MUTED,fontFamily:SF}}>MIN</span>
                  </div>
                  {/* AM/PM */}
                  <div style={{display:"flex",flexDirection:"column",gap:6,marginBottom:20}}>
                    {["AM","PM"].map(p=>{
                      const isAM=customHour<12;
                      const active=(p==="AM"&&isAM)||(p==="PM"&&!isAM);
                      return(
                        <button key={p} onClick={()=>{
                          if(p==="AM"&&customHour>=12) setCustomHour(h=>h-12);
                          if(p==="PM"&&customHour<12) setCustomHour(h=>h+12);
                        }} style={{
                          padding:"8px 12px",borderRadius:8,border:"1px solid "+(active?BLUE:BORDER),
                          background:active?"rgba(59,130,246,0.08)":CARD,
                          color:active?BLUE:MUTED,fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:SF,
                        }}>{p}</button>
                      );
                    })}
                  </div>
                </div>

                {/* Preview */}
                <div style={{textAlign:"center",padding:"10px",borderRadius:10,background:CARD2,marginBottom:16,fontSize:13,fontWeight:600,color:TEXT,fontFamily:SF,border:"1px solid "+BORDER}}>
                  {previewD.toLocaleString("en-US",{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",hour12:true})}
                </div>

                <button onClick={()=>{
                  const t=String(customHour).padStart(2,"0")+":"+String(customMin).padStart(2,"0");
                  setCustomExpiryTime(t);
                  setExpiryDur("custom");
                  setCustomExpiryOpen(false);
                }} style={{
                  width:"100%",padding:"13px",borderRadius:12,border:"none",fontFamily:SF,
                  fontSize:15,fontWeight:700,color:"#fff",background:BLUE,cursor:"pointer",
                }}>Confirm</button>
              </div>
            </div>
            );
          })()}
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
              Avg. Price {actPct}{"\u00A2"}
              <InfoTip text="Your estimated return if the market resolves in your favour. Calculated as: Amount \u00F7 (Price/100). Final payout may differ if odds shift before settlement." />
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
            {fmtUSD(toWin)}
          </div>
        </div>
      )}

      {/* ── CTA ── */}
      {wallet?(
        <button onClick={onTrade} style={{
          width:"100%",padding:"16px",borderRadius:14,fontFamily:SF,
          fontSize:16,fontWeight:700,cursor:"pointer",border:"none",
          background:BLUE,color:"#fff",letterSpacing:"-0.01em",
          boxShadow:"0 2px 8px rgba(37,99,235,0.28)",
          transition:"opacity 0.13s,transform 0.1s",
        }}
        onMouseEnter={e=>e.currentTarget.style.opacity="0.88"}
        onMouseLeave={e=>e.currentTarget.style.opacity="1"}
        onMouseDown={e=>e.currentTarget.style.transform="scale(0.99)"}
        onMouseUp={e=>e.currentTarget.style.transform="scale(1)"}>
          Trade
        </button>
      ):(
        /* Connect wallet = same blue style as Trade */
        <button onClick={onConnect} style={{
          width:"100%",padding:"16px",borderRadius:14,fontFamily:SF,
          fontSize:16,fontWeight:700,cursor:"pointer",border:"none",
          background:BLUE,color:"#fff",letterSpacing:"-0.01em",
          boxShadow:"0 2px 8px rgba(37,99,235,0.28)",
          transition:"opacity 0.13s,transform 0.1s",
        }}
        onMouseEnter={e=>e.currentTarget.style.opacity="0.88"}
        onMouseLeave={e=>e.currentTarget.style.opacity="1"}
        onMouseDown={e=>e.currentTarget.style.transform="scale(0.99)"}
        onMouseUp={e=>e.currentTarget.style.transform="scale(1)"}>
          Connect Wallet
        </button>
      )}

      <p style={{textAlign:"center",fontSize:12,fontWeight:400,color:MUTED,marginTop:10}}>
        By trading, you agree to the{" "}
        <span style={{color:BLUE,cursor:"pointer",textDecoration:"underline",textUnderlineOffset:2}}>Terms of Use</span>
      </p>
    </div>
  );
}
