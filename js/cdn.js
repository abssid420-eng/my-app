// Small ready-made answers from the server, kept on the CDN, for visitors (not logged in): a course or a
// book with its pictures as addresses (not inside the data), and the list of books. early.js may have asked
// for them already while the page was loading. null means "read it from the database as before".
export function itemJson(kind, id) {
  const w = window.__item;
  if (w && w.key === `${kind}/${id}`) { window.__item = null; return w.p; }
  return fetch(`/item/${kind}/${encodeURIComponent(id)}.json`, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
}
export function startJson() {
  if (!window.__start) window.__start = fetch('/start.json', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return window.__start;
}
