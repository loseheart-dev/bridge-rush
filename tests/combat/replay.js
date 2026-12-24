import { SEED, STEP, choose, steer } from '../../contracts/index.js';
import { createBattle } from '../../core/index.js';
import { enemies, weapons, rescueCount, decisions, waves, bossAt } from '../../core/level.js';

// 记录的是玩家输入秒数。每个命令在对应固定步之前送入，所有战斗都从首屏开始。
export const routes = {
  squad: [[0,'plus1'], [7,'rescue'], [14,'rate'], [22,'gatling'], [27,'halve'], [33,'drone']],
  squadFixed: [[0,'plus1'], [7,'rescue'], [14,'rate'], [22,'gatling'], [27,'toll'], [33,'drone']],
  army: [[0,'plus99'], [7,'smg'], [14,'damage'], [22,'rocket'], [27,'toll'], [33,'drone']],
  armyHalved: [[0,'plus99'], [7,'smg'], [14,'damage'], [22,'rocket'], [27,'halve'], [33,'drone']],
  drag: [[0,-0.5], [7,-0.72], [14,-0.5], [22,-0.72], [27,0.5], [33,-0.5]],
  missed: [[0,'plus99']],
  eliminated: [[0,'plus1']],
  lateSupply: [[0,'plus99'], [9.2,'smg'], [11,0]],
  // 复现致命一击与触线同帧。对照组晚两帧回到射程，首领仍有少量生命。
  lastShot: [[0,'plus1'], [7,'rescue'], [14,'rate'], [1321 * STEP,'gatling'], [27,'halve'],
    [33,'drone'], [42,1], [2606 * STEP,0.8]]
};

export function replay(inputs, battle = createBattle(SEED)) {
  const events = [];
  let next = 0;
  let peakEnemies = 0;
  let waveClearedAt = null;
  for (let frame = 0; frame < 60 / STEP; frame++) {
    while (next < inputs.length && Math.round(inputs[next][0] / STEP) === frame) {
      const action = inputs[next++][1];
      battle.dispatch(typeof action === 'string' ? choose(action) : steer(action));
    }
    battle.step(STEP);
    events.push(...battle.drainEvents());
    const s = battle.snapshot();
    peakEnemies = Math.max(peakEnemies, s.enemies.length);
    if (s.time >= 16.5 && s.time < 21 && !s.enemies.length) waveClearedAt ??= s.time;
    if (s.reason) break;
  }
  const snapshot = battle.snapshot();
  const { time, phase, reason, player, kills, boss } = snapshot;
  const times = type => Object.fromEntries(events.filter(e => e.type === type).map(e => [e.id, e.time]));
  const result = {
    inputs, time, phase, reason, kills, survivors: player.count, bossHp: boss?.hp ?? null,
    peakEnemies, waveClearedAt, rewards: times('reward'), expired: times('expire'),
    gateLosses: events.filter(e => e.type === 'loss' && e.kind === 'gate')
      .map(({id,time,amount}) => ({id,time,amount})),
    shieldsUsed: events.filter(e => e.type === 'shield').length,
    droneShots: events.filter(e => e.type === 'shot' && e.kind === 'drone').length
  };
  return { result, snapshot, events };
}

export function evidence() {
  return {
    seed: SEED, stepSeconds: STEP, enemies, weapons, rescueCount, decisions, waves, bossAt,
    runs: Object.fromEntries(Object.entries(routes).map(([name, inputs]) => [name, replay(inputs).result]))
  };
}

// 在 bridge-rush/ 下用 node tests/combat/replay.js 重放并输出可比对的 JSON。
if (import.meta.main) console.log(JSON.stringify(evidence(), null, 2));
