import { useState } from "react";
import { DIM, SF } from "../../constants/theme";
import { report } from "../../contracts/api";
import { toast } from "./Toast";

/** On a page somebody else shared: say it's pretending, or worse. Three people and it isn't shared any more. */
export default function Report({ kind, id }) {
  const [said, setSaid] = useState(false);
  const go = async () => {
    setSaid(true);
    try {
      await report(kind, id);
      toast.success("Reported");
    } catch (e) {
      setSaid(false);
      toast.error(e.message);
    }
  };
  return (
    <button
      className="soft"
      disabled={said}
      onClick={go}
      style={{
        display: "block",
        minHeight: 44,
        margin: "6px auto 0",
        padding: "0 16px",
        border: "none",
        borderRadius: 999,
        background: "none",
        fontFamily: SF,
        fontSize: 14,
        color: DIM,
        cursor: "pointer",
      }}
    >
      {said ? "Reported" : "Report"}
    </button>
  );
}
