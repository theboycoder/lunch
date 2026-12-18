import { toPlaybook, customBook } from './components/agents/plays';
import { useState, useEffect, useMemo } from "react";

// Constants
import { BG, CARD, CARD2, BORDER, BSOFT, TEXT, MUTED, DIM, GREEN, GREENL, RED, REDL, SF } from './constants/theme';
import { WIN_MS, ASSET_LOGO, ROUNDS } from './constants/config';

// Utils
import { pad, snap15, fmtT, fmtD, fmtUSD, haptic, mkAct, WALLETS, priceAt } from './utils';

// Toast
import { Toaster, toast } from 'sonner';

// Styles
import { globalStyles } from './styles/global';

// Hooks
import usePriceStream from './hooks/usePriceStream';
import useLive, { oddsOf, chanceOf, quote } from './hooks/useLive';
import useMarketTimer from './hooks/useMarketTimer';
import useWallet from './hooks/useWallet';
import useTrading from './hooks/useTrading';

// Components
import LiveChart from './components/charts/LiveChart';
import AnimatedHistChart from './components/charts/AnimatedHistChart';
import ConfirmModal from './components/trade/ConfirmModal';
import CloseModal from './components/trade/CloseModal';
import TradeForm from './components/trade/TradeForm';
import OnboardingModal from './components/common/OnboardingModal';
import Segmented from './components/common/Segmented';
import Confetti from './components/common/Confetti';
import Drawer from './components/layout/Drawer';
import NavBar from './components/layout/NavBar';
import MobileTradeBar from './components/layout/MobileTradeBar';
import PositionsPanel from './components/market/PositionsPanel';
import PriceStats from './components/market/PriceStats';
import MarketHead from './components/market/MarketHead';
import FadeIn from './components/common/FadeIn';
import ProfileView from './components/profile/ProfileView';
import MarketsView from './components/markets/MarketsView';
import HomeView from './components/markets/HomeView';
import ExploreView from './components/social/ExploreView';
import AgentsView from './components/agents/AgentsView';
import PersonView from './components/social/PersonView';
import AgentView from './components/social/AgentView';
import SettingsView from './components/settings/SettingsView';
import AccountPanel from './components/social/AccountPanel';
import RoundCard, { liveRound } from './components/markets/RoundCard';
import WalletPicker from './components/wallet/WalletPicker';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

import { ASSET_INIT as INIT } from './constants/config';

