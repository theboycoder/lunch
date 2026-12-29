/**
 * A page left open asks lunch about six things a second. Reads made around the same moment travel as one: at once right after a tap, else once a
 * second, or every four once nobody has touched the page for ten minutes. The free plan the test link runs on counts every request.
 */
const LIGHT =
  /^\/(price|perps|perps\/(price|feed|traders)|rounds|marks|runs|explore|people\/[\w%.-]+|agents\/[0-9a-f]{12}|me|me\/(agents|alerts|copies|crew|orders|perps))$/; // the engine takes only these (hunch.js)

let asks = [],
  timer,
  sent = 0,
  tapped = Date.now(),
  there = Date.now();
if (typeof window !== "undefined") {
  for (const on of ["pointerdown", "keydown", "hashchange", "visibilitychange"])
    window.addEventListener(
      on,
      () => {
        tapped = there = Date.now();
      },
      { passive: true, capture: true },
    );
  for (const on of ["pointermove", "scroll"])
    window.addEventListener(
      on,
      () => {
        there = Date.now();
      },
      { passive: true, capture: true },
    );
}

async function send() {
  const now = asks,
    paths = [...new Set(now.map(a => a.path))];
  asks = [];
  timer = undefined;
  sent = Date.now();
  if (now.length === 1) return now[0].done();
  const token = now.find(a => a.token)?.token;
  const got = await fetch("/api/many?" + new URLSearchParams(paths.map(p => ["ask", p])), {
    headers: token ? { Authorization: "Bearer " + token } : {},
    signal: AbortSignal.timeout(20_000),
  })
    .then(r => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  for (const { path, done } of now) done(got[path] && structuredClone(got[path]));
}

/** The answer to a read, or undefined: then it has to be asked for by itself. */
export function together(path, token) {
  if (!LIGHT.test(path)) return Promise.resolve();
  return new Promise(done => {
    asks.push({ path, token, done });
    const now = Date.now(),
      wait = now - tapped < 1_500 ? 30 : Math.max(30, sent + (now - there > 600_000 ? 4_000 : 950) - now);
    clearTimeout(timer);
    timer = setTimeout(send, wait);
  });
}
