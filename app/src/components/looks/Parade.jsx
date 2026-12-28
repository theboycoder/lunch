import { Cut } from "../common/Face";

const WALK = [
  "prop",
  "blendy",
  "crown",
  "smile",
  "cowboy",
  "ufo",
  "stroopy",
  "wizard",
  "aqua",
  "fisher",
  "bear",
  "satoshi",
];
export const HILLS = "#3f9bf2 url(/scenes/hills.webp) center 40%/cover";
/** Who could be in a pack, walking past in a line that never ends. size: how tall they are. */
export default function Parade({ size, style }) {
  return (
    <span aria-hidden="true" className="parade" style={style}>
      {[...WALK, ...WALK].map((id, i) => (
        <span
          key={i}
          style={{
            position: "relative",
            width: size,
            height: size,
            marginRight: Math.round(size / 20),
            overflow: "hidden",
            flexShrink: 0,
          }}
        >
          <Cut id={id} moves />
        </span>
      ))}
    </span>
  );
}
