#!/usr/bin/env python3
"""OPTIONAL maintainer eval harness (docs/EVALS.md, E-E2E-*). Not part of the
extension, not needed to run `node --test`.

Loads the unpacked extension into a real Chromium-family browser, then:
  1. checks it registers with no manifest/CSP errors;
  2. opens the Present view and decodes the on-screen QR with OpenCV;
  3. clicks "Copy QR image" (NO clipboard permission granted) and decodes the
     PNG read back from the OS clipboard (X11, via xclip);
  4. clicks "Download PNG" and decodes the file;
  5. checks rejected URLs in the Present view and the popup;
  6. renders the popup happy path. The real activeTab grant requires a human
     toolbar click, so ONLY tabs.query is stubbed here — the manual checklist
     covers the real grant.

Requirements: python3, playwright (pip), opencv-python, numpy, xclip, a display,
and a Chrome/Chromium >= 126 (uses CDP Extensions.loadUnpacked because branded
Chrome no longer honours --load-extension).

Usage: python3 scripts/e2e/chromium_e2e.py /path/to/chrome
"""
import json, os, shutil, subprocess, sys, tempfile
from urllib.parse import quote
import cv2
import numpy as np
from playwright.sync_api import sync_playwright

EXT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CHROME = sys.argv[1] if len(sys.argv) > 1 else '/usr/bin/google-chrome'
TARGET = 'https://example.com/survey?id=42&lang=en'
POPUP_URL = 'https://forms.office.com/r/AbCdEf1234?origin=lprLink'


def decode(png):
    img = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR)
    return cv2.QRCodeDetector().detectAndDecode(img)[0], img


def main():
    res, errors = {}, []
    profile = tempfile.mkdtemp(prefix='qrshare-e2e-')
    try:
        with sync_playwright() as p:
            ctx = p.chromium.launch_persistent_context(
                profile, executable_path=CHROME, headless=False, accept_downloads=True,
                args=['--enable-unsafe-extension-debugging'], ignore_default_args=['--disable-extensions'],
                viewport={'width': 1280, 'height': 800})
            eid = ctx.browser.new_browser_cdp_session().send('Extensions.loadUnpacked', {'path': EXT})['id']
            base = f'chrome-extension://{eid}'

            pg = ctx.new_page(); pg.goto('chrome://extensions/'); pg.wait_for_timeout(1000)
            res['registered'] = pg.evaluate("""(id) => { const m = document.querySelector('extensions-manager');
              const it = m.shadowRoot.querySelector('extensions-item-list').shadowRoot.getElementById(id);
              return it ? { name: it.shadowRoot.querySelector('#name').textContent.trim(),
                            errors: !!it.shadowRoot.querySelector('#errors-button:not([hidden])') } : null; }""", eid)

            pp = ctx.new_page()
            pp.on('pageerror', lambda e: errors.append(str(e))); pp.on('console', lambda m: errors.append(m.text))
            pp.goto(f'{base}/present/present.html#' + quote(TARGET, safe='')); pp.wait_for_timeout(800)
            res['present_decoded_ok'] = decode(pp.screenshot())[0] == TARGET

            pp.click('#btn-copy'); pp.wait_for_timeout(800)
            res['copy_status'] = pp.text_content('#status')
            png = subprocess.run(['xclip', '-selection', 'clipboard', '-t', 'image/png', '-o'],
                                 capture_output=True).stdout
            val, img = decode(png) if png else ('', None)
            res['clipboard_decoded_ok'] = val == TARGET
            res['clipboard_png_px'] = None if img is None else list(img.shape[:2])

            with pp.expect_download() as dl:
                pp.click('#btn-download')
            res['download_name'] = dl.value.suggested_filename
            res['download_decoded_ok'] = decode(open(dl.value.path(), 'rb').read())[0] == TARGET

            pb = ctx.new_page(); pb.goto(f'{base}/present/present.html#' + quote('javascript:alert(1)', safe=''))
            pb.wait_for_timeout(300)
            res['present_rejects_javascript'] = pb.is_hidden('#qr-canvas') and pb.is_visible('#error')

            pu = ctx.new_page(); pu.goto(f'{base}/popup/popup.html'); pu.wait_for_timeout(400)
            res['popup_rejects_extension_page'] = pu.is_visible('#error') and pu.is_hidden('#actions')

            ph = ctx.new_page()
            ph.add_init_script("Object.defineProperty(chrome.tabs,'query',{value: async()=>[{url:%s}]})" % json.dumps(POPUP_URL))
            ph.on('pageerror', lambda e: errors.append(str(e)))
            ph.goto(f'{base}/popup/popup.html'); ph.wait_for_timeout(500)
            res['popup_decoded_ok'] = decode(ph.locator('main').screenshot())[0] == POPUP_URL
            res['popup_url_text'] = ph.text_content('#qr-url')
            res['popup_no_warning_ok'] = ph.is_hidden('#risks')

            # E-E2E-07 (REQ-URL-06..08): warnings visible to the presenter, value never shown,
            # hidden in full screen, QR still decodes.
            risky = 'http://192.168.1.10/doc?token=S3cr3tValue'
            pr = ctx.new_page()
            pr.on('pageerror', lambda e: errors.append(str(e)))
            pr.goto(f'{base}/present/present.html#' + quote(risky, safe='')); pr.wait_for_timeout(600)
            risk_codes = pr.eval_on_selector_all('#risks li', 'els => els.map(e => e.dataset.risk)')
            risk_text = pr.text_content('#risks') or ''
            res['present_warnings_ok'] = (risk_codes == ['secret-param', 'insecure-http', 'local-host']
                                          and '"token"' in risk_text and 'S3cr3tValue' not in risk_text)
            pr.keyboard.press('f'); pr.wait_for_timeout(600)
            res['present_warning_hidden_fullscreen_ok'] = pr.is_hidden('#risks')
            res['present_risky_decoded_ok'] = decode(pr.screenshot())[0] == risky
            res['page_errors_and_console'] = errors
            ctx.close()
    finally:
        shutil.rmtree(profile, ignore_errors=True)
    print(json.dumps(res, indent=1))
    ok = all(v for k, v in res.items() if k.endswith('_ok') or k.startswith(('present_rejects', 'popup_rejects')))
    ok = ok and res['registered'] and not res['registered']['errors'] and not errors
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
