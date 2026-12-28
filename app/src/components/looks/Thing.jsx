import { Pic } from "../common/Face";
import { Line } from "../common/Status";
import Sticker from "../common/Sticker";

const tall = (text, w, most) => Math.min(most, w / (0.28 * text.length + 0.84)); // how tall a line can be and still fit
const HIGH = { hat: 300 / 360, shades: 260 / 480 }; // the shape of its picture; a pack of cigs, a drink or a gold bar is taller than it's wide
/** One thing from a pack, whatever kind it is. w: the room it has across. most: how tall a line may get. */
export default function Thing({ kind, it, w, most = 28, still }) {
  if (kind === "pic") return <Pic id={it.id} size={w} still={still} />;
  if (kind === "line") return <Line id={it.id} h={tall(it.text, w, most)} />;
  if (kind === "sticker") return <Sticker day skin={it.look} lines={it.lines} width={w} high={w * 0.78} tilt={-3} />;
  return (
    <img
      src={`/looks/${it.id}.webp`}
      alt=""
      draggable={false}
      style={{
        display: "block",
        ...(HIGH[kind] ? { width: w, height: w * HIGH[kind] } : { height: w * 1.4, width: "auto", margin: -w * 0.18 }),
      }}
    />
  );
}
