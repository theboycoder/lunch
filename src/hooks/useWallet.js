import { useState } from "react";
import { toast } from 'sonner';
import { connectWallet, disconnectWallet, depositUSDC } from '../contracts/wallet';

/**
 * Manages wallet connection state and USDC balance.
 * Delegates to contracts/wallet.js — swap that file for real Freighter integration.
 */
export default function useWallet() {
  const [wallet,      setWallet]      = useState(null);
  const [usdcBalance, setUsdcBalance] = useState(0);

  async function connect() {
    const { address, balanceUSDC } = await connectWallet();
    setWallet(address);
    setUsdcBalance(balanceUSDC);
    toast.success("Wallet connected · " + balanceUSDC.toLocaleString() + " USDC ready");
  }

  async function disconnect() {
    await disconnectWallet();
    setWallet(null);
    setUsdcBalance(0);
    toast("Wallet disconnected");
  }

  async function deposit(amount) {
    const { newBalance } = await depositUSDC(wallet, amount);
    setUsdcBalance(b => Math.round((b + newBalance) * 100) / 100);
    toast.success("Deposited $" + amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " USDC");
  }

  return {
    wallet, usdcBalance, setUsdcBalance,
    connect, disconnect, deposit,
  };
}
