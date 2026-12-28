import { useEffect, useState } from "react";
import CopyBtn from "../common/CopyBtn";
import { BORDER, BRAND, BRAND_TINT, BSOFT, CARD2, DIM, SF, TEXT } from "../../constants/theme";
import { box, quiet } from "./AgentCard";
import Strategy from "./Strategy";
import { IDEAS } from "./plays";

const mono = "ui-monospace,SFMono-Regular,Menlo,monospace";
// The docs are one file, public/agents.md, so people read it here and an AI reads the same words at /agents.md.
// Known limit: only the Markdown that file uses (headings, lists, tables, code, bold); a library if the docs outgrow it.
const inline = text =>
  text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((s, i) =>
    s.startsWith("`") ? (
      <code
        key={i}
        style={{
          fontFamily: mono,
          fontSize: "0.88em",
          background: CARD2,
          padding: "2px 6px",
          borderRadius: 6,
          overflowWrap: "anywhere",
        }}
      >
        {s.slice(1, -1)}
      </code>
    ) : s.startsWith("**") ? (
      <b key={i} style={{ fontWeight: 700, color: TEXT }}>
        {s.slice(2, -2)}
      </b>
    ) : (
      s
    ),
  );
const idOf = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function parse(md) {
  const out = [],
    lines = md.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i],
      block = test => {
        const from = i;
        while (i < lines.length && test(lines[i])) i++;
        return lines.slice(from, i--);
      };
    if (!l.trim()) continue;
    if (l.startsWith("```")) {
      const from = ++i;
      while (i < lines.length && !lines[i].startsWith("```")) i++;
      out.push({ k: "code", text: lines.slice(from, i).join("\n") });
    } else if (l.startsWith("# ")) out.push({ k: "h1", text: l.slice(2) });
    else if (l.startsWith("## ")) out.push({ k: "h2", text: l.slice(3) });
    else if (l.startsWith("<!-- picture:")) out.push({ k: "picture", text: l.slice(13, -3).trim() });
    else if (l.startsWith("|"))
      out.push({
        k: "table",
        rows: block(x => x.startsWith("|"))
          .filter((_, n) => n !== 1)
          .map(r =>
            r
              .slice(1, -1)
              .split("|")
              .map(c => c.trim()),
          ),
      });
    else if (/^(- |\d+\. )/.test(l))
      out.push({
        k: "list",
        ordered: /^\d/.test(l),
        items: block(x => /^(- |\d+\. )/.test(x)).map(x => x.replace(/^(- |\d+\. )/, "")),
      });
    else out.push({ k: "p", text: l });
  }
  return out;
}

