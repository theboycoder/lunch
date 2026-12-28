import { useEffect, useRef, useState } from "react";
import { BORDER, BRAND, BRAND_TINT, BSOFT, CARD, CARD2, DIM, NIGHT, RED, SF, TEXT } from "../../constants/theme";
import { cache, changeNote, getNote, moreNote, removeNote } from "../../contracts/api";
import Report from "../common/Report";
import { haptic } from "../../utils";
import PinBtn from "../board/PinBtn";
import Busy, { Dots } from "../common/Busy";
import Reveal from "../common/Reveal";
import Skeleton from "../common/Skeleton";
import Slide from "../common/Slide";
import { toast } from "../common/Toast";
import { box, Face, quiet, roundLabel, signed, solid, tone } from "./AgentCard";
import { isXlm, titleOf } from "./plays";
import Sims from "./Sims";
import { heldUp } from "../../../../engine/stats.js";
import Screen, { Divide, Enter } from "./Talk";

const pill = { ...quiet, minHeight: 40, padding: "0 16px", borderRadius: 999, whiteSpace: "nowrap" };
const h2 = { margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: "-0.025em", lineHeight: 1.25, color: TEXT },
  body = {
    margin: "6px 0 0",
    fontSize: 16,
    lineHeight: 1.6,
    color: TEXT,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  };
const left = until => {
  const h = Math.max(1, Math.round((until - Date.now()) / 3_600_000));
  return h < 36 ? `${h} more hour${h === 1 ? "" : "s"}` : `${Math.round(h / 24)} more days`;
};
/** Nothing held up: the helpers try other ways, then watch new prices for three days. */
const keepLooking = async (id, setNote) => {
  haptic.light();
  try {
    setNote(await moreNote(id, "Look for a different way that holds up", 3));
  } catch (e) {
    toast.error(e.message);
  }
};
const count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** A list row's second line. */
export const noteLine = n =>
  n.state === "working"
    ? "Researching"
    : n.state === "failed"
      ? "Didn't finish"
      : n.state === "watching"
        ? `Watching for ${left(n.until)}`
        : n.best
          ? "Found one that held up"
          : `${count(n.tests, "way")} tested, none held up`;

/** A note, read again while its helpers work and now and then after. lost: why it can't be shown. */
export function useNote(id) {
  const [note, setNote] = useState(cache.notes?.[id] ?? null),
    [lost, setLost] = useState(null),
    state = note?.state;
  useEffect(() => {
    let live = true,
      timer;
    const read = () =>
      getNote(id).then(
        n => {
          if (!live) return;
          setNote(n);
          setLost(null);
          timer = setTimeout(read, n.state === "working" ? 1_000 : 30_000);
        },
        e => {
          if (!live) return;
          if (e.status) setLost(e.message);
          else timer = setTimeout(read, 3_000);
        },
      );
    read();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [id, state === "working"]); // eslint-disable-line react-hooks/exhaustive-deps
  return [note, setNote, lost];
}

const Tick = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-label="Done" role="img">
    <circle cx="12" cy="12" r="11" fill={BRAND} />
    <path
      d="M7 12.4l3.4 3.4L17 9"
      fill="none"
      stroke="#fff"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
/** Who's working on it and what each one is doing right now. */
function Helpers({ note }) {
  const rows = note.helpers.length
    ? note.helpers
    : [{ name: "Working out what to test", doing: "Splitting it between helpers", tests: [] }];
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
      {rows.map((h, i) => {
        const done = h.state === "done",
          now = done ? count(h.tests.length, "test") : h.testing ? `Testing: ${titleOf(h.testing)}` : h.doing;
        return (
          <li
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              minHeight: 62,
              borderTop: i ? "1px solid " + BSOFT : "none",
            }}
          >
            <Face name={note.id + i} size={36} pace={done ? "on" : "busy"} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{
                  display: "block",
                  fontSize: 15,
                  fontWeight: 650,
                  color: TEXT,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {h.name}
              </span>
              <span style={{ display: "block", fontSize: 14, color: DIM, marginTop: 1 }}>
                <Slide axis="y" at={now}>
                  <span
                    style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  >
                    {now}
                  </span>
                </Slide>
              </span>
            </span>
            {done && <Tick />}
          </li>
        );
      })}
      {note.writing && (
        <li style={{ padding: "12px 0 4px", borderTop: "1px solid " + BSOFT, fontSize: 15, color: DIM }}>
          <Busy dots>Writing it up</Busy>
        </li>
      )}
    </ul>
  );
}

