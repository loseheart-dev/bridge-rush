"""Exercise the painted canvas in headless Chrome via the local fixture and main entry."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


PROJECT = Path(__file__).resolve().parents[2]
CAPTURE_LABELS = '''(() => {
  window.labels = {};
  const {fillText, clearRect} = CanvasRenderingContext2D.prototype;
  CanvasRenderingContext2D.prototype.fillText = function(value, x, y, ...rest) {
    labels[String(value)] = [x, y];
    return fillText.call(this, value, x, y, ...rest);
  };
  CanvasRenderingContext2D.prototype.clearRect = function(...args) {
    window.labels = {};
    return clearRect.apply(this, args);
  };
})()'''


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def label(page, text):
    page.wait_for_function('text => Array.isArray(window.labels[text])', arg=text)
    return page.evaluate('text => window.labels[text]', text)


def run(browser, base, evidence):
    errors = []
    for width, height, dpr in [(375, 667, 1), (390, 844, 2)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=dpr)
        page.set_default_timeout(7000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response', lambda res: errors.append(res.url) if res.status >= 400 else None)
        page.add_init_script(CAPTURE_LABELS)
        fixture = base + '/tests/shell/'
        page.goto(fixture + '?sample=waiting')
        label(page, '+1')
        right = label(page, '+99')
        entry = label(page, '继续突围')
        if evidence:
            page.screenshot(path=evidence / f'feed-waiting-{width}.png')

        # A swipe that starts on +99 leaves the target unselected.
        page.mouse.move(*right)
        page.mouse.down()
        page.mouse.move(right[0], right[1] + 55)
        page.mouse.move(*right)
        page.mouse.up()
        assert page.evaluate('probe.commands') == []
        page.mouse.click(*right, click_count=2)
        page.wait_for_function('probe.commands.length === 1')
        assert page.evaluate('probe.commands') == [{'type': 'choose', 'id': 'plus99'}]

        # Allow a deliberate second tap before using the one Feed entry.
        page.wait_for_timeout(310)
        page.mouse.click(*entry)
        page.wait_for_function("location.hash === '#detail' && labels['+99'] && !labels['继续突围']")
        y = height * .56
        page.mouse.move(width - 12, y)
        page.mouse.down()
        page.mouse.move(width * .62, y)
        page.mouse.up()
        assert len(page.evaluate('probe.commands')) == 1
        page.mouse.move(width * .42, y)
        page.mouse.down()
        page.mouse.move(width * .58, y, steps=3)
        page.wait_for_function("probe.commands.some(command => command.type === 'steer')")
        page.evaluate("probe.lifecycle({scene:'feed',visible:true})")
        page.wait_for_function("labels['继续突围']")
        before = page.evaluate('probe.commands.length')
        page.mouse.move(width * .68, y)
        page.mouse.up()
        assert page.evaluate('probe.commands.length') == before
        assert page.evaluate('probe.ready') == 1

        page.goto(fixture + '?sample=boss#detail')
        label(page, '装甲巨人')
        label(page, '440 / 980')
        label(page, '无人机')
        if evidence and width == 390:
            page.screenshot(path=evidence / f'detail-boss-{width}.png')

        page.goto(fixture + '?sample=lost')
        label(page, '巨人冲破防线')
        retry = label(page, '再来一次')
        entry = label(page, '继续突围')
        assert entry[1] - retry[1] > 46 * width / 375
        if evidence and width == 375:
            page.screenshot(path=evidence / f'feed-lost-{width}.png')
        page.mouse.click(*retry, click_count=2)
        page.wait_for_function('probe.commands.length === 1')
        assert page.evaluate('probe.commands') == [{'type':'restart'}]

        page.goto((PROJECT / 'dist/index.html').as_uri())
        choice, count = ('+1', '2') if width == 375 else ('+99', '100')
        right = label(page, '+99')
        for button in ('right', 'middle'):
            page.mouse.click(*right, button=button)
            page.wait_for_timeout(450)
            assert page.evaluate("'1' in labels && '+1' in labels && '+99' in labels"), button
        page.mouse.click(*label(page, '继续突围'), button='right')
        page.wait_for_timeout(350)
        assert page.evaluate("!location.hash && '继续突围' in labels")
        page.mouse.click(*label(page, choice))
        label(page, count)
        if evidence and width == 390:
            page.wait_for_timeout(700)
            page.screenshot(path=evidence / f'feed-squad-{width}.png')
        page.mouse.click(*label(page, '继续突围'))
        page.wait_for_function("location.hash === '#detail' && !labels['继续突围']")
        label(page, count)
        if evidence:
            page.screenshot(path=evidence / f'detail-squad-{width}.png')
        page.close()
        print(f'PASS {width}×{height} DPR {dpr}: targets, gestures, settlement, right/middle ignored, primary {choice} → {count}')
    assert not errors, errors


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--screenshots', type=Path)
    evidence = parser.parse_args().screenshots
    if evidence:
        evidence.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=PROJECT)) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(channel='chrome', headless=True)
                run(browser, f'http://127.0.0.1:{server.server_port}', evidence)
                browser.close()
        finally:
            server.shutdown()
            thread.join()


if __name__ == '__main__':
    main()
