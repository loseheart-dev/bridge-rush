"""Local headless checks of window resizing and independent renderer stress fixtures."""
import hashlib, json, platform, subprocess
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
from play import OUT, HTML, ROOT, OBSERVE, stats

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

def check(browser,base):
    errors=[]
    result={'browser':browser.version,'os':platform.platform(),
            'chip':subprocess.check_output(['sysctl','-n','machdep.cpu.brand_string'],text=True).strip(),
            'html_sha256':hashlib.sha256(HTML.read_bytes()).hexdigest(),
            'mode':'headless Chrome. Synthetic scenes from tests/shell, no combat simulation. 30 warm-up, 240 RAF intervals.',
            'synthetic':[], 'resize':[], 'errors':errors}
    page=browser.new_page(viewport=dict(width=1280,height=800),device_scale_factor=2)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' or 'GL_INVALID' in m.text else None)
    page.set_default_timeout(7500)
    page.add_init_script('('+OBSERVE+')()')
    page.goto(HTML.as_uri()+'#detail')
    page.wait_for_function('window.screenState?.back && screenState.targets.length===2')
    for w,h in [(1280,800),(375,667),(390,844),(1460,840),(1280,800)]:
        page.set_viewport_size({'width':w,'height':h})
        page.wait_for_timeout(190)
        canvas=page.locator('canvas')
        box=canvas.bounding_box()
        assert abs(box['x']*2 + box['width'] - w)<1 and box['height']==h
        assert abs(box['width'] - (w if w/h<.6 else h*9/16))<1
        assert canvas.evaluate('c=>c.getContext("webgl2").getError()')==0
        result['resize'].append({'viewport':[w,h], 'canvas':box})
    page.mouse.click(box['x']+45,65)
    page.wait_for_function('screenState.entry')
    page.screenshot(path=OUT/'desktop.png',scale='css')
    gate=page.evaluate("screenState.targets[1]")
    page.mouse.click(box['x']+gate['x']+gate['width']/2,gate['y']+gate['height']/2)
    page.wait_for_function("screenState.hud.count===100")
    page.set_viewport_size(dict(width=390,height=844))
    page.wait_for_timeout(500)
    assert page.evaluate("screenState.hud.count===100 && !screenState.targets.length")
    page.screenshot(path=OUT/'resize.png',scale='css')
    for sample,expected in [('squad',150),('stress',300)]:
        page.goto(base+'/tests/shell/?sample='+sample)
        page.wait_for_function('window.probe?.frames>30')
        data=page.evaluate("""async () => {
          const canvas=document.querySelector('canvas'), gl=canvas.getContext('webgl2');
          const debug=gl.getExtension('WEBGL_debug_renderer_info');
          const renderer=debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
          const frames=[], start=probe.frames;
          let prev=await new Promise(requestAnimationFrame);
          for (let i=0;i<240;++i){
            const now=await new Promise(requestAnimationFrame);
            frames.push(now-prev);
            prev=now;
          }
          return {renderer,frames,drawn:probe.frames-start,webglError:gl.getError(),
            viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,buffer:[canvas.width,canvas.height],
            allies:probe.state.player.count,enemies:probe.state.enemies.length,
            boss:!!probe.state.boss,projectiles:probe.state.projectiles.length};
        }""")
        entry={'sample':sample, **stats(data.pop('frames')),**data}
        assert entry['drawn']>=240 and entry['allies']==100 and entry['enemies']==expected
        assert entry['webglError']==0 and entry['fps']>=30
        result['synthetic'].append(entry)
        page.screenshot(path=OUT/(sample+'-fixture.png'),scale='css')
    page.close()
    assert not errors, errors
    print(json.dumps(result,indent=2))
    (OUT/'performance.json').write_text(json.dumps(result,indent=2)+'\n')

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=ROOT)) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(channel='chrome',headless=True)
                check(browser,'http://127.0.0.1:'+str(server.server_port))
                browser.close()
        finally:
            server.shutdown()
