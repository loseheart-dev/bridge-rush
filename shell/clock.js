import { STEP } from '../contracts/index.js';

export function createClock(battle) {
  const pending = [];
  let previous = null;
  let remainder = 0;
  return {
    dispatch(command) {
      if (command.type === 'steer' && pending[pending.length - 1]?.type === 'steer') pending.pop();
      pending.push(command);
    },
    // 已提交的选择在切页、暂停后仍应兑现。只重置帧基准，不丢命令。
    reset() { previous = null; },
    advance(nowMs) {
      for (const command of pending) {
        battle.dispatch(command);
        if (command.type === 'restart') {
          remainder = 0;
          previous = null;
        }
      }
      pending.length = 0;
      const dt = previous === null ? 0 : Math.min(0.1, Math.max(0, nowMs - previous) / 1000);
      remainder += dt;
      previous = nowMs;
      while (remainder + 1e-10 >= STEP) {
        battle.step(STEP);
        remainder -= STEP;
      }
      return dt;
    }
  };
}
