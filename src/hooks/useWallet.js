import { useState, useEffect } from "react";
import { toast } from 'sonner';
import { connectWallet, disconnectWallet, depositUSDC, savedWallet, walletError, preloadWallets } from '../contracts/wallet';
import { signIn, session, endSession, getMe } from '../contracts/api';

const short = (a) => a.slice(0, 4) + "…" + a.slice(-4);

/** Wallet state. `connect` opens the picker; `pick` connects the chosen wallet, then signs in to lunch. */
export default function useWallet() {
  const [saved,       setSaved]       = useState(() => savedWallet());
  useEffect(() => { preloadWallets(); }, []);
  const [pickerOpen,  setPickerOpen]  = useState(false);
  const [usdcBalance, setUsdcBalance] = useState(() => (savedWallet() ? 1000 : 0));
  // The lunch account behind the wallet: { address, name, balance, rank }, once signed in.
  const [me, setMe] = useState(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    const s = session();
    if (!saved || !s || s.address !== saved.address) return;
    getMe().then(setMe).catch(() => { endSession(); setMe(null); });
  }, [saved]);

  function connect() { setPickerOpen(true); }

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
      const next = await connectWallet(w);
      setSaved(next);
      setUsdcBalance(1000);
      setPickerOpen(false);
      toast.success(next.name + " connected");
      if (session()?.address !== next.address) await hunchSignIn(next.address);
    } catch (err) {
      toast.error(walletError(err));
    }
  }

  async function disconnect() {
    await disconnectWallet();
    endSession();
    setMe(null);
    setSaved(null);
    setUsdcBalance(0);
    toast("Wallet disconnected");
  }

  async function deposit(amount) {
    const { newBalance } = await depositUSDC(saved?.address, amount);
    setUsdcBalance(b => Math.round((b + newBalance) * 100) / 100);
  }

  return {
    wallet: saved ? (me?.name ? "@" + me.name : short(saved.address)) : null, walletInfo: saved,
    usdcBalance, setUsdcBalance,
    me, setMe, signingIn, hunchSignIn,
    connect, disconnect, deposit, pickerOpen, setPickerOpen, pick,
  };
}
