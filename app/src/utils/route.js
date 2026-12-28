// One address per page, so a link opens it and the phone's Back goes back a page instead of leaving lunch.
export const path = () => decodeURIComponent(location.hash.replace(/^#\/?/, ""));
export const push = to => {
  const next = to === "home" ? "" : to;
  if (next !== path()) history.pushState({ in: true }, "", next ? "#/" + next : location.pathname + location.search);
};
/** Back to the page you came from inside lunch, or somewhere sensible if a link brought you here. */
export const back = otherwise => (history.state?.in ? history.back() : otherwise());
