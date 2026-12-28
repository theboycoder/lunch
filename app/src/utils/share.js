import { toast } from "../components/common/Toast";
import { haptic } from "./haptic";

/** Sends a link: with a phone's own share sheet, or copied. quiet: say nothing if it can't, because the button for it is right there. */
export default function share({ title, text, url }, phone, quiet) {
  haptic.light();
  if (phone && navigator.share) return navigator.share({ title, text, url }).catch(() => {});
  return navigator.clipboard.writeText(url).then(
    () => toast.success({ title: "Link copied", sub: "Paste it in any chat" }),
    () => quiet || toast.error("Your browser blocked copying"),
  );
}
