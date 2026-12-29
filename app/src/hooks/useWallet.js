import { quietHere } from "./useAlerts";
import { useState, useEffect } from "react";
import { toast } from "../components/common/Toast";
import { cashIn } from "../components/common/Stamp";
import {
  betKey,
  GUEST_WALLET,
  connectWallet,
  disconnectWallet,
  savedWallet,
  walletError,
  preloadWallets,
} from "../contracts/wallet";
import { signIn, session, endSession, getMe, getTestUsdc, forCalls, moveAgents } from "../contracts/api";

const short = a => a.slice(0, 4) + "…" + a.slice(-4);

/** Wallet state. `connect` opens the picker; `pick` connects the chosen wallet, then signs in to lunch. */
export default function useWallet() {
  const [saved, setSaved] = useState(() => savedWallet());
  useEffect(() => {
    preloadWallets();
  }, []);
  const [pickerOpen, setPickerOpen] = useState(false);
  // The lunch account behind the wallet: { address, name, balance, rank }, once signed in.
  const [me, setMe] = useState(null);
  const [signingIn, setSigningIn] = useState(false);
  const [step, setStep] = useState(""); // what logging in without a wallet is doing now
  const [made, setMade] = useState(null); // the account that made, to show once

  useEffect(() => {
    const s = session();
    if (!saved || !s || s.address !== saved.address) return;
    // Only a session the server no longer knows ends it; a slow network or a restart gets another try.
    let live = true,
      timer;
    const agents = tries =>
      moveAgents().then(more => {
        if (more && live && tries) timer = setTimeout(agents, 30_000, tries - 1);
      }); // an hour at most: the longest round
    const load = () =>
      getMe()
        .then(async me => {
          if (!live) return;
          setMe(me);
          // From the order book before this one: a guest's key is right here, so it moves by itself. Other wallets sign it with their next bet.
          // Then the agents it was playing with get theirs, each into its own account, and go on as they were.
          if (saved.id === GUEST_WALLET.id) betKey().catch(() => {}); // a key still in plain text moves to where nobody can copy it
          if (saved.id === GUEST_WALLET.id)
            (me.old >= 0.01
              ? forCalls(me, Math.min(450, Math.floor(me.old)), 0).then(me => live && setMe(me))
              : Promise.resolve()
            )
              .catch(() => {})
              .then(() => agents(120))
              .catch(() => {});
        })
        .catch(e => {
          if (!live) return;
          if (/sign in first/i.test(e.message)) {
            endSession();
            setMe(null);
          } else timer = setTimeout(load, 5000);
        });
    load();
    // Agents, copies and results move money on their own, so the balance is asked for again while the page is showing.
    const look = () =>
        document.hidden ||
        getMe().then(
          me => live && setMe(me),
          () => {},
        ),
      again = setInterval(look, 12_000);
    window.addEventListener("lunch:moved", look); // and right after anything you do that moves money
    return () => {
      live = false;
      clearTimeout(timer);
      clearInterval(again);
      window.removeEventListener("lunch:moved", look);
    };
  }, [saved, me?.address]); // and again right after signing in

  function connect() {
    setPickerOpen(true);
  }

  async function hunchSignIn(address = saved?.address) {
    if (!address) return;
    setSigningIn(true);
    try {
      setMe(await signIn(address));
    } catch (err) {
      toast.error("Sign-in to lunch failed: " + (err?.message || "try again"));
    } finally {
      setSigningIn(false);
    }
  }

  async function pick(w) {
    try {
      if (w.id === GUEST_WALLET.id && !w.passkey) {
        setPickerOpen(false);
        setStep("Making your account");
      }
      const next = await connectWallet(w);
      if (w.passkey) setStep(w.make ? "Making your account" : "Logging in");
      setSaved(next);
      setPickerOpen(false);
      if (session()?.address !== next.address) await hunchSignIn(next.address);
      if (w.id !== GUEST_WALLET.id) return toast.success(next.name + " connected");
      if ((await getMe()).cash >= 1) return toast.success("Welcome back"); // they've played before
      setStep("Adding 1,000 testnet USDC"); // the top bar says so
      const { amount, txHash } = await getTestUsdc(),
        mine = await getMe();
      setMe(mine);
      if (document.querySelector('[role=dialog]:not([aria-label="How it works"])')) cashIn(amount);
      else setMade({ address: next.address, amount, tx: txHash, passkey: !!w.passkey }); // never over something they've opened meanwhile
      forCalls(mine, 450, 0).then(setMe, () => {}); // some goes to where calls are paid from now, so the first one is quick
    } catch (err) {
      toast.error(walletError(err));
    } finally {
      setStep("");
    }
  }

  async function disconnect() {
    quietHere();
    await disconnectWallet();
    endSession();
    setMe(null);
    setSaved(null);
    toast("Logged out");
  }

  return {
    wallet: saved ? (me?.name ? "@" + me.name : short(saved.address)) : null,
    walletInfo: saved,
    made,
    setMade,
    me,
    setMe,
    signingIn: signingIn || !!step,
    step,
    hunchSignIn,
    returning: !me && !signingIn && !!saved && session()?.address === saved.address, // logged in before, still finding out. Not while logging in now: the page you're on stays
    connect,
    disconnect,
    pickerOpen,
    setPickerOpen,
    pick,
  };
}
