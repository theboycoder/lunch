import Slide from "../common/Slide";
import { Dock } from "../common/Toast";
import Reveal from "../common/Reveal";
import Roll from "../common/Roll";
import { BG, BRAND, CARD2, MUTED, GREEN, RED, SF } from "../../constants/theme";
import { haptic } from "../../utils";

/**
 * Mobile fixed bottom bar with Up/Down buttons.
 */
export default function MobileTradeBar({ yPct, nPct, setSide, setDrawer, shut, words, won, onNext, children }) {
  return (
    <Dock
      className="bar-in"
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 220,
        padding: "10px 10px",
        paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)",
        background: "linear-gradient(to top," + BG + " 70%,transparent)",
      }}
    >
      <Reveal show={!!children}>
        <div style={{ paddingBottom: 10 }}>{children}</div>
      </Reveal>
      <div className="tab-row">
        <Slide axis="y" at={shut && onNext ? "next" : shut ? "shut" : "odds"}>
          {shut && onNext ? (
            <button
              onClick={() => {
                haptic.light();
                onNext();
              }}
              style={{
                width: "100%",
                minHeight: 56,
                padding: "14px 8px",
                borderRadius: 999,
                border: "none",
                background: BRAND,
                color: "#fff",
                fontFamily: SF,
                fontSize: 15,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {won ? `${won} has all but won. Bet on the next` : "Bet on the next round"}
            </button>
          ) : shut ? (
            <div
              style={{
                minHeight: 56,
                padding: "14px 8px",
                borderRadius: 999,
                background: CARD2,
                color: MUTED,
                textAlign: "center",
                fontFamily: SF,
                fontSize: 15,
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {words}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button
                onClick={() => {
                  haptic.light();
                  setSide("up");
                  setDrawer(true);
                }}
                style={{
                  minHeight: 56,
                  padding: "14px 8px",
                  borderRadius: 999,
                  fontFamily: SF,
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: "pointer",
                  border: "none",
                  background: GREEN,
                  color: "#fff",
                  letterSpacing: "-0.01em",
                }}
              >
                Up&nbsp;
                <Roll text={yPct + "%"} />
              </button>
              <button
                onClick={() => {
                  haptic.light();
                  setSide("down");
                  setDrawer(true);
                }}
                style={{
                  minHeight: 56,
                  padding: "14px 8px",
                  borderRadius: 999,
                  fontFamily: SF,
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: "pointer",
                  border: "none",
                  background: RED,
                  color: "#fff",
                  letterSpacing: "-0.01em",
                }}
              >
                Down&nbsp;
                <Roll text={nPct + "%"} />
              </button>
            </div>
          )}
        </Slide>
      </div>
    </Dock>
  );
}
