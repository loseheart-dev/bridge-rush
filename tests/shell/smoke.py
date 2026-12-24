"""Run against the isolated fixture with a headless local Chrome, no SDK required."""
import sys
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4173'
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    errors = []
    for width, height, dpr in [(375,667,1),(390,844,2)]:
        page = browser.new_page(viewport=dict(width=width,height=height),device_scale_factor=dpr)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
        page.set_default_timeout(5000)
        page.goto(base+'/tests/shell/?sample=waiting')
        page.wait_for_function('window.probe?.ready===1')
        assert page.locator('canvas').count() == 1
        assert page.evaluate("document.querySelector('canvas').width") == int(width*min(1.5,dpr))
        page.evaluate("probe.lifecycle({scene:'feed', visible:false})")
        frame = page.evaluate('probe.frames')
        page.wait_for_timeout(150)
        assert frame == page.evaluate('probe.frames')
        page.evaluate("""() => {
          probe.lifecycle({scene:'detail', visible:true})
          probe.lifecycle({scene:'feed', visible:true})
        }""")
        page.wait_for_function('n=>probe.frames>n+2',arg=frame)
        assert page.evaluate("document.querySelector('canvas').style.touchAction") == 'pan-y'
        page.evaluate("location.hash='detail'")
        page.wait_for_function("document.querySelector('canvas').style.touchAction==='none'")
        page.wait_for_function('n=>probe.frames>n+2',arg=page.evaluate('probe.frames'))
        page.mouse.move(width*.4,height*.6)
        page.mouse.down()
        page.mouse.move(width*.6,height*.6,steps=3)
        page.mouse.up()
        page.wait_for_function("probe.commands.some(c=>c.type==='steer')")
        page.go_back()
        page.wait_for_function("document.querySelector('canvas').style.touchAction==='pan-y'")
        assert page.evaluate("probe.ready") == 1
        page.evaluate('probe.app.dispose()')
        assert page.locator('canvas').count() == 0
        page.goto(base+'/tests/shell/?sample=boss#detail')
        page.wait_for_function('window.probe?.ready===1 && probe.frames>1')
        assert page.evaluate("document.querySelector('canvas').style.touchAction") == 'none'
        page.close()
        print('OK', width, height, 'DPR', dpr)
    browser.close()
    assert not errors, errors
