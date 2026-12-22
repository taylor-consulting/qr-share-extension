// browser-api.js — the thin seam between our code and the WebExtension APIs.
//
// Firefox exposes promise-based `browser.*`; Chromium (Chrome, Edge, Dia)
// exposes `chrome.*`, which in Manifest V3 also returns promises for the calls
// we use. Because the extension only uses three calls (tabs.query, tabs.create,
// runtime.getURL) we pick whichever namespace exists instead of shipping a
// polyfill — less third-party code, smaller attack surface (KISS).

export function getExtensionApi(g = globalThis) {
  const api = g.browser ?? g.chrome;
  if (!api || !api.tabs) throw new Error('WebExtension API unavailable');
  return api;
}

/**
 * URL of the active tab in the current window, or null if the browser withheld it.
 *
 * With only the `activeTab` permission, `tab.url` is populated solely because
 * the user just invoked our toolbar button / shortcut on that tab. On pages the
 * browser protects (e.g. the extension stores) it can be undefined — callers
 * must treat null as "not available" (REQ-URL-02).
 */
export async function getActiveTabUrl(api) {
  const tabs = await api.tabs.query({ active: true, currentWindow: true });
  const url = tabs && tabs[0] && tabs[0].url;
  return typeof url === 'string' ? url : null;
}

/** Open the full-window presentation page for an already-validated URL. */
export function openPresentView(api, href) {
  // The URL travels in the fragment: it stays inside this extension page, is
  // never sent to any server, and present.js re-validates it (defense in depth).
  const pageUrl = api.runtime.getURL('present/present.html') + '#' + encodeURIComponent(href);
  return api.tabs.create({ url: pageUrl });
}
