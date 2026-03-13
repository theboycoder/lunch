import { useState, useEffect, useRef } from "react";
import { GREEN, RED, SF } from '../../constants/theme';

/*
  Shows trades popping in on the chart then fading out.
  Newest at bottom, stack scrolls up. Pure CSS animation lifecycle.
  TODO: replace with real on-chain trade events once smart contracts are integrated.
*/
let _gen = 0;

const LIFE = 2200; // total lifetime ms
const FADE_IN = 150;
const FADE_OUT_START = 1600;

export default function ChartOrders({ acts, mobile }) {
  const [items, setItems] = useState([]);
  const idx = useRef(0);
  const actsRef = useRef(acts);
  actsRef.current = acts;
  const slotRef = useRef(0); // monotonically increasing slot counter

  useEffect(() => {
    const gen = ++_gen;

    const tick = () => {
      if (_gen !== gen) return;
      const list = actsRef.current;
      if (!list || list.length === 0) return;

      const a = list[idx.current % list.length];
      idx.current++;
      const slot = slotRef.current++;

      setItems(prev => {
        const now = Date.now();
        // keep only alive items
        const alive = prev.filter(it => now - it._born < LIFE);
        return [...alive, { ...a, _born: now, _key: gen + "_" + slot, _slot: slot }];
      });
    };

    tick();
    const id = setInterval(() => { if (_gen === gen) tick(); }, 900);

    return () => clearInterval(id);
  }, []);

  // periodic cleanup only — no rAF needed
  useEffect(() => {
    const id = setInterval(() => {
      setItems(prev => {
        const now = Date.now();
        const alive = prev.filter(it => now - it._born < LIFE);
        return alive.length !== prev.length ? alive : prev;
      });
    }, 300);
    return () => clearInterval(id);
  }, []);

  if (!items.length) return null;

  // Compute bottom slot relative to the newest item's slot
  const newest = items[items.length - 1];
  const ROW = mobile ? 16 : 18;

  return (
    <div style={{
      position: "absolute", bottom: 32, left: 10,
      height: ROW * 5, width: mobile ? 80 : 90,
      pointerEvents: "none", zIndex: 2,
      overflow: "hidden",
    }}>
      {items.map((a) => {
        const age = Date.now() - a._born;
        const col = a.up ? GREEN : RED;

        // Position: distance from newest → bottom offset
        const slotsFromBottom = newest._slot - a._slot;
        const bottom = slotsFromBottom * ROW;

        // CSS animation handles the full lifecycle
        const animName = `chartOrder_${mobile ? 'm' : 'd'}`;

        return (
          <div key={a._key} style={{
            position: "absolute",
            bottom,
            left: 0,
            display: "flex", alignItems: "center", gap: 2,
            fontSize: mobile ? 11 : 12, fontWeight: 700, fontFamily: SF,
            color: col,
            whiteSpace: "nowrap",
            animation: `${animName} ${LIFE}ms ease-out forwards`,
            transition: "bottom 0.35s ease-out",
          }}>
            <span>+</span>
            <span>${a.amt}</span>
          </div>
        );
      })}

      {/* Keyframes for lifecycle animation */}
      <style>{`
        @keyframes chartOrder_d {
          0% { opacity: 0; }
          7% { opacity: 0.9; }
          73% { opacity: 0.9; }
          100% { opacity: 0; }
        }
        @keyframes chartOrder_m {
          0% { opacity: 0; }
          7% { opacity: 0.85; }
          73% { opacity: 0.85; }
          100% { opacity: 0; }
        }
      `}</style>
    </div>
  );
}
