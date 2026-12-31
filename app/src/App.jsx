import { useState, useEffect, useMemo, useRef } from "react";

// Constants
import { BG, CARD, CARD2, BORDER, TEXT, DIM, SF } from "./constants/theme";
import { AGENT_ROUNDS, coinOf, ROUNDS, SOON } from "./constants/config";
import PerpsView from "./components/perps/PerpsView";
import OpenSheet, { OpenBar, OpenDock, useOpen } from "./components/open/Open";
import ExploreView from "./components/explore/ExploreView";

// Utils
import { fmtUSD } from "./utils";
import { sfxOpen } from "./utils/sfx";
import turn from "./utils/turn";
import useWide, { usePhone, useSeen, useTall } from "./hooks/useWide";
import { useLanding } from "./components/market/RoundDial";

// Toast
import Toasts, { toast } from "./components/common/Toast";
import { useMine } from "./hooks/useLooks";
import { useAlertWatch } from "./hooks/useAlerts";
import { COST, EARN, rung, STREAK } from "../../engine/looks.js";
import Stamps, { stamping } from "./components/common/Stamp";

// Styles
import { globalStyles } from "./styles/global";

// Hooks
import usePriceStream from "./hooks/usePriceStream";
import useLive, { oddsOf, chanceOf, quote } from "./hooks/useLive";
import useWallet from "./hooks/useWallet";
import useTrading from "./hooks/useTrading";

// Components
import LiveChart from "./components/charts/LiveChart";
import TradeForm from "./components/trade/TradeForm";
import Feed from "./components/perps/Feed";
import OnboardingModal from "./components/common/OnboardingModal";
import Segmented from "./components/common/Segmented";
import Result from "./components/common/Result";
import { atMost, costOf, feeOf, pathOf } from "./utils/quote.js";
import Berserk from "./components/markets/Berserk";
import Drawer from "./components/layout/Drawer";
import NavBar from "./components/layout/NavBar";
import MobileTradeBar from "./components/layout/MobileTradeBar";
import Tabs from "./components/layout/Tabs";
import useTyping from "./hooks/useTyping";
import { priceIs } from "./components/agents/plays";
import PositionsPanel from "./components/market/PositionsPanel";
import BetWithMe, { send } from "./components/market/BetWithMe";
import { makeDuel } from "./contracts/api";
import Reveal from "./components/common/Reveal";
import MarketHead from "./components/market/MarketHead";
import PlayNow from "./components/markets/PlayNow";
import ProfileView from "./components/profile/ProfileView";
import MarketsView from "./components/markets/MarketsView";
import Posters from "./components/markets/Posters";
import HomeView from "./components/markets/HomeView";
import AgentsView, { showAgent } from "./components/agents/AgentsView";
import AgentDocs from "./components/agents/AgentDocs";
import ComingSoon from "./components/common/ComingSoon";
import { readWho, WhoPage } from "./components/social/Who";
import { Book } from "./components/agents/Stickers";
import Look from "./components/looks/Look";
import Pack, { PackPop } from "./components/looks/Pack";
import Streak, { earned } from "./components/looks/Streak";
import BoardView from "./components/board/BoardView";
import PinBtn from "./components/board/PinBtn";
import { useMyBoard } from "./components/board/pins";
import { MoveMoney } from "./components/agents/Purse";
import SettingsView from "./components/settings/SettingsView";
import AccountPanel from "./components/social/AccountPanel";
import RoundCard, {
  callsOn,
  fmtLeft,
  lineOf,
  sinceOf,
  liveRound,
  roundNow,
  shutWords,
} from "./components/markets/RoundCard";
import WalletPicker from "./components/wallet/WalletPicker";
import Ready from "./components/wallet/Ready";
import { AnimatePresence } from "motion/react";
import Oops from "./components/common/Oops";
import { back } from "./utils/route";
import { cache, getAgents, getCalls, getFeed, getPerps, getRuns, getTraders } from "./contracts/api";
import { path, push } from "./utils/route";

