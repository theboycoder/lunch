import { useRef, useEffect } from "react";
import { TEXT, MUTED, LINE_C, SF } from '../../constants/theme';
import { fmtUSD } from '../../utils';

export default function LiveChart({data,openPrice,logoB64,onTargetDir}){
  const cvs=useRef(null);
  const hov=useRef({x:null});
  const raf=useRef(null);
  const st=useRef({yMin:null,yMax:null,lerpY:null});
  const dRef=useRef(data);
  const oRef=useRef(openPrice);
  useEffect(()=>{dRef.current=data;},[data]);
  useEffect(()=>{oRef.current=openPrice;},[openPrice]);

  useEffect(()=>{
    const el=cvs.current;if(!el)return;
    /* preload logo for tooltip */
    const logoImg=new Image();if(logoB64)logoImg.src=logoB64;
    const mv=e=>{const r=el.getBoundingClientRect();hov.current.x=e.clientX-r.left;};
    const lv=()=>{hov.current.x=null;};
    el.addEventListener("mousemove",mv);el.addEventListener("mouseleave",lv);
    const s=st.current;

    const draw=()=>{
      raf.current=requestAnimationFrame(draw);
      const dpr=window.devicePixelRatio||1;
      const W=el.offsetWidth,H=el.offsetHeight;
      if(!W||!H)return;
      if(el.width!==W*dpr||el.height!==H*dpr){el.width=W*dpr;el.height=H*dpr;}
      const ctx=el.getContext("2d");
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.clearRect(0,0,W,H);
      ctx.fillStyle="#ffffff";ctx.fillRect(0,0,W,H);

      const pts=dRef.current,op=oRef.current;
      const PAD={t:14,r:78,b:28,l:8};
      const cW=W-PAD.l-PAD.r,cH=H-PAD.t-PAD.b;

      if(!pts||pts.length<2){
        const tt=Date.now()/700;
        ctx.strokeStyle="rgba(36,92,60,0.25)";ctx.lineWidth=1.5;
        ctx.beginPath();
        for(let x=0;x<=cW;x+=2){const y=PAD.t+cH/2+Math.sin(x*0.04+tt)*7*Math.sin(tt*0.3);x===0?ctx.moveTo(PAD.l+x,y):ctx.lineTo(PAD.l+x,y);}
        ctx.stroke();return;
      }

      const viewPts=pts.length>300?pts.slice(-300):pts;
      /* the range always includes the price to beat, so its dashed line is always on the chart */
      const vals=viewPts.map(d=>d.v);
      if(oRef.current!=null)vals.push(oRef.current);
      const mn=Math.min(...vals),mx=Math.max(...vals);
      const sp=mx-mn||mn*0.0003;
      const tMin=mn-sp*0.28,tMax=mx+sp*0.28;
      if(s.yMin===null){s.yMin=tMin;s.yMax=tMax;}
      s.yMin+=(tMin-s.yMin)*0.07;s.yMax+=(tMax-s.yMax)*0.07;

      const toX=i=>PAD.l+(i/(viewPts.length-1||1))*cW;
      const toY=v=>PAD.t+cH-((v-s.yMin)/(s.yMax-s.yMin||0.001))*cH;
      const lastV=viewPts[viewPts.length-1].v;
      if(s.lerpY===null)s.lerpY=lastV;
      s.lerpY+=(lastV-s.lerpY)*0.15;

      for(let i=1;i<=4;i++){
        ctx.strokeStyle="rgba(0,0,0,0.05)";ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(PAD.l,PAD.t+(cH/4)*i);ctx.lineTo(PAD.l+cW,PAD.t+(cH/4)*i);ctx.stroke();
      }

      ctx.font="10px "+SF;ctx.textAlign="left";
      for(let i=0;i<=4;i++){
        const v=s.yMin+((s.yMax-s.yMin)*i/4),y=toY(v);
        if(y>PAD.t+4&&y<H-PAD.b-2){ctx.fillStyle="rgba(0,0,0,0.28)";ctx.fillText(fmtUSD(v),PAD.l+cW+5,y+3.5);}
      }

      ctx.textAlign="center";ctx.fillStyle="rgba(0,0,0,0.26)";ctx.font="10px "+SF;
      const tSpan=viewPts[viewPts.length-1].t-viewPts[0].t||1;
      for(let i=0;i<=4;i++){
        const ts=new Date(viewPts[0].t+(i/4)*tSpan);
        ctx.fillText(ts.toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}),PAD.l+(i/4)*cW,H-6);
      }

      /* ── Target pill: always on right edge, positioned at price level (clamped) ── */
      if(op){
        const ry=toY(op);
        const above = ry < PAD.t + 2;
        const below = ry > PAD.t + cH - 2;
        const inView = !above && !below;
        const dir = above ? "up" : below ? "down" : null; // "up" = target above view
        if(onTargetDir)onTargetDir(dir);
        ctx.save();
        ctx.font="700 10px "+SF;
        const PILL_W=68,PILL_H=20,PILL_R=6;
        const lx=PAD.l+cW+2;
        const clampedY = above ? PAD.t + PILL_H/2 + 3 : below ? PAD.t+cH - PILL_H/2 - 3 : ry;

        if(inView){
          /* dashed line across chart */
          ctx.setLineDash([5,4]);
          ctx.strokeStyle="rgba(80,80,90,0.38)";ctx.lineWidth=1;
          ctx.beginPath();ctx.moveTo(PAD.l,ry);ctx.lineTo(PAD.l+cW,ry);ctx.stroke();
          ctx.setLineDash([]);
        }
        /* pill */
        ctx.fillStyle="#3a3a44";
        ctx.beginPath();ctx.roundRect(lx,clampedY-PILL_H/2,PILL_W,PILL_H,PILL_R);ctx.fill();
        ctx.fillStyle="#fff";ctx.textAlign="center";
        const pillCx=lx+PILL_W/2, pillCy=clampedY;
        if(dir){
          /* animated bouncing arrow + text */
          const bounce=Math.sin(Date.now()*0.006)*(dir==="up"?-1.8:1.8);
          const arrowX=pillCx-24, arrowY=pillCy+(dir==="up"?-1:1)+bounce;
          ctx.beginPath();
          if(dir==="up"){
            ctx.moveTo(arrowX,arrowY+3.5);ctx.lineTo(arrowX+4,arrowY-2);ctx.lineTo(arrowX+8,arrowY+3.5);
          }else{
            ctx.moveTo(arrowX,arrowY-3.5);ctx.lineTo(arrowX+4,arrowY+2);ctx.lineTo(arrowX+8,arrowY-3.5);
          }
          ctx.strokeStyle="#fff";ctx.lineWidth=1.8;ctx.lineCap="round";ctx.lineJoin="round";ctx.stroke();
          ctx.fillText(fmtUSD(op),pillCx+6,pillCy+3.5);
        }else{
          ctx.fillText(fmtUSD(op),pillCx,pillCy+3.5);
        }
        ctx.restore();
      }

      /* smooth curve helper — quadratic bezier through midpoints */
      const smoothPath=(pts2)=>{
        if(pts2.length<1)return;
        ctx.moveTo(toX(0),toY(pts2[0].v));
        if(pts2.length===2){ctx.lineTo(toX(1),toY(pts2[1].v));return;}
        for(let i=1;i<pts2.length-1;i++){
          const mx=(toX(i)+toX(i+1))/2,my=(toY(pts2[i].v)+toY(pts2[i+1].v))/2;
          ctx.quadraticCurveTo(toX(i),toY(pts2[i].v),mx,my);
        }
        const last=pts2.length-1;
        ctx.quadraticCurveTo(toX(last-1),toY(pts2[last-1].v),toX(last),toY(pts2[last].v));
      };

      const grad=ctx.createLinearGradient(0,PAD.t,0,PAD.t+cH);
      grad.addColorStop(0,LINE_C+"28");grad.addColorStop(0.7,LINE_C+"08");grad.addColorStop(1,LINE_C+"00");
      ctx.beginPath();smoothPath(viewPts);
      ctx.lineTo(toX(viewPts.length-1),PAD.t+cH);ctx.lineTo(PAD.l,PAD.t+cH);
      ctx.closePath();ctx.fillStyle=grad;ctx.fill();

      ctx.beginPath();smoothPath(viewPts);
      ctx.strokeStyle=LINE_C;ctx.lineWidth=2.2;ctx.lineJoin="round";ctx.lineCap="round";ctx.stroke();

      const lx2=toX(viewPts.length-1),ly2=toY(s.lerpY);
      const pulse=(Math.sin(Date.now()*0.005)+1)/2;
      ctx.beginPath();ctx.arc(lx2,ly2,9+pulse*4,0,Math.PI*2);
      ctx.fillStyle=LINE_C+(Math.floor(10+pulse*20)).toString(16).padStart(2,"0");ctx.fill();
      ctx.beginPath();ctx.arc(lx2,ly2,4.5,0,Math.PI*2);ctx.fillStyle=LINE_C;ctx.fill();
      ctx.beginPath();ctx.arc(lx2,ly2,1.8,0,Math.PI*2);ctx.fillStyle="#fff";ctx.fill();

      const hx=hov.current.x;
      if(hx!==null&&hx>=PAD.l&&hx<=PAD.l+cW){
        const idx=Math.round(((hx-PAD.l)/cW)*(viewPts.length-1));
        const pt=viewPts[Math.max(0,Math.min(viewPts.length-1,idx))];
        const px=toX(idx),py=toY(pt.v);
        ctx.strokeStyle="rgba(0,0,0,0.08)";ctx.lineWidth=1;ctx.setLineDash([3,3]);
        ctx.beginPath();ctx.moveTo(px,PAD.t);ctx.lineTo(px,PAD.t+cH);ctx.stroke();
        ctx.beginPath();ctx.moveTo(PAD.l,py);ctx.lineTo(PAD.l+cW,py);ctx.stroke();
        ctx.setLineDash([]);
        const pStr=fmtUSD(pt.v);
        const tStr=new Date(pt.t).toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false});
        ctx.font="600 12px "+SF;
        const textW=Math.max(ctx.measureText(pStr).width,ctx.measureText(tStr).width);
        const LOGO_SZ=20,LOGO_PAD=8,GAP=8,H_TIP=44,SIDE_PAD=12;
        const tw=LOGO_SZ+LOGO_PAD+GAP+textW+SIDE_PAD;
        let tx=px+12;if(tx+tw>W-PAD.r-2)tx=px-tw-12;
        const ty=Math.max(PAD.t+2,Math.min(py-28,PAD.t+cH-H_TIP-4));
        ctx.shadowColor="rgba(0,0,0,0.10)";ctx.shadowBlur=12;
        ctx.fillStyle="#fff";ctx.strokeStyle="rgba(0,0,0,0.09)";ctx.lineWidth=1;
        ctx.beginPath();ctx.roundRect(tx,ty,tw,H_TIP,10);ctx.fill();ctx.stroke();
        ctx.shadowBlur=0;
        /* logo circle */
        const lx3=tx+LOGO_PAD,ly3=ty+H_TIP/2;
        if(logoImg.complete&&logoImg.naturalWidth>0){
          ctx.save();ctx.beginPath();ctx.arc(lx3+LOGO_SZ/2,ly3,LOGO_SZ/2,0,Math.PI*2);
          ctx.clip();ctx.drawImage(logoImg,lx3,ly3-LOGO_SZ/2,LOGO_SZ,LOGO_SZ);ctx.restore();
        }
        const textX=lx3+LOGO_SZ+GAP;
        ctx.fillStyle=MUTED;ctx.font="500 10px "+SF;ctx.textAlign="left";ctx.fillText(tStr,textX,ty+14);
        ctx.fillStyle=TEXT;ctx.font="700 12px "+SF;ctx.fillText(pStr,textX,ty+30);
        ctx.beginPath();ctx.arc(px,py,4,0,Math.PI*2);ctx.fillStyle=LINE_C;ctx.fill();
        ctx.beginPath();ctx.arc(px,py,1.8,0,Math.PI*2);ctx.fillStyle="#fff";ctx.fill();
      }
    };

    raf.current=requestAnimationFrame(draw);
    return()=>{cancelAnimationFrame(raf.current);el.removeEventListener("mousemove",mv);el.removeEventListener("mouseleave",lv);};
  },[]);

  return <canvas ref={cvs} style={{width:"100%",height:"100%",display:"block",cursor:"crosshair"}}/>;
}
