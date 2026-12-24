// 只用于联调，真实战斗参数与结果由 core 决定。
import { LANES } from './index.js';

export function sampleSnapshot(name = 'waiting') {
  const waiting = name === 'waiting';
  const ended = name === 'won' || name === 'lost';
  const boss = ['boss', 'lost', 'stress'].includes(name);
  const time = {waiting:0, squad:3, supply:7, upgrade:15, heavy:24, hazard:27, boss:35, stress:35, won:43, lost:45}[name];
  if (time === undefined) throw new RangeError(name);
  const rewards = { waiting:['plus1','plus99'], supply:['rescue','smg'], upgrade:['rate','damage'],
    heavy:['gatling','rocket'], hazard:['toll','halve'], boss:['drone'] }[name] || [];
  const weapon = time >= 32 ? 'rocket' : time >= 13 ? 'smg' : 'pistol';
  const targets = rewards.map((reward, i) => {
    const gate = waiting || name === 'upgrade' || name === 'heavy' || name === 'hazard';
    return { id:reward, reward, group:name, kind:gate ? 'gate' : 'box', x:LANES[i], z:0.31,
      loss:reward === 'halve' ? 50 : ['damage','toll'].includes(reward) ? 25 : 0,
      hp:gate ? 1 : 42, maxHp:gate ? 1 : 75, expiresAt:waiting ? null : time + 3 };
  });
  const count = name === 'stress' ? 300 : ended ? 0 : waiting ? 54 : 150;
  const enemies = Array.from({length:count}, (_, i) => ({
    id:'e'+i, kind:i % 7 ? 'normal' : 'fast', hp:10, maxHp:10,
    x:((i*37)%101 / 50 - 1) * 0.94, z:0.42 + (i*13%count) / count * 0.56
  }));
  const projectiles = Array.from({length:ended ? 0 : waiting ? 1 : 12}, (_,i) => ({
    id:'p'+i, kind:weapon, x:waiting ? 0 : i/12-0.5, z:0.12+i*0.027,
    fromX:0,fromZ:0,toX:waiting ? 0 : i/12-0.5,toZ:0.52
  }));
  return {
    phase:waiting ? 'waiting' : ended ? name : 'playing', time, motionTime:time + 1,
    player:{x:0,z:0,count:waiting ? 1 : 100, weapon,rateMultiplier:time >= 21 ? 1.5 : 1,
      damageMultiplier:1,shield:boss,drone:name === 'won'},
    selectedId:null, lastGate:null, targets,enemies,projectiles,kills:Math.floor(time*4),
    firstWave:time >= 21 ? {time:20.5,kills:80,survivors:100} : null,
    boss:boss ? {id:'boss',kind:'boss',x:0.16,z:ended ? 0 : 0.58,hp:440,maxHp:980} : null,
    reason:name === 'won' ? 'bossKilled' : name === 'lost' ? 'breach' : null
  };
}

export function sampleEvents() {
  return [{seq:1,time:35,type:'shot',kind:'rocket',x:0,z:0},
    {seq:2,time:35,type:'hit',kind:'boss',id:'boss',x:0.16,z:0.58,amount:54},
    {seq:3,time:35,type:'explosion',x:0.16,z:0.58}];
}
