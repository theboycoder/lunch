import { BG, BORDER, BRAND, BSOFT, TEXT, MUTED, SF } from "../constants/theme";

export const globalStyles = `
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  ::selection{background:rgba(147,197,253,0.45);color:${TEXT}}
  ::-moz-selection{background:rgba(147,197,253,0.45);color:${TEXT}}
  html,body{
    font-family:${SF};
    background:${BG};overflow-x:clip;
    -webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;
  }
  input,button,select,textarea{
    font-family:${SF};font-variant-numeric:tabular-nums; /* a button resets these, and a number that ticks in one would shake everything beside it */
  }
  h1,h2,h3,h4,h5,h6{
    font-family:${SF};
  }
  input::placeholder{color:#c0c0c8!important;font-weight:800}
  input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
  input[type=number]{-moz-appearance:textfield}
  ::-webkit-scrollbar{width:4px;height:4px}
  ::-webkit-scrollbar-thumb{background:#d0d0da;border-radius:2px}
  .pill{
    background:transparent;border:1px solid ${BORDER};color:${MUTED};
    padding:5px 12px;border-radius:999px;font-size:12px;font-weight:500;
    cursor:pointer;transition:all 0.13s;white-space:nowrap;
    font-family:${SF};
  }
  .pill:hover{border-color:rgba(0,0,0,0.25);color:${TEXT}}
  .pill-on{background:${TEXT}!important;border-color:${TEXT}!important;color:#fff!important;font-weight:700!important}
  .tab{
    padding:9px 0 10px;font-size:14px;font-weight:700;cursor:pointer;border:none;
    background:transparent;color:${MUTED};transition:all 0.13s;
    border-bottom:2px solid transparent;
    font-family:${SF};
    letter-spacing:-0.01em;
  }
  .tab.on{color:${TEXT};border-bottom-color:${TEXT}}
  .tab:hover{color:${TEXT}}
  .arow:hover{background:rgba(0,0,0,0.02)}
  @keyframes tapped{40%{transform:scale(.93)}}
  .field{transition:border-color .2s}.field:hover{border-color:#c9ccd2!important}.field:focus-within{border-color:${BRAND}!important}
  .rows>*+* .rowline,.rows>li+li>button{border-top:1px solid #e2e2e8}
  @keyframes rowIn{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
  .typed{display:inline-block;animation:typed .2s cubic-bezier(.2,.8,.2,1)}@keyframes typed{from{opacity:0;transform:translateY(.16em)}}
  .caret{flex-shrink:0;width:4px;height:.8em;margin-left:.09em;border-radius:9px;animation:caret 1.1s linear infinite}@keyframes caret{0%,52%{opacity:1}62%,90%{opacity:0}100%{opacity:1}}.amount::selection{background:rgba(10,90,60,.16)}
  @keyframes tick{from{transform:translateY(-100%)}to{transform:none}}
  .tick-slot{position:relative;width:1ch;height:1.4em;text-align:center;overflow:hidden;-webkit-mask:linear-gradient(transparent,#000 20%,#000 80%,transparent);mask:linear-gradient(transparent,#000 20%,#000 80%,transparent)}
  .tick-slot>span{display:block;height:100%;position:relative}
  .tick>span{position:absolute;inset:100% 0 auto}
  .tick{animation:tick 0.4s cubic-bezier(0.32,0.72,0,1)}
  @media(prefers-reduced-motion:reduce){.tick{animation:none}}
  /* The phone's menu (layout/Tabs.jsx). When it closes, the row of tabs slides so the one you're on lands in the round button. The
     curve is a spring without a bounce: it sets off gently, so nothing jumps in its first frame. */
  .ways{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}
  @container (min-width:600px){.ways{--say:15px;grid-template-columns:repeat(4,minmax(0,1fr))}}
  .tabs{--soft:linear(0,0.051,0.164,0.295,0.424,0.54,0.639,0.721,0.787,0.839,0.88,0.911,0.935,0.953,0.967,0.977,0.985,0.99,0.995,0.998,1);--w:min(100cqw,440px);position:fixed;left:10px;right:10px;bottom:0;height:calc(env(safe-area-inset-bottom, 0px) + 68px);z-index:230;container-type:inline-size;pointer-events:none;view-transition-name:tabs}
  .tabs nav{--w:min(100cqw,440px);position:absolute;left:calc((100cqw - var(--w)) / 2);bottom:calc(env(safe-area-inset-bottom, 0px) + 12px);width:var(--w);height:56px;border-radius:28px;overflow:hidden;pointer-events:auto;background:#fff;box-shadow:0 0 0 1px rgba(28,33,31,.07),0 6px 24px rgba(28,33,31,.13)}
  .tabs.small nav{left:0;width:56px}
  .tabs nav{translate:0 0;transition:width .55s var(--soft),left .55s var(--soft),translate .4s cubic-bezier(.32,.72,0,1)}.tabs.away nav,[data-typing] .tabs nav{translate:0 calc(100% + env(safe-area-inset-bottom, 0px) + 40px)}
  [data-typing]{--tab-l:0px!important;--tab-b:0px!important}[data-typing] .tabs-fade{display:none}
  .tabs .strip{position:relative;width:var(--w);height:100%;display:flex;transition:transform .55s var(--soft)}
  .tabs.small .strip{transform:translateX(calc(28px - (var(--at) + .5) * var(--w) / 5))}
  .tabs .strip>button{position:relative;flex:1;height:100%;padding:0;border:none;background:none;font-family:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:color .15s}
  .tabs.small .soon{opacity:0}
  .tabs .soon{position:absolute;top:4px;left:calc(50% + 6px);padding:1px 6px;border-radius:999px;font-size:9.5px;font-weight:750;box-shadow:0 0 0 2px #fff}
  .tabs .here{position:absolute;left:5px;top:5px;bottom:5px;width:calc(var(--w) / 5 - 10px);border-radius:26px;transform:translateX(calc(var(--at) * var(--w) / 5));transition:transform .24s cubic-bezier(.2,.8,.2,1),opacity .2s;will-change:transform}.tabs.small .here{opacity:0}
  .tabs .open{position:absolute;inset:0;width:100%;border:none;background:none;cursor:pointer;border-radius:50%}
  .tabs .f{fill:currentColor;fill-opacity:0;transition:fill-opacity .15s}.tabs [aria-current] .f{fill-opacity:1} /* the tab you're on is filled in */
  .tabs .cut{transition:stroke .15s}.tabs [aria-current] .cut{stroke:#e5efe8}.tabs.small [aria-current] .cut{stroke:#fff}
  .tabs-fade{position:fixed;left:0;right:0;bottom:0;height:88px;z-index:15;pointer-events:none;background:linear-gradient(to top,#fdfdfd 68%,rgba(253,253,253,0))} /* the page melts away under the menu instead of showing around it */
  /* What shares its row */
  .dock{--under:calc(env(safe-area-inset-bottom, 0px) + 12px)}[data-typing] .dock{--under:8px}
  .tab-row{--soft:linear(0,0.051,0.164,0.295,0.424,0.54,0.639,0.721,0.787,0.839,0.88,0.911,0.935,0.953,0.967,0.977,0.985,0.99,0.995,0.998,1);margin-left:var(--tab-l,0px);margin-bottom:var(--tab-b,0px);transition:margin .55s var(--soft)}
  @media(prefers-reduced-motion:reduce){.tabs,.tabs *,.tab-row{transition:none!important}}
  @keyframes modalIn{from{opacity:0;transform:scale(0.93) translateY(12px)}to{opacity:1;transform:none}}
  @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.3}}
  .livedot{display:inline-block;width:8px;height:8px;margin:0 7px 1px 1px;border-radius:50%;background:#16a34a;animation:livePing 1.8s infinite}@media(prefers-reduced-motion:reduce){.livedot{animation:none}}
  .livedot.hot{background:#c22f2f;animation-name:hotPing}@keyframes hotPing{0%{box-shadow:0 0 0 0 rgba(194,47,47,.55)}70%,100%{box-shadow:0 0 0 5px rgba(194,47,47,0)}}
  @keyframes livePing{0%{box-shadow:0 0 0 0 rgba(22,163,74,0.6)}70%{box-shadow:0 0 0 5px rgba(22,163,74,0)}100%{box-shadow:0 0 0 0 rgba(22,163,74,0)}}
  @keyframes redPing{0%{box-shadow:0 0 0 0 rgba(220,38,38,0.6)}70%{box-shadow:0 0 0 5px rgba(220,38,38,0)}100%{box-shadow:0 0 0 0 rgba(220,38,38,0)}}
  @keyframes bounceUp{0%,100%{transform:translateY(-50%) translateY(0)}50%{transform:translateY(-50%) translateY(-4px)}}
  @keyframes bounceDn{0%,100%{transform:translateY(-50%) translateY(0)}50%{transform:translateY(-50%) translateY(4px)}}
  .row-in{animation:rowIn 0.2s ease}
  /* Pressed: it dims a little and eases back. Nothing changes size, so nothing jumps. */
  button,.arow{-webkit-tap-highlight-color:transparent;transition:opacity 0.22s ease,background 0.2s ease}
  button{cursor:pointer!important}
  button[disabled]{cursor:not-allowed!important}
  button:not([disabled]):active,.arow:active{opacity:0.72!important}
  .arow:has(button:active){opacity:1!important}
  /* Working (common/Busy.jsx) */
  [data-card] [data-sonner-toaster]{visibility:hidden}
  /* an agent (common/Orb.jsx): colours turning inside a ball of glass */
  .orb{--deep:oklch(.42 .15 var(--h));--main:oklch(.68 .2 calc(var(--h) + 24));--light:oklch(.92 .1 calc(var(--h) + 78));--pop:oklch(.72 .2 calc(var(--h) - 62));position:relative;display:block;flex-shrink:0;width:var(--s);height:var(--s);border-radius:50%;overflow:hidden;isolation:isolate;background:var(--deep);transition:filter .42s}
  /* Two layers of colour and a ribbon of light, each turning off its own centre and stretching as it goes, so they swirl past each other. */
  .orb>i{position:absolute;inset:-34%;border-radius:50%;transform-origin:44% 58%;background:radial-gradient(circle at 32% 34%,var(--light) 4%,transparent 30%),radial-gradient(circle at 70% 40%,var(--pop) 10%,transparent 38%),radial-gradient(circle at 46% 74%,var(--main) 6%,transparent 40%);animation:swirl 7s linear var(--at,0s) infinite}
  .orb>i+i{inset:-24%;transform-origin:60% 40%;background:radial-gradient(circle at 68% 66%,var(--light) 2%,transparent 24%),radial-gradient(circle at 28% 60%,var(--pop) 8%,transparent 32%),radial-gradient(circle at 58% 26%,var(--main) 6%,transparent 32%);opacity:.9;animation-duration:10s;animation-direction:reverse}
  .orb>i+i+i{inset:-22%;transform-origin:50% 50%;background:radial-gradient(ellipse 62% 17% at 46% 32%,var(--light),transparent 72%),radial-gradient(ellipse 46% 18% at 54% 80%,var(--pop),transparent 74%);opacity:1;animation-duration:6s;animation-direction:normal}
  @keyframes swirl{0%{transform:rotate(0) scale(1.16,.84)}25%{transform:rotate(90deg) scale(.86,1.18)}50%{transform:rotate(180deg) scale(1.18,.88)}75%{transform:rotate(270deg) scale(.86,1.14)}to{transform:rotate(360deg) scale(1.16,.84)}}
  .orb::after{content:"";position:absolute;inset:0;border-radius:50%;background:radial-gradient(ellipse 46% 32% at 36% 17%,rgba(255,255,255,.95),rgba(255,255,255,0) 72%),radial-gradient(circle at 50% 42%,transparent 52%,color-mix(in oklch,var(--deep) 62%,transparent) 100%),radial-gradient(ellipse 60% 26% at 58% 96%,rgba(255,255,255,.55),transparent 75%);box-shadow:inset 0 0 calc(var(--s)*.06) rgba(255,255,255,.55)}
  .orb[data-off]{filter:saturate(.25) opacity(.75)}
  @media (prefers-reduced-motion:reduce){.orb>i{animation:none}}
  .ripple{position:absolute;left:-52px;top:-52px;width:104px;height:104px;border-radius:50%;border:5px solid;box-sizing:border-box;animation:ripple .9s ease-out forwards}@keyframes ripple{from{transform:scale(.9);opacity:.9}to{transform:scale(2.1);opacity:0}}
  .sways{display:block;animation:sways 5.2s ease-in-out infinite}@keyframes sways{0%,100%{transform:translateY(0) rotate(-.8deg)}50%{transform:translateY(-5px) rotate(1.4deg)}}
  .beats{animation:beats 1s ease-in-out infinite}@keyframes beats{0%,40%,100%{transform:none}15%{transform:scale(1.07)}}
  @media (prefers-reduced-motion:reduce){.sways,.beats,.coin{animation:none}}
  .party{position:absolute;inset:0;z-index:-1;overflow:hidden;border-radius:inherit;pointer-events:none;--ray:rgba(166,244,192,.1)}.party[data-day]{--ray:rgba(36,92,60,.055)}
  [data-asleep] *{animation-play-state:paused!important}
  .rays{position:absolute;background:repeating-conic-gradient(var(--ray) 0 10deg,transparent 10deg 20deg);-webkit-mask:radial-gradient(circle,#000 12%,transparent 58%);mask:radial-gradient(circle,#000 12%,transparent 58%);animation:ring 90s linear infinite}
  .fall{position:absolute;top:0;perspective:420px;animation:fall var(--fall) linear infinite;animation-delay:var(--at)}
  @keyframes fall{from{transform:translateY(-60px) rotate(-10deg)}to{transform:translateY(calc(100% + 20px)) rotate(16deg)}}
  @keyframes gone{86%{opacity:1}100%{opacity:0}}
  .coin{position:relative;display:block;width:var(--s);height:var(--s);transform-style:preserve-3d;animation:tumble var(--turn) linear infinite}
  .coin.rocks{animation:rocks 5.6s ease-in-out infinite}@keyframes rocks{0%,100%{transform:rotate3d(.2,1,0,-34deg)}50%{transform:rotate3d(.2,1,0,34deg)}}
  @keyframes tumble{from{transform:rotate3d(.35,1,0,0)}to{transform:rotate3d(.35,1,0,360deg)}}
  .coin>i{position:absolute;inset:0;border-radius:50%;background:#5fbf83}.coin>i:nth-child(1){transform:translateZ(calc(var(--s)*-.06))}.coin>i:nth-child(2){transform:translateZ(calc(var(--s)*-.03))}.coin>i:nth-child(4){transform:translateZ(calc(var(--s)*.03))}.coin>i:nth-child(5){transform:translateZ(calc(var(--s)*.06))}
  .coin>em{position:absolute;inset:0;display:grid;place-items:center;border-radius:50%;box-sizing:border-box;border:calc(var(--s)*.09) solid #a6f4c0;background:#7fdca0;box-shadow:inset 0 0 0 1px rgba(36,92,60,.16);font:850 calc(var(--s)*.56)/1 Intern,sans-serif;color:#245c3c;backface-visibility:hidden;transform:translateZ(calc(var(--s)*.076))}.coin>em+em{transform:rotateY(180deg) translateZ(calc(var(--s)*.076))}
  @media (prefers-reduced-motion:reduce){.rays{animation:none}}
  @keyframes step{from{opacity:0;transform:translateY(7px)}}
  /* An agent's talk: its orb beside what it says, stirred while it works, its words arriving one at a time, and a strategy that builds itself. */
  .beside{display:none}@media(min-width:1120px){.beside{display:block;position:absolute;left:-46px;top:-3px}.by-agent+.by-agent .beside{display:none}}
  .thinks{display:flex;align-items:center;gap:20px;min-height:84px;padding-top:18px;font-size:19px;font-weight:750;letter-spacing:-.025em}
  .thinks.big{flex-direction:column;justify-content:center;gap:34px;min-height:min(46vh,380px);font-size:27px;font-weight:800;letter-spacing:-.04em;text-align:center}
  .stir{position:relative;display:block;flex-shrink:0;animation:stir 2.1s ease-in-out infinite}.stir .orb{animation:squish 1.7s ease-in-out infinite}
  .stir>i{position:absolute;left:62%;top:16%;width:calc(var(--s)*.2);height:calc(var(--s)*.2);border-radius:50%;background:radial-gradient(circle at 34% 28%,#fff,oklch(.87 .1 calc(var(--h,150) + 30)) 55%,oklch(.7 .16 var(--h,150)));opacity:0;animation:bub 2.4s cubic-bezier(.3,.5,.5,1) infinite}
  .stir>i:nth-of-type(2){left:78%;top:30%;width:calc(var(--s)*.13);height:calc(var(--s)*.13);animation-delay:.6s}.stir>i:nth-of-type(3){left:44%;top:6%;width:calc(var(--s)*.1);height:calc(var(--s)*.1);animation-delay:1.2s}.stir>i:nth-of-type(4){left:70%;top:10%;width:calc(var(--s)*.15);height:calc(var(--s)*.15);animation-delay:1.8s}
  @keyframes bub{0%{transform:translate(0,0) scale(.2);opacity:0}18%{opacity:1}100%{transform:translate(calc(var(--s)*.28),calc(var(--s)*-.62)) scale(1);opacity:0}}
  @keyframes stir{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
  @keyframes squish{0%,100%{border-radius:50%;transform:scale(1)}25%{border-radius:58% 42% 47% 53%/45% 57% 43% 55%;transform:scale(1.05,.95)}50%{border-radius:44% 56% 58% 42%/56% 44% 56% 44%;transform:scale(.96,1.04)}75%{border-radius:55% 45% 42% 58%/42% 55% 45% 58%;transform:scale(1.03,.98)}}
  .afloat{position:relative;display:block;animation:stir 4.6s ease-in-out infinite}.afloat::after{content:"";position:absolute;left:16%;right:16%;bottom:calc(var(--s)*-.13);height:calc(var(--s)*.09);border-radius:50%;background:oklch(.45 .12 var(--h,150));opacity:.2;filter:blur(7px)}
  .afloat.still{display:grid;animation:none}
  .gleam{background:linear-gradient(100deg,#7b7b86 38%,#17181a 50%,#7b7b86 62%) 100% 0/280% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:gleam 1.7s linear infinite}@keyframes gleam{to{background-position:-40% 0}}
  .word{display:inline-block;animation:word .3s cubic-bezier(.2,.7,.2,1) both}@keyframes word{from{opacity:0;transform:translateY(7px)}}
  .say{background:#fff;box-shadow:0 0 0 1px #e2e2e8,0 8px 28px -8px rgba(20,40,30,.16);transition:box-shadow .2s}.say:focus-within{box-shadow:0 0 0 1.5px #8fb8a0,0 10px 32px -8px rgba(20,60,38,.24)}
  .build>*{animation:lay .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(.28s + var(--n,9)*.085s)}@keyframes lay{from{opacity:0;transform:translateY(16px)}}
  .build>:nth-child(1){--n:0}.build>:nth-child(2){--n:1}.build>:nth-child(3){--n:2}.build>:nth-child(4){--n:3}.build>:nth-child(5){--n:4}.build>:nth-child(6){--n:5}.build>:nth-child(7){--n:6}.build>:nth-child(8){--n:7}.build>:nth-child(9){--n:8}
  .reach{transform-origin:0 50%}.build .reach{animation:reach .7s cubic-bezier(.3,.8,.2,1) both;animation-delay:calc(.42s + var(--n,9)*.085s)}@keyframes reach{from{transform:scaleX(0)}}
  .build .draws{stroke-dasharray:1;animation:draws 1s cubic-bezier(.4,.1,.2,1) .45s both}@keyframes draws{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}.build .after{animation:after .3s ease 1.25s both}@keyframes after{from{opacity:0}}
  @media (prefers-reduced-motion:reduce){.stir,.stir *,.afloat,.gleam,.word,.build>*,.build .reach,.build .draws,.build .after{animation:none!important}.gleam{color:#6a6a74;background:none}.stir>i{display:none}}
  /* An avatar's loop: a strip of frames, one step at a time. */
  .reel{animation:reel 2s infinite}@keyframes reel{from{transform:translateX(0)}to{transform:translateX(var(--last))}}
  .twinkle{opacity:0;animation:twinkle 2.2s step-end infinite}@keyframes twinkle{0%{opacity:1}6%{opacity:0}}
  .lick{animation:lick .7s ease-in-out infinite alternate}@keyframes lick{from{transform:scaleY(.82) skewX(-5deg)}to{transform:scaleY(1.12) skewX(6deg)}}
  .packrow{container-type:inline-size}.walkers{display:none}@container (max-width:420px){.hall{display:none}.packname{white-space:normal;max-width:112px;line-height:1.15}}@container (min-width:760px){.walkers{display:block}.fills{max-width:460px}} /* the pack's strip: who's in it only walks past where there's room beside the bar */
  .eager{transform-origin:50% 90%;animation:eager 3.4s ease-in-out infinite}@keyframes eager{0%,62%,100%{transform:rotate(-3deg)}67%{transform:rotate(-9deg) translateY(-3px)}72%{transform:rotate(7deg) translateY(-3px)}77%{transform:rotate(-7deg)}82%{transform:rotate(5deg)}88%{transform:rotate(-4deg)}}
  .parade{display:flex;width:max-content;animation:parade 52s linear infinite}@keyframes parade{to{transform:translateX(-50%)}}
  .drift{animation:drift var(--t) ease-in-out infinite alternate}@keyframes drift{from{transform:translate(0,7px)}to{transform:translate(var(--x),-11px)}}
  .bob{animation:bob 2.6s ease-in-out infinite}@keyframes bob{0%,100%{transform:translateY(5px)}50%{transform:translateY(-5px)}}
  @media (prefers-reduced-motion:reduce){.reel,.lick,.bob,.twinkle,.parade,.drift,.eager{animation:none}}
  /* The agents list beside a chat: rounded rows, no rules between them. */
  .side{--edge:10px;--row:16px;--here:#d3e6da}.side .rows>*+* .rowline{border-top-color:transparent}
  .step{animation:step 0.34s cubic-bezier(0.32,0.72,0,1)}
  @keyframes dot{0%,60%,100%{opacity:.28;transform:none}30%{opacity:1;transform:translateY(-3px)}}
  @keyframes ring{to{transform:rotate(360deg)}}.waiting{width:1.2em;height:1.2em;flex-shrink:0;animation:ring .9s linear infinite}.waiting circle{fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round}.waiting circle:first-child{opacity:.18}
  .dots{display:inline-flex;align-items:center;gap:4px;flex-shrink:0}.dots i{width:5px;height:5px;border-radius:50%;background:currentColor;opacity:.28;animation:dot 1.3s ease-in-out infinite}.dots i:nth-child(2){animation-delay:.16s}.dots i:nth-child(3){animation-delay:.32s}
  @media (prefers-reduced-motion:reduce){.waiting{animation-duration:2.4s}.dots i{animation:none;opacity:.7}}
  @media(max-width:767px){
    .price-stats{flex-wrap:wrap!important;gap:14px!important}
    .chart-wrap{height:200px!important}.chart-wrap.fits{height:clamp(176px,calc(100dvh - 505px),210px)!important}
    .pill{padding:7px 14px!important;font-size:13px!important;min-height:36px}
    .tab{padding:11px 0 12px!important;font-size:15px!important}
  }
  *:focus-visible{outline:2px solid rgba(10,10,11,0.45);outline-offset:2px}
  @keyframes shimmer{0%{background-position:-400px 0}100%{background-position:400px 0}}
  .skel{background:linear-gradient(90deg,${BSOFT} 0%,#f5f5f7 40%,${BSOFT} 80%);background-size:800px 100%;animation:shimmer 1.4s ease infinite;border-radius:6px}
  @media(max-width:480px){
    .hdr-title{font-size:15px!important}
  }

  /* Copying (common/CopyBtn.jsx): the sheets shrink away, the tick draws itself, the word rolls. */
  .cp-i,.cp-w{display:inline-grid;place-items:center}.cp-i>*,.cp-w>*{grid-area:1/1}
  .cp-a{transition:transform .34s cubic-bezier(.32,.72,0,1),opacity .2s .08s}
  .cp-b{color:var(--tick,#15803d);transform:scale(.7);transition:transform .3s cubic-bezier(.32,.72,0,1)}
  .cp-b path{stroke-dasharray:1.02;stroke-dashoffset:1.02;transition:stroke-dashoffset .2s cubic-bezier(.65,0,.35,1)}
  .cp[data-on=true] .cp-a{transform:scale(.35);opacity:0;transition:transform .24s cubic-bezier(.65,0,.35,1),opacity .14s .06s}
  .cp[data-on=true] .cp-b{transform:none;transition-delay:.1s}
  .cp[data-on=true] .cp-b path{stroke-dashoffset:0;transition:stroke-dashoffset .38s .14s cubic-bezier(.32,.72,0,1)}
  .cp-w{overflow:hidden;line-height:1.35}.cp-w>*{transition:transform .36s cubic-bezier(.32,.72,0,1)}
  .cp-w>:last-child,.cp[data-on=true] .cp-w>:first-child{transform:translateY(-105%)}.cp-w>:last-child{transform:translateY(105%)}
  .cp[data-on=true] .cp-w>:last-child{transform:none}
  .menu{transition:margin-top .42s cubic-bezier(.32,.72,0,1),top .42s cubic-bezier(.32,.72,0,1)}[data-trading] .menu{margin-top:-52px;top:-52px!important}
  .hush,.dial{scrollbar-width:none}.hush::-webkit-scrollbar,.dial::-webkit-scrollbar{display:none}
  .dial{overscroll-behavior-x:contain;-webkit-mask:linear-gradient(90deg,transparent,#000 22%,#000 78%,transparent);mask:linear-gradient(90deg,transparent,#000 22%,#000 78%,transparent)}

  /* Messages (common/Toast.jsx) slide in and out on the drawer's curve, solid all the way. */
  [data-sonner-toast]{transition:transform .42s cubic-bezier(.32,.72,0,1),height .3s,opacity .2s!important}
  @media(min-width:601px){[data-sonner-toast]{width:var(--width)}}
  [data-sonner-toaster]{transition:bottom .42s cubic-bezier(.32,.72,0,1)}
  [data-sonner-toast][data-visible=true]{opacity:1!important}
  [data-sonner-toast][data-y-position=top][data-mounted=false]{--y:translateY(-150px)}
  [data-sonner-toast][data-y-position=bottom][data-mounted=false]{--y:translateY(150px)}
  [data-sonner-toast][data-y-position=top][data-removed=true][data-front=true][data-swipe-out=false]{--y:translateY(-150px)}
  [data-sonner-toast][data-y-position=bottom][data-removed=true][data-front=true][data-swipe-out=false]{--y:translateY(150px)}
  [data-sonner-toast][data-removed=true]{transition:transform .19s cubic-bezier(.5,0,.9,.6)!important}
  .liquid-range{-webkit-appearance:none;appearance:none;background:transparent;}
  .liquid-range::-webkit-slider-runnable-track{height:100%;background:transparent;}
  .liquid-range::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:34px;}
  .liquid-range::-moz-range-thumb{width:22px;height:34px;border:0;}
`;