/** A 5 minute round on one bar: what happens when. */
function Timeline() {
  const parts = [
    ["Your agent can call", 260, BRAND_TINT, BRAND],
    ["Closed", 40, CARD2, DIM],
  ];
  let at = 0;
  return (
    <div
      role="img"
      aria-label="In a 5 minute round, your agent can call until 4:20, and calls are closed for the last 40 seconds."
      style={{ ...box, borderRadius: 20, padding: "18px 18px 14px" }}
    >
      <div style={{ fontSize: 14.5, fontWeight: 650, color: TEXT, marginBottom: 12 }}>A 5 minute round</div>
      <div style={{ display: "flex", gap: 4 }}>
        {parts.map(([label, secs, bg, fg], i) => (
          <span
            key={label}
            style={{
              flex: `${secs} 0 0`,
              height: 46,
              borderRadius: 12,
              background: bg,
              color: fg,
              display: "grid",
              placeItems: "center",
              fontSize: 14,
              fontWeight: 650,
              overflow: "hidden",
            }}
          >
            {i === 0 ? label : ""}
          </span>
        ))}
      </div>
      <div
        style={{
          position: "relative",
          height: 20,
          marginTop: 6,
          fontSize: 12.5,
          color: DIM,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {parts
          .slice(0, 1)
          .map(([, secs]) => {
            at += secs;
            return [`${Math.floor(at / 60)}:${String(at % 60).padStart(2, "0")}`, at];
          })
          .map(([t, s]) => (
            <span key={t} style={{ position: "absolute", left: `${s / 3}%`, transform: "translateX(-50%)" }}>
              {t}
            </span>
          ))}
      </div>
      <div style={{ fontSize: 14, color: DIM, lineHeight: 1.45, marginTop: 6 }}>After 4:20 calls are closed.</div>
    </div>
  );
}

const Block = ({ b, mobile }) => {
  const p = { fontSize: 16, lineHeight: 1.6, color: "#3d3d45", margin: "0 0 16px" };
  if (b.k === "h1")
    return (
      <h1
        id={idOf(b.text)}
        style={{
          fontSize: mobile ? 28 : 34,
          fontWeight: 750,
          letterSpacing: "-0.03em",
          lineHeight: 1.15,
          color: TEXT,
          margin: "8px 0 14px",
          scrollMarginTop: 76,
        }}
      >
        {b.text}
      </h1>
    );
  if (b.k === "h2")
    return (
      <h2
        id={idOf(b.text)}
        style={{
          fontSize: 20,
          fontWeight: 700,
          letterSpacing: "-0.02em",
          color: TEXT,
          margin: "34px 0 12px",
          scrollMarginTop: 76,
        }}
      >
        {b.text}
      </h2>
    );
  if (b.k === "code")
    return (
      <div style={{ position: "relative", margin: "0 0 18px" }}>
        <pre
          tabIndex={0}
          style={{
            margin: 0,
            padding: "16px 18px",
            borderRadius: 16,
            background: "#17171a",
            color: "#ececf1",
            fontFamily: mono,
            fontSize: 13,
            lineHeight: 1.6,
            overflowX: "auto",
          }}
        >
          {b.text}
        </pre>
        {b.text.includes("\n") && (
          <CopyBtn
            text={b.text}
            label="Copy"
            style={{
              "--tick": "#8fe3b0",
              position: "absolute",
              top: 8,
              right: 8,
              minHeight: 34,
              padding: "0 12px",
              borderRadius: 10,
              background: "#313138",
              color: "#fff",
              fontSize: 13,
              fontWeight: 600,
            }}
          />
        )}
      </div>
    );
  if (b.k === "list") {
    const L = b.ordered ? "ol" : "ul";
    return (
      <L style={{ ...p, paddingLeft: 22, listStyle: b.ordered ? "decimal" : "disc", display: "grid", gap: 8 }}>
        {b.items.map(t => (
          <li key={t}>{inline(t)}</li>
        ))}
      </L>
    );
  }
  if (b.k === "table")
    return (
      <div tabIndex={0} style={{ ...box, borderRadius: 18, overflowX: "auto", margin: "0 0 18px" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14.5, lineHeight: 1.45 }}>
          <thead>
            <tr>
              {b.rows[0].map(c => (
                <th
                  key={c}
                  style={{ textAlign: "left", padding: "12px 14px", fontSize: 13, fontWeight: 650, color: DIM }}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.slice(1).map(r => (
              <tr key={r[0]} style={{ borderTop: "1px solid " + BSOFT }}>
                {r.map((c, i) => (
                  <td
                    key={i}
                    style={{
                      padding: "12px 14px",
                      verticalAlign: "top",
                      color: i ? "#3d3d45" : TEXT,
                      fontWeight: i ? 400 : 650,
                      minWidth: i === 1 ? 170 : 88,
                    }}
                  >
                    {inline(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  if (b.k === "picture")
    return (
      <div style={{ margin: "4px 0 20px" }}>
        {b.text === "round" ? (
          <Timeline />
        ) : (
          <div style={{ ...box, padding: mobile ? 16 : 22 }}>
            <Strategy draft={IDEAS[0]} tested mobile={mobile} />
          </div>
        )}
      </div>
    );
  return <p style={p}>{inline(b.text)}</p>;
};

/** How agents work, for people first and then for their AI or code. */
export default function AgentDocs({ mobile, onBack }) {
  const [blocks, setBlocks] = useState(null),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch("/agents.md")
      .then(r => (r.ok ? r.text() : Promise.reject()))
      .then(
        t => setBlocks(parse(t)),
        () => setFailed(true),
      );
  }, []);
  const code = blocks?.findIndex(b => b.k === "h1" && b.text.startsWith("Bring")) ?? -1;
  const link = `${window.location.origin}/agents.md`;
  const go = id => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <div
      style={{
        maxWidth: 720,
        margin: "0 auto",
        padding: mobile ? "10px 16px 100px" : "22px 28px 90px",
        width: "100%",
        fontFamily: SF,
      }}
    >
      <button
        className="nav-item"
        onClick={onBack}
        style={{ ...quiet, background: "none", padding: "0 4px", color: DIM }}
      >
        ← Agents
      </button>
      {failed && (
        <div style={{ color: DIM, fontSize: 15, padding: "20px 0" }}>The docs didn't load. Try again in a moment.</div>
      )}
      {blocks?.map((b, i) => (
        <div key={i}>
          {i === code && <div style={{ borderTop: "1px solid " + BORDER, margin: "46px 0 34px" }} />}
          <Block b={b} mobile={mobile} />
          {i === 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "0 0 18px" }}>
              <button style={quiet} onClick={() => go("bring-your-own-ai-or-bot")}>
                For your own AI or bot
              </button>
              <CopyBtn text={link} label="Copy link for an AI" done="Now paste it to your AI" style={quiet} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
