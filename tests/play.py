"""Headless, full wall-clock playthroughs of the exact offline release. No game-side test hooks."""
import hashlib, json, math, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser import browser_session, switch_away

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'verification'
HTML = ROOT / 'dist/index.html'
SIZES = {375:(667,1), 390:(844,2)}
# Read only the values that reach the HUD. Record frame intervals without advancing the clock.
OBSERVE = """() => {
  const stringify = JSON.stringify;
  window.framesMs = [];
  window.logs = [];
  let last;
  JSON.stringify = function(model,...rest) {
    if (model && model.targets && model.scale && 'retry' in model) {
      const now = performance.now();
      if (last && now > last) framesMs.push(now-last);
      last = now;
      window.screenState = model;
      if (!window.firstHud) window.firstHud = now;
      if (model.entry == null && !location.hash && !model.back) logs.push('missing feed entry');
    }
    return stringify.call(this,model,...rest)
  };
  document.addEventListener('visibilitychange',e=>logs.push({visible:!document.hidden,at:performance.now(),trusted:e.isTrusted}));
}"""

def stats(frames):
    return {'frames':len(frames), 'fps':round(len(frames)*1000/sum(frames),2),
            'p95_ms':round(sorted(frames)[math.ceil(len(frames)*.95)-1],2)}

