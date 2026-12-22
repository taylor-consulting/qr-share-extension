// risk-list.js — renders url-risk warnings into a <ul>. Shared by the popup and
// the present page so both show the same warnings the same way.
// Messages are built from page-derived text (parameter names, hostname), so
// they are written with textContent only, never parsed as HTML (REQ-SEC-02).

/**
 * @param {HTMLElement} listEl  an empty <ul role="alert">
 * @param {ReadonlyArray<{code: string, message: string}>} risks
 */
export function renderRiskList(listEl, risks) {
  listEl.replaceChildren();
  for (const { code, message } of risks) {
    const li = listEl.ownerDocument.createElement('li');
    li.dataset.risk = code;
    li.textContent = message;
    listEl.append(li);
  }
  listEl.hidden = risks.length === 0;
}

/**
 * Last-resort handler (REQ-ERR-01): an unexpected exception must leave the
 * user with a clear, generic message, not a blank popup. It never includes
 * the exception text or the URL (fail-safe defaults; Saltzer & Schroeder 1975).
 */
export const UNEXPECTED_ERROR_MESSAGE = 'Something went wrong while making the QR code. Close this and try again.';
