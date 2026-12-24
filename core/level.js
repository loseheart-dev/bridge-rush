import { LANES } from '../contracts/index.js';

export const weapons = {
  pistol: { rate: 3, damage: 4 },
  smg: { rate: 8, damage: 2.5 },
  gatling: { rate: 15, damage: 2 },
  rocket: { rate: 1.5, damage: 14 },
  drone: { rate: 4, damage: 6 }
};

export const enemies = {
  normal: { hp: 10, speed: 0.052 },
  fast: { hp: 6, speed: 0.16 },
  boss: { hp: 2650, speed: 1 / 20 }
};

export const rescueCount = 54;
export const bossAt = 28;
export const decisions = [
  { at: 0, group: 'waiting', rewards: ['plus1', 'plus99'], lanes: LANES },
  { at: 6, group: 'supply', rewards: ['rescue', 'smg'], lanes: [-0.72, 0.72], hp: [16, 78] },
  { at: 13, group: 'upgrade', rewards: ['rate', 'damage'], lanes: LANES },
  { at: 21, group: 'heavy', rewards: ['gatling', 'rocket'], lanes: [-0.72, 0.72] },
  { at: 26, group: 'hazard', rewards: ['toll', 'halve'], lanes: LANES },
  { at: 32, group: 'boss', rewards: ['drone'], lanes: [-0.5], hp: [105] }
];

const openingBatches = [
  { at: 0, kind: 'normal', count: 64, near: 0.55, far: 0.99 },
  { at: 10, kind: 'fast', count: 12, near: 0.84, far: 1 },
  { at: 13, kind: 'fast', count: 12, near: 0.78, far: 1 },
  { at: 16.5, kind: 'fast', count: 10, near: 0.56, far: 0.7 }
];
export const openingBatchCount = openingBatches.length;
export const waves = [
  ...openingBatches,
  { at: 21, kind: 'normal', count: 146, near: 0.49, far: 0.99 },
  { at: 25, kind: 'normal', count: 24, near: 0.9, far: 1 },
  { at: 29, kind: 'fast', count: 16, near: 0.86, far: 1 }
];

export function gateLoss(reward, count) {
  if (reward === 'damage' || reward === 'toll') return Math.min(25, count);
  if (reward === 'halve') return Math.ceil(count / 2);
  return 0;
}

export function targetsFor({ at, group, rewards, lanes, hp }, count = 1) {
  return rewards.map((reward, i) => ({
    id: reward, reward, group, kind: hp ? 'box' : 'gate',
    loss: gateLoss(reward, count),
    x: lanes[i], z: at ? 0.47 : 0.31,
    hp: hp?.[i] ?? 1, maxHp: hp?.[i] ?? 1, expiresAt: at ? at + 4 : null
  }));
}

export function enemyFactory(seed) {
  let state = seed >>> 0;
  let serial = 0;
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  }

  // 错列生成，避免纯随机重叠。只在生成时取随机数，射击与等待不影响后续波次。
  return function spawn(list, { kind, count, near, far }) {
    const hp = enemies[kind].hp;
    const columns = Math.min(11, Math.ceil(Math.sqrt(count * 0.95)));
    const rows = Math.ceil(count / columns);
    for (let i = 0; i < count; i++) {
      const x = ((i % columns + 0.25 + 0.5 * random()) / columns - 0.5) * 1.88;
      const z = near + (far - near) * (Math.floor(i / columns) + random()) / rows;
      list.push({ id: 'e' + ++serial, kind, hp, maxHp: hp, x, z });
    }
  };
}
