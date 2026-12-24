import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SEED, STEP, choose, steer, restart } from '../../contracts/index.js';
import { createBattle } from '../../core/index.js';
import { evidence, replay, routes } from './replay.js';

test('waiting is armed but safe, then one gate locks and issues just one reward', () => {
  for (const [id, count] of [['plus1', 2], ['plus99', 100]]) {
    const b = createBattle(SEED);
    assert.ok(b.snapshot().projectiles[0].z > 0);
    b.step(90);
    assert.equal(b.snapshot().motionTime, 90);
    assert.equal(b.snapshot().time, 0);
    assert.equal(b.snapshot().player.count, 1);
    assert.ok(b.snapshot().enemies.every(e => e.z > 0.5));
    assert.ok(b.drainEvents().every(e => e.type === 'shot'));
    b.dispatch(choose(id));
    b.dispatch(choose('plus99'));
    b.dispatch(choose('plus1'));
    assert.equal(b.snapshot().selectedId, id);
    b.step(0.15);
    assert.ok(Math.abs(b.snapshot().player.x) > 0 && Math.abs(b.snapshot().player.x) < 0.5);
    b.step(0.2);
    assert.equal(b.snapshot().player.count, count);
    assert.equal(b.snapshot().targets.length, 0);
    b.step(0.4);
    const events = b.drainEvents();
    assert.deepEqual(events.filter(e => e.type === 'reward').map(e => e.id), [id]);
    const damage = events.filter(e => e.type === 'hit' && e.time > 0.35).reduce((n,e) => n + e.amount, 0);
    assert.ok(Math.abs(damage - 4 * Math.sqrt(count)) < 1e-8);
  }
});

test('fixed-seed input records replay exactly, including timing, losses and expiry', () => {
  const recorded = JSON.parse(readFileSync(new URL('./evidence.json', import.meta.url)));
  const actual = evidence();
  assert.deepEqual(actual, recorded);
  const { squad, army, missed, eliminated, lateSupply, drag } = actual.runs;
  for (const r of [squad, army, drag]) {
    assert.equal(r.reason, 'bossKilled');
    assert.ok(r.time >= 35 && r.time <= 60);
    assert.ok(r.waveClearedAt >= 15 && r.waveClearedAt < 21);
    assert.ok(r.droneShots > 0);
  }
  assert.equal(squad.shieldsUsed, 1);
  assert.equal(missed.reason, 'eliminated');
  assert.equal(lateSupply.reason, 'breach');
  assert.ok(lateSupply.survivors > 0 && lateSupply.bossHp > 0);
  assert.equal(eliminated.reason, 'eliminated');
  assert.equal(eliminated.survivors, 0);
  assert.deepEqual(lateSupply.rewards, { plus99: 0.35 });
  assert.equal(lateSupply.expired.smg, 10);
  assert.equal(lateSupply.expired.drone, 36);
});

test('only clearing all opening batches alive raises the bridge barrier, exactly once', () => {
  for (const path of [routes.squad, routes.army, routes.lateSupply, routes.eliminated]) {
    const {snapshot, events, result} = replay(path);
    const passes = events.filter(e => e.type === 'waveCleared');
    if (result.reason === 'eliminated') {
      assert.equal(snapshot.firstWave, null);
      assert.deepEqual(passes, []);
      continue;
    }
    assert.equal(passes.length, 1);
    const [{time, kills, survivors}] = passes;
    assert.equal(time, result.waveClearedAt);
    assert.equal(kills, events.filter(e => e.type === 'kill' && e.time <= time).length);
    assert.ok(survivors > 0);
    assert.deepEqual(snapshot.firstWave, {time, kills, survivors});
  }
});

test('both tap-only victories allow reaction time at every decision', () => {
  for (const path of [routes.squad, routes.army]) {
    for (const delay of [0.5, 1.5, 2]) {
      const shifted = path.map(([at, id]) => [at ? at - 1 + delay : 0, id]);
      const { result } = replay(shifted);
      assert.equal(result.phase, 'won');
      assert.deepEqual(Object.keys(result.rewards), path.filter(([at])=>at!==27).map(([,id]) => id));
      assert.ok(result.gateLosses.some(e=>e.id===path[4][1]));
    }
  }
});

test('dragging across the nearer gate may continue to the far gate, expiry discards partial damage', () => {
  const b = createBattle();
  b.dispatch(choose('plus99'));
  b.step(9.2);
  b.dispatch(choose('smg'));
  b.step(0.6);
  const box = b.snapshot().targets.find(t => t.id === 'smg');
  assert.ok(box.hp > 0 && box.hp < box.maxHp);
  b.step(0.2);
  b.dispatch(choose('smg'));
  assert.equal(b.snapshot().player.weapon, 'pistol');
  assert.equal(b.snapshot().selectedId, null);
  b.step(3);
  b.dispatch(steer(0.5));
  b.step(0.1);
  b.dispatch(steer(-0.48));
  b.step(0.5);
  assert.equal(b.snapshot().player.x, -0.48);
  assert.equal(b.snapshot().player.rateMultiplier, 1.5);
  assert.equal(b.snapshot().player.damageMultiplier, 1);
});

