import { useState, useRef } from "react";
import { CARD, CARD3, BORDER, SF } from '../../constants/theme';
import TradeForm from '../trade/TradeForm';
import PositionsPanel from '../market/PositionsPanel';

export default function Drawer({open,onClose,...rest}){
  const [drag,setDrag]=useState(0);
  const [dragging,setDragging]=useState(false);
  const startY=useRef(null);
  const startXRef=useRef(null);
  const onTouchStart=e=>{
    startY.current=e.touches[0].clientY;
    startXRef.current=e.touches[0].clientX;
    setDragging(true);setDrag(0);
  };
  const onTouchMove=e=>{
    if(startY.current===null)return;
    const dx=Math.abs(e.touches[0].clientX-(startXRef.current||e.touches[0].clientX));
    const dy=e.touches[0].clientY-startY.current;
    if(dx>dy)return;
    const d=Math.max(0,dy);
    setDrag(d);
  };
  const onTouchEnd=()=>{
    if(drag>80)onClose();
    setDrag(0);setDragging(false);startY.current=null;startXRef.current=null;
  };
  const translateY=open?drag:9999;
  return(
    <>
      <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.3)",zIndex:300,opacity:open&&drag<60?1-drag/180:0,pointerEvents:open?"auto":"none",transition:dragging?"none":"opacity 0.22s"}}/>
      <div
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
        style={{
          position:"fixed",bottom:0,left:0,right:0,zIndex:301,
          background:CARD,borderTop:"1px solid "+BORDER,borderRadius:"22px 22px 0 0",
          transform:`translateY(${translateY}px)`,
          transition:dragging?"none":"transform 0.32s cubic-bezier(0.32,0.72,0,1)",
          padding:"0 20px",paddingBottom:"calc(env(safe-area-inset-bottom, 0px) + 20px)",maxHeight:"92vh",overflowY:"auto",fontFamily:SF,
          boxShadow:"0 -4px 40px rgba(0,0,0,0.09)",
        }}>
        <div style={{display:"flex",justifyContent:"center",paddingTop:10,paddingBottom:14,cursor:"grab"}}>
          <div style={{width:48,height:5,borderRadius:99,background:CARD3}}/>
        </div>
        <TradeForm {...rest} isMobile={true}/>
        {rest.positions&&rest.positions.length>0&&<PositionsPanel positions={rest.positions} yPct={rest.yPct} nPct={rest.nPct} onClose={rest.onClose} onCashOut={rest.onCashOut} mobile/>}
      </div>
    </>
  );
}
