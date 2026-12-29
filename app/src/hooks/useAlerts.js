import { useEffect, useRef, useSyncExternalStore } from "react";
import { toast } from "../components/common/Toast";
import { every } from "../components/perps/live";
import { ago, getAlerts, getPushKey, putPush, removeAlert } from "../contracts/api";
import { ASSET_LOGO, XLM_LOGO } from "../constants/config";

// "Tell me when XLM drops 5%": yours, waiting and gone off. One list for the whole app.
let list = [];
const seen = new Set(),
  put = l => {
    list = l;
    seen.forEach(f => f());
  };
export const loadAlerts = () => getAlerts().then(put, () => {});
export const dropAlert = id => removeAlert(id).then(() => put(list.filter(a => a.id !== id)));
export const useAlerts = () =>
  useSyncExternalStore(
    f => {
      seen.add(f);
      return () => seen.delete(f);
    },
    () => list,
  );
export const logoOf = a => (a.coin === "btc" ? ASSET_LOGO : XLM_LOGO);

/** Asks after yours while lunch is open, and says so once when one goes off, or went off while you were away. go: opens that market. */
export function useAlertWatch(address, go) {
  const to = useRef();
  to.current = go;
  useEffect(() => {
    if (!address) return put([]);
    const KEY = "lunch.alerted:" + address;
    let told = 0;
    keep();
    return every(10_000, async () => {
      await loadAlerts();
      try {
        told = Math.max(told, Number(localStorage.getItem(KEY)));
      } catch {
        /* private window: once per visit */
      }
      const news = list.filter(a => a.fired > told).toSorted((a, b) => b.fired - a.fired),
        [a] = news;
      if (!a) return;
      told = a.fired;
      try {
        localStorage.setItem(KEY, told);
      } catch {
        /* the same */
      }
      toast(
        {
          title: a.title,
          sub:
            news.length > 1
              ? `And ${news.length - 1} more, on the Agents page`
              : [a.sub, Date.now() - a.fired > 60_000 ? ago(a.fired) : !a.sub && "Just now"].filter(Boolean).join(", "),
          logo: logoOf(a),
        },
        {
          id: "alert",
          action: { label: a.coin === "btc" ? "Bet on Bitcoin" : "Trade XLM", onClick: () => to.current(a.coin) },
        },
      );
    });
  }, [address]);
}

// The same message on this device while lunch is closed. The browser asks first, and only after a tap.
const able = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const canTell = () => able() && Notification.permission === "default";
const mine = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
/** Whoever is logged in here now is who it's for. */
const keep = () => {
  if (able() && Notification.permission === "granted")
    mine()
      .then(s => s && putPush(s.toJSON()))
      .catch(() => {});
};
export const quietHere = () =>
  able() &&
  mine()
    .then(s => s?.unsubscribe())
    .catch(() => {}); // logged out
export async function tellHere() {
  if ((await Notification.requestPermission()) !== "granted")
    throw new Error("Your browser is blocking messages from lunch. You can allow them in its settings.");
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready,
    { key } = await getPushKey();
  const sub = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => {
    throw new Error("This browser can't get messages. A private window never can.");
  });
  await putPush(sub.toJSON());
}
