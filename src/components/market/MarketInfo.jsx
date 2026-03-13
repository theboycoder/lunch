import { CARD, BORDER, BSOFT, TEXT, MUTED, SF } from '../../constants/theme';
import { fmtT, fmtD } from '../../utils';

export default function MarketInfo({vol,wStart,wEnd}){
  const items=[
    {l:"24h Volume",v:"$"+vol.toLocaleString()},
    {l:"Liquidity",v:"$"+(~~(vol*2.3)).toLocaleString()},
    {l:"Window",v:fmtT(wStart)+" \u2013 "+fmtT(wEnd)},
    {l:"Closes",v:fmtD(wEnd)},
    {l:"Resolution",v:"Chainlink XLM/USD"},
    {l:"Network",v:"Stellar Mainnet"},
  ];
  return(
    <div style={{background:CARD,border:"1px solid "+BORDER,borderRadius:14,overflow:"hidden",marginBottom:16,boxShadow:"0 1px 3px rgba(0,0,0,0.04)"}}>
      <div style={{padding:"11px 16px",borderBottom:"1px solid "+BORDER,fontSize:11,fontWeight:700,color:MUTED,textTransform:"uppercase",letterSpacing:"0.08em"}}>
        Market Info
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr"}}>
        {items.map((it,i)=>(
          <div key={it.l} style={{padding:"12px 16px",borderBottom:i<4?"1px solid "+BSOFT:"none",borderRight:i%2===0?"1px solid "+BSOFT:"none"}}>
            <div style={{fontSize:10,fontWeight:700,color:MUTED,marginBottom:4,textTransform:"uppercase",letterSpacing:"0.06em"}}>{it.l}</div>
            <div style={{fontSize:13,fontWeight:600,color:TEXT,letterSpacing:"-0.01em"}}>{it.v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
