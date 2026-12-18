import { useState, useRef, useEffect } from "react";
import { CARD, CARD3, BORDER, SF } from '../../constants/theme';
import TradeForm from '../trade/TradeForm';
import PositionsPanel from '../market/PositionsPanel';

export default function Drawer({open,onDismiss:onClose,...rest}){
  useEffect(()=>{
    if(!open)return;
    const k=e=>{if(e.key==="Escape")onClose();};
    window.addEventListener("keydown",k);
    return()=>window.removeEventListener("keydown",k);
  },[open,onClose]);
  const [drag,setDrag]=useState(0);
  const [dragging,setDragging]=useState(false);
  const startY=useRef(null);
  const startXRef=useRef(null);

  const handleStart=(clientX,clientY)=>{
    startY.current=clientY;
    startXRef.current=clientX;
    setDragging(true);setDrag(0);
  };
  const handleMove=(clientX,clientY)=>{
    if(startY.current===null)return;
    const dx=Math.abs(clientX-(startXRef.current||clientX));
    const dy=clientY-startY.current;
    if(dx>dy)return;
    setDrag(Math.max(0,dy));
  };
  const handleEnd=()=>{
    if(drag>80)onClose();
    setDrag(0);setDragging(false);startY.current=null;startXRef.current=null;
  };

  // Touch events — only on the handle
  const onTouchStart=e=>{handleStart(e.touches[0].clientX,e.touches[0].clientY);};
  const onTouchMove=e=>{handleMove(e.touches[0].clientX,e.touches[0].clientY);};
  const onTouchEnd=handleEnd;

  // Pointer (mouse) events — only on the handle, for desktop mobile simulation
  const onPointerDown=e=>{
    if(e.pointerType==="touch")return;
    e.currentTarget.setPointerCapture(e.pointerId);
    handleStart(e.clientX,e.clientY);
  };
  const onPointerMove=e=>{
    if(e.pointerType==="touch"||startY.current===null)return;
    handleMove(e.clientX,e.clientY);
  };
  const onPointerUp=e=>{
    if(e.pointerType==="touch")return;
    handleEnd();
  };

  // Closed sits just below the screen (not 9999px away, which made the close jump instead of glide).
  const translate=open?`${drag}px`:"calc(100% + 48px)";
  const ease=open?"transform 0.38s cubic-bezier(0.32,0.72,0,1)":"transform 0.34s cubic-bezier(0.65,0,0.35,1)";
  return(
    <>
      <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.3)",zIndex:300,opacity:open&&drag<60?1-drag/180:0,pointerEvents:open?"auto":"none",transition:dragging?"none":"opacity 0.3s cubic-bezier(0.65,0,0.35,1)"}}/>
      <div
        style={{
          position:"fixed",bottom:0,left:0,right:0,zIndex:301,
          background:CARD,borderTop:"1px solid "+BORDER,borderRadius:"22px 22px 0 0",
          transform:`translateY(${translate})`,
          transition:dragging?"none":ease,
          padding:"0 20px",paddingBottom:"calc(env(safe-area-inset-bottom, 0px) + 20px)",maxHeight:"92vh",overflowY:"auto",fontFamily:SF,
          boxShadow:"0 -4px 40px rgba(0,0,0,0.09)",
        }}>
        {/* Drag handle — only this area initiates drag */}
        <div
          onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
          style={{display:"flex",justifyContent:"center",paddingTop:10,paddingBottom:14,cursor:"grab",touchAction:"none"}}>
          <div style={{width:48,height:5,borderRadius:99,background:CARD3}}/>
        </div>
        <TradeForm {...rest} isMobile={true}/>
        {rest.positions&&rest.positions.length>0&&<PositionsPanel positions={rest.positions} yPct={rest.yPct} nPct={rest.nPct} onClose={rest.onClose} onCashOut={rest.onCashOut} mobile/>}
      </div>
    </>
  );
}
