"""Tap only the painted targets, including the gate and supply vehicle below their labels."""
import hashlib
import json
import time
from pathlib import Path
from playwright.sync_api import sync_playwright
from controls.smoke import CAPTURE_LABELS, label


ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / 'dist/index.html'
OUT = ROOT / 'verification'


def play_feed(browser):
    ctx = browser.new_context(viewport={'width':390,'height':844}, device_scale_factor=2,
                              has_touch=True, is_mobile=True, offline=True)
    page = ctx.new_page()
    errors, steps = [], []
    page.on('pageerror', lambda error:errors.append(str(error)))
    page.on('request', lambda request:errors.append(request.url) if request.url.startswith(('http:', 'https:')) else None)
    page.add_init_script(CAPTURE_LABELS)
    page.set_default_timeout(13000)
    page.goto(HTML.as_uri())
    label(page,'+1')
    start = time.monotonic()

    def note(action, photo='', point=None):
        assert page.url == HTML.as_uri()
        step = {'at':round(time.monotonic()-start,3), 'action':action,
                'text':page.evaluate('Object.keys(labels)')}
        if point:
            step['tap'] = point
        if photo:
            step['image'] = 'feed-' + photo + '.png'
            page.screenshot(path=OUT/step['image'])
        steps.append(step)
        print(step,flush=True)

    def press(text, at=0, below=0):
        left = at-(time.monotonic()-start)
        if left>0:
            page.wait_for_timeout(left*1000)
        x,y = label(page,text)
        note('tap ' + text,point=[x,y+below])
        page.touchscreen.tap(x,y+below)

    def expect(text, photo):
        label(page,text)
        note(text,photo)

    def hazard(count, photo):
        label(page,'人数 ÷2')
        note('two red gates',photo)
        assert set(steps[-1]['text']) == {str(count),'−25 人','人数 ÷2','继续突围'}

    def again():
        nonlocal start
        press('再来一次')
        label(page,'+99')
        page.wait_for_timeout(410)
        start = time.monotonic()

    press('+1',below=49)
    expect('2','two')
    press('救援',7,below=42)
    expect('54','rescue')
    press('射速 +50%',14)
    expect('首波通过','clear')
    press('加特林',22)
    page.wait_for_timeout(1030)
    note('gatling','gatling')
    hazard(40,'small-choice')
    press('人数 ÷2',27)
    expect('40 → 20 人','small-cost')
    press('无人机',33)
    label(page,'装甲巨人')
    page.wait_for_timeout(4000)
    note('boss','boss')
    expect('突围成功','small-win')
    assert any('剩余 20 人' in key for key in steps[-1]['text'])

    again()
    press('+1')
    press('救援',7)
    press('射速 +50%',14)
    press('加特林',22)
    press('−25 人',27)
    expect('40 → 15 人','small-fixed')
    # This lane is already on the supply's ray and acquires the drone automatically.
    page.wait_for_timeout(14000)
    expect('巨人冲破防线','small-breach')

    again()
    press('+99')
    press('冲锋枪',7)
    press('伤害 ×2.5',14)
    press('火箭筒',22)
    hazard(61,'large-choice')
    press('人数 ÷2',27)
    expect('61 → 30 人','large-cost')
    press('无人机',33)
    page.wait_for_timeout(8000)
    expect('巨人冲破防线','breach')

    again()
    press('+99',below=49)
    expect('100','hundred')
    page.wait_for_timeout(30000)
    expect('小队全员阵亡','idle')
    press('再来一次')
    expect('+1','restart')
    assert '1' in steps[-1]['text'] and '+99' in steps[-1]['text']
    assert not errors
    data = {'html_sha256':hashlib.sha256(HTML.read_bytes()).hexdigest(), 'browser':browser.version,
            'viewport':[390,844],'dpr':2, 'mode':'offline, wall clock, Feed, touch, only canvas text observed',
            'steps':steps, 'errors':errors, 'ok':True}
    (OUT/'feed-paths.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    ctx.close()


if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome',headless=True)
        play_feed(browser)
        browser.close()
