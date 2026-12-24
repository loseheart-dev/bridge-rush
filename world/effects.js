import {IcosahedronGeometry, RingGeometry} from '../vendor/three/build/three.module.js';
import {model} from './geometry.js';
import {SIDE,TRACK} from './bridge.js';

export function createEffects({batch,glow}) {
  const spark=batch(new IcosahedronGeometry(1),580);
  const bloom=batch(new IcosahedronGeometry(1),196,glow);
  const ring=batch(new RingGeometry(.91,1,28),40);
  const shell=batch(model(({block})=>{
    block(0x36424e,0,0,0,.22,.22,.67,.22);
    block(0xfd5728,0,0,-.29,.235,.235,.226,.17);
    block(0xffc444,0,0,.294,.234,.234,.101,.18);
  }),36);
  const drone=batch(model(({block,beam})=>{
    block(0x173143,0,0,0,.634,.348,.626,.204);
    block(0xffac38,0,.134,0,.641,.15,.581,.241);
    block(0x50fffc,0,-.053,.311,.32,.094,.056,0,true);
    for (const x of [-.57,.57]) for(const z of [-.53,.53]) {
      beam(0x25364b,[0,0,0],[x,0,z],.113);
      block(0x176281,x,.065,z,.218,.181,.219,.329);
    }
  }),1);
  const rotor=batch(model(({block})=>block(0xc0fff8,0,0,0,.67,.025,.092)),4);
  const arc=batch(model(({beam})=>{
    for(let i=-12;i<12;i++) {
      const point=(j,y)=>[Math.sin(j*.113),y,-.54*Math.cos(j*.113)];
      beam(0x57faff,point(i,.93),point(i+1,.93),.034,.061,true);
      beam(0xabffff,point(i,.08),point(i+1,.08),.017,.039,true);
      if(i%4===0) beam(0xbaffff,point(i,.08),point(i,.93),.019,.018,true);
    }
  }),1);
  const screen=batch(model(({beam})=>{
    for(let i=-12;i<12;i++) {
      const point=j=>[Math.sin(j*.113),.5,-.54*Math.cos(j*.113)];
      beam(0x28c9ff,point(i),point(i+1),.018,.89,true);
    }
  }),1,glow);
  const sight=batch(model(({beam})=>{
    for(const side of [-1,1]) {
      beam(0x163752,[0,0,-.32],[side*.34,0,0],.161,.024,true);
      beam(0x6effff,[0,.02,-.32],[side*.34,.02,0],.083,.024,true);
    }
    for(let i=0;i<3;i++)
      beam(0xc3ffff,[0,0,-.6-i*.35],[0,0,-.76-i*.35],.065,.02,true);
  }),1);

  const bursts=Array.from({length:48},()=>({born:-100}));
  // A pistol volley is split into staggered ranks. Keep only its origin and
  // destination because the core recycles the projectile before the last rank.
  const ranks=Array.from({length:3},()=>({born:-100}));
  let cursor=0, fired=-100, channel=0;
  function reset() {
    cursor=channel=0;
    fired=-100;
    for (const item of bursts) item.born=-100;
    for (const rank of ranks) rank.born=-100;
  }

  function update(s,events,finishAge) {
    const time=s.motionTime+finishAge;
    for(const e of events) {
      if(e.type==='shot' && e.kind!=='drone') {
        fired=time;
        channel++;
        if(s.phase==='waiting') {
          const trace=s.projectiles.find(b=>b.id===e.id);
          if(trace) {
            const item=bursts[cursor++%bursts.length];
            Object.assign(item,{born:time+.132,x:trace.toX*SIDE,y:1.14,z:-trace.toZ*TRACK+.35,
              tint:0xffd470,size:.66,big:false});
          }
        }
        if(e.kind==='pistol' && s.player.count>6) {
          const bullet=s.projectiles.find(b=>b.id===e.id);
          if (bullet) {
            const rank=ranks[channel%ranks.length];
            rank.born=time;
            rank.x=bullet.fromX;
            rank.toX=bullet.toX;
            rank.toZ=bullet.toZ;
          }
        }
      }
      if(e.type==='reward' && e.reward==='damage') continue;
      if(e.type==='hit' || e.type==='explosion' || e.type==='loss' || e.type==='shield' || e.type==='kill' || e.type==='reward') {
        const item=bursts[cursor++%bursts.length];
        item.born=time;
        item.x=(e.x??s.player.x)*SIDE;
        item.z=-(e.z??0)*TRACK;
        item.y=e.kind==='boss'?2.3:.93;
        item.big=e.type==='explosion'||e.type==='reward'||e.kind==='gate'||e.kind==='boss'&&e.type==='kill';
        item.size=item.big?1.685:e.type==='kill'?.83:.48*s.player.damageMultiplier;
        item.tint=e.type==='shield'||e.type==='reward'?0x66ffff:e.type==='loss'?0xff3020:
          e.type==='explosion'?0xff7027:0xffda63;
      }
    }
    for (const item of bursts) {
      const age=(time-item.born)/(item.big?.41:.175);
      if(age<0 || age>=1) continue;
      const {x,y,z,tint,big,size}=item;
      const t=Math.max(.085,age);
      const r=size*(.28+t*.85), radius=size*(1-t);
      if(big) ring(x,.085,z,r*1.314,r*1.314,1,-Math.PI/2,0,0,tint);
      bloom(x,y,z,radius*.63,radius*.74,radius*.63,0,0,0,tint);
      for(let j=0;j<(big?11:5);j++) {
        const angle=j*2.4;
        spark(x+Math.sin(angle)*r,y+Math.cos(angle)*r*.74,z+r*Math.sin(angle*.43),
          radius*.087,radius*.279,radius*.087,.24,0,-angle,j%3?tint:0xfff7bd);
      }
    }
    if(s.reason==='bossKilled' && s.boss && finishAge>.46 && finishAge<1.08) {
      const u=(finishAge-.46)/.62;
      const x=s.boss.x*SIDE,z=-s.boss.z*TRACK-3.6;
      const r=1+3.15*u;
      ring(x,.065,z,r,r*.8,1,-Math.PI/2,0,0,u<.4?0xffd577:0xc6ada0);
      for(let i=0;i<22;i++) {
        const a=i*2.4, distance=r*(.68+.085*(i%5)), size=(1-u)*(.39+i%4*.14);
        bloom(x+Math.cos(a)*distance,.17+u*.9,z+Math.sin(a)*distance*.8,
          size,size*.73,size,0,0,0,0xe6d4bd);
      }
    }
  }

  function flash(x,y,z,size,kick) {
    if(kick<=0) return;
    const r=size*(.13+.13*kick);
    spark(x,y,z,r*.67,r*.71,r*1.74,0,0,0,0xfff4a5);
    spark(x,y,z,r*1.53,r*.264,r*.37,0,0,.76,0xffb934);
    bloom(x,y,z,r*1.56,r*1.56,r*1.56,0,0,0,0xff8825);
  }

  function fire(s,formation,detail) {
    const {player:p,motionTime:time}=s;
    const {center,width,size,columns}=formation;
    const droneX=Math.min(1,p.x+.18)*SIDE;
    const droneY=2.21+.105*Math.sin(time*5), droneZ=-.09*TRACK;
    if(p.drone) {
      drone(droneX,droneY,droneZ);
      for (const x of [-.57,.57]) for (const z of [-.53,.53])
        rotor(droneX+x,droneY+.17,droneZ+z,1,1,1,0,time*61+x+z);
    }
    if(p.shield) {
      const radius=width*.5+.76;
      arc(center,.052,-.27,radius,1.4,radius);
      screen(center,.052,-.27,radius,1.4,radius);
    }
    if(s.phase==='won'||s.phase==='lost') return;
    if(detail && s.phase==='playing') sight(p.x*SIDE,.065,-TRACK*.108);
    if(p.weapon==='pistol' && p.count>6) {
      const rows=p.count>35 ? 3 : 1;
      for(const rank of ranks) for(let row=1;row<=rows;row++) {
        const t=(time-rank.born-row*.082)/.218;
        if(t<0||t>=1.07) continue;
        const distance=rank.toZ*TRACK+.34;
        for(let i=0;i<columns-1;i++) {
          const start=rank.x*formation.travel+width*((i+.5)/(columns-1)-.5)+size*.4;
          const dx=rank.toX*SIDE-start;
          const u=t-.017*((i*3+row)%5);
          if(u<0||u>=1) continue;
          const x=start+dx*u, z=.34-distance*u;
          const y=size*1.39+(.94-size*1.39)*u;
          const yaw=Math.atan2(-dx,distance);
          spark(x,y,z,.064,.064,.82,0,yaw,0,0xffb828);
          spark(x,y+.023,z,.04,.04,.73,0,yaw,0,0xffffcf);
        }
      }
    }
    for (const bullet of s.projectiles) {
      const air=bullet.kind==='drone', rocket=bullet.kind==='rocket';
      const n=air?1:Math.min(columns,rocket?3:13);
      const dx=bullet.toX-bullet.fromX, dz=bullet.toZ-bullet.fromZ;
      const t=Math.max(0,Math.min(1,Math.abs(dz)>.001 ? (bullet.z-bullet.fromZ)/dz :
        Math.abs(dx)>.001?(bullet.x-bullet.fromX)/dx:0));
      const end=bullet.toX*SIDE;
      const source=air?droneX:bullet.fromX*formation.travel+.36*size;
      const startZ=air?droneZ:-formation.barrel*size;
      const length=bullet.toZ*TRACK+startZ;
      if(length<.01) continue;
      const y0=air?droneY:size*1.28;
      const aim=s.boss && Math.abs(s.boss.z-bullet.toZ)<.027?2.12:.98;
      for(let j=0;j<n;j++) {
        const from=source+(n===1?0:(j/(n-1)-.5)*width);
        const phase=Math.max(0,t-(j*7%5)*.027);
        const x=from+(end-from)*phase;
        const y=y0+(aim-y0)*phase+(rocket?Math.sin(phase*Math.PI)*.82:0);
        const z=startZ-length*phase;
        const yaw=Math.atan2(from-end,length);
        const radius=(rocket?.117:air?.058:p.count<=2?.084:.053)*p.damageMultiplier;
        const color=air?0x66faff:rocket?0xff762b:bullet.kind==='gatling'?0xffaf38:0xffde65;
        if(rocket) shell(x,y,z,1.12,1.12,1.12,0,yaw);
        const trail=rocket?1.28:Math.min(p.count<=2?1.42:1.03,length*.14);
        spark(x+Math.sin(yaw)*trail*.58,y,z+Math.cos(yaw)*trail*.58,radius,radius,trail,0,yaw,0,color);
        spark(x,y,z,radius*1.19,radius*1.19,.17,0,yaw,0,0xfffee7);
        bloom(x,y,z,radius*2.21,radius*2.21,.45,0,yaw,0,color);
      }
    }
  }
  return {
    reset,update,flash,fire,
    kick(i,time,staggered) {
      const dt=time-fired-(i*7+channel)%5*.017-(staggered?.121:0);
      return dt<0?0:Math.max(0,1-dt*10.5);
    }
  };
}
