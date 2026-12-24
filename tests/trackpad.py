"""Use Chromium's horizontal wheel input on the desktop offline build, without changing game state."""
import hashlib
import json
import time
from pathlib import Path
from playwright.sync_api import sync_playwright
from controls.smoke import CAPTURE_LABELS, label

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / 'dist/index.html'
OUT = ROOT / 'verification'


def desktop(browser):
    ui = browser.new_context(viewport={'width':1280,'height':800}, offline=True)
    page = ui.new_page()
    errors, steps = [], []
    page.set_default_timeout(9500)
    page.on('pageerror', lambda error:errors.append(str(error)))
    page.on('request', lambda req:errors.append(req.url) if req.url.startswith(('http:', 'https:')) else None)
    page.add_init_script(CAPTURE_LABELS)
    page.add_init_script("""window.wheels=[];
        window.addEventListener('wheel', e => wheels.push({dx:e.deltaX, dy:e.deltaY, trusted:e.isTrusted,
            prevented:e.defaultPrevented, scene:location.hash, x:e.clientX}), {passive:true});""")
    page.goto(HTML.as_uri())
    label(page,'+99')
    canvas = page.locator('canvas')
    rect = canvas.bounding_box()
    x, y = rect['x']+rect['width']*.5, rect['height']*.6
    start = time.monotonic()

    def capture(name):
        item = {'at':round(time.monotonic()-start,3), 'action':name,
                'text':page.evaluate('Object.keys(labels)'), 'image':'wheel-'+name+'.png'}
        canvas.screenshot(path=OUT/item['image'])
        steps.append(item)
        print(item,flush=True)

    def wheel(dx,dy=0,block=True,pos=x):
        page.mouse.move(pos,y)
        index = page.evaluate('wheels.length')
        page.mouse.wheel(dx,dy)
        page.wait_for_function('n=>wheels.length > n',arg=index)
        event = page.evaluate('wheels.at(-1)')
        assert event['trusted'] and event['prevented']==block, event

    def at(sec):
        now = time.monotonic()-start
        if now < sec:
            page.wait_for_timeout((sec-now)*1000)

    wheel(-250,block=False)
    page.wait_for_timeout(550)
    assert page.evaluate("!!labels['+1'] && !!labels['+99'] && !!labels['1']")
    a,b = label(page,'继续突围')
    page.mouse.click(rect['x']+a,b)
    page.wait_for_function("location.hash==='#detail' && !labels['继续突围']")
    wheel(-150,280,False)
    wheel(-250,block=False,pos=rect['x']+rect['width']-12)
    page.wait_for_timeout(550)
    assert page.evaluate("!!labels['1'] && !!labels['+99']")
    capture('ready')
    start = time.monotonic()
    for delta in (-19,-25,-29,-34):
        wheel(delta)
    label(page,'100')
    at(1.7)
    capture('right')
    at(6.85)
    label(page,'冲锋枪')
    wheel(-105)
    page.wait_for_function("!labels['冲锋枪'] && !labels['救援']")
    capture('smg')
    at(13.65)
    label(page,'伤害 ×2.5')
    capture('trade')
    wheel(-95)
    label(page,'100 → 75 人')
    page.wait_for_timeout(320)
    capture('cost')
    at(21.9)
    label(page,'火箭筒')
    wheel(-130)
    page.wait_for_function("!labels['火箭筒'] && !labels['加特林']")
    at(26.65)
    label(page,'人数 ÷2')
    capture('hazard')
    assert set(steps[-1]['text']) == {'61','−25 人','人数 ÷2'}
    wheel(420)
    label(page,'61 → 36 人')
    page.wait_for_timeout(360)
    capture('left')
    at(41)
    label(page,'装甲巨人')
    capture('boss')
    label(page,'突围成功')
    page.wait_for_timeout(680)
    capture('won')
    wheel(240,block=False)
    assert page.evaluate("!!labels['突围成功']")
    a,b = label(page,'再来一次')
    page.mouse.click(rect['x']+a,b)
    label(page,'+1')
    wheel(190)
    label(page,'2')
    page.wait_for_timeout(500)
    capture('two')
    events = page.evaluate('wheels')
    page.goto(HTML.as_uri()+'#detail')
    page.reload()
    label(page,'+99')
    assert page.evaluate("location.hash==='#detail' && !labels['继续突围']")
    wheel(-160)
    label(page,'100')
    assert not errors
    result = {'ok':True,'html_sha256':hashlib.sha256(HTML.read_bytes()).hexdigest(),
              'mode':'offline Chrome desktop, native browser wheel events, no physical trackpad',
              'viewport':[1280,800], 'canvas':rect, 'browser':browser.version, 'steps':steps,
              'wheels':events, 'direct_detail':page.evaluate('wheels'), 'errors':errors}
    (OUT/'trackpad.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print('PASS',len(events),'trusted wheel events, Feed, detail, both directions, full victory, reset, direct detail')
    ui.close()


if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome',headless=True)
        desktop(browser)
        browser.close()
