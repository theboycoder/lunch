import { CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, DIM, GREEN, GREENL, RED, REDL, SF, BRAND } from '../../constants/theme';
import Pop from '../layout/Pop';
import { fmtUSD } from '../../utils';

export default function CloseModal({pos,yPct,nPct,onConfirm,onCancel}){
  /* live recalculation every render — yPct/nPct flow from App state */
  const isUp      = pos.side==="up";
  const curPct    = isUp?yPct:nPct;
  const shares    = pos.amt / pos.entryPct;
  const curVal    = shares * curPct;
  const pnl       = curVal - pos.amt;
  const pnlPct    = (pnl / pos.amt) * 100;
  const profit    = pnl >= 0;

  return(
    <Pop label="Close Position" onClose={onCancel}>
        {/* Header */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"18px 20px 0"}}>
          <div>
            <div style={{fontSize:15,fontWeight:700,color:TEXT,letterSpacing:"-0.02em"}}>Close Position</div>
            <div style={{fontSize:11,color:MUTED,marginTop:1}}>{isUp?"Long \u2191":"Short \u2193"} {"\u00B7"} {pos.tradeMode==="sell"?"Sell Order":"Buy Order"}</div>
          </div>
          <button onClick={onCancel} aria-label="Close" style={{width:28,height:28,borderRadius:"50%",border:"none",background:CARD2,color:MUTED,fontSize:16,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>{"\u00D7"}</button>
        </div>

        {/* Side + entry */}
        <div style={{padding:"12px 20px 0",display:"flex",alignItems:"center",gap:10}}>
          <span style={{padding:"5px 14px",borderRadius:999,fontSize:14,fontWeight:800,background:isUp?GREENL:REDL,color:isUp?GREEN:RED}}>
            {isUp?"\u2191 Up":"\u2193 Down"}
          </span>
          <span style={{fontSize:13,color:MUTED}}>Entered at {pos.entryPct}{"\u00A2"}</span>
          <span style={{marginLeft:"auto",fontSize:13,fontWeight:700,color:TEXT}}>{fmtUSD(pos.amt)}</span>
        </div>

        <div style={{height:1,background:BSOFT,margin:"14px 20px"}}/>

        {/* Live P&L block */}
        <div style={{
          margin:"0 20px",padding:"16px",borderRadius:14,
          background:profit?GREENL:REDL,
          display:"flex",justifyContent:"space-between",alignItems:"center",
        }}>
          <div>
            <div style={{fontSize:11,fontWeight:700,color:profit?GREEN:RED,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:3}}>
              {profit?"In the money \u2713":"Out of money"}
            </div>
            <div style={{fontSize:24,fontWeight:800,color:profit?GREEN:RED,letterSpacing:"-0.03em"}}>
              {pnl>=0?"+":"-"}{fmtUSD(Math.abs(pnl))}
            </div>
          </div>
          <div style={{textAlign:"right"}}>
            <div style={{fontSize:11,color:profit?GREEN:RED,fontWeight:600,marginBottom:3}}>Current value</div>
            <div style={{fontSize:20,fontWeight:800,color:profit?GREEN:RED,letterSpacing:"-0.02em"}}>{fmtUSD(curVal)}</div>
            <div style={{fontSize:12,color:profit?GREEN:RED,fontWeight:700,marginTop:2}}>
              {pnlPct>=0?"+":""}{pnlPct.toFixed(1)}%
            </div>
          </div>
        </div>

        <div style={{padding:"0 20px",marginTop:10}}>
          {[
            ["Trade",fmtUSD(pos.amt)+" USDC"],
            ["Shares",shares.toFixed(2)],
            ["Current odds",curPct+"\u00A2"],
            ["Payout",fmtUSD(curVal)+" USDC"],
          ].map(([l,v])=>(
            <div key={l} style={{display:"flex",justifyContent:"space-between",padding:"7px 0",borderBottom:"1px solid "+BSOFT}}>
              <span style={{fontSize:13,color:MUTED}}>{l}</span>
              <span style={{fontSize:13,fontWeight:700,color:TEXT}}>{v}</span>
            </div>
          ))}
        </div>

        <div style={{padding:"14px 20px 20px",display:"grid",gridTemplateColumns:"1fr 2fr",gap:10}}>
          <button onClick={onCancel} style={{padding:"14px",borderRadius:12,fontFamily:SF,fontSize:15,fontWeight:700,cursor:"pointer",border:"1px solid "+BORDER,background:CARD2,color:DIM,letterSpacing:"-0.01em"}}>Keep</button>
          <button onClick={()=>onConfirm(curVal)} style={{
            padding:"14px",borderRadius:12,fontFamily:SF,fontSize:15,fontWeight:700,
            cursor:"pointer",border:"none",background:BRAND,color:"#fff",
            letterSpacing:"-0.01em",
          }}>Collect {fmtUSD(curVal)}</button>
        </div>
    </Pop>
  );
}
