import { useState, useEffect, useMemo } from "react";

// Constants
import { BG, CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, DIM, GREEN, GREENL, RED, REDL, SF } from './constants/theme';
import { WIN_MS, XLM_LOGO } from './constants/config';

// Utils
import { pad, snap15, fmtT, fmtD, fmtUSD, haptic, mkAct, WALLETS } from './utils';
import { subscribeToTrades } from './contracts/events';

// Toast
import { Toaster } from 'sonner';

// Styles
import { globalStyles } from './styles/global';

// Hooks
import usePriceStream from './hooks/usePriceStream';
import useMarketTimer from './hooks/useMarketTimer';
import useWallet from './hooks/useWallet';
import useTrading from './hooks/useTrading';

// Components
import LiveChart from './components/charts/LiveChart';
import AnimatedHistChart from './components/charts/AnimatedHistChart';
import ChartOrders from './components/charts/ChartOrders';
import ConfirmModal from './components/trade/ConfirmModal';
import CloseModal from './components/trade/CloseModal';
import ShareCardModal from './components/trade/ShareCardModal';
import TradeForm from './components/trade/TradeForm';
import OnboardingModal from './components/common/OnboardingModal';
import Confetti from './components/common/Confetti';
import Drawer from './components/layout/Drawer';
import NavBar from './components/layout/NavBar';
import MobileTradeBar from './components/layout/MobileTradeBar';
import PositionsPanel from './components/market/PositionsPanel';
import MarketInfo from './components/market/MarketInfo';
import PriceStats from './components/market/PriceStats';
import TimePills from './components/market/TimePills';
import FadeIn, { StaggerIn, StaggerChild } from './components/common/FadeIn';
import ProfileView from './components/profile/ProfileView';
import MarketsView from './components/markets/MarketsView';
import DepositModal from './components/wallet/DepositModal';

const INIT = 0.3812;