def play(browser,w):
    h,dpr=SIZES[w]
    ctx=browser.contexts[0]
    page=ctx.pages[0]
    cdp=ctx.new_cdp_session(page)
    def set_mobile():
        cdp.send('Emulation.setDeviceMetricsOverride',{'width':w,'height':h,'deviceScaleFactor':dpr,'mobile':True})
        cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':True})
    set_mobile()
    page.set_default_timeout(9000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' or 'GL_INVALID' in m.text else None)
    page.on('request', lambda r:errors.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    page.add_init_script('('+OBSERVE+')()')
    page.goto(HTML.as_uri())
    wait=page.wait_for_function
    wait('window.screenState?.entry && screenState.targets.length === 2')
    trace=[]
    report={'browser':browser.version,'width':w,'height':h,'dpr':dpr,'mode':'offline file, real time, touch',
            'html_sha256':hashlib.sha256(HTML.read_bytes()).hexdigest(),
            'firstHudMs':page.evaluate('firstHud'),'trace':trace,'errors':errors}
    def write():
        (OUT/f'play-{w}.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    def read():
        return page.evaluate('screenState')
    start=time.monotonic()
    pause=0
    def elapsed():
        return time.monotonic()-start-pause
    def until(t):
        if elapsed()<t: page.wait_for_timeout((t-elapsed())*1000)
    def record(action,photo=None):
        m=read()
        item={'wall_s':round(time.monotonic()-start,3),'active_s':round(elapsed(),3),
              'action':action,'scene':'detail' if m['back'] else 'feed',
              'count':(m['hud'] or {}).get('count'),'weapon':(m['hud'] or {}).get('weapon'),
              'hp':(m['boss'] or {}).get('hp'),'targets':[b['id'] for b in m['targets']]}
        if m['result']: item['result']=m['result']
        if m['hud'] and m['hud'].get('loss'): item['gate']=m['hud']['loss']
        if photo:
            item['image']=f'{w}-{photo}.png'
            page.screenshot(path=OUT/item['image'])
        trace.append(item)
        print(w,item,flush=True)
        write()
    def point(box): return (box['x']+box['width']/2,box['y']+box['height']/2)
    def touch(x,y):
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
        cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    def tap(key):
        box=read()[key]
        assert box,key
        touch(*point(box))
    def choose(name,twice=False):
        wait("id=>screenState.targets.some(b=>b.id===id)",arg=name)
        coords=point(next(b for b in read()['targets'] if b['id']==name))
        touch(*coords)
        if twice: touch(*coords)
        record('tap '+name+(' twice' if twice else ''))
    def swipe(x,y,x2,y2):
        for i in range(6):
            pos={'x':x+(x2-x)*i/5,'y':y+(y2-y)*i/5}
            cdp.send('Input.dispatchTouchEvent',{'type':'touchMove' if i else 'touchStart','touchPoints':[pos]})
        cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    def restart(photo):
        tap('retry')
        wait("screenState.hud?.count===1 && screenState.targets.length===2 && !screenState.boss")
        assert read()['hud']['weapon']=='pistol'
        record('restart', photo)
    def switch(key):
        tap(key)
        wait('!!screenState.'+('back' if key=='entry' else 'entry'))
    record('waiting','opening')
    x,y=point(read()['targets'][1])
    swipe(x,y,x,y+68)
    page.wait_for_timeout(350)
    assert read()['hud']['count']==1 and len(read()['targets'])==2
    record('vertical swipe ignored')
    start=time.monotonic()
    page.evaluate('framesMs.length=0')
    choose('plus99',True)
    wait("screenState.hud.count===100")
    until(1.1)
    record('100 troops','army')
    until(2.075)
    record('pistol volleys','volley')
    switch('entry')
    record('detail','detail')
    # Swiping from the rightmost 44pt cannot alter aim. The next relative drag
    # (+0.22) will miss the weapon crate if the preceding swipe moved the player.
    swipe(w-9,h*.57,w*.49,h*.57)
    until(6.65)
    record('supply','supply')
    swipe(w*.36,h*.57,w*(.36+.22*.92/2),h*.57)
    wait("screenState.hud.weapon==='smg' && !screenState.targets.length")
    record('relative drag to SMG','smg')
    switch('back')
    assert read()['hud']['weapon']=='smg'
    record('feed with SMG')
    until(13.75)
    assert read()['hud']['count']==100
    record('trade offered','trade')
    until(14)
    choose('damage')
    wait("screenState.hud?.loss?.reward==='damage'")
    page.wait_for_timeout(400)
    assert read()['hud']['count']==75
    record('100 to 75 for damage','trade-loss')
    until(19.5)
    assert not read()['hud'].get('passed')
    record('holding the bridge','barrier')
    wait('screenState.hud?.passed',timeout=4000)
    record('first wave cleared','cleared')
    until(21.8)
    record('weapon gates','heavy')
    choose('rocket')
    wait("screenState.hud.weapon==='rocket'")
    until(26.8)
    gates=read()
    assert gates['hud']['count']==61
    assert [t['label'] for t in gates['targets']]==['−25 人','人数 ÷2']
    assert all('remaining' not in t for t in gates['targets'])
    record('two red gates','hazard')
    until(27.1)
    choose('toll')
    wait("screenState.hud?.loss?.reward==='toll'")
    page.wait_for_timeout(400)
    assert read()['hud']['count']==36
    record('61 to 36 at barricade','gate-loss')
    until(29.2)
    record('boss spawn','boss-early')
    wait("screenState.targets.some(t=>t.id==='drone')")
    record('drone box','drone')
    if read()['targets']: choose('drone')
    wait("screenState.boss?.hp < 2300", timeout=18000)
    record('boss damaged before entering detail')
    before=read()
    switch('entry')
    after=read()
    assert 0 < after['boss']['hp'] <= before['boss']['hp'] < 2650
    assert after['hud']['weapon']==before['hud']['weapon']=='rocket'
    record('same boss in detail','boss-detail')
    switch('back')
    assert read()['boss']['hp']<=after['boss']['hp']
    record('same boss on return')
    before_pause=time.monotonic()
    other=switch_away(page)
    frozen=read()
    frame_count=page.evaluate('framesMs.length')
    other.wait_for_timeout(1250)
    assert read()==frozen and page.evaluate('framesMs.length')==frame_count
    page.bring_to_front()
    other.close()
    # A native Chrome tab activation can restore the default desktop window
    # size. Reapply the original device before deriving any more tap points.
    set_mobile()
    assert page.evaluate('!document.hidden')
    pause=time.monotonic()-before_pause
    wait('n=>framesMs.length>n',arg=frame_count)
    wait('size=>innerWidth===size[0] && innerHeight===size[1] && screenState.scale===size[0]/375',arg=[w,h])
    assert 0 < read()['boss']['hp'] <= frozen['boss']['hp']
    report['tab_switch']={'pause_s':round(pause,3),'frozen_hp':frozen['boss']['hp'],
                          'frames_during_pause':0,'hp_after_resume':read()['boss']['hp']}
    record('resume')
    until(42.4)
    record('approach','boss')
    wait('screenState.result',timeout=16000)
    record('settlement','impact')
    assert read()['result']['won']
    frames=page.evaluate('framesMs')
    # Exclude exactly the one deliberate background interval.
    del frames[frame_count]
    report['live_army_with_screenshots']=stats(frames)
    page.wait_for_timeout(780)
    record('boss down','won')
    restart('restart-win')
    page.wait_for_timeout(330)
    start=time.monotonic()
    pause=0
    choose('plus1')
    wait('screenState.hud?.count===2')
    until(1.4)
    record('two troops','squad')
    until(6.9)
    record('miss rescue','miss')
    wait('screenState.result',timeout=12000)
    record('settlement','lost')
    assert read()['result']['reason']=='小队全员阵亡'
    restart('restart')
    report['webgl_error']=page.evaluate("document.querySelector('canvas').getContext('webgl2').getError()")
    report['lifecycle']=page.evaluate('logs')
    assert [(v['trusted'],v['visible']) for v in report['lifecycle']]==[(True,False),(True,True)]
    assert not errors and not report['webgl_error']
    report['ok']=True
    write()
    cdp.detach()

if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    with sync_playwright() as p:
        for w in map(int,sys.argv[1:] or SIZES):
            with browser_session(p) as browser:
                play(browser,w)
