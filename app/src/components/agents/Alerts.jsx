import { useState } from "react";
import { BORDER, CARD, DIM, SF, TEXT } from "../../constants/theme";
import { dropAlert, canTell, logoOf, tellHere, useAlerts } from "../../hooks/useAlerts";
import { ago } from "../../contracts/api";
import { toast } from "../common/Toast";
import CloseBtn from "../layout/CloseBtn";
import { Enter, Ready } from "./Talk";

/** One alert: what it waits for and where the price is, or what happened. */
export function AlertRow({ a }) {
  const [busy, setBusy] = useState(false);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        minHeight: 72,
        padding: "0 6px 0 var(--edge, 16px)",
        fontFamily: SF,
      }}
    >
      <img src={logoOf(a)} alt="" style={{ width: 42, height: 42, borderRadius: "50%", flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0, fontVariantNumeric: "tabular-nums" }}>
        <span
          style={{
            display: "block",
            fontSize: 15,
            fontWeight: 700,
            color: TEXT,
            letterSpacing: "-0.01em",
            lineHeight: 1.3,
          }}
        >
          {a.title}
        </span>
        <span style={{ display: "block", fontSize: 13.5, color: DIM, marginTop: 2, lineHeight: 1.35 }}>
          {[a.sub, a.fired && ago(a.fired)].filter(Boolean).join(", ")}
        </span>
      </span>
      <CloseBtn
        label={`Remove ${a.title}`}
        onClose={() =>
          busy ||
          (setBusy(true),
          dropAlert(a.id).catch(e => {
            setBusy(false);
            toast.error(e.message);
          }))
        }
        style={{ background: "none", width: 44, height: 44, opacity: busy ? 0.4 : 1 }}
      />
    </div>
  );
}

/** Under the answer in a chat: the alert it just set, and a way to hear of it with lunch closed. */
export function AlertCard({ id, last }) {
  const a = useAlerts().find(x => x.id === id),
    [ask, setAsk] = useState(canTell),
    [busy, setBusy] = useState(false);
  const allow = async () => {
    setBusy(true);
    try {
      await tellHere();
      toast.success("You'll get it here, also when lunch is closed");
      setAsk(false);
    } catch (e) {
      toast.error(e.message);
      setAsk(canTell());
    } finally {
      setBusy(false);
    }
  };
  if (!a) return null;
  return (
    <Enter gap={14}>
      <div style={{ maxWidth: 420, background: CARD, border: "1px solid " + BORDER, borderRadius: 22 }}>
        <AlertRow a={a} />
      </div>
      {last && ask && !a.fired && (
        <Ready
          busy={busy}
          items={[
            {
              label: `Send it to this ${matchMedia("(pointer: coarse)").matches ? "phone" : "computer"} too`,
              go: allow,
            },
          ]}
        />
      )}
    </Enter>
  );
}
