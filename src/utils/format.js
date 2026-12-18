import { WIN_MS } from '../constants/config';

export const pad    = n => String(n).padStart(2, "0");
export const snap15 = (d = new Date()) => new Date(Math.floor(d.getTime() / WIN_MS) * WIN_MS);
export const fmtT   = d => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
export const fmtD   = d => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const fmtUSD = n => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
