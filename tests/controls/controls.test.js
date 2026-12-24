import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleSnapshot } from '../../contracts/samples.js';
import { viewportFor } from '../../shell/viewport.js';
import { createDetailControls } from '../../controls/detail.js';
import { createFeedControls } from '../../controls/feed.js';
import { layout } from '../../controls/layout.js';

const intersects = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x &&
  a.y < b.y + b.height && a.y + a.height > b.y;
const center = r => [r.x + r.width / 2, r.y + r.height / 2];
const makeProjections = (s, w, h) => s.targets.map(target => ({
  id:target.id, x:w * (target.x < 0 ? .11 : .74), y:h * .32, width:w * .23, height:h * .045
}));

function harness(scene = 'feed', name = 'waiting', view = viewportFor(scene, 375, 667, 1, null)) {
  const snapshot = sampleSnapshot(name);
  const projections = makeProjections(snapshot, view.width, view.height);
  const commands = [];
  const texts = [];
  const noop = () => {};
  const ctx = Object.fromEntries(['save','restore','clearRect','beginPath','roundRect','fill',
    'stroke','moveTo','lineTo','closePath','arc','fillRect'].map(name => [name, noop]));
  ctx.fillText = value => texts.push(value);
  let entries = 0;
  const detail = scene === 'detail';
  const create = detail ? createDetailControls : createFeedControls;
  const controls = create({ctx, dispatch:command => commands.push(command), enterDetail:() => ++entries});
  controls.resize(view);
  const render = () => controls.render(snapshot, [], projections);
  assert.equal(render(), true);
  const geometry = layout(view, snapshot, projections, detail);
  function pointer(type, [x, y], timeMs, id = 1) { controls.onPointer(type, {x, y, timeMs, id}); }
  function click(point, start = 100, length = 50) {
    pointer('down', point, start);
    pointer('up', point, start + length);
  }
  return {controls, snapshot, projections, commands, texts, view, geometry, render, pointer, click, get entries() { return entries; }};
}

function assertInSafeArea(view, boxes) {
  const {safeArea} = view;
  for (const box of boxes.filter(Boolean)) {
    assert.ok(box.x >= safeArea.x && box.y >= safeArea.y);
    assert.ok(box.x + box.width <= safeArea.x + safeArea.width);
    assert.ok(box.y + box.height <= safeArea.y + safeArea.height);
    assert.ok(view.avoidAreas.every(avoid => !intersects(box, avoid)));
  }
}

test('both portrait sizes retain two full-size targets and one Feed entry, outside host exclusions', () => {
  for (const [width, height, ratio] of [[375, 667, 1], [390, 844, 2]]) {
    const snapshot = sampleSnapshot();
    const projections = makeProjections(snapshot, width, height);
    const view = viewportFor('feed', width, height, ratio, {
      safeArea:{x:width * .12,y:height * .16,width:width * .71,height:height * .61},
      avoidAreas:[{x:width * .72,y:height * .24,width:width * .22,height:height * .27},
        {x:width * .60,y:height * .67,width:width * .34,height:height * .08}]
    });
    const {hud, targets, entry} = layout(view, snapshot, projections, false);
    assert.equal(targets.length, 2);
    assert.ok(entry);
    const boxes = [...targets, entry];
    assertInSafeArea(view, [hud, ...boxes]);
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      assert.ok(box.width >= width * 88 / 720 && box.height >= width * 88 / 720);
      assert.ok(boxes.slice(i + 1).every(other => !intersects(box, other)));
    }
    assert.ok(center(targets[0])[0] < width / 2 && center(targets[1])[0] > width / 2);
    assert.ok(entry.y + entry.height < height * .25);
    for (const name of ['squad', 'supply', 'upgrade', 'heavy', 'hazard', 'boss']) {
      const next = sampleSnapshot(name);
      const active = layout(view, next, makeProjections(next, width, height), false);
      assert.deepEqual(active.entry, entry);
      assert.equal(active.targets.length, next.targets.length);
      assert.ok(active.targets.every(box => !intersects(box, entry)));
    }
    assert.equal(layout(view, snapshot, projections, true).entry, null);
  }
});