test('weapon changes preserve upgrades, rocket splash is capped, drone attacks independently', () => {
  const army = replay(routes.army);
  const squad = replay(routes.squad);
  assert.equal(army.snapshot.player.weapon, 'rocket');
  assert.equal(army.snapshot.player.damageMultiplier, 2.5);
  assert.equal(squad.snapshot.player.weapon, 'gatling');
  assert.equal(squad.snapshot.player.rateMultiplier, 1.5);
  const shots = events => events.filter(e => e.type === 'shot' && e.time >= 23 && e.time < 25);
  assert.equal(shots(squad.events).length, 45);
  assert.equal(shots(army.events).length, 3);
  const bossHits = squad.events.filter(e => e.type === 'hit' && e.kind === 'boss');
  // 第一排子弹与前方最后一只普通怪分摊，随后集火首领。每次命中都须独立扣甲。
  const firstSplit = squad.events.filter(e => e.type === 'hit' && e.time === bossHits[0].time);
  assert.deepEqual(firstSplit.map(e=>e.kind), ['normal','boss']);
  assert.equal(bossHits[0].amount, Math.sqrt(squad.result.survivors) - 1);
  assert.equal(bossHits.at(-1).amount, 2 * Math.sqrt(squad.result.survivors) - 1);
  const rockets = army.events.filter(e => e.type === 'explosion' && e.time < 32);
  assert.ok(rockets.length > 0);
  let peak = 0;
  for (const rocket of rockets) {
    const hits = army.events.filter(e => e.time === rocket.time && e.type === 'hit');
    assert.ok(hits.length <= 6);
    assert.ok(hits.slice(1).every(e => e.amount === hits[0].amount / 2));
    peak = Math.max(peak, hits.length);
  }
  assert.equal(peak, 6);
  const drones = army.events.filter(e => e.type === 'shot' && e.kind === 'drone');
  assert.equal(drones[1].time - drones[0].time, 0.25);
  assert.ok(army.events.some(e => e.kind === 'boss' && e.type === 'hit' && e.amount === 5));
});

test('same-step lethal shot beats breach, two frames later leaves the boss alive', () => {
  const { snapshot, events } = replay(routes.lastShot);
  assert.equal(snapshot.time, 48);
  assert.equal(snapshot.boss.z, 0);
  assert.equal(snapshot.reason, 'bossKilled');
  assert.deepEqual(events.slice(-2).map(e => e.type), ['kill', 'finish']);
  const late = replay([...routes.lastShot.slice(0, -1), [routes.lastShot.at(-1)[0] + 2 * STEP, 0.8]]);
  assert.equal(late.snapshot.reason, 'breach');
  assert.ok(late.snapshot.boss.hp > 0);
});

test('the two forced lanes reverse the winning choice for a small and a large formation', () => {
  for (const [name, decision, before, after, reason] of [
    ['squad','halve',40,20,'bossKilled'], ['squadFixed','toll',40,15,'breach'],
    ['army','toll',61,36,'bossKilled'], ['armyHalved','halve',61,30,'breach']
  ]) {
    const {snapshot:s, result:r,events} = replay(routes[name]);
    assert.equal(s.reason, reason);
    assert.equal(s.lastGate.reward, decision);
    assert.deepEqual([s.lastGate.before,s.lastGate.after,s.lastGate.loss],[before,after,before-after]);
    assert.equal(events.filter(e=>e.type==='loss' && e.id===decision).length,1);
    assert.ok(!Object.hasOwn(r.rewards,decision));
    assert.ok(s.player.drone);
  }
});

test('damage costs troops exactly once, while a lethal toll grants no upgrade or extra volley', () => {
  const b = createBattle();
  b.dispatch(choose('plus99'));
  b.step(7);
  b.dispatch(choose('smg'));
  b.step(7);
  const offer = b.snapshot().targets;
  assert.deepEqual(offer.map(t=>t.loss),[0,25]);
  b.dispatch(choose('damage'));
  b.dispatch(choose('rate'));
  b.step(.3);
  assert.equal(b.snapshot().player.count,100);
  b.step(.05);
  assert.equal(b.snapshot().player.count,75);
  assert.equal(b.snapshot().player.damageMultiplier,2.5);
  assert.equal(b.snapshot().player.rateMultiplier,1);
  b.dispatch(choose('damage'));
  b.step(.1);
  assert.equal(b.drainEvents().filter(e=>e.kind==='gate').length,1);

  const failed = replay([[0,'plus1'],[13,'damage']]);
  assert.equal(failed.snapshot.reason,'gate');
  assert.equal(failed.snapshot.player.count,0);
  assert.equal(failed.snapshot.player.damageMultiplier,1);
  assert.deepEqual(failed.events.slice(-2).map(e=>e.type),['loss','finish']);
  assert.ok(!Object.hasOwn(failed.result.rewards,'damage'));
});

test('ignoring the barricade or passing through the middle cannot skip the loss', () => {
  const r = replay(routes.missed).result;
  assert.deepEqual(r.gateLosses.map(e=>[e.id,e.time]),[['damage',17],['halve',30]]);
  const centered = replay(routes.lateSupply).result;
  assert.deepEqual(centered.gateLosses,[{id:'halve',time:30,amount:50}]);
  const left = replay(routes.squad.filter(([at])=>at<27)).result;
  assert.deepEqual(left.gateLosses,[{id:'toll',time:30,amount:25}]);
});

test('restart clears combat, replays identically and preserves increasing event sequence numbers', () => {
  const b = createBattle(SEED);
  const original = structuredClone(b.snapshot());
  const win = replay(routes.squad, b);
  assert.equal(win.events.filter(e => e.type === 'finish').length, 1);
  assert.equal(win.snapshot.projectiles.length, 0);
  b.dispatch(steer(1));
  b.step(10);
  assert.deepEqual(b.drainEvents(), []);
  b.dispatch(restart());
  assert.deepEqual(b.snapshot(), original);
  const again = replay(routes.squad, b);
  assert.deepEqual(again.result, win.result);
  assert.equal(again.events[0].type, 'restart');
  const all = win.events.concat(again.events);
  assert.ok(all.every((e,i) => i === 0 || e.seq > all[i-1].seq));
  assert.deepEqual(b.drainEvents(), []);
});
