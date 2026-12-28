import { useEffect } from "react";

/** While you type on a phone the menu steps aside, and what's pinned to the top and the bottom of the page stays in view (global.js, [data-typing]).
 *  An iPhone doesn't shrink the page for its keyboard, it slides it up behind it, so the name of who you're talking to would be gone. --vt: how far it slid. --vb: how far the keyboard is from the end of the page. */
export default function useTyping(phone) {
  useEffect(() => {
    if (!phone) return;
    const root = document.documentElement,
      v = window.visualViewport,
      end = document.body.appendChild(Object.assign(document.createElement("i"), { ariaHidden: "true" }));
    end.style.cssText = "position:fixed;bottom:0;visibility:hidden";
    const see = () => {
      const on = !!document.activeElement?.matches("textarea,input:not([type=range],[type=checkbox])"),
        low = on && v ? end.getBoundingClientRect().bottom - v.offsetTop - v.height : 0;
      root.toggleAttribute("data-typing", on);
      root.style.setProperty("--vt", (on && v ? Math.max(0, v.offsetTop) : 0) + "px");
      root.style.setProperty("--vb", Math.max(0, low) + "px");
    };
    const later = () => setTimeout(see); // between two fields nothing has the focus for a moment
    document.addEventListener("focusin", see);
    document.addEventListener("focusout", later);
    v?.addEventListener("resize", see);
    v?.addEventListener("scroll", see);
    return () => {
      document.removeEventListener("focusin", see);
      document.removeEventListener("focusout", later);
      v?.removeEventListener("resize", see);
      v?.removeEventListener("scroll", see);
      end.remove();
      root.removeAttribute("data-typing");
      root.style.removeProperty("--vt");
      root.style.removeProperty("--vb");
    };
  }, [phone]);
}
