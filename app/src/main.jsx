import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App.jsx";

// A tab left open moves to a new version by itself, when you change page or come back to it. Never in the middle of something.
const mine = document.querySelector('script[src*="/assets/index-"]')?.getAttribute("src");
let stale = false;
const look = () =>
  mine &&
  !document.hidden &&
  fetch("/", { cache: "no-store" })
    .then(r => r.text())
    .then(t => {
      const now = t.match(/\/assets\/index-[\w-]+\.js/)?.[0];
      stale = !!now && now !== mine;
    })
    .catch(() => {});
const renew = () => {
  if (stale && !document.querySelector("[role=dialog], [aria-busy=true]") && !document.activeElement?.value)
    location.reload();
};
setInterval(look, 20_000);
document.addEventListener("visibilitychange", () => document.hidden || look()?.then?.(renew));
window.addEventListener("lunch:page", renew);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
