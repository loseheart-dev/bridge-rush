import { SEED, STEP } from '../contracts/index.js';
import { bossAt, decisions, enemies, enemyFactory, gateLoss, openingBatchCount, rescueCount, targetsFor, waves, weapons } from './level.js';

const moveTicks = Math.round(0.35 / STEP);
const aimTolerance = 0.17;
const onRay = (x, target) => Math.abs(x - target.x) <= aimTolerance;
const byDepth = (a, b) => a.z - b.z;
const clamp = x => Math.max(-1, Math.min(1, x));

export function createBattle(seed = SEED) {
  let s, spawn, tick, motion, remainder, nextWave, nextDecision, move, alignedAt;
  let gunCharge, droneCharge, projectileId;
  let seq = 0, events = [];
  const candidates = [];
  const previewDepths = [];

  function emit(type, target, fields) {
    const event = { seq: ++seq, time: s.time, type };
    if (target) {
      event.id = target.id;
      event.x = target.x;
      event.z = target.z;
    }
    events.push(Object.assign(event, fields));
  }

  function reset(restart) {
    motion = tick = projectileId = remainder = 0;
    nextWave = nextDecision = 1;
    move = alignedAt = null;
    gunCharge = droneCharge = 0;
    spawn = enemyFactory(seed);
    s = {
      phase: 'waiting', time: 0, motionTime: 0,
      player: { x: 0, z: 0, count: 1, weapon: 'pistol', rateMultiplier: 1, damageMultiplier: 1,
        shield: false, drone: false },
      selectedId: null, enemies: [], boss: null, projectiles: [], targets: targetsFor(decisions[0]),
      kills: 0, reason: null, firstWave: null, lastGate: null
    };
    spawn(s.enemies, waves[0]);
    s.enemies.forEach((e, i) => { previewDepths[i] = e.z; });
    if (restart) {
      events = [];
      emit('restart');
    }
    // 首屏截在弹道中途，第一帧就能看清开火方向。
    previewShot();
    s.projectiles[0].born = -3;
    advanceTraces();
  }

  function select(target) {
    if (move?.target.kind === 'gate' || (s.selectedId === target.id && alignedAt === null)) return;
    if (s.phase === 'waiting') {
      s.phase = 'playing';
      s.enemies.forEach((e, i) => { e.z = previewDepths[i]; });
      gunCharge = 1;
    }
    s.selectedId = target.id;
    alignedAt = null;
    move = { target, start: tick, x: s.player.x, z: target.z };
    emit('choose', target, { reward: target.reward });
  }

  function dispatch(command) {
    if (!command) return;
    if (command.type === 'restart') {
      reset(true);
      return;
    }
    if (s.reason) return;
    if (command.type === 'choose') {
      const t = s.targets.find(t => t.id === command.id);
      if (t) select(t);
    } else if (command.type === 'steer' && Number.isFinite(command.x) && move?.target.kind !== 'gate') {
      s.player.x = clamp(command.x);
      move = null;
      if (s.phase === 'waiting') {
        const gate = s.targets.find(t => Math.sign(t.x) === Math.sign(s.player.x) &&
          Math.abs(s.player.x) >= Math.abs(t.x) - aimTolerance);
        if (gate) select(gate);
      } else {
        // 横拖途经近侧门时仍可继续向另一侧拖，只有停留或真正过门才结算。
        const t = s.targets.find(t => onRay(s.player.x, t));
        if (t?.id !== s.selectedId) alignedAt = t?.kind === 'gate' ? tick : null;
        s.selectedId = t?.id ?? null;
      }
    }
  }

  function clearTargets() {
    s.targets.length = 0;
    s.selectedId = null;
    move = alignedAt = null;
  }

  function reward(t) {
    const p = s.player;
    if (t.loss) {
      const before = p.count;
      p.count -= t.loss;
      s.lastGate = {time:s.time, reward:t.reward, before, after:p.count, loss:t.loss};
      emit('loss', t, {kind:'gate', amount:t.loss, reward:t.reward});
      if (!p.count || t.group === 'hazard') {
        clearTargets();
        return;
      }
    }
    switch (t.reward) {
      case 'plus1': p.count = 2; break;
      case 'plus99': p.count = 100; break;
      case 'rescue':
        p.count = Math.max(rescueCount, p.count);
        p.shield = true;
        break;
      case 'rate': p.rateMultiplier = 1.5; break;
      case 'damage': p.damageMultiplier = 2.5; break;
      case 'drone': p.drone = true; break;
      default: p.weapon = t.reward;
    }
    emit('reward', t, { reward: t.reward });
    clearTargets();
  }

  function advanceTargets() {
    const decision = decisions[nextDecision];
    if (decision && tick === Math.round(decision.at / STEP)) {
      s.targets = targetsFor(decision, s.player.count);
      nextDecision++;
    }
    if (!s.targets.length) return;
    if (move) {
      const { target, start, x, z } = move;
      const u = (tick - start) / moveTicks;
      s.player.x = x + (target.x - x) * u * u * (3 - 2 * u);
      if (target.kind === 'gate') {
        for (const gate of s.targets) gate.z = z + (0.08 - z) * u;
        if (tick - start >= moveTicks) reward(target);
        return;
      }
      if (tick - start >= moveTicks) move = null;
    }
    const remaining = s.targets[0].expiresAt - s.time;
    for (const t of s.targets) t.z = 0.09 + 0.095 * remaining;
    if (remaining <= 0 || (alignedAt !== null && tick - alignedAt >= moveTicks)) {
      // 红色路障横跨整座桥，未选时沿当前半边通过，中线归右侧。
      const gate = s.targets[0].group === 'hazard' && remaining <= 0
        ? s.targets[s.player.x < 0 ? 0 : 1]
        : s.targets.find(t => t.kind === 'gate' && onRay(s.player.x, t));
      if (gate) reward(gate);
      else {
        for (const t of s.targets) emit('expire', t, { reward: t.reward });
        clearTargets();
      }
    }
  }

  function advanceEnemies() {
    const wave = waves[nextWave];
    if (wave && tick === Math.round(wave.at / STEP)) {
      spawn(s.enemies, wave);
      nextWave++;
    }
    for (const e of s.enemies) {
      e.z = Math.max(0, e.z - enemies[e.kind].speed * STEP);
      if (e.z < 0.4) e.x += clamp((s.player.x - e.x) * 2) * 0.18 * STEP;
    }
    if (tick === Math.round(bossAt / STEP)) {
      const hp = enemies.boss.hp;
      s.boss = { id: 'boss', kind: 'boss', x: 0, z: 1, hp, maxHp: hp };
    }
    if (s.boss) s.boss.z = Math.max(0, 1 - (s.time - bossAt) * enemies.boss.speed);
  }

  // 伤害在齐射当步判定，弹道只负责表现。使用固定帧龄，避免渲染采样影响命中。
  function trace(kind, target) {
    const fromX = kind === 'drone' ? clamp(s.player.x + 0.18) : s.player.x;
    const fromZ = kind === 'drone' ? 0.09 : 0;
    const projectile = { id: 'p' + ++projectileId, kind, fromX, fromZ, x: fromX, z: fromZ,
      toX: target?.x ?? fromX, toZ: target?.z ?? 1, born: motion };
    s.projectiles.push(projectile);
    emit('shot', projectile, { kind });
  }

  function advanceTraces() {
    let n = 0;
    for (const p of s.projectiles) {
      const u = (motion - p.born) / (p.kind === 'rocket' ? 15 : 10);
      if (u >= 1) continue;
      p.x = p.fromX + (p.toX - p.fromX) * u;
      p.z = p.fromZ + (p.toZ - p.fromZ) * u;
      s.projectiles[n++] = p;
    }
    s.projectiles.length = n;
  }

  function previewShot() {
    const front = s.enemies.reduce((a, b) =>
      b.z + Math.abs(b.x - s.player.x) < a.z + Math.abs(a.x - s.player.x) ? b : a);
    trace('pistol', front);
  }

  function hit(t, damage) {
    if (t.kind === 'boss') damage = Math.max(0.5, damage - 1);
    t.hp = Math.max(0, t.hp - damage);
    emit('hit', t, { kind: t.kind, amount: damage });
    if (t.hp > 0) return;
    if (t.kind === 'box') reward(t);
    else {
      s.kills++;
      emit('kill', t, { kind: t.kind });
    }
  }

  function splash(center, damage) {
    emit('explosion', center, { kind: 'rocket' });
    candidates.length = 0;
    function distance(e) {
      return (e.x - center.x) ** 2 + ((e.z - center.z) * 5) ** 2;
    }
    for (const e of s.enemies) {
      if (e !== center && e.hp > 0 && distance(e) <= 1) candidates.push(e);
    }
    if (s.boss?.hp > 0 && s.boss !== center && distance(s.boss) <= 1) candidates.push(s.boss);
    candidates.sort((a, b) => distance(a) - distance(b));
    for (let i = 0; i < Math.min(5, candidates.length); i++) hit(candidates[i], damage * 0.5);
  }

  function volley(drone) {
    const p = s.player;
    const kind = drone ? 'drone' : p.weapon;
    const power = Math.sqrt(p.count);
    const damage = weapons[kind].damage * (drone ? 1 : power * p.damageMultiplier);
    const box = !drone && !move && s.targets.find(t => t.kind === 'box' && onRay(p.x, t) &&
      (!s.selectedId || t.id === s.selectedId));
    candidates.length = 0;
    if (box) {
      candidates.push(box);
      s.selectedId = box.id;
    } else {
      const width = 0.48 + 0.026 * power;
      for (const e of s.enemies) {
        if (e.hp > 0 && (drone || Math.abs(e.x - p.x) <= width)) candidates.push(e);
      }
      if (s.boss?.hp > 0 && (drone || Math.abs(s.boss.x - p.x) <= width + 0.32)) {
        candidates.push(s.boss);
      }
      candidates.sort(byDepth);
    }
    trace(kind, candidates[0]);
    // 单一弹体代表一排。对小怪分摊整排伤害，对箱子、单个首领集中火力。
    const count = Math.min(candidates.length, drone || kind === 'rocket' ? 1 : Math.ceil(power / 4));
    for (let i = 0; i < count; i++) hit(candidates[i], damage / count);
    if (kind === 'rocket' && count) splash(candidates[0], damage);
  }

  function fire() {
    const p = s.player;
    gunCharge += weapons[p.weapon].rate * p.rateMultiplier * STEP;
    if (gunCharge >= 1 - 1e-9) {
      gunCharge -= 1;
      volley(false);
    }
    if (p.drone && s.boss?.hp > 0) {
      droneCharge += weapons.drone.rate * STEP;
      if (droneCharge >= 1 - 1e-9) {
        droneCharge -= 1;
        volley(true);
      }
    }
  }

  function finish(reason) {
    s.phase = reason === 'bossKilled' ? 'won' : 'lost';
    s.reason = reason;
    clearTargets();
    s.projectiles.length = 0;
    emit('finish', null, { reason });
  }

  function resolve() {
    const killed = s.boss?.hp === 0;
    const p = s.player;
    let n = 0;
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      if (e.z > 0) s.enemies[n++] = e;
      else if (!killed && p.count > 0) {
        if (p.shield) {
          p.shield = false;
          emit('shield', e, { kind: e.kind });
        } else {
          const amount = Math.min(p.count, e.kind === 'fast' ? 2 : 1);
          p.count -= amount;
          emit('loss', e, { kind: e.kind, amount });
        }
      }
    }
    s.enemies.length = n;
    for (const t of s.targets) t.loss = gateLoss(t.reward, p.count);
    if (killed) finish('bossKilled');
    else if (s.boss?.z === 0) finish('breach');
    else if (!p.count) finish('eliminated');
    else if (!s.firstWave && nextWave === openingBatchCount && n === 0) {
      // 首波的最后一批也已离场，才能放行。计时和后续补给窗口不重置。
      s.firstWave = { time: s.time, kills: s.kills, survivors: p.count };
      emit('waveCleared', null, s.firstWave);
    }
  }

  function advance() {
    s.motionTime = ++motion * STEP;
    advanceTraces();
    if (s.phase === 'waiting') {
      const offset = 0.016 * (1 - Math.cos(s.motionTime * 1.7));
      s.enemies.forEach((e, i) => { e.z = previewDepths[i] - offset; });
      if (motion % 20 === 0) previewShot();
      return;
    }
    s.time = ++tick * STEP;
    advanceTargets();
    if (!s.player.count) {
      finish('gate');
      return;
    }
    advanceEnemies();
    fire();
    resolve();
  }

  reset(false);
  return {
    dispatch,
    step(dt) {
      if (!Number.isFinite(dt) || dt <= 0 || s.reason) return;
      remainder += dt;
      while (remainder + 1e-10 >= STEP && !s.reason) {
        remainder -= STEP;
        advance();
      }
    },
    snapshot: () => s,
    drainEvents() {
      const batch = events;
      events = [];
      return batch;
    }
  };
}