export default function App() {
  // ── Responsive state ──
  const [mobile, setMobile] = useState(() => window.innerWidth < 768);
  const [narrow, setNarrow] = useState(() => window.innerWidth < 960);
  useEffect(() => {
    const h = () => { setMobile(window.innerWidth < 768); setNarrow(window.innerWidth < 960); };
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);

  // ── Core hooks ──
  const priceStream = usePriceStream();
  const { chartData, price, open, dispP, yPct, nPct, delta, vol } = priceStream;

  const walletState = useWallet();
  const { wallet, usdcBalance, connect, disconnect, deposit } = walletState;

  const trading = useTrading(priceStream, walletState, false); // settling passed below
  const {
    side, setSide, tradeMode, setTradeMode, orderType, setOrderType, amt, setAmt,
    positions, setPositions, closedPositions, setClosedPositions,
    doTrade, confirmTrade, closePosition, handleCashOut,
    confirmOrder, setConfirmOrder, closingPos, setClosingPos,
    sharePos, setSharePos, showConfetti, setShowConfetti,
  } = trading;

  const timer = useMarketTimer(priceStream, positions, setPositions, setClosedPositions);
  const { wStart, wEnd, cd, settling, marketLive, setMarketLive } = timer;

  // ── View + UI state ──
  const [activeView, setActiveView] = useState("market");
  const [marketsReset, setMarketsReset] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [targetDir, setTargetDir] = useState(null);
  const [aTab, setATab] = useState("act");
  const [selectedPill, setSelectedPill] = useState(0);

  // ── Activity feed ──
  const [acts, setActs] = useState(() => Array.from({ length: 12 }, () => mkAct(50)));
  useEffect(() => {
    const sub = subscribeToTrades({
      getYPct: () => yPct,
      onTrade: (trade) => setActs(p => [trade, ...p.slice(0, 22)]),
    });
    return () => sub.unsubscribe();
  }, [yPct]);

  // ── Derived data ──
  const pills = Array.from({ length: 13 }, (_, i) => ({ t: new Date(wStart.getTime() + (i - 4) * WIN_MS), off: i - 4 }));

  // Synthetic data for past/future pill windows (stub — replace with real API)
  const pillData = useMemo(() => {
    const off = selectedPill;
    if (off === 0) return null;
    const winStart = new Date(wStart.getTime() + off * WIN_MS);
    const winEnd = new Date(winStart.getTime() + WIN_MS);
    const seed = Math.abs(off) * 7;
    const resolved = ((seed + off) % 3) === 0 ? "down" : "up";
    const BASE = INIT;
    const openP = BASE * (1 + ((seed % 20) - 10) * 0.001);
    const closeP = openP * (1 + (resolved === "up" ? 1 : -1) * ((seed % 8) + 2) * 0.0005);
    const upPct = resolved === "up" ? ~~((seed % 20) + 55) : ~~((seed % 20) + 25);
    const pillVol = ~~((seed * 89 + 200) % 900 + 150);
    const pts = Array.from({ length: 60 }, (_, j) => {
      const t = winStart.getTime() + j * (WIN_MS / 60);
      const v = openP * (1 + Math.sin(j * 0.35 + seed) * 0.0025 * (j / 15 + 1) + Math.cos(j * 0.7 + seed * 2) * 0.001);
      return { t, v };
    });
    const pillActs = Array.from({ length: 8 }, (_, k) => {
      const ks = (k + 1) * (seed + 3);
      return { id: "pa" + k, w: WALLETS[ks % WALLETS.length], up: (ks % 3) !== 0, amt: ~~((ks * 37) % 490 + 10), s: ~~((ks * 11) % 55 + 2) };
    });
    return { winStart, winEnd, resolved, openP, closeP, upPct, vol: pillVol, pts, isPast: off < 0, acts: pillActs };
  }, [selectedPill, wStart]);

  // ── Trade props bundle (passed to TradeForm + Drawer) ──
  const tradeProps = {
    side, setSide, orderType, setOrderType, tradeMode, setTradeMode,
    amt, setAmt, yPct, nPct, wallet, onTrade: doTrade, onConnect: connect,
    positions, onClose: closePosition, onCashOut: handleCashOut,
    usdcBalance, targetDir,
    resolved: pillData?.isPast ? pillData.resolved : undefined,
  };

  return (
    <div style={{ minHeight: "100vh", background: BG, color: TEXT, fontFamily: SF, fontSize: 14, WebkitFontSmoothing: "antialiased", MozOsxFontSmoothing: "grayscale" }}>
      <style>{globalStyles}</style>

      {/* ── NAV ── */}
      <NavBar
        activeView={activeView} setActiveView={setActiveView}
        mobile={mobile} narrow={narrow}
        wallet={wallet}
        onConnect={connect}
        onDisconnect={disconnect}
        onDeposit={() => setDepositOpen(true)}
        onOpenOnboarding={() => setOnboardingOpen(true)}
        marketsReset={marketsReset} setMarketsReset={setMarketsReset}
      />

      {/* ── VIEWS ── */}
      {activeView === "profile" && (
        <div style={{ maxWidth: 820, margin: "0 auto", padding: mobile ? "16px 14px 100px" : "28px 28px 64px", width: "100%" }}>
          <ProfileView
            wallet={wallet} positions={positions} closedPositions={closedPositions}
            yPct={yPct} nPct={nPct} usdcBalance={usdcBalance}
            onCashOut={handleCashOut} onClose={closePosition} mobile={mobile}
            onShare={pos => setSharePos(pos)}
          />
        </div>
      )}

      {activeView === "markets" && (
        <MarketsView
          wStart={wStart} wEnd={wEnd} yPct={yPct} nPct={nPct}
          vol={vol} closedPositions={closedPositions} mobile={mobile}
          resetSignal={marketsReset}
          onEnter={() => { setActiveView("market"); window.scrollTo(0, 0); }}
        />
      )}

      {activeView === "market" && (
        <div style={{ display: "flex", flexDirection: mobile ? "column" : "row", maxWidth: 1200, margin: "0 auto", width: "100%", alignItems: "stretch" }}>

          {/* LEFT MAIN */}
          <div style={{ flex: "1 1 0", minWidth: 0, padding: mobile ? "14px 14px 180px" : "24px 28px 64px", width: "100%" }}>

            {/* Title */}
            <FadeIn immediate>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18, flexWrap: "nowrap", overflow: "hidden" }}>
                <img src={XLM_LOGO} style={{ width: 50, height: 50, borderRadius: "50%", flexShrink: 0, objectFit: "contain", background: "#fff", border: "1px solid " + BSOFT }} alt="XLM" />
                <div style={{ minWidth: 0 }}>
                  <h1 className="hdr-title" style={{
                    fontSize: mobile ? 17 : 21, fontWeight: 800, color: TEXT, lineHeight: 1.2,
                    marginBottom: 2, letterSpacing: "-0.025em",
                    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontFamily: SF,
                  }}>XLM Up or Down – 15 Min</h1>
                  <div style={{
                    fontSize: 13, fontWeight: 400, color: MUTED,
                    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontFamily: SF,
                  }}>{fmtD(wStart)}, {fmtT(wStart)} – {fmtT(wEnd)} ET</div>
                </div>
              </div>
            </FadeIn>

            {/* ── Price Stats + Chart ── */}
            {selectedPill === 0 ? (
              <>
                {/* Live market */}
                <FadeIn delay={0.08} immediate>
                  <PriceStats
                    openPrice={open} dispP={dispP} delta={delta}
                    price={price} settling={settling}
                    countdown={cd} mobile={mobile}
                  />
                </FadeIn>
                <FadeIn delay={0.16} immediate>
                  <div style={{ background: CARD, borderRadius: 16, border: "1px solid " + BORDER, overflow: "hidden", marginBottom: 12, boxShadow: "0 1px 4px rgba(0,0,0,0.05)", position: "relative" }}>
                    <div className="chart-wrap" style={{ height: mobile ? 210 : 320, paddingTop: 8 }}>
                      <LiveChart data={chartData} openPrice={open} logoB64={XLM_LOGO} onTargetDir={setTargetDir} />
                    </div>
                    <ChartOrders acts={acts} mobile={mobile} />
                  </div>
                </FadeIn>
              </>
            ) : pillData && (
              <>
                {/* Past or Future market */}
                {pillData.isPast ? (
                  <>
                    {/* Outcome + Price Stats inline */}
                    <FadeIn delay={0.06}>
                      <PriceStats
                        openPrice={pillData.openP} dispP={pillData.closeP}
                        delta={((pillData.closeP - pillData.openP) / pillData.openP * 100)}
                        price={pillData.closeP} settling={false}
                        countdown={null} mobile={mobile}
                        outcome={pillData.resolved}
                        onGoLive={() => setSelectedPill(0)}
                      />
                    </FadeIn>

                    {/* Chart */}
                    <FadeIn delay={0.14}>
                      <div style={{ background: CARD, borderRadius: 16, border: "1px solid " + BORDER, overflow: "hidden", marginBottom: 12, boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
                        <div style={{ height: mobile ? 210 : 300, position: "relative" }}>
                          <AnimatedHistChart allPts={pillData.pts} openP={pillData.openP} key={selectedPill} />
                        </div>
                      </div>
                    </FadeIn>

                  </>
                ) : (
                  /* ── Upcoming window ── */
                  <>
                    <FadeIn delay={0.06}>
                      <PriceStats
                        openPrice={null} dispP={dispP} delta={delta}
                        price={price} settling={false}
                        countdown={(() => {
                          const secLeft = Math.max(0, ~~((pillData.winStart.getTime() - Date.now()) / 1000));
                          return { m: ~~(secLeft / 60), s: secLeft % 60 };
                        })()}
                        mobile={mobile}
                      />
                    </FadeIn>

                    {/* Live chart */}
                    <FadeIn delay={0.14}>
                      <div style={{ background: CARD, borderRadius: 16, border: "1px solid " + BORDER, overflow: "hidden", marginBottom: 12, boxShadow: "0 1px 4px rgba(0,0,0,0.05)", position: "relative" }}>
                        <div className="chart-wrap" style={{ height: mobile ? 210 : 300, paddingTop: 8 }}>
                          <LiveChart data={chartData} openPrice={null} logoB64={XLM_LOGO} />
                        </div>
                        <ChartOrders acts={acts} mobile={mobile} />
                      </div>
                    </FadeIn>
                  </>
                )}
              </>
            )}

            {/* Time pills */}
            <FadeIn delay={0.22}>
              <TimePills pills={pills} selectedPill={selectedPill} setSelectedPill={setSelectedPill} />
            </FadeIn>

            {/* Positions */}
            {positions.length > 0 && (
              <FadeIn delay={0.26}>
                <div style={{ marginBottom: 16 }}>
                  <PositionsPanel positions={positions} yPct={yPct} nPct={nPct} onClose={closePosition} onCashOut={handleCashOut} />
                </div>
              </FadeIn>
            )}

            {/* Market Info */}
            <FadeIn delay={0.3}>
              <MarketInfo vol={pillData ? pillData.vol : vol} wStart={pillData ? pillData.winStart : wStart} wEnd={pillData ? pillData.winEnd : wEnd} />
            </FadeIn>

            {/* Activity */}
            <FadeIn delay={0.34} immediate>
              <div style={{ background: CARD, borderRadius: 14, border: "1px solid " + BORDER, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
                <div style={{ display: "flex", gap: 16, padding: "0 16px", borderBottom: "1px solid " + BORDER, alignItems: "center" }}>
                  {[["act", "Activity"], ["rules", "Rules"]].map(([k, l]) => (
                    <button key={k} className={"tab" + (aTab === k ? " on" : "")} onClick={() => setATab(k)}>{l}</button>
                  ))}
                  <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 600, color: MUTED, fontFamily: SF }}>
                    ${(pillData ? pillData.vol : vol).toLocaleString()} vol.
                    {pillData && <span style={{ marginLeft: 6, fontSize: 10, color: MUTED, fontWeight: 500 }}>{pillData.isPast ? "Final" : "Est."}</span>}
                  </span>
                </div>
                {aTab === "act" && (
                  <div style={{ maxHeight: 260, overflowY: "auto" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 72px 64px 44px", padding: "7px 16px", fontSize: 10, color: MUTED, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", borderBottom: "1px solid " + BSOFT, background: "rgba(0,0,0,0.015)", fontFamily: SF }}>
                      <span>Trader</span><span style={{ textAlign: "center" }}>Side</span><span style={{ textAlign: "right" }}>Amt</span><span style={{ textAlign: "right" }}>Time</span>
                    </div>
                    {(pillData ? pillData.acts : acts).map(a => (
                      <div key={a.id} className="arow row-in" style={{ display: "grid", gridTemplateColumns: "1fr 72px 64px 44px", padding: "8px 16px", borderBottom: "1px solid " + BSOFT, alignItems: "center" }}>
                        <span style={{ color: DIM, fontSize: 12, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontFamily: SF }}>{a.w}</span>
                        <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 3, padding: "2px 9px", borderRadius: 999, fontSize: 11, fontWeight: 700, background: a.up ? GREENL : REDL, color: a.up ? GREEN : RED, whiteSpace: "nowrap", fontFamily: SF }}>{a.up ? "↑ Yes" : "↓ No"}</span>
                        <span style={{ color: TEXT, fontSize: 12, fontWeight: 600, fontFamily: SF, textAlign: "right" }}>${a.amt}</span>
                        <span style={{ color: MUTED, fontSize: 11, fontFamily: SF, textAlign: "right" }}>{pillData ? "—" : a.s + "s"}</span>
                      </div>
                    ))}
                  </div>
                )}
                {aTab === "rules" && (
                  <div style={{ padding: "18px 16px", fontSize: 13, color: DIM, lineHeight: 1.8, fontFamily: SF }}>
                    <p style={{ marginBottom: 8 }}>Resolves <strong style={{ color: TEXT, fontWeight: 700 }}>Yes (Up)</strong> if XLM/USD price at window close is ≥ the opening price. Otherwise resolves <strong style={{ color: TEXT, fontWeight: 700 }}>No (Down)</strong>.</p>
                    <p style={{ fontSize: 12, color: MUTED }}>Price source: Chainlink XLM/USD on-chain oracle. Each winning share redeems for $1.00 USDC.</p>
                  </div>
                )}
              </div>
            </FadeIn>

          </div>{/* end left main */}

          {/* ── RIGHT SIDEBAR (desktop) ── */}
          {!mobile && (
            <div style={{
              width: 340, flexShrink: 0,
              position: "sticky", top: 52,
              height: "calc(100vh - 52px)",
              overflowY: "auto", padding: "20px 16px 32px",
              scrollbarWidth: "none",
            }}>
              <style>{".sidebar-inner::-webkit-scrollbar{display:none}"}</style>
              <FadeIn delay={0.18} y={24} immediate>
                <div style={{
                  background: CARD, border: "1px solid " + BORDER,
                  borderRadius: 18, boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
                  overflow: "hidden",
                }}>
                  <div style={{ padding: "0 20px 20px" }}>
                    <TradeForm {...tradeProps} isMobile={false} />
                  </div>
                </div>
              </FadeIn>
            </div>
          )}

        </div>
      )}{/* end market layout */}

      {/* ── MOBILE sticky bar ── */}
      {mobile && activeView === "market" && !(pillData?.isPast) && (
        <MobileTradeBar
          positions={positions} yPct={yPct} nPct={nPct}
          setSide={setSide} setTradeMode={setTradeMode}
          setDrawer={setDrawer}
        />
      )}
      {/* ── MOBILE resolved bar for past markets ── */}
      {mobile && activeView === "market" && pillData?.isPast && (
        <div style={{
          position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 220,
          padding: "10px 14px", paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)",
          background: "linear-gradient(to top," + BG + " 70%,transparent)",
        }}>
          <div style={{
            padding: "14px", borderRadius: 12, fontFamily: SF,
            background: CARD, border: "1px solid " + BORDER,
            display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
          }}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <circle cx="9" cy="9" r="9" fill={GREEN}/>
              <path d="M5.5 9.5L7.5 11.5L12.5 6.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span style={{ fontSize: 14, fontWeight: 700, color: TEXT }}>Market Resolved</span>
          </div>
        </div>
      )}

      {/* ── Modals & Overlays ── */}
      {mobile && <Drawer open={drawer} onClose={() => setDrawer(false)} {...tradeProps} />}
      {confirmOrder && <ConfirmModal order={confirmOrder} tradeMode={tradeMode} onConfirm={confirmTrade} onCancel={() => setConfirmOrder(null)} />}
      {closingPos && <CloseModal pos={closingPos.pos} yPct={yPct} nPct={nPct} onConfirm={val => closePosition(closingPos.pos.id, val)} onCancel={() => setClosingPos(null)} />}
      {depositOpen && <DepositModal wallet={wallet} onDeposit={v => { deposit(v); }} onClose={() => setDepositOpen(false)} />}
      {sharePos && <ShareCardModal pos={sharePos} onClose={() => setSharePos(null)} />}
      {onboardingOpen && <OnboardingModal onClose={() => setOnboardingOpen(false)} />}
      {showConfetti && <Confetti onDone={() => setShowConfetti(false)} />}
      <Toaster position={mobile ? "bottom-center" : "bottom-right"} expand={false} gap={8} visibleToasts={3} toastOptions={{ duration: 3500 }} />
    </div>
  );
}
