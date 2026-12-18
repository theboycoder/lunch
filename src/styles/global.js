import { BG, BORDER, BSOFT, TEXT, MUTED, GREEN, RED } from '../constants/theme';

export const globalStyles = `
  @font-face{font-family:'SF Pro Rounded';src:url('/fonts/SFNSRounded.ttf') format('truetype');font-weight:100 900;font-style:normal}
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  ::selection{background:rgba(147,197,253,0.45);color:${TEXT}}
  ::-moz-selection{background:rgba(147,197,253,0.45);color:${TEXT}}
  html,body{
    font-family:'SF Pro Rounded',-apple-system,BlinkMacSystemFont,system-ui,sans-serif;
    background:${BG};overflow-x:clip;
    -webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;
  }
  input,button,select,textarea{
    font-family:'SF Pro Rounded',-apple-system,BlinkMacSystemFont,system-ui,sans-serif;
  }
  h1,h2,h3,h4,h5,h6{
    font-family:'SF Pro Rounded',-apple-system,BlinkMacSystemFont,system-ui,sans-serif;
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
    font-family:'SF Pro Rounded',-apple-system,BlinkMacSystemFont,system-ui,sans-serif;
  }
  .pill:hover{border-color:rgba(0,0,0,0.25);color:${TEXT}}
  .pill-on{background:${TEXT}!important;border-color:${TEXT}!important;color:#fff!important;font-weight:700!important}
  .tab{
    padding:9px 0 10px;font-size:14px;font-weight:700;cursor:pointer;border:none;
    background:transparent;color:${MUTED};transition:all 0.13s;
    border-bottom:2px solid transparent;
    font-family:'SF Pro Rounded',-apple-system,BlinkMacSystemFont,system-ui,sans-serif;
    letter-spacing:-0.01em;
  }
  .tab.on{color:${TEXT};border-bottom-color:${TEXT}}
  .tab:hover{color:${TEXT}}
  .arow{transition:background 0.1s}
  .arow:hover{background:rgba(0,0,0,0.02)}
  @keyframes rowIn{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
  @keyframes modalIn{from{opacity:0;transform:scale(0.93) translateY(12px)}to{opacity:1;transform:none}}
  @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.3}}
  @keyframes livePing{0%{box-shadow:0 0 0 0 rgba(22,163,74,0.6)}70%{box-shadow:0 0 0 5px rgba(22,163,74,0)}100%{box-shadow:0 0 0 0 rgba(22,163,74,0)}}
  @keyframes redPing{0%{box-shadow:0 0 0 0 rgba(220,38,38,0.6)}70%{box-shadow:0 0 0 5px rgba(220,38,38,0)}100%{box-shadow:0 0 0 0 rgba(220,38,38,0)}}
  @keyframes bounceUp{0%,100%{transform:translateY(-50%) translateY(0)}50%{transform:translateY(-50%) translateY(-4px)}}
  @keyframes bounceDn{0%,100%{transform:translateY(-50%) translateY(0)}50%{transform:translateY(-50%) translateY(4px)}}
  .row-in{animation:rowIn 0.2s ease}
  button{-webkit-tap-highlight-color:transparent;cursor:pointer!important;transition:transform 0.08s ease,box-shadow 0.08s ease,filter 0.08s ease}
  button[disabled]{cursor:not-allowed!important}
  button:active{transform:scale(0.96)!important;filter:brightness(0.94)}
  .nav-item:active{transform:none!important;filter:none!important}
  .btn-up:active,.btn-dn:active{transform:scale(0.96)!important}
  @media(max-width:767px){
    .price-stats{flex-wrap:wrap!important;gap:14px!important}
    .chart-wrap{height:200px!important}
    .pill{padding:7px 14px!important;font-size:13px!important;min-height:36px}
    .tab{padding:11px 0 12px!important;font-size:15px!important}
  }
  *:focus-visible{outline:2px solid rgba(10,10,11,0.45);outline-offset:2px;border-radius:4px}
  @keyframes shimmer{0%{background-position:-400px 0}100%{background-position:400px 0}}
  .skel{background:linear-gradient(90deg,${BSOFT} 0%,#f5f5f7 40%,${BSOFT} 80%);background-size:800px 100%;animation:shimmer 1.4s ease infinite;border-radius:6px}
  @media(max-width:480px){
    .hdr-title{font-size:15px!important}
  }

  /* Sonner toast overrides */
  [data-sonner-toaster]{
    font-family:'SF Pro Rounded',-apple-system,BlinkMacSystemFont,system-ui,sans-serif!important;
  }
  [data-sonner-toast]{
    font-family:'SF Pro Rounded',-apple-system,BlinkMacSystemFont,system-ui,sans-serif!important;
    border-radius:14px!important;
    padding:14px 16px!important;
    box-shadow:0 6px 24px rgba(0,0,0,0.08),0 1px 4px rgba(0,0,0,0.04)!important;
  }
  [data-sonner-toast] [data-title]{
    font-weight:600!important;
    font-size:13px!important;
    letter-spacing:-0.01em!important;
  }
  [data-sonner-toast] [data-icon] svg{
    width:15px!important;height:15px!important;
  }
  [data-sonner-toast][data-type="success"]{
    background:#f0fdf4!important;
    color:#15803d!important;
    border:1px solid rgba(22,163,74,0.18)!important;
  }
  [data-sonner-toast][data-type="success"] [data-icon] svg{
    color:#16a34a!important;
  }
  [data-sonner-toast][data-type="error"]{
    background:#fef2f2!important;
    color:#b91c1c!important;
    border:1px solid rgba(220,38,38,0.18)!important;
  }
  [data-sonner-toast][data-type="error"] [data-icon] svg{
    color:#dc2626!important;
  }
  [data-sonner-toast][data-type="info"]{
    background:#eff6ff!important;
    color:#1e40af!important;
    border:1px solid rgba(36,92,60,0.18)!important;
  }
  [data-sonner-toast][data-type="info"] [data-icon] svg{
    color:#245c3c!important;
  }
  .liquid-range{-webkit-appearance:none;appearance:none;background:transparent;}
  .liquid-range::-webkit-slider-runnable-track{height:100%;background:transparent;}
  .liquid-range::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:34px;}
  .liquid-range::-moz-range-thumb{width:22px;height:34px;border:0;}
`;
