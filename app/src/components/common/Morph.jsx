import { TextMorph } from "torph/react";

export default function Morph({ children, duration=280, ease="ease-out", as="span", style, className, ...rest }) {
  return (
    <TextMorph
      duration={duration}
      ease={ease}
      as={as}
      style={style}
      className={className}
      {...rest}
    >
      {String(children)}
    </TextMorph>
  );
}