export default function App() {
  // ── Responsive state ──
  const [mobile, setMobile] = useState(() => window.innerWidth < 768),
    phone = usePhone(); // mobile: a narrow page, a small desktop window too. phone: the menu sits at the bottom
  useTyping(phone);
  const roomyBar = useWide(960); // the top bar needs more width than the pages under it
  const full = useWide(1000); // room for a desktop page: rows side by side, big pictures
  const [narrow, setNarrow] = useState(() => window.innerWidth < 860);
  useEffect(() => {
    const h = () => {
      setMobile(window.innerWidth < 768);
      setNarrow(window.innerWidth < 860);
    };
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);

  // ── Core hooks ──
  const priceStream = usePriceStream();
  const { coins, chartData, price } = priceStream;

  const walletState = useWallet();
  const { wallet, connect, disconnect } = walletState;

  const [roundKey, setRoundKey] = useState(ROUNDS[0].key);
  const round = ROUNDS.find(r => r.key === roundKey);
  const its = coins[coinOf(roundKey).id]; // the coin it's on: its line and its price now
  const live = useLive(walletState);
  priceIs(price); // so "moved $40" in a chat is counted from today's price
  const feed = { rounds: live.rounds, price, data: chartData, coins }; // what an agent's open call is drawn from
  // The round on the page: the running one, or the next if that's the one picked. It's followed by its start time, so
  // when it starts the page stays with it.
  const [picked, setPicked] = useState(null);
  const running = live.rounds[roundKey],
    upcoming = running?.next;
  const engineRound = upcoming && upcoming.open === picked ? upcoming : running;
  const [yPct, nPct] = oddsOf(engineRound, its.price);
  const { side, setSide, orderType, setOrderType, amt, setAmt, positions, closedPositions, doTrade, placing, sell } =
    useTrading(priceStream, walletState, live, engineRound);

  const [, beat] = useState(0);
  useEffect(() => {
    const t = setInterval(() => beat(n => n + 1), 1000);
    return () => clearInterval(t);
  }, []); // the clocks go on when no price comes in

  const view = roundNow(round, its.price, Date.now(), engineRound);
  // Two rounds of a length can take calls at once, the running one and the next. The page lists whichever it isn't showing.
  const other = upcoming && roundNow(round, its.price, Date.now(), engineRound === upcoming ? running : upcoming);
  const landed = useLanding(view.start, view.landing);
  useEffect(() => {
    if (landed && activeView === "market") sfxOpen();
  }, [landed]); // eslint-disable-line react-hooks/exhaustive-deps
  const closed = view.pending || view.left <= round.stop * 1000;

  // ── View + UI state ──
  const [activeView, showView] = useState("home"),
    setActiveView = (v, first, id) => {
      push(id ? `${v}/${id}` : v);
      turn(activeView, v, () => {
        first?.();
        showView(v);
      });
    }; // first: what else changes with the page. id: whose page it is
  const [xlmWay, setXlmWay] = useState(null); // the side tapped on the XLM card
  // The first page waits for its prices, your agents and what the other pages show, so it rises in whole instead of filling in after, and
  // so does the next one you open. Not for long: a slow engine still gets a page.
  // What you just did earned points. Bought ones say so where you buy them.
  const mine = useMine(walletState.me?.address)[0],
    had = useRef(null);
  useEffect(() => {
    const was = had.current;
    had.current = mine;
    if (!mine) return;
    const { n, fresh, traded } = mine.streak,
      step = STREAK.find(s => s.days === rung(n)),
      won = `+${step?.points.toLocaleString()} points`;
    if (fresh && n > 1)
      return void toast.success({
        title: `${n} day streak`,
        sub: step ? `${won} and a sticker` : `+${EARN} points`,
        logo: "/looks/streak.png",
      }); // the first time you're here today
    if (was?.of !== mine.of) return;
    const more = mine.points - was.points;
    if (step && traded && !was.streak.traded)
      toast.success({ title: "Double streak", sub: won, logo: "/looks/streak.png" });
    else if (mine.gift > was.gift) toast.success(earned(was.points, mine.points, () => setLooks("pack")));
    else if (more > 0 && more < COST)
      (function tell() {
        if (stamping() || document.querySelector("[data-sonner-toast]")) setTimeout(tell, 500);
        else toast.success(earned(was.points, mine.points, () => setLooks("pack")));
      })(); // one message at a time
  }, [mine]);
  const [waited, setWaited] = useState(false),
    [warm, setWarm] = useState(false),
    signedIn = !!walletState.me;
  useEffect(() => {
    if (!walletState.returning)
      Promise.allSettled([
        getPerps(),
        getFeed(),
        getCalls(),
        !SOON.agents && getRuns(),
        signedIn && !SOON.agents && getAgents(),
      ]).then(() => {
        setWarm(true);
        getTraders().catch(() => {});
      });
  }, [walletState.returning, signedIn]);
  useEffect(() => {
    const id = setTimeout(() => setWaited(true), 1500);
    return () => clearTimeout(id);
  }, []);
  const ready = waited || (warm && chartData.length > 0 && !!live.rounds[ROUNDS[0].key] && !walletState.returning); // and for who you are, so a logged-out page never shows first
  // Tapping anyone opens their page: a player, an agent or a trader. It's read first, so it comes in whole. seen: who's on it.
  const [seen, setSeen] = useState(null),
    openPage = (kind, id, e = { [kind === "player" ? "who" : kind]: id }) =>
      setActiveView(kind, () => setSeen({ id, e }), id);
  const [boardId, setBoardId] = useState(null),
    [moving, setMoving] = useState(false),
    [looks, setLooks] = useState(null); // looks: "pack", "ready" when today's comes up by itself, "look" with the kind of thing to open it on after a colon, or "book", your agents' stickers, with the one to open on. Whichever is open. whose board is open: null for your own. moving: the sheet that moves money between you and your agents
  useMyBoard(walletState.me?.address, connect);
  const openBoard = id => setActiveView("board", () => setBoardId(id ?? null), id);
  const [betCode, setBetCode] = useState(null),
    openBet = code => setActiveView("bet", () => setBetCode(code), code); // a "Bet with me" link
  const askFriend = p =>
    makeDuel(p.question).then(
      d => {
        openBet(d.code);
        send(d, walletState.me.address, phone, true);
      },
      e => toast.error(e.message),
    );
  const openChat = id => {
    showAgent(id);
    setActiveView("agents");
  };
  const openWho = e =>
    readWho(e).then(
      x => openPage(x.trader ? "trader" : x.agent ? "agent" : "player", x.trader ?? x.agent ?? x.who, x),
      x => toast.error(x.message),
    );
  const [copyFrom, setCopyFrom] = useState(null); // a question to carry on in a new chat: { ask }
  const [marketsReset, setMarketsReset] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false),
    newcomer = useRef(!walletState.walletInfo),
    inside = !!walletState.me; // newcomer: nobody was logged in when the page opened
  // The first time someone logs in here, how it works opens by itself: on Home, once, and never over something they were in the middle of.
  useEffect(() => {
    try {
      if (onboardingOpen) localStorage.setItem("lunch.how", "1");
    } catch {
      /* it opens again next time, that's all */
    }
  }, [onboardingOpen]);
  useEffect(() => {
    if (!inside || !newcomer.current || activeView !== "home" || localStorage.getItem("lunch.how")) return;
    const t = setTimeout(() => {
      if (document.querySelector("[role=dialog]")) return;
      newcomer.current = false;
      setOnboardingOpen(true);
    }, 900);
    return () => clearTimeout(t);
  }, [inside, activeView]);
  // On a phone today's pack comes up by itself too: once a day, on Home, and never over anything. After that it waits in Profile. later: they've just been shown their new account, so it waits until they're back on Home.
  const [later, setLater] = useState(false);
  useEffect(() => setLater(false), [activeView]);
  useEffect(() => {
    const today = `${mine?.of} ${new Date().toDateString()}`;
    if (
      !phone ||
      !mine?.ready ||
      activeView !== "home" ||
      onboardingOpen ||
      walletState.signingIn ||
      walletState.made ||
      later ||
      looks ||
      localStorage.getItem("lunch.pack") === today
    )
      return;
    const t = setTimeout(() => {
      if (document.querySelector("[role=dialog]")) return;
      localStorage.setItem("lunch.pack", today);
      setLooks("ready");
    }, 1400);
    return () => clearTimeout(t);
  }, [phone, mine?.ready, mine?.of, activeView, onboardingOpen, walletState.signingIn, walletState.made, later, looks]);
  const [chartRange, setChartRange] = useState("window");
  const [rules, setRules] = useState(false);
  const chartCut =
    chartRange === "30s"
      ? Date.now() - 30000
      : sinceOf(view.early || !view.open ? Date.now() - 30000 : view.start, positions, view);
  const chartIn = useMemo(() => lineOf(its.data, chartCut), [its.data, view.start, view.early, chartRange]);
  const chartView = chartIn.length > 1 ? chartIn : its.data.slice(-30);

  // Trade a round length. Its price to beat is the price when its current window opened.
  // which: a round length, or the round a card shows (that one opens, running or next).
  const askAgent = SOON.agents
    ? undefined
    : ask => {
        setCopyFrom({ ask });
        setActiveView("agents");
      }; // a question, carried on in a new chat
  const posters = (
    <Posters
      onPack={() => setLooks("pack")}
      onSay={askAgent}
      onStart={() => setActiveView("agents")}
      style={{ marginTop: 34 }}
    />
  ); // Home, for someone who isn't logged in
  const openXlm = way => {
    setActiveView("xlm", () => {
      setXlmWay(way ?? null);
    });
  };
  const openRound = (which, pick) => {
    const key = which.key ?? which;
    setActiveView(
      "market",
      () => {
        setPicked(which.early ? which.start / 1000 : null);
        if (pick) {
          setSide(pick);
          if (mobile) setDrawer(true);
        } // a tap on Up or Down goes straight to the ticket
        setRoundKey(key);
      },
      key,
    );
  };

  useAlertWatch(walletState.me?.address, coin => (coin === "btc" ? openRound(roundKey) : openXlm()));

  // The address changed: Back, Forward, or a link. The Agents page looks after its own chats.
  const visit = useRef(null);
  visit.current = () => {
    const [page, ...rest] = (path() || "home").split("/"),
      id = rest.join("/"),
      view = { traders: "explore", person: "player" }[page] ?? page; // their old addresses
    if (view === activeView && (view === "agents" || !id)) return;
    if (view === "board") {
      if (activeView !== "board" || (id || null) !== boardId) openBoard(id || null);
      return;
    }
    if (["player", "agent", "trader"].includes(view)) {
      if (id && !(view === activeView && id === seen?.id)) openPage(view, id);
      return;
    }
    if (view === "bet") {
      if (id && !(activeView === "bet" && id === betCode)) openBet(id);
      return;
    }
    if (view === "market") return openRound(ROUNDS.some(r => r.key === id) ? id : roundKey);
    if (view === "agents" && id) return setActiveView(view, undefined, id); // straight to that agent or chat, a refresh included
    if (["home", "berserk", "markets", "agents", "agentdocs", "profile", "settings", "explore", "xlm"].includes(view))
      setActiveView(view);
  };
  useEffect(() => {
    const go = () => visit.current();
    if (path()) go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);

  useEffect(() => {
    if (activeView !== "market") setDrawer(false);
  }, [activeView]); // the ticket belongs to its page
  useEffect(() => {
    window.dispatchEvent(new Event("lunch:page"));
  }, [activeView]); // main.jsx moves to a new version here
  const [inChat, setInChat] = useState(false); // the page has its own bar at the bottom: one agent's chat, or the button that places a trade
  const openNow = useOpen(walletState.me, positions, activeView === "xlm"),
    openGo = {
      feed,
      onSell: sell,
      onRound: openRound,
      onXlm: () => openXlm(),
      onResult: live.showResult,
      onAgent: id => {
        if (!id || SOON.agents) return openXlm();
        showAgent(id);
        setActiveView("agents");
      },
    };
  const here = positions.filter(p => p.roundKey === roundKey); // a round's page shows the calls on it; the rest are in the bar, or the pill on a desktop
  // On a phone what's open sits along the bottom. Not over a chat's own box to type in, and not where the page already shows all of it.
  // One rule for every page: what you have open goes along the bottom, except while the page itself has all of it on screen. openBox goes on the part of a page that shows it.
  const [openSeen, openBox] = useSeen(mobile ? "-150px 0px -140px 0px" : "-80px 0px -60px 0px"); // clear of the bars at the top and the bottom
  const covers =
    {
      home: openNow.count,
      profile: openNow.count,
      xlm: openNow.perps.length + openNow.waiting.length,
      market: openNow.calls.filter(c => c.roundKey === roundKey).length,
    }[activeView] ?? 0; // how much of it that part shows
  const tall = useTall(),
    topped =
      activeView === "agents" ||
      activeView === "bet" ||
      (mobile && activeView === "agent") ||
      (activeView === "xlm" && inChat); // something else has the bottom of the page: what's open is the pill at the top
  const barred = !topped,
    has = barred && openNow.count > 0,
    dock = has && !(openSeen && openNow.count <= covers),
    roomy = useWide(860);
  const row = !mobile &&
    roomy &&
    activeView === "home" &&
    has &&
    walletState.me?.cash != null &&
    !walletState.signingIn && (
      <div ref={openBox}>
        <OpenBar flat open={openNow} {...openGo} />
      </div>
    ); // Home has it beside what you have
  // ── Trade props bundle (passed to TradeForm + Drawer) ──
  const tradeProps = {
    side,
    setSide,
    orderType,
    setOrderType,
    amt,
    setAmt,
    yPct,
    nPct,
    wallet,
    placing,
    used: positions.filter(p => p.question === engineRound?.question && !p.placing).reduce((s, p) => s + p.amt, 0),
    onTrade: closed
      ? () => {}
      : limit =>
          doTrade(limit, {
            onStart: () => setDrawer(false),
            onFail: () => mobile && path().startsWith("market") && setDrawer(true),
          }),
    onConnect: connect,
    closed,
    pending: view.pending,
    stop: round.stop,
    early: view.early,
    time: fmtLeft(view),
    onNext: upcoming && !view.early ? () => setPicked(upcoming.open) : undefined,
    usdcBalance: walletState.me?.cash ?? 0,
    me: walletState.me,
    onMe: walletState.setMe,
    fee: (s, amount) => feeOf(engineRound, s, amount, chanceOf(engineRound, its.price)),
    quote: (s, amount) => quote(engineRound, s, amount, chanceOf(engineRound, its.price)),
    atMost: (percent, amount) => atMost(engineRound, percent, amount),
    costs: s => engineRound && costOf(engineRound, s, chanceOf(engineRound, its.price)),
    onAutopilot:
      SOON.agents || !AGENT_ROUNDS.includes(round) || (mobile && !tall)
        ? undefined
        : () => {
            setDrawer(false);
            setActiveView("agents");
          },
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: BG,
        color: TEXT,
        fontFamily: SF,
        fontSize: 14,
        WebkitFontSmoothing: "antialiased",
        MozOsxFontSmoothing: "grayscale",
      }}
    >
      <style>{globalStyles}</style>

      {/* ── NAV ── */}
      <NavBar
        activeView={activeView}
        setActiveView={setActiveView}
        mobile={phone}
        tight={mobile && !phone}
        narrow={!roomyBar}
        wallet={wallet}
        onConnect={connect}
        onDisconnect={disconnect}
        me={walletState.me}
        onMe={walletState.setMe}
        step={walletState.step}
        open={openNow}
        feed={feed}
        closed={closedPositions}
        dock={barred}
        onOpenOnboarding={() => setOnboardingOpen(true)}
        onMove={() => setMoving(true)}
        onPack={mine?.ready && !phone ? () => setLooks("pack") : undefined}
        marketsReset={marketsReset}
        setMarketsReset={setMarketsReset}
      />

      {/* ── VIEWS ── sections rise in on the drawer's curve (.page in global.js) once there are prices to show */}
      {ready && (
        <div
          key={
            activeView +
            ":" +
            (activeView === "bet" ? betCode : ["player", "agent", "trader"].includes(activeView) ? seen?.id : "")
          }
          className="page"
          style={
            mobile
              ? activeView !== "agents"
                ? { paddingBottom: has ? 84 : 20 }
                : undefined
              : has
                ? { paddingBottom: 40 }
                : undefined
          }
        >
          <Oops>
            {activeView === "profile" && (
              <div
                style={{
                  maxWidth: 1120,
                  margin: "0 auto",
                  padding: mobile ? "16px 14px 100px" : "28px 28px 64px",
                  width: "100%",
                }}
              >
                <ProfileView
                  openBox={openBox}
                  open={openNow}
                  openGo={openGo}
                  onResult={live.showResult}
                  wallet={wallet}
                  walletInfo={walletState.walletInfo}
                  me={walletState.me}
                  closedPositions={closedPositions}
                  mobile={mobile}
                  onLogin={connect}
                  onSettings={() => {
                    setActiveView("settings");
                  }}
                  onMove={() => setMoving(true)}
                  onPack={() => setLooks("pack")}
                  onStreak={() => setLooks("streak")}
                  onLook={kind => setLooks("look:" + (kind ?? ""))}
                  onBook={k => setLooks("book:" + (k ?? ""))}
                  play={
                    <PlayNow coins={coins} rounds={live.rounds} mobile={!full} onEnter={openRound} onXlm={openXlm} />
                  }
                  signIn={<AccountPanel walletState={walletState} />}
                />
              </div>
            )}

            {SOON[activeView] && (
              <ComingSoon {...SOON[activeView]} mobile={mobile} onPlay={() => openRound(ROUNDS[0].key)} />
            )}

            {activeView === "agents" && !SOON.agents && (
              <AgentsView
                onInside={setInChat}
                onXlm={openXlm}
                onWho={openWho}
                walletState={walletState}
                live={feed}
                mobile={mobile}
                narrow={narrow}
                onPerson={handle => openWho({ who: handle })}
                onDocs={() => {
                  setActiveView("agentdocs");
                }}
                copyFrom={copyFrom}
                onCopied={() => setCopyFrom(null)}
              />
            )}

            {activeView === "agentdocs" && !SOON.agents && (
              <AgentDocs
                mobile={mobile}
                onBack={() => {
                  setActiveView("agents");
                }}
              />
            )}

            {activeView === "settings" && (
              <SettingsView
                walletState={walletState}
                mobile={mobile}
                onHow={() => setOnboardingOpen(true)}
                onAgentDocs={() => setActiveView("agentdocs")}
                onBack={() => setActiveView("profile")}
                onPublic={() => walletState.me && openWho({ who: walletState.me.name || walletState.me.address })}
              />
            )}

            {["player", "agent", "trader"].includes(activeView) && seen && (
              <WhoPage
                e={seen.e}
                mobile={mobile}
                wide={!mobile && !narrow}
                wallet={{ ...walletState, connect }}
                soon={!!SOON.agents}
                onBack={() => back(() => setActiveView("explore"))}
                onOpen={openWho}
                onChat={openChat}
              />
            )}

            {activeView === "home" && (
              <HomeView
                row={row}
                posters={posters}
                onPack={() => setLooks("pack")}
                onBoard={() => openBoard()}
                closed={closedPositions}
                onProfile={() => {
                  setActiveView("profile");
                }}
                adding={walletState.signingIn}
                open={openNow}
                openGo={openGo}
                login={connect}
                onWho={openWho}
                onTraders={() => {
                  setActiveView("explore");
                }}
                agents={!SOON.agents}
                onAgents={id => {
                  if (id) showAgent(id);
                  setActiveView("agents");
                }}
                coins={coins}
                rounds={live.rounds}
                mobile={mobile}
                me={walletState.me}
                onMe={walletState.setMe}
                onEnter={openRound}
                onXlm={openXlm}
                onMarkets={() => {
                  setActiveView("markets");
                }}
              />
            )}

            {activeView === "board" && (
              <BoardView
                key={boardId}
                id={boardId}
                me={walletState.me}
                live={feed}
                mobile={mobile}
                login={connect}
                onBack={() => setActiveView("home")}
                onOwn={() => openBoard()}
                onRound={openRound}
                onXlm={openXlm}
                onWho={openWho}
                onChat={SOON.agents ? undefined : openChat}
              />
            )}
            {activeView === "explore" && (
              <ExploreView
                onWho={openWho}
                onChat={SOON.agents ? undefined : openChat}
                mobile={mobile}
                me={walletState.me}
                onMe={walletState.setMe}
                login={connect}
                onAsk={askAgent}
                onLike={SOON.agents ? undefined : a => openWho({ agent: a.agent, copy: true })}
                onNew={() => setActiveView("agents")}
                onPlay={() => openRound(roundKey)}
                onXlm={openXlm}
                live={feed}
              />
            )}
            {activeView === "xlm" && (
              <PerpsView
                openBox={openBox}
                start={xlmWay}
                onChat={SOON.agents ? undefined : openChat}
                mobile={mobile}
                me={walletState.me}
                onMe={walletState.setMe}
                login={connect}
                signingIn={walletState.signingIn}
                onBack={() => {
                  setActiveView("markets");
                }}
                onAgent={askAgent}
                onBar={setInChat}
                onWho={openWho}
              />
            )}
            {activeView === "berserk" && (
              <Berserk
                mobile={mobile}
                me={walletState.me}
                onMe={walletState.setMe}
                login={connect}
                signingIn={walletState.signingIn}
                onBack={() => setActiveView("markets")}
              />
            )}
            {activeView === "markets" && (
              <MarketsView
                me={walletState.me}
                onBerserk={() => setActiveView("berserk")}
                coins={coins}
                rounds={live.rounds}
                mobile={mobile}
                onEnter={openRound}
                onXlm={openXlm}
                feed={
                  <Feed
                    me={walletState.me}
                    onMe={walletState.setMe}
                    login={connect}
                    onAll={() => setActiveView("explore")}
                    onOpen={openWho}
                  />
                }
              />
            )}

            {activeView === "bet" && (
              <BetWithMe
                code={betCode}
                walletState={walletState}
                live={live}
                coins={coins}
                positions={positions}
                doTrade={doTrade}
                mobile={mobile}
                phone={phone}
                onGo={openBet}
                onRound={() => openRound(ROUNDS[0].key)}
              />
            )}

            {activeView === "market" && (
              /* On a computer the chart and the ticket end on the same line, and everything else has the whole width under them, as on XLM. */
              <div
                style={{
                  maxWidth: mobile ? undefined : 1120,
                  margin: "0 auto",
                  width: "100%",
                  boxSizing: "border-box",
                  padding: mobile ? "4px 14px 120px" : "10px 28px 100px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 16,
                    minHeight: mobile ? undefined : 58,
                    marginBottom: mobile ? 4 : 8,
                  }}
                >
                  <button
                    className="nav-item"
                    onClick={() => setActiveView("markets")}
                    style={{
                      minHeight: 44,
                      padding: "0 4px",
                      border: "none",
                      background: "none",
                      color: DIM,
                      fontFamily: SF,
                      fontSize: 14.5,
                      fontWeight: 650,
                      cursor: "pointer",
                    }}
                  >
                    ← Markets
                  </button>
                  <PinBtn words k="round" id={roundKey} />
                </div>

                <div
                  style={
                    mobile
                      ? undefined
                      : {
                          display: "grid",
                          gridTemplateColumns: "minmax(0,1fr) clamp(332px,36%,372px)",
                          gap: "clamp(16px,2.5vw,28px)",
                        }
                  }
                >
                  {/* Live market: one card holds the title, the price and the chart */}
                  <div
                    style={{
                      background: CARD,
                      borderRadius: 24,
                      border: "1px solid " + BORDER,
                      marginBottom: mobile ? 16 : 0,
                      boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
                      position: "relative",
                      padding: mobile ? "18px 16px 14px" : "24px 28px 18px",
                      containerType: "inline-size",
                      ...(!mobile && {
                        display: "flex",
                        flexDirection: "column",
                        boxSizing: "border-box",
                        minWidth: 0,
                      }),
                    }}
                  >
                    <MarketHead r={view} price={its.price} mobile={mobile} />
                    <div style={{ height: mobile ? 14 : 20 }} />
                    <div
                      className="chart-wrap"
                      style={{
                        ...(mobile ? { height: 240 } : { flex: "1 1 320px", maxHeight: 640, minHeight: 0 }),
                        position: "relative",
                        margin: `0 -${mobile ? 16 : 28}px` /* the line runs to the card's edges */,
                      }}
                    >
                      <LiveChart
                        calls={callsOn(positions, view)}
                        now={its.price}
                        data={chartView}
                        openPrice={view.open}
                        logoB64={coinOf(roundKey).logo}
                        quiet
                      />
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
                      <Segmented
                        options={[
                          ["window", "Full round"],
                          ["30s", "Last 30s"],
                        ]}
                        value={chartRange}
                        onChange={setChartRange}
                      />
                      <button
                        className="nav-item"
                        aria-expanded={rules}
                        onClick={() => setRules(r => !r)}
                        style={{
                          marginLeft: mobile
                            ? "auto"
                            : 0 /* on a computer what's open sits in the middle, so these keep to the left of it */,
                          minHeight: 40,
                          padding: "0 16px",
                          borderRadius: 999,
                          border: "none",
                          background: CARD2,
                          color: TEXT,
                          fontSize: 13,
                          fontWeight: 600,
                          fontFamily: SF,
                        }}
                      >
                        How it ends
                      </button>
                    </div>
                    <Reveal show={rules}>
                      <div style={{ paddingTop: 14, fontSize: 14.5, lineHeight: 1.55, color: DIM }}>
                        <b style={{ color: TEXT, fontWeight: 650 }}>Up</b> wins if {coinOf(roundKey).id} ends above the
                        price to beat. <b style={{ color: TEXT, fontWeight: 650 }}>Down</b> wins if it ends below. A tie
                        pays each side half. Both prices are {coinOf(roundKey).id}'s last trade on Coinbase, at the
                        second the round starts and the second it ends.
                      </div>
                    </Reveal>
                  </div>
                  {!mobile && (
                    <div
                      style={{
                        background: CARD,
                        border: "1px solid " + BORDER,
                        borderRadius: 24,
                        boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
                        padding: 20,
                        boxSizing: "border-box",
                        minWidth: 0,
                      }}
                    >
                      <TradeForm {...tradeProps} isMobile={false} />
                    </div>
                  )}
                </div>
                {/* Positions */}
                <Reveal show={here.length > 0}>
                  <div ref={openBox} style={{ paddingBottom: mobile ? 16 : 0 }}>
                    <PositionsPanel
                      feed={feed}
                      positions={here}
                      onFriend={askFriend}
                      onSell={({ pos, value }) => sell(pos, value)}
                      wide={!mobile}
                    />
                  </div>
                </Reveal>

                {/* ── Related markets ── */}
                <div style={{ marginTop: 32 }}>
                  <h2
                    style={{ fontSize: 19, fontWeight: 650, color: TEXT, letterSpacing: "-0.02em", marginBottom: 12 }}
                  >
                    Related markets
                  </h2>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: mobile
                        ? "repeat(auto-fill, minmax(min(100%, 260px), 1fr))"
                        : "repeat(2, minmax(0, 1fr))",
                      gap: 14,
                    }}
                  >
                    {other && other.key !== roundKey && <RoundCard r={other} onClick={() => openRound(other)} />}
                    {[...ROUNDS]
                      .filter(r => r.key !== roundKey)
                      .sort((a, b) => (b.coin === round.coin) - (a.coin === round.coin))
                      .slice(0, other && other.key !== roundKey ? 3 : 4)
                      .map((r, i) => (
                        <RoundCard
                          key={r.key}
                          i={i}
                          r={liveRound(r, coins, Date.now(), live.rounds[r.key])}
                          onClick={() => openRound(liveRound(r, coins, Date.now(), live.rounds[r.key]))}
                        />
                      ))}
                  </div>
                </div>
                {!mobile && (
                  <Feed
                    only
                    me={walletState.me}
                    onMe={walletState.setMe}
                    login={connect}
                    onAll={() => setActiveView("explore")}
                    onOpen={openWho}
                  />
                )}
              </div>
            )}
            {/* end market layout */}
          </Oops>
        </div>
      )}

      {/* ── MOBILE sticky bar ── */}
      {mobile && activeView === "market" && (
        <MobileTradeBar
          yPct={yPct}
          nPct={nPct}
          setSide={setSide}
          setDrawer={setDrawer}
          shut={closed || view.shut}
          words={shutWords(view)}
          won={view.decided && (view.up > 50 ? "Up" : "Down")}
          onNext={tradeProps.onNext}
        >
          {dock && <OpenBar open={openNow} {...openGo} />}
        </MobileTradeBar>
      )}
      <AnimatePresence>
        {looks === "streak" && mine && (
          <Streak
            key="streak"
            mine={mine}
            onTrade={() => {
              setLooks(null);
              location.hash = "#/market/5m";
            }}
            onClose={() => setLooks(null)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {looks === "ready" && <PackPop key="ready" onOpen={() => setLooks("pack")} onClose={() => setLooks(null)} />}
      </AnimatePresence>
      <AnimatePresence>
        {looks === "pack" && (
          <Pack
            key="pack"
            me={walletState.me}
            onMe={walletState.setMe}
            login={connect}
            onGo={id => {
              if (id === "run") location.hash = "#/agents/run";
              else setActiveView(id === "agent" ? "agents" : "home");
            }}
            onClose={() => setLooks(null)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {looks?.startsWith("book") && (
          <Book
            key="book"
            agents={cache.agents}
            first={looks.slice(5)}
            onDo={
              SOON.agents
                ? undefined
                : k => {
                    setLooks(null);
                    location.hash = k === "run" ? "#/agents/run" : "#/agents";
                  }
            }
            onAgent={
              SOON.agents
                ? undefined
                : id => {
                    setLooks(null);
                    openChat(id);
                  }
            }
            onClose={() => setLooks(null)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {looks?.startsWith("look") && walletState.me && (
          <Look
            key="look"
            start={looks.slice(5)}
            agents={cache.agents}
            onWon={k => setLooks("book:" + k)}
            me={walletState.me}
            onPack={() => setLooks("pack")}
            onClose={() => setLooks(null)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {moving && walletState.me && (
          <MoveMoney key="move" me={walletState.me} onMe={walletState.setMe} onClose={() => setMoving(false)} />
        )}
      </AnimatePresence>
      {phone && (
        <Tabs
          view={activeView}
          mate={dock || activeView === "market"}
          away={inChat && activeView === "agents"}
          tight={
            inChat ||
            (activeView === "market" &&
              here.length > 0) /* with a call on, Up and Down keep their place while you scroll */
          }
          onGo={v => {
            if (v === "markets" && activeView === "markets") setMarketsReset(k => k + 1);
            if (v === activeView) window.scrollTo({ top: 0, behavior: "smooth" });
            else setActiveView(v);
          }}
        />
      )}
      {/* ── Modals & Overlays ── */}
      <OpenDock wide={!mobile} on={dock && !(mobile && activeView === "market")} open={openNow} {...openGo} />
      <OpenSheet
        open={openNow}
        {...openGo}
        closed={closedPositions}
        over={!!(live.result || openNow.ended)}
        onAll={() => setActiveView("profile")}
      />
      {mobile && <Drawer open={drawer} onDismiss={() => setDrawer(false)} {...tradeProps} />}
      <AnimatePresence>
        {live.result && activeView !== "bet" && (
          <Result
            key={"r" + live.result.id}
            {...live.result}
            mobile={mobile}
            onClose={live.closeResult}
            from={live.result.from ?? fmtUSD(live.result.entry)}
            to={live.result.to ?? fmtUSD(live.result.ended)}
            fromLabel={live.result.fromLabel ?? "Price to beat"}
            toLabel={live.result.toLabel ?? (live.result.early ? "Closed at" : "Ended at")}
            line={
              live.result.line ??
              (live.result.early
                ? pathOf(coins[live.result.coin?.toUpperCase() ?? "BTC"].data, live.result.open, live.result.early)
                : [
                    ...pathOf(
                      coins[live.result.coin?.toUpperCase() ?? "BTC"].data,
                      live.result.open,
                      live.result.close,
                    ),
                    [live.result.close, live.result.ended],
                  ])
            }
          />
        )}
        {openNow.ended && !live.result && (
          <Result
            key={"x" + openNow.ended.id}
            {...openNow.ended}
            coin="xlm"
            after
            mobile={mobile}
            fromLabel="Entry"
            toLabel="Closed at"
            onClose={openNow.seen}
          />
        )}
        {onboardingOpen && (
          <OnboardingModal
            key="how"
            onPlay={walletState.me || walletState.signingIn ? undefined : connect}
            onClose={() => setOnboardingOpen(false)}
          />
        )}
        {walletState.made && !onboardingOpen && (
          <Ready
            key="made"
            {...walletState.made}
            onClose={() => {
              walletState.setMade(null);
              setLater(true);
            }}
          />
        )}
        {walletState.pickerOpen && (
          <WalletPicker
            key="wallets"
            mobile={mobile}
            onClose={() => walletState.setPickerOpen(false)}
            onPick={walletState.pick}
          />
        )}
      </AnimatePresence>
      <Toasts mobile={mobile} />
      <Stamps />
    </div>
  );
}
