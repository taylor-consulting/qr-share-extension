// present.js — full-window view for projecting a QR code to a room.
//
// The URL arrives in this page's fragment (set by popup.js). Because no
// web_accessible_resources are declared, ordinary web pages cannot open this
// page; still, the fragment is treated as untrusted and re-validated by the
// same url-policy (defense in depth, REQ-SEC-06).

import { createQrSession } from '../src/qr-session.js';
import { renderToCanvas } from '../src/qr-render.js';
import { renderRiskList, UNEXPECTED_ERROR_MESSAGE } from '../ui/risk-list.js';

const $ = (id) => document.getElementById(id);
const ui = {
  canvas: $('qr-canvas'), host: $('qr-host'), url: $('qr-url'), error: $('error'), status: $('status'),
  fullscreen: $('btn-fullscreen'), copy: $('btn-copy'), download: $('btn-download'),
  toolbar: $('toolbar'), risks: $('risks'),
};

function readFragmentUrl() {
  const frag = location.hash.slice(1);
  if (!frag) return null;
  try { return decodeURIComponent(frag); } catch { return null; }
}

function setStatus(message) { ui.status.textContent = message; }

function showError(message) {
  ui.canvas.hidden = true;
  ui.host.textContent = '';
  ui.url.textContent = '';
  ui.risks.hidden = true;
  ui.error.textContent = message;
  ui.error.hidden = false;
}

/** Largest crisp square that fits the viewport, leaving room for the address text. */
function fit(qr) {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const toolbarH = document.fullscreenElement ? 0 : ui.toolbar.offsetHeight;
  const textH = ui.host.offsetHeight + ui.url.offsetHeight + 32;
  const cssAvail = Math.max(120, Math.min(window.innerWidth * 0.92, (window.innerHeight - toolbarH - textH) * 0.96));
  const { pixelSize } = renderToCanvas(ui.canvas, qr, cssAvail * dpr, 'atMost');
  ui.canvas.style.width = `${pixelSize / dpr}px`;
  ui.canvas.style.height = `${pixelSize / dpr}px`;
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    setStatus('Full screen is not available; press F11 instead.');
  }
}

function main() {
  const session = createQrSession(readFragmentUrl());
  if (!session.ok) {
    showError(session.message + ' Open QR Share from the toolbar on the page you want to present.');
    return;
  }

  ui.host.textContent = session.hostname;
  ui.url.textContent = session.href;
  ui.canvas.setAttribute('aria-label', `QR code for ${session.hostname}`);
  ui.canvas.hidden = false;
  document.title = `QR — ${session.hostname}`;
  renderRiskList(ui.risks, session.risks); // presenter-only: toolbar is hidden in full screen
  fit(session.qr);

  let pending = 0;
  const refit = () => { cancelAnimationFrame(pending); pending = requestAnimationFrame(() => fit(session.qr)); };
  window.addEventListener('resize', refit);
  document.addEventListener('fullscreenchange', refit);

  ui.fullscreen.disabled = false;
  ui.copy.disabled = false;
  ui.download.disabled = false;
  ui.fullscreen.addEventListener('click', toggleFullscreen);
  ui.copy.addEventListener('click', async () => setStatus((await session.copy()).message));
  ui.download.addEventListener('click', async () => setStatus((await session.download()).message));
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) toggleFullscreen();
  });
  // The page renders the URL it was opened with, once. If the fragment is
  // later changed (by the user or another extension), re-run the whole
  // validate-and-render path instead of leaving a stale QR (REQ-SEC-06).
  window.addEventListener('hashchange', () => location.reload());
  ui.fullscreen.focus();
}

// Last-resort handler (REQ-ERR-01): generic message, no exception text, no URL.
try {
  main();
} catch {
  showError(UNEXPECTED_ERROR_MESSAGE);
}