const NONE = [];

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
  const { chartData, price, open, dispP, delta, vol } = priceStream;

  const walletState = useWallet();
  const { wallet, usdcBalance, connect, disconnect, deposit } = walletState;

  const [roundKey, setRoundKey] = useState("2m");
  const round = ROUNDS.find(r => r.key === roundKey);
  const live = useLive(walletState);
  const [yPct, nPct] = oddsOf(live.rounds[roundKey], price);
  const trading = useTrading(priceStream, walletState, false, round.label, live, roundKey); // settling passed below
  const {
    side, setSide, tradeMode, setTradeMode, orderType, setOrderType, amt, setAmt,
    positions, setPositions, closedPositions, setClosedPositions,
    doTrade, confirmTrade, closePosition, handleCashOut,
    confirmOrder, setConfirmOrder, closingPos, setClosingPos,
    sharePos, setSharePos, showConfetti, setShowConfetti,
  } = trading;

  // Signed in, the engine settles calls; the local timer only rolls the window.
  const timer = useMarketTimer(priceStream, live.on ? NONE : positions, setPositions, setClosedPositions, round.ms);
  const { wStart, wEnd, cd, settling, marketLive, setMarketLive } = timer;
  const closed = settling || wEnd.getTime() - Date.now() <= round.stop * 1000;
  // Once the engine's price history arrives, the price to beat is the price when this round opened.
  const historyReady = chartData.length > 0;
  useEffect(() => {
    if (historyReady) priceStream.setOpenPrice(priceAt(chartData, wStart.getTime()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyReady]);

  const engineRound = live.rounds[roundKey];
  const engineOpen = engineRound && engineRound.open * 1000 === wStart.getTime() ? engineRound.openPrice : null;
  useEffect(() => {
    if (engineOpen) priceStream.setOpenPrice(engineOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineOpen]);

  // ── View + UI state ──
  const [activeView, setActiveView] = useState("home");
  const reduceMotion = useReducedMotion();
  const [person, setPerson] = useState(null);
  const openPerson = handle => { setPerson(handle); setActiveView("person"); window.scrollTo(0, 0); };
  const [agentId, setAgentId] = useState(null);
  const [agentBack, setAgentBack] = useState("explore");
  const [editAgent, setEditAgent] = useState(null); // an agent to reopen in the setup walkthrough
  const [copyFrom, setCopyFrom] = useState(null); // another trader's playbook to start with your own lunch money
  const openAgent = id => { setAgentBack(activeView); setAgentId(id); setActiveView("agent"); window.scrollTo(0, 0); };
  const [marketsReset, setMarketsReset] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [chartRange, setChartRange] = useState("30s");
  const chartCut = chartRange === "30s" ? Date.now() - 30000 : wStart.getTime();
  const chartIn = chartData.filter(p => p.t >= chartCut);
  // The chart draws its last 300 points, so thin out a long round to fit the whole of it.
  const chartStep = Math.ceil(chartIn.length / 300);
  const chartView = chartIn.length > 1
    ? (chartStep > 1 ? chartIn.filter((_, i) => i % chartStep === 0 || i === chartIn.length - 1) : chartIn)
    : chartData.slice(-30);

  // Trade a round length. Its price to beat is the price when its current window opened.
  const openRound = (key, pick) => {
    if (pick) setSide(pick);
    if (key !== roundKey && positions.length && !live.on) {
      toast.error("Your open position settles at the end of this round first.");
    } else if (key !== roundKey) {
      const r = ROUNDS.find(x => x.key === key);
      setRoundKey(key);
      priceStream.setOpenPrice(priceAt(chartData, Math.floor(Date.now() / r.ms) * r.ms));
    }
    setActiveView("market");
    window.scrollTo(0, 0);
  };

  const [targetDir, setTargetDir] = useState(null);
  const [selectedPill, setSelectedPill] = useState(0);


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
    amt, setAmt, yPct, nPct, wallet, onTrade: closed ? () => {} : doTrade, onConnect: connect, closed, stop: round.stop,
    positions, onClose: closePosition, onCashOut: handleCashOut,
    usdcBalance: live.on ? walletState.me?.balance ?? 0 : usdcBalance, targetDir, me: walletState.me, onMe: walletState.setMe,
    quote: (s, amount, chance) => quote(live.rounds[roundKey], s, amount, chance ?? chanceOf(live.rounds[roundKey], price)),
    resolved: pillData?.isPast ? pillData.resolved : undefined,
    onAutopilot: () => { setDrawer(false); setActiveView("agents"); window.scrollTo(0, 0); },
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
        me={walletState.me} onMe={walletState.setMe}
        onOpenOnboarding={() => setOnboardingOpen(true)}
        marketsReset={marketsReset} setMarketsReset={setMarketsReset}
      />

      {/* ── VIEWS ── one piece that glides up on the drawer's curve when the page changes, no fade */}
      <motion.div key={activeView + ":" + (person || "") + ":" + (agentId || "")}
        initial={reduceMotion ? false : { y: 36 }} animate={{ y: 0 }} transition={{ duration: 0.55, ease: [0.32, 0.72, 0, 1] }}>
      {activeView === "profile" && (
        <div style={{ maxWidth: 820, margin: "0 auto", padding: mobile ? "16px 14px 100px" : "28px 28px 64px", width: "100%" }}>
          <ProfileView
            wallet={wallet} walletInfo={walletState.walletInfo} positions={positions} closedPositions={closedPositions}
            yPct={yPct} nPct={nPct} usdcBalance={usdcBalance}
            onCashOut={handleCashOut} onClose={closePosition} mobile={mobile}
            onSettings={() => { setActiveView("settings"); window.scrollTo(0, 0); }}
            agents={<AccountPanel walletState={walletState} mobile={mobile} onAgent={openAgent} onAgents={() => { setActiveView("agents"); window.scrollTo(0, 0); }}
              onPick={p => { setCopyFrom({ playbook: p.id === "custom" ? customBook("2m", 1) : toPlaybook(p, "2m", 1), round: "2m" }); setActiveView("agents"); }} />}
          />
        </div>
      )}

      {activeView === "explore" && <ExploreView mobile={mobile} onPerson={openPerson} onAgent={openAgent} me={walletState.me} />}

      {activeView === "agents" && <AgentsView walletState={walletState} rounds={live.rounds} price={price} mobile={mobile} onAgent={openAgent} editId={editAgent} onEdited={() => setEditAgent(null)} copyFrom={copyFrom} onCopied={() => setCopyFrom(null)} />}

      {activeView === "settings" && <SettingsView walletState={walletState} mobile={mobile} onBack={() => setActiveView("profile")} onPublic={() => walletState.me && openPerson(walletState.me.name || walletState.me.address)} />}

      {activeView === "person" && person && (
        <PersonView handle={person} mobile={mobile} onPerson={openPerson} onAgent={openAgent} onBack={() => setActiveView("explore")}
          isMe={!!walletState.me && (person === walletState.me.name || person === walletState.me.address)} />
      )}

      {activeView === "agent" && agentId && (
        <AgentView id={agentId} mobile={mobile} onPerson={openPerson} onBack={() => setActiveView(agentBack)} me={walletState.me} onMe={walletState.setMe}
          onEdit={id => { setEditAgent(id); setActiveView("agents"); window.scrollTo(0, 0); }}
          onCopy={c => { setCopyFrom(c); setActiveView("agents"); }} />
      )}

      {activeView === "home" && (
        <HomeView data={chartData} price={price} rounds={live.rounds} mobile={mobile} onEnter={openRound} onMarkets={() => { setActiveView("markets"); window.scrollTo(0, 0); }} />
      )}

      {activeView === "markets" && (
        <MarketsView data={chartData} price={price} rounds={live.rounds} roundKey={roundKey} mobile={mobile} onEnter={openRound} />
      )}

      {activeView === "market" && (
        <div style={{ display: "flex", flexDirection: mobile ? "column" : "row", maxWidth: 1200, margin: "0 auto", width: "100%", alignItems: "stretch" }}>

          {/* LEFT MAIN */}
          <div style={{ flex: "1 1 0", minWidth: 0, padding: mobile ? "14px 14px 180px" : "24px 28px 64px", width: "100%" }}>

            {/* ── Price Stats + Chart ── */}
            {selectedPill === 0 ? (
              <>
                {/* Live market: one card holds the title, the three price columns and the chart */}
                <FadeIn delay={0.06} immediate>
                  <div style={{ background: CARD, borderRadius: 24, border: "1px solid " + BORDER, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.05)", position: "relative", padding: mobile ? "18px 16px 14px" : "28px 32px 20px", containerType: "inline-size" }}>
                    <MarketHead logo={ASSET_LOGO} label={round.label} openPrice={open} price={dispP} settling={settling}
                      startsAt={wStart.getTime()} endsAt={wEnd.getTime()} fmtT={fmtT} mobile={mobile} />
                    <div style={{ height: mobile ? 14 : 20 }} />
                    <div className="chart-wrap" style={{ height: mobile ? 240 : 360, position: "relative" }}>
                      <LiveChart data={chartView} openPrice={open} logoB64={ASSET_LOGO} onTargetDir={setTargetDir} />
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
                      <Segmented options={[["30s", "Last 30s"], ["window", "Full round"]]} value={chartRange} onChange={setChartRange} />
                      <button className="nav-item" onClick={() => { document.getElementById("market-rules")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}
                        style={{ marginLeft: "auto", padding: "8px 16px", borderRadius: 999, border: "none", background: CARD2, color: TEXT, fontSize: 13, fontWeight: 600, fontFamily: SF }}>Read the rules</button>
                    </div>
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
                          <LiveChart data={chartData} openPrice={null} logoB64={ASSET_LOGO} />
                        </div>
                      </div>
                    </FadeIn>
                  </>
                )}
              </>
            )}


            {/* Positions */}
            {positions.length > 0 && (
              <FadeIn delay={0.26}>
                <div style={{ marginBottom: 16 }}>
                  <PositionsPanel positions={positions} yPct={yPct} nPct={nPct} onClose={closePosition} onCashOut={handleCashOut} />
                </div>
              </FadeIn>
            )}

            {/* Rules */}
            <FadeIn delay={0.3} immediate>
              <div id="market-rules" style={{ background: CARD, borderRadius: 14, border: "1px solid " + BORDER, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
                <div style={{ padding: "12px 16px", borderBottom: "1px solid " + BORDER, fontSize: 11, fontWeight: 700, color: MUTED, textTransform: "uppercase", letterSpacing: "0.08em", fontFamily: SF }}>Rules</div>
                  <div style={{ padding: "18px 16px", fontSize: 13, color: DIM, lineHeight: 1.8, fontFamily: SF }}>
                    <p style={{ marginBottom: 8 }}>Resolves <strong style={{ color: TEXT, fontWeight: 700 }}>Up</strong> if the BTC price at the end of the {round.label} round is above the price to beat (its price at the start), and <strong style={{ color: TEXT, fontWeight: 700 }}>Down</strong> if it is below. An exact tie voids the window and every stake comes back.</p>
                    <p style={{ fontSize: 12, color: MUTED }}>Price source: Pyth's BTC/USD. The start and end prices are Pyth's signed prices for those exact seconds, checked on Stellar by Pyth's verifier. Stellar testnet only.</p>
                  </div>
              </div>
            </FadeIn>

            {/* ── Related markets ── */}
            <div style={{ marginTop: 32 }}>
              <h2 style={{ fontSize: 19, fontWeight: 650, color: TEXT, letterSpacing: "-0.02em", marginBottom: 12 }}>Related markets</h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: 14 }}>
                {ROUNDS.filter(r => r.key !== roundKey).map((r, i) => (
                  <RoundCard key={r.key} i={i} r={liveRound(r, chartData, price, Date.now(), live.rounds[r.key])} onClick={() => openRound(r.key)} />
                ))}
              </div>
            </div>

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
                  <div style={{ padding: "20px 20px 20px" }}>
                    <TradeForm {...tradeProps} isMobile={false} />
                  </div>
                </div>
              </FadeIn>
            </div>
          )}

        </div>
      )}{/* end market layout */}
      </motion.div>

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
      {mobile && <Drawer open={drawer} onDismiss={() => setDrawer(false)} {...tradeProps} />}
      {confirmOrder && <ConfirmModal order={confirmOrder} roundLabel={round.label} tradeMode={tradeMode} onConfirm={confirmTrade} onCancel={() => setConfirmOrder(null)} />}
      {closingPos && <CloseModal pos={closingPos.pos} yPct={yPct} nPct={nPct} onConfirm={val => closePosition(closingPos.pos.id, val)} onCancel={() => setClosingPos(null)} />}
      {onboardingOpen && <OnboardingModal onClose={() => setOnboardingOpen(false)} />}
      <AnimatePresence>
        {walletState.pickerOpen && <WalletPicker key="wallets" mobile={mobile} onClose={() => walletState.setPickerOpen(false)} onPick={walletState.pick} />}
      </AnimatePresence>
      {showConfetti && <Confetti onDone={() => setShowConfetti(false)} />}
      <Toaster position={mobile ? "bottom-center" : "bottom-right"} expand={false} gap={8} visibleToasts={3} toastOptions={{ duration: 3500 }} />
    </div>
  );
}
