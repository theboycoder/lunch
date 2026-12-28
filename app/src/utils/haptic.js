import { WebHaptics } from "web-haptics";

const wh = new WebHaptics();

export const haptic = {
  light:   () => wh.trigger(30),
  medium:  () => wh.trigger(50),
  heavy:   () => wh.trigger(80),
  success: () => wh.trigger("success"),
  error:   () => wh.trigger("error"),
  select:  () => wh.trigger(20),
  nudge:   () => wh.trigger("nudge"),
  buzz:    () => wh.trigger("buzz"),
  trigger: (input, opts) => wh.trigger(input, opts),
};

export { useWebHaptics } from "web-haptics/react";
