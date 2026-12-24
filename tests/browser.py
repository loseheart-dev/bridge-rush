"""Launch a temporary, local Chrome without forcing background tabs to stay visible."""
import os
import subprocess
import tempfile
from contextlib import contextmanager


@contextmanager
def browser_session(playwright):
    binary = os.environ.get('CHROME_BIN', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    with tempfile.TemporaryDirectory(prefix='bridge-test-') as profile:
        process = subprocess.Popen([
            binary, '--headless=new', '--remote-debugging-port=0', '--no-first-run',
            '--no-default-browser-check', '--disable-background-networking',
            '--disable-component-update', '--disable-extensions', '--no-proxy-server',
            '--user-data-dir=' + profile, 'about:blank'
        ], stderr=subprocess.PIPE, text=True)
        try:
            for line in process.stderr:
                if 'DevTools listening on' in line:
                    endpoint = line.strip().split()[-1]
                    break
            else:
                raise RuntimeError('Chrome quit before exposing a debugging endpoint')
            # Playwright normally pins every test tab in the foreground.
            browser = playwright.chromium.connect_over_cdp(endpoint, no_defaults=True, timeout=7000)
            try:
                browser.contexts[0].set_offline(True)
                yield browser
            finally:
                if browser.is_connected():
                    browser.new_browser_cdp_session().send('Browser.close')
                    browser.close()
        finally:
            try:
                process.wait(8)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def switch_away(page):
    context = page.context
    cdp = context.browser.new_browser_cdp_session()
    try:
        with context.expect_page(timeout=3000) as new:
            cdp.send('Target.createTarget', {'url':'about:blank', 'newWindow':False, 'background':False})
        tab = new.value
        tab.bring_to_front()
        assert page.evaluate('document.hidden')
        return tab
    finally:
        cdp.detach()