test('Feed accepts independent taps at painted locations and deduplicates rapid or committed taps', () => {
  const h = harness();
  const left = center(h.geometry.targets[0]);
  const right = center(h.geometry.targets[1]);
  assert.ok(h.texts.includes('+1') && h.texts.includes('+99'));
  assert.equal(h.render(), false);
  h.click(right);
  h.click(right, 160);
  h.click(right, 600);
  h.click(left, 1000);
  assert.deepEqual(h.commands, [{type:'choose',id:'plus99'}]);
  h.click(center(h.geometry.entry), 1400);
  h.click(center(h.geometry.entry), 1800);
  assert.equal(h.entries, 1);
  assert.equal(h.commands.length, 1);
  const other = harness();
  other.click(center(other.geometry.targets[0]));
  assert.deepEqual(other.commands, [{type:'choose',id:'plus1'}]);
});

test('Feed swipes, long press, host cancellation, different buttons and multi-touch commit nothing', () => {
  const h = harness();
  const left = center(h.geometry.targets[0]);
  const right = center(h.geometry.targets[1]);
  h.pointer('down', left, 50);
  h.pointer('move', [left[0],left[1] + 42], 100);
  h.pointer('up', left, 150);
  h.click(right, 500, 680);
  h.pointer('down', left, 1300);
  h.pointer('up', right, 1350);
  h.pointer('down', left, 1600);
  h.pointer('cancel', left, 1650);
  h.pointer('up', left, 1700);
  h.pointer('down', left, 1900);
  h.pointer('down', right, 1910, 2);
  h.pointer('up', left, 1920);
  h.pointer('up', right, 1930, 2);
  assert.deepEqual(h.commands, []);
  assert.equal(h.entries, 0);
});

test('the projected gate and supply body count as taps but cannot override a host exclusion', () => {
  const view = viewportFor('feed',375,667,1,{
    safeArea:{x:20,y:50,width:335,height:560},
    avoidAreas:[{x:295,y:310,width:60,height:80}]
  });
  for(const [sample,reward] of [['waiting','plus99'],['supply','smg']]) {
    const h = harness('feed',sample,view);
    h.projections[1].body = {x:235,y:294,width:95,height:80};
    h.render();
    h.click([312,342]);
    assert.deepEqual(h.commands,[]);
    h.click([261,342],500);
    assert.deepEqual(h.commands,[{type:'choose',id:reward}]);
  }
});

test('detail steers relative to the current position and release leaves the last position set', () => {
  const h = harness('detail', 'squad');
  h.snapshot.player.x = .26;
  h.render();
  const y = 340;
  h.pointer('down', [153,y], 100);
  h.pointer('move', [156,y], 120);
  h.pointer('move', [210,y], 150);
  h.pointer('up', [210,y], 170);
  assert.equal(h.commands.length, 1);
  assert.equal(h.commands[0].type, 'steer');
  assert.ok(Math.abs(h.commands[0].x - (.26 + 114 / h.view.safeArea.width)) < 1e-9);
  const marking = harness('detail', 'supply');
  marking.click(center(marking.geometry.targets[1]));
  assert.deepEqual(marking.commands, [{type:'choose',id:'smg'}]);
});

test('horizontal wheels accumulate between frames, respect exclusions, and switch lanes without inertia drift', () => {
  const point = {x:187,y:335,timeMs:10};
  const feed = harness();
  assert.equal(feed.controls.onWheel(point,200),false);
  assert.deepEqual(feed.commands,[]);
  const h = harness('detail','hazard');
  const scroll = (dx,timeMs) => h.controls.onWheel({...point,timeMs},dx);
  assert.equal(h.controls.onWheel({...point,x:365},180),false);
  h.pointer('down',[145,335],8);
  assert.equal(scroll(40,10),false);
  h.pointer('up',[145,335],12);
  assert.deepEqual(h.commands,[]);
  assert.equal(scroll(12,16),true);
  scroll(15,17);
  assert.ok(Math.abs(h.commands.at(-1).x-54/h.view.safeArea.width)<1e-10);
  scroll(250,18);
  assert.equal(h.commands.at(-1).x,.5);
  Object.assign(h.snapshot.player,{x:.5,count:50});
  h.snapshot.targets=[];
  h.controls.render(h.snapshot,[{type:'loss',kind:'gate'}],[]);
  const sent = h.commands.length;
  assert.equal(scroll(32,62),true);
  assert.equal(h.commands.length,sent);
  scroll(-95,83);
  assert.ok(h.commands.at(-1).x<0);
  h.controls.cancel();
  scroll(1,100);
  assert.ok(h.commands.at(-1).x>.5);
  Object.assign(h.snapshot,sampleSnapshot('won'));
  h.render();
  assert.equal(scroll(-130,600),false);
});

