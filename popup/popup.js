// popup.js — UI wiring only. All decisions live in src/ (url-policy decides,
// qr-encode encodes, qr-render draws, clipboard copies). This file reads the
// active tab URL once, shows the result, and maps button clicks to actions.
//
// Security notes:
//  * Runs only while the popup is open; there is no background process.
//  * Writes page-derived text with textContent only — never innerHTML.
//  * Never logs the URL (REQ-SEC-05).

import { getExtensionApi, getActiveTabUrl, openPresentView } from '../src/browser-api.js';
import { createQrSession } from '../src/qr-session.js';
import { renderToCanvas } from '../src/qr-render.js';
import { renderRiskList, UNEXPECTED_ERROR_MESSAGE } from '../ui/risk-list.js';

const POPUP_QR_CSS_PX = 280;

const $ = (id) => document.getElementById(id);
const ui = {
  section: $('qr-section'), canvas: $('qr-canvas'), host: $('qr-host'), url: $('qr-url'),
  error: $('error'), status: $('status'),
  copy: $('btn-copy'), download: $('btn-download'), present: $('btn-present'),
  actions: $('actions'), hint: $('present-hint'), risks: $('risks'),
};

function setStatus(message) { ui.status.textContent = message; }

function showError(message) {
  ui.section.hidden = true;
  ui.error.textContent = message;
  ui.error.hidden = false;
  ui.actions.hidden = true; // nothing to act on: don't show dead buttons
}

/** Draw at device-pixel resolution with integer module size, then scale down by CSS for crispness. */
function drawOnScreen(qr) {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const { pixelSize } = renderToCanvas(ui.canvas, qr, POPUP_QR_CSS_PX * dpr, 'atLeast');
  const cssPx = pixelSize / dpr;
  ui.canvas.style.width = `${cssPx}px`;
  ui.canvas.style.height = `${cssPx}px`;
}

async function main() {
  let api;
  let rawUrl = null;
  try {
    api = getExtensionApi();
    rawUrl = await getActiveTabUrl(api);
  } catch {
    rawUrl = null; // falls through to the "not available" message
  }

  const session = createQrSession(rawUrl);
  if (!session.ok) { showError(session.message); return; }

  drawOnScreen(session.qr);
  ui.host.textContent = session.hostname;   // punycode/ASCII: look-alikes stay visible
  ui.url.textContent = session.href;        // exactly what the QR encodes
  ui.canvas.setAttribute('aria-label', `QR code for ${session.hostname}`);
  renderRiskList(ui.risks, session.risks); // advisory warnings (REQ-URL-06..08)
  ui.section.hidden = false;

  ui.copy.disabled = false;
  ui.download.disabled = false;
  ui.present.disabled = !api;
  ui.hint.hidden = false;
  if (!session.canCopy) ui.copy.title = 'Image copy is not supported in this browser';

  ui.copy.addEventListener('click', async () => setStatus((await session.copy()).message));
  ui.download.addEventListener('click', async () => setStatus((await session.download()).message));
  ui.present.addEventListener('click', async () => {
    try {
      await openPresentView(api, session.href);
      window.close();
    } catch {
      setStatus("Couldn't open the presentation view.");
    }
  });

  ui.copy.focus();
}

// Last-resort handler (REQ-ERR-01): generic message, no exception text, no URL.
main().catch(() => showError(UNEXPECTED_ERROR_MESSAGE));