/** Research inside a chat: the helpers at work, then the answer. onUse(test): play the one that held up. */
export function NoteCard({ id, onOpen, onUse, mobile, pin = true }) {
  const [note, setNote, lost] = useNote(id),
    more = note?.mine && note.state === "done" && !note.best,
    best = note?.tests[note.best],
    n = note && Object.keys(note.tests).length;
  if (lost) return <div style={{ fontSize: 15, color: DIM }}>This note was deleted.</div>;
  return (
    <div style={{ ...box, borderRadius: 22, padding: mobile ? "14px 16px 16px" : "18px 22px 20px", fontFamily: SF }}>
      {!note ? (
        <Skeleton h={124} r={14} />
      ) : note.state === "working" ? (
        <Helpers note={note} />
      ) : note.state === "failed" ? (
        <div style={{ fontSize: 15.5, lineHeight: 1.5, color: TEXT }}>{note.why}</div>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
            <div
              style={{
                flex: 1,
                minWidth: 0,
                paddingTop: pin ? 8 : 0,
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: "-0.02em",
                lineHeight: 1.3,
                color: TEXT,
              }}
            >
              {note.title}
            </div>
            {pin && <PinBtn k="note" id={id} />}
          </div>
          <div style={{ marginTop: 6, fontSize: 15.5, lineHeight: 1.5, color: TEXT }}>{note.answer}</div>
          <div style={{ marginTop: 8, fontSize: 14, color: DIM }}>
            {n > 0 && `${count(n, "way")} tested, ${Object.values(note.tests).filter(heldUp).length || "none"} held up`}
            {note.state === "watching" && `${n ? ". " : ""}Watching for ${left(note.until)}`}
          </div>
          <div
            style={{ display: "grid", gridTemplateColumns: best || more ? "1fr 1fr" : "1fr", gap: 10, marginTop: 14 }}
          >
            <button className="soft" style={{ ...quiet, minHeight: 48 }} onClick={() => onOpen(id)}>
              Read it
            </button>
            {best && (
              <button style={{ ...solid, minHeight: 48, background: BRAND }} onClick={() => onUse(best)}>
                Play this way
              </button>
            )}
            {more && (
              <button style={{ ...solid, minHeight: 48, background: BRAND }} onClick={() => keepLooking(id, setNote)}>
                Keep looking
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const Cell = ({ label, children, ink = TEXT }) => (
  <div style={{ minWidth: 0 }}>
    <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.02em", color: ink, whiteSpace: "nowrap" }}>
      {children}
    </div>
    <div style={{ fontSize: 13.5, color: DIM, marginTop: 1 }}>{label}</div>
  </div>
);
/** One test: what it made, the line it took, how each part of the past went, and how it has done since the note was written. id: what pins it to your board. */
export function Found({ t, id, since, main, mobile, onUse }) {
  const each = isXlm(t) ? "trade" : "call";
  return (
    <div
      style={{ ...box, borderRadius: 22, padding: mobile ? 16 : "20px 22px 22px", fontVariantNumeric: "tabular-nums" }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: id ? 40 : 0, marginBottom: 8 }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 15.5, fontWeight: 650, color: TEXT }}>
          {titleOf(t)}
          {isXlm(t) ? `, ${t.playbook.boost}x` : `, ${roundLabel(t.round)}`}
        </div>
        {id && <PinBtn k="test" id={id} />}
      </div>
      <Sims
        data={{ lines: [t] }}
        at={0}
        height={mobile ? 150 : 180}
        sub={`Last ${t.days > 60 ? Math.round(t.days / 30) + " months" : t.days + " days"} at $${t.stake} a ${each}. Won ${t.won} of ${t.settled}.`}
      />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 10,
          marginTop: 14,
          paddingTop: 14,
          borderTop: "1px solid " + BSOFT,
        }}
      >
        <Cell label="Older prices" ink={tone(t.found)}>
          {signed(t.found)}
        </Cell>
        <Cell label="Newest prices" ink={tone(t.kept)}>
          {signed(t.kept)}
        </Cell>
        <Cell
          label={since?.calls ? `Since, ${count(since.calls, each)}` : "Since this note"}
          ink={since?.calls ? tone(since.profit) : DIM}
        >
          {since?.calls ? signed(since.profit) : `No ${each}s`}
        </Cell>
      </div>
      {t.profit > 0 && (
        <button
          className={main ? undefined : "soft"}
          style={{ ...(main ? { ...solid, background: BRAND } : quiet), width: "100%", minHeight: 48, marginTop: 16 }}
          onClick={() => onUse(t)}
        >
          Start an agent this way
        </button>
      )}
    </div>
  );
}

/** The answer first, big, with what it took to get there. */
function Hero({ note, mobile }) {
  const all = Object.values(note.tests),
    days = Math.max(...all.map(t => t.days)),
    pad = mobile ? 20 : 26;
  return (
    <section
      aria-label="The answer"
      style={{
        background: BRAND,
        borderRadius: 28,
        color: "#fff",
        overflow: "hidden",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <div
        style={{
          padding: `${pad}px ${pad}px ${pad + 2}px`,
          fontSize: mobile ? 20 : 23,
          fontWeight: 650,
          letterSpacing: "-0.02em",
          lineHeight: 1.38,
          textWrap: "pretty",
        }}
      >
        {note.answer}
      </div>
      {all.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 12,
            padding: `16px ${pad}px 18px`,
            background: "rgba(0,0,0,.14)",
          }}
        >
          {[
            ["Ways tested", all.length],
            ["Held up", all.filter(heldUp).length],
            ["Real prices", days > 60 ? `${Math.round(days / 30)} months` : `${days} days`],
          ].map(([k, v]) => (
            <div key={k} style={{ whiteSpace: "nowrap" }}>
              <div style={{ fontSize: 20, fontWeight: 720, letterSpacing: "-0.03em" }}>{v}</div>
              <div style={{ fontSize: 13.5, color: NIGHT.soft, marginTop: 1 }}>{k}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Someone's words being changed: a heading, and as much as they want to say. */
function Edit({ s, onChange, onRemove }) {
  const field = {
    display: "block",
    width: "100%",
    boxSizing: "border-box",
    border: "none",
    outline: "none",
    background: "none",
    padding: 0,
    fontFamily: SF,
    color: TEXT,
  };
  return (
    <div
      className="field"
      style={{
        marginTop: 14,
        padding: "12px 14px 14px 16px",
        borderRadius: 18,
        border: "1.5px solid " + BORDER,
        background: CARD,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input
          value={s.heading}
          maxLength={60}
          aria-label="Heading"
          placeholder="Heading"
          onChange={e => onChange({ ...s, heading: e.target.value })}
          style={{ ...field, flex: 1, minHeight: 40, fontSize: 17, fontWeight: 700, letterSpacing: "-0.02em" }}
        />
        <button
          className="soft"
          aria-label={`Remove ${s.heading || "this part"}`}
          onClick={onRemove}
          style={{
            width: 40,
            height: 40,
            border: "none",
            borderRadius: "50%",
            background: "none",
            color: DIM,
            display: "grid",
            placeItems: "center",
            cursor: "pointer",
          }}
        >
          <svg width="15" height="15" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <textarea
        value={s.text}
        maxLength={1000}
        aria-label="Words"
        placeholder="Say what you think"
        rows={Math.max(2, Math.ceil(s.text.length / 44))}
        onChange={e => onChange({ ...s, text: e.target.value })}
        style={{ ...field, fieldSizing: "content", resize: "none", fontSize: 16, lineHeight: 1.55 }}
      />
      {s.test && <div style={{ marginTop: 6, fontSize: 14, color: DIM }}>Its chart stays with it</div>}
    </div>
  );
}

const when = t =>
  new Date(t).toLocaleString("en-US", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
/** A note as a page: the answer, the reasons with their charts, what happened since, and who found it. Its owner can change the words, ask for
 *  more and share it. Anyone with the link can start an agent the same way. onUse(test), onNew: ask your own. onGone: it was deleted. */
export function NotePage({ id, mobile, onBack, onUse, onNew, onGone }) {
  const [note, setNote, lost] = useNote(id),
    [edit, setEdit] = useState(null),
    [busy, setBusy] = useState(false),
    [open, setOpen] = useState(null),
    was = useRef(note?.state);
  useEffect(() => {
    if (was.current === "working" && note && note.state !== "working") {
      haptic.success();
    }
    was.current = note?.state;
  }, [note?.state]); // eslint-disable-line react-hooks/exhaustive-deps
  if (lost)
    return (
      <Screen mobile={mobile} top onBack={onBack} back="Back" title="Note" face={<Sheet />}>
        <div style={{ padding: "18px 2px", fontSize: 16, color: DIM }}>{lost}</div>
      </Screen>
    );
  if (!note)
    return (
      <Screen mobile={mobile} top onBack={onBack} back="Back" title="Note" face={<Sheet />}>
        <Skeleton h={200} r={28} />
        <div style={{ height: 14 }} />
        <Skeleton h={320} r={22} />
      </Screen>
    );
  const working = note.state === "working",
    ready = !!note.answer,
    link = `${location.origin}/#/agents/note/${id}`;
  const change = async (what, said) => {
    setBusy(true);
    try {
      setNote(await changeNote(id, what));
      if (said) toast.success(said);
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    haptic.light();
    // Copied first: a browser only lets a tap copy, not what comes after a wait.
    const sent =
      mobile && navigator.share
        ? null
        : navigator.clipboard.writeText(link).then(
            () => true,
            () => false,
          );
    if (!note.open && !(await change({ open: true }))) return;
    if (sent === null) return navigator.share({ title: note.title, url: link }).catch(() => {});
    if (await sent) toast.success({ title: "Link copied", sub: "Anyone with it can read this" });
    else toast("Your browser blocked copying. The link is in the address bar.");
  };
  const save = async () => {
    if (
      await change({
        title: edit.title,
        sections: edit.sections.map(({ heading, text, test }) => ({ heading, text, test })),
      })
    )
      setEdit(null);
  };
  const put = sections => setEdit(e => ({ ...e, sections })),
    icon = {
      width: 40,
      height: 40,
      display: "grid",
      placeItems: "center",
      border: "none",
      borderRadius: "50%",
      background: CARD2,
      color: TEXT,
      cursor: "pointer",
      flexShrink: 0,
    };
  const action =
    note.mine &&
    ready &&
    !working &&
    (edit ? (
      <button style={{ ...solid, ...pill, background: BRAND, color: "#fff" }} disabled={busy} onClick={save}>
        {busy ? <Busy>Saving</Busy> : "Save"}
      </button>
    ) : (
      <>
        <button
          className="soft"
          style={pill}
          onClick={() => setEdit({ title: note.title, sections: note.sections.map((s, k) => ({ ...s, k })) })}
        >
          Edit
        </button>
        <button className="soft" style={icon} aria-label="Share" onClick={share} disabled={busy}>
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 15V3.5M7.5 7.8L12 3.3l4.5 4.5M5 12.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6.5" />
          </svg>
        </button>
      </>
    ));
  const send = async text => {
    try {
      setNote(await moreNote(id, text));
    } catch (e) {
      toast.error(e.message);
    }
  };
  const best = note.tests[note.best],
    from = note.mine
      ? note.open
        ? "Shared"
        : "Only you can see this"
      : note.by
        ? `By ${note.by}`
        : "By someone on lunch";
  return (
    <Screen
      mobile={mobile}
      top
      onBack={onBack}
      back="Back"
      title="Note"
      face={<Sheet />}
      sub={working ? "Researching" : note.state === "failed" ? "Didn't finish" : from}
      action={action}
      placeholder="Ask for more"
      onSend={note.mine && ready && !working && !edit ? send : null}
      foot={
        !note.mine && ready ? (
          <button
            style={{ ...solid, width: "100%", minHeight: 50, background: BRAND }}
            onClick={() => (best ? onUse(best) : onNew())}
          >
            {best ? "Start an agent this way" : "Ask your own question"}
          </button>
        ) : undefined
      }
    >
      <article style={{ fontFamily: SF }}>
        {edit ? (
          <input
            className="field"
            value={edit.title}
            maxLength={60}
            aria-label="Title"
            onChange={e => setEdit({ ...edit, title: e.target.value })}
            style={{
              width: "100%",
              boxSizing: "border-box",
              minHeight: 56,
              margin: "4px 0 2px",
              padding: "0 16px",
              border: "1.5px solid " + BORDER,
              borderRadius: 18,
              outline: "none",
              background: CARD,
              fontFamily: SF,
              fontSize: 20,
              fontWeight: 720,
              letterSpacing: "-0.025em",
              color: TEXT,
            }}
          />
        ) : (
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12, margin: "6px 2px 14px" }}>
            <h1
              style={{
                flex: 1,
                minWidth: 0,
                fontSize: mobile ? 27 : 32,
                fontWeight: 750,
                letterSpacing: "-0.035em",
                lineHeight: 1.16,
                color: TEXT,
                textWrap: "balance",
                overflowWrap: "anywhere",
              }}
            >
              {note.title}
            </h1>
            {ready && <PinBtn k="note" id={id} />}
          </div>
        )}
        {note.state === "failed" && <p style={{ ...body, margin: "0 2px" }}>{note.why}</p>}
        {working && (
          <div style={{ ...box, borderRadius: 22, padding: mobile ? "8px 16px" : "12px 22px" }}>
            <Helpers note={note} />
          </div>
        )}
        {ready && (
          <>
            {!edit && (
              <div style={{ marginTop: working ? 14 : 0 }}>
                <Hero note={note} mobile={mobile} />
              </div>
            )}
            {!edit && (note.state === "watching" || note.updates.length > 0) && (
              <Since
                note={note}
                mobile={mobile}
                busy={busy}
                onStop={() => change({ stop: true }, "Stopped watching")}
                onUse={onUse}
              />
            )}
            {!edit && note.mine && !best && note.state === "done" && (
              <button
                style={{ ...solid, width: "100%", minHeight: 50, marginTop: 14, background: BRAND }}
                onClick={() => keepLooking(id, setNote)}
              >
                Keep looking for 3 days
              </button>
            )}
            {edit ? (
              <>
                {edit.sections.map((s, i) => (
                  <Edit
                    key={s.k}
                    s={s}
                    onChange={v => put(edit.sections.map((x, n) => (n === i ? v : x)))}
                    onRemove={() => put(edit.sections.filter((_, n) => n !== i))}
                  />
                ))}
                {edit.sections.length < 12 && (
                  <button
                    className="soft"
                    style={{ ...quiet, width: "100%", minHeight: 50, marginTop: 14 }}
                    onClick={() => put([...edit.sections, { heading: "", text: "", k: Date.now() }])}
                  >
                    Add your own words
                  </button>
                )}
                <div
                  style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 6, margin: "18px 0 4px" }}
                >
                  <button className="soft" style={{ ...pill, background: "none" }} onClick={() => setEdit(null)}>
                    Cancel
                  </button>
                  {note.open && (
                    <button
                      className="soft"
                      style={{ ...pill, background: "none" }}
                      onClick={() => change({ open: false }, "Only you can see it now")}
                    >
                      Stop sharing
                    </button>
                  )}
                  <button
                    className="soft"
                    style={{ ...pill, background: "none", color: RED }}
                    disabled={busy}
                    onClick={async () => {
                      try {
                        await removeNote(id);
                        toast("Deleted");
                        onGone();
                      } catch (e) {
                        toast.error(e.message);
                      }
                    }}
                  >
                    Delete
                  </button>
                </div>
              </>
            ) : (
              note.sections.map((s, i) => (
                <Enter key={i + s.heading} now={false} gap={28} tall>
                  <section>
                    {s.heading && <h2 style={{ ...h2, margin: "0 2px" }}>{s.heading}</h2>}
                    {s.text && <p style={{ ...body, margin: "6px 2px 0" }}>{s.text}</p>}
                    {s.test && note.tests[s.test] && (
                      <div style={{ marginTop: 14 }}>
                        <Found
                          id={`${id}:${s.test}`}
                          t={note.tests[s.test]}
                          since={note.since?.[s.test]}
                          main={s.test === note.best}
                          mobile={mobile}
                          onUse={onUse}
                        />
                      </div>
                    )}
                  </section>
                </Enter>
              ))
            )}
            {!edit && !working && note.helpers.some(h => h.said) && (
              <section style={{ marginTop: 32 }}>
                <h2 style={{ ...h2, margin: "0 2px 10px" }}>What each helper found</h2>
                <div className="rows" style={{ ...box, borderRadius: 20, overflow: "hidden" }}>
                  {note.helpers.map((h, i) => (
                    <div key={i}>
                      <button
                        className="soft"
                        aria-expanded={open === i}
                        onClick={() => setOpen(o => (o === i ? null : i))}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          width: "100%",
                          minHeight: 64,
                          padding: "0 16px",
                          border: "none",
                          background: "none",
                          fontFamily: SF,
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <Face name={note.id + i} size={36} pace="on" />
                        <span style={{ flex: 1, minWidth: 0, fontSize: 15.5, fontWeight: 650, color: TEXT }}>
                          {h.name}
                        </span>
                        <span style={{ fontSize: 14, color: DIM }}>{count(h.tests.length, "test")}</span>
                        <svg
                          aria-hidden="true"
                          width="14"
                          height="14"
                          viewBox="0 0 12 12"
                          style={{ transform: open === i ? "rotate(180deg)" : "none", transition: "transform .2s" }}
                        >
                          <path
                            d="M2.5 4.5L6 8l3.5-3.5"
                            stroke={DIM}
                            strokeWidth="1.8"
                            fill="none"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                      <Reveal show={open === i}>
                        <p style={{ ...body, margin: 0, padding: "0 16px 16px", fontSize: 15 }}>
                          {h.said || "It didn't finish."}
                        </p>
                      </Reveal>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {!edit && (
              <p style={{ margin: "18px 2px 4px", fontSize: 13.5, lineHeight: 1.5, color: DIM }}>
                {when(note.created)}. Real prices, after fees. What worked before can stop working.
              </p>
            )}
            {!note.mine && <Report kind="note" id={id} />}
          </>
        )}
      </article>
    </Screen>
  );
}

/** What it saw on later looks, newest first, and when it looks next. */
function Since({ note, mobile, busy, onStop, onUse }) {
  const h = Math.max(1, Math.round((note.next - Date.now()) / 3_600_000));
  return (
    <section style={{ ...box, borderRadius: 22, marginTop: 14, padding: mobile ? "4px 16px 12px" : "8px 22px 16px" }}>
      {note.state === "watching" && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 60 }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15.5, fontWeight: 650, color: TEXT }}>
              Watching for {left(note.until)}
              <Dots color={BRAND} />
            </b>
            <span style={{ fontSize: 14, color: DIM }}>
              Next look in {h} hour{h === 1 ? "" : "s"}
            </span>
          </span>
          {note.mine && (
            <button className="soft" style={pill} disabled={busy} onClick={onStop}>
              Stop
            </button>
          )}
        </div>
      )}
      {[...note.updates].reverse().map(u => (
        <div key={u.t} style={{ padding: "10px 0 4px" }}>
          <Divide>{when(u.t)}</Divide>
          <p style={{ ...body, fontSize: 15.5 }}>{u.text}</p>
          {u.test && note.tests[u.test] && (
            <div style={{ marginTop: 14 }}>
              <Found
                id={`${note.id}:${u.test}`}
                t={note.tests[u.test]}
                since={note.since?.[u.test]}
                main={u.test === note.best}
                mobile={mobile}
                onUse={onUse}
              />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

/** A page with writing on it: what a note looks like in a list and on top of its page. */
export const Sheet = ({ size = 38 }) => (
  <span
    aria-hidden="true"
    style={{
      display: "grid",
      placeItems: "center",
      width: size,
      height: size,
      borderRadius: "50%",
      background: BRAND_TINT,
      color: BRAND,
      flexShrink: 0,
    }}
  >
    <svg
      width={size * 0.5}
      height={size * 0.5}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 3h8.5L19 7.5V19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a1 1 0 0 1 1-1z" />
      <path d="M9 11h6M9 15h6" />
    </svg>
  </span>
);
