import test from 'node:test';
import assert from 'node:assert/strict';
import { createClock } from '../../shell/clock.js';
import { viewportFor, pointerPoint } from '../../shell/viewport.js';
import { choose, steer, restart, STEP } from '../../contracts/index.js';
import { sampleSnapshot } from '../../contracts/samples.js';

test('fixed steps follow commands, coalesce steering and exclude suspended time', () => {
  const log = [];
  const clock = createClock({dispatch:c=>log.push(c),step:dt=>log.push(dt)});
  clock.advance(0);
  clock.dispatch(steer(0.7));
  clock.dispatch(steer(2));
  clock.dispatch(choose('plus99'));
  clock.advance(50);
  assert.deepEqual(log.splice(0), [steer(1),choose('plus99'),STEP,STEP,STEP]);
  clock.dispatch(choose('smg'));
  clock.reset();
  clock.advance(60500);
  assert.deepEqual(log.splice(0), [choose('smg')]);
  clock.advance(60600);
  assert.equal(log.splice(0).length, 6);
  clock.dispatch(restart());
  clock.advance(60700);
  assert.deepEqual(log, [restart()]);
});

test('host rectangle formats, fallback and logical pixels agree across DPR', () => {
  const feed = viewportFor('feed',375,667,3,null);
  assert.equal(feed.dpr,1.5);
  assert.equal(feed.safeArea.x,75);
  const real = viewportFor('detail',390,844,2,{
    safeArea:{left:12,top:62,right:372,bottom:808},
    avoidAreas:[{x:309,y:703,width:110,height:50}]
  });
  assert.deepEqual(real.safeArea,{x:12,y:62,width:360,height:746});
  assert.deepEqual(real.avoidAreas,[{x:309,y:703,width:81,height:50},{x:346,y:0,width:44,height:844}]);
  const canvas = {getBoundingClientRect:()=>({left:25,top:60,width:195,height:422})};
  const p = pointerPoint({pointerId:12,clientX:122.5,clientY:271},canvas,real);
  assert.deepEqual([p.id,p.x,p.y],[12,195,422]);
});

test('independent snapshots for opening, equipment, stress and results', () => {
  assert.deepEqual(sampleSnapshot().targets.map(t=>t.reward),['plus1','plus99']);
  assert.equal(sampleSnapshot('squad').player.count,100);
  assert.equal(sampleSnapshot('stress').enemies.length,300);
  for (const name of ['supply','upgrade','heavy','boss','won','lost']) {
    const s = sampleSnapshot(name);
    assert.equal(new Set(s.targets.map(t=>t.id)).size,s.targets.length);
    assert.equal(s.reason !== null,['won','lost'].includes(name));
  }
});
