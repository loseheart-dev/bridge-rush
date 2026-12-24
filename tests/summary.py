"""Index the offline release and its observed evidence. The default mode is read-only."""
import argparse
import hashlib
import json
import re
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'verification'
REPORT = OUT / 'summary.json'
HTML = ROOT / 'dist/index.html'
ZIP = ROOT / 'dist/bridge-rush.zip'


def identity(path):
    data = path.read_bytes()
    return dict(file=path.relative_to(ROOT).as_posix(), bytes=len(data),
                sha256=hashlib.sha256(data).hexdigest())


def index():
    bundle = [identity(HTML), identity(ZIP)]
    with ZipFile(ZIP) as archive:
        entries = archive.namelist()
        assert entries == ['index.html'] and archive.read(entries[0]) == HTML.read_bytes()
    assert ZIP.stat().st_size < 50 * 1024**2 and HTML.stat().st_size <= 256 * 1024**2
    assert (ROOT / 'vendor/three/LICENSE').read_bytes() in HTML.read_bytes()
    assert not re.search(rb'<script[^>]*\bsrc=|/Users/|sourceMappingURL=', HTML.read_bytes())

    def load(name):
        report = json.loads((OUT / name).read_text())
        assert report['html_sha256'] == bundle[0]['sha256'] and not report['errors'], name
        return report

    def photos(trace):
        images = [step['image'] for step in trace if 'image' in step]
        for name in images:
            assert (OUT / name).read_bytes().startswith(b'\x89PNG\r\n\x1a\n'), name
        return images

    play = []
    for width in (375, 390):
        name = f'play-{width}.json'
        r = load(name)
        assert r['ok'] and r['width'] == width and not r['webgl_error']
        assert [(e['trusted'], e['visible']) for e in r['lifecycle']] == [(True, False), (True, True)]
        assert r['tab_switch']['frames_during_pause'] == 0
        outcomes = [s for s in r['trace'] if s['action'] == 'settlement']
        assert [s['result']['won'] for s in outcomes] == [True, False]
        assert outcomes[0]['result']['count']==36
        gates = [s['gate'] for s in r['trace'] if 'gate' in s]
        assert [(g['reward'],g['before'],g['after']) for g in gates] == [('damage',100,75),('toll',61,36)]
        assert any(s['action']=='first wave cleared' and 15 <= s['active_s'] < 25 for s in r['trace'])
        assert sum(s['action'] == 'restart' and s['count'] == 1 for s in r['trace']) == 2
        play.append(dict(report=name, width=width, height=r['height'], dpr=r['dpr'],
                         screenshots=photos(r['trace']), victory_and_defeat=outcomes, gates=gates,
                         performance=r['live_army_with_screenshots'], tab_switch=r['tab_switch'],
                         lifecycle=r['lifecycle'], errors=r['errors'], webgl_error=r['webgl_error']))
    feed = load('feed-paths.json')
    assert feed['ok']
    gates = {'−25 人','人数 ÷2'}
    choices = [s for s in feed['steps'] if s['action']=='two red gates']
    assert [set(s['text']) for s in choices] == [gates | {n,'继续突围'} for n in ('40','61')]
    steps = {s['action']: s for s in feed['steps']}
    assert steps['100']['at'] - steps['tap +99']['at'] < 1
    highlights = [s for s in feed['steps'] if s['action'] in ('2','54','首波通过','突围成功','100',
                  '巨人冲破防线','+1','40 → 20 人','40 → 15 人','61 → 30 人','小队全员阵亡')]
    assert [s['action'] for s in highlights if '→' in s['action']]==['40 → 20 人','40 → 15 人','61 → 30 人']
    assert [s['action'] for s in highlights if s['action'] in ('巨人冲破防线','突围成功','小队全员阵亡')] == [
        '突围成功','巨人冲破防线','巨人冲破防线','小队全员阵亡']
    feed_only = dict(report='feed-paths.json',screenshots=photos(feed['steps']),choices=choices,highlights=highlights)
    pad = load('trackpad.json')
    by_action = {s['action']:s['text'] for s in pad['steps']}
    assert pad['ok'] and '100' in by_action['right'] and '2' in by_action['two']
    assert set(by_action['hazard']) == gates | {'61'}
    assert '61 → 36 人' in by_action['left'] and '突围成功' in by_action['won']
    assert all(w['trusted'] for w in pad['wheels']+pad['direct_detail'])
    assert all(not w['prevented'] for w in pad['wheels'] if not w['scene'] or abs(w['dy'])>abs(w['dx']))
    assert any(w['prevented'] and w['dx']>0 for w in pad['wheels'])
    assert any(w['prevented'] and w['dx']<0 for w in pad['wheels'])
    trackpad = dict(mode=pad['mode'], report='trackpad.json', screenshots=photos(pad['steps']),
                    events=len(pad['wheels'])+len(pad['direct_detail']))
    perf = load('performance.json')
    assert [s['enemies'] for s in perf['synthetic']] == [150,300]
    assert all(s['fps'] >= 30 and not s['webglError'] for s in perf['synthetic'])
    platform = {}
    for action in ('check','pack','preview'):
        log = f'cli-{action}.log'
        command, *output, exit_line = (OUT / log).read_text().splitlines()
        result = json.loads(''.join(output))
        assert exit_line == 'exit=' + str(result['exit_code'])
        platform[action] = dict(command=command, log=log, exit=result['exit_code'], error=result.get('error'))
    units = (OUT / 'unit.log').read_text()
    passed = int(re.search(r'pass (\d+)', units)[1])
    assert passed > 0 and 'fail 0' in units and 'skipped 0' in units
    for log, token in (('shell.log','OK'),('controls.log','PASS')):
        assert (OUT / log).read_text().count(token) == 2
    assert 'right/middle ignored' in (OUT / 'controls.log').read_text()
    sha_line, *events, exit_line = (OUT / 'webkit.log').read_text().splitlines()
    assert sha_line.split()[0] == bundle[0]['sha256'] and exit_line == 'exit=0'
    wk = {name:json.loads(raw) for name, raw in (row.split(' ',1) for row in events)}
    assert all(not entry['errors'] and entry['webgl'] == 0 for entry in wk.values())
    assert all('100' in wk[k]['labels'] for k in ('army','detail','back'))
    wk_labels = set(wk['hazard']['labels'])
    assert gates | {'61'} <= wk_labels
    assert not any(label.startswith('剩') or '→' in label for label in wk_labels)
    assert '突围成功' in wk['result']['labels'] and '+99' in wk['reset']['labels']
    assert all(press[0] and press[1]==0 for press in wk['reset']['presses'])
    assert '61 → 36 人' in wk['paid']['labels'] and '100' in wk['wheelRight']['labels']
    wheels = wk['wheelRight']['wheels']
    assert all(w[0] and w[3] for w in wheels) and wheels[0][1]>0>wheels[1][1]
    webkit = dict(mode='macOS WKWebView, native mouse and horizontal scroll events, nonactivating transparent panel',
                  log='webkit.log', viewport=wk['opening']['viewport'], dpr=wk['opening']['dpr'],
                  inputs=len(wk['wheelRight']['presses']), wheels=wheels, result=list(wk['result']['labels']),
                  screenshots=photos([dict(image='webkit-'+k+'.png') for k in ('opening','army','hazard','loss','boss','won')]))
    sources = [p for p in ROOT.rglob('*') if p.is_file() and p.parts[len(ROOT.parts)] not in
               ('dist','verification','tests','node_modules','.git') and p.suffix in
               ('.mjs','.js','.json','.html','')]
    evidence = [p for d in (OUT,ROOT / 'tests') for p in d.rglob('*')
                if p != REPORT and p.suffix in ('.py','.m','.js','.json','.html','.png','.log')]
    return dict(
        scope='仅离线 Demo。浏览器实玩与合成渲染压测分列。未接入官方模板和 SDK，未验证官方模拟器或抖音真机，未上传、投稿或送审。',
        open='双击 dist/index.html。推荐页单击门或补给。点「继续突围」后可横拖或在画面内双指横滑，左上角返回。结算可重开。',
        bundle=bundle, zip_entries=entries,
        commands={
            'npm run build':'exit 0, Bun + zip, offline HTML only',
            'npm test':f'{passed} passed, 0 failed, unit.log',
            'node tests/combat/replay.js | cmp tests/combat/evidence.json -':'exit 0',
            '/usr/bin/python3 -B tests/controls/smoke.py --screenshots tests/controls/screenshots':'controls.log',
            '/usr/bin/python3 -B tests/shell/smoke.py':'shell.log, local server required',
            '/usr/bin/python3 -B tests/play.py 375':'play-375.json',
            '/usr/bin/python3 -B tests/play.py 390':'play-390.json',
            '/usr/bin/python3 -B tests/feed.py':'feed-paths.json',
            '/usr/bin/python3 -B tests/trackpad.py':'trackpad.json',
            '/usr/bin/python3 -B tests/performance.py':'performance.json, renderer fixtures and resize',
            'xcrun clang -fobjc-arc -framework Cocoa -framework WebKit -framework CoreGraphics tests/webkit.m -o "$D/WebKitSmoke" && "$D/WebKitSmoke" "$PWD/dist/index.html" "$PWD/verification"':'webkit.log, macOS, D is a temporary directory',
        },
        platform=platform, play=play, feed_only=feed_only, webkit=webkit, trackpad=trackpad, performance='performance.json',
        replay='tests/combat/evidence.json', sources=list(map(identity, sorted(sources))),
        evidence=list(map(identity, sorted(evidence))))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--write', action='store_true', help='refresh after a new verification run')
    mode.add_argument('--check', action='store_true', help='compare the existing summary (default)')
    args = parser.parse_args()
    data = index()
    if args.write:
        REPORT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    elif json.loads(REPORT.read_text()) != data:
        raise SystemExit('Release or evidence has changed since summary.json was recorded')
    print('Verified local bundle', data['bundle'][0]['sha256'], len(data['sources']),
          'source files and', len(data['evidence']), 'evidence files')
    print('Platform CLI exit codes', {k:v['exit'] for k,v in data['platform'].items()})