test('red gates show only the rules before crossing, then briefly show the actual loss', () => {
  const trade = harness('feed','upgrade');
  assert.ok(trade.texts.includes('−25 人') && trade.texts.includes('伤害 ×2.5'));
  for (const scene of ['feed', 'detail']) {
    const gates = harness(scene,'hazard');
    for (const count of [100, 40, 25, 61]) {
      if (count !== gates.snapshot.player.count) {
        gates.texts.length = 0;
        gates.snapshot.player.count = count;
        gates.snapshot.targets[1].loss = Math.ceil(count / 2);
        gates.render();
      }
      const expected = [count, '−25 人', '人数 ÷2'];
      if (scene === 'feed') expected.push('继续突围');
      assert.deepEqual(gates.texts, expected);
    }
  }
  const h = harness('detail','hazard');
  h.snapshot.lastGate = {time:27,before:61,after:36,loss:25,reward:'toll'};
  h.snapshot.player.count = 36;
  h.snapshot.targets=[];
  h.texts.length=0;
  h.render();
  assert.ok(h.texts.includes('61 → 36 人') && h.texts.includes('−25 人') && h.texts.includes(36));
  h.texts.length=0;
  h.snapshot.time = 29;
  h.render();
  assert.ok(!h.texts.includes('61 → 36 人') && !h.texts.includes('−25 人'));
});

test('detail excludes 44pt right edge and cancels drags on exclusion, resize, or scene loss', () => {
  const view = viewportFor('detail', 390, 844, 2, {
    safeArea:{x:22,y:120,width:368,height:630},
    avoidAreas:[{x:235,y:310,width:12,height:100}]
  });
  const h = harness('detail', 'waiting', view);
  assertInSafeArea(view, [h.geometry.hud, ...h.geometry.targets]);
  const y = 340;
  h.pointer('down', [360,y], 100);
  h.pointer('move', [310,y], 130);
  h.pointer('up', [280,y], 160);
  h.pointer('down', [186,y], 300);
  h.pointer('move', [265,y], 320);
  h.pointer('up', [190,y], 340);
  h.pointer('down', [160,y], 500);
  h.pointer('move', [163,y + 32], 520);
  h.pointer('up', [200,y], 540);
  assert.deepEqual(h.commands, []);
  h.pointer('down', [200,y], 800);
  h.pointer('move', [220,y], 820);
  h.controls.cancel();
  h.pointer('move', [225,y], 840);
  h.pointer('up', [228,y], 860);
  assert.equal(h.commands.length, 1);
  h.pointer('down', [170,y], 1100);
  h.controls.resize(view);
  assert.equal(h.render(), true);
  h.pointer('up', [180,y], 1150);
  assert.equal(h.commands.length, 1);
});

test('health, durability, settlement and restart update from the current snapshot', () => {
  const boss = harness('detail', 'boss');
  assert.ok(boss.texts.includes('装甲巨人') && boss.texts.includes('440 / 980'));
  assert.ok(boss.texts.includes('无人机'));
  boss.snapshot.targets[0].hp -= 10;
  assert.equal(boss.render(), true);
  const won = harness('detail', 'won');
  assert.ok(won.texts.includes('突围成功'));
  for (const reason of ['breach', 'eliminated']) {
    const lost = harness('feed', 'lost');
    lost.snapshot.reason = reason;
    if (reason === 'eliminated') lost.render();
    const failure = reason === 'breach' ? '巨人冲破防线' : '小队全员阵亡';
    assert.ok(lost.texts.includes(failure) && lost.texts.includes('击杀 180 · 剩余 100 人'));
    const {result, retry, entry} = layout(lost.view, lost.snapshot, lost.projections, false);
    assertInSafeArea(lost.view, [result, retry, entry]);
    assert.ok(!intersects(retry, entry));
    lost.click(center(retry));
    lost.click(center(retry), 1000);
    assert.deepEqual(lost.commands, [{type:'restart'}]);
    Object.assign(lost.snapshot, sampleSnapshot());
    assert.equal(lost.render(), true);
    assert.equal(lost.texts.at(-1), '继续突围');
  }
});
