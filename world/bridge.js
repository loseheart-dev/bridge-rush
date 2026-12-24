import {model} from './geometry.js';

export const TRACK = 26;
export const SIDE = 3.88;
export const asphalt = 0x747f8c;

export function createBridge(pools) {
  let seed=1327;
  const pick=() => (seed=seed*16807%2147483647)/2147483647;
  const steel=0x394c60, orange=0xf16b26, white=0xf8ead5;
  // The far shore is deliberately lower contrast than the rescue lane.
  pools.fixed(model(({block,beam,hull})=>{
    block(0x4788a0,0,-8.1,-31,160,0.2,105);
    for(let i=0;i<155;i++)
      block(0x68a4b7,(pick()-.5)*56,-7.99,-pick()*53,0.4+pick()*2,.01,.07+pick()*.12);
    for(let i=0;i<49;i++){
      const side=i%2?1:-1, far=i>23;
      const x=side*(far?pick()*28:9+pick()*14);
      const z=far?-45-pick()*16:-8-pick()*32;
      const top=far?1+pick()*12:Math.min(-z*.39-4,pick()*11-4);
      const w=2+pick()*3,d=2+pick()*2;
      const tint=[0x59788f,0x7893a4,0x506d84,0x6a8397][i%4];
      block(tint,x,(top-9)/2,z,w,top+9,d);
      block(0x90a5ab,x,top,z,w+.1,.18,d+.12);
      block(tint,x-.14,top+.37,z,w*.65,.75,d*.6);
      if(i%3===0) block(steel,x,top+1.4,z,.11,2.5,.12);
      for(let j=1;j<7;j++){
        if(j%3 || i%2===0) block(0x36536b,x,top-j*1.1,z+d/2,w*.86,.39,.035);
        if(i%4===0) block(0xfbd189,x+.5,top-j*1.1,z+d/2+.03,.38,.31,.04);
      }
    }
    block(steel,0,-.52,-48,10.6,1,18);
    for(let i=-5;i<=5;i++) {
      const len=.8+pick()*2.8;
      block(asphalt,i,-.28,-30-len/2,.99,.55,len);
      beam(steel,[i,-.18,-30-len],[i+.25,-.5,-31.5-len],.09);
    }
    block(0x3d4956,0,-.32,-9,10.65,.6,42);
    block(asphalt,0,-.04,-9,10.48,.08,42);
    for(const side of [-1,1]){
      const x=side*5.04;
      block(0x495361,x,.13,-9,.55,.3,42);
      block(steel,x,.78,-9,.18,.16,42);
      block(0xffad49,x,.865,-9,.19,.025,42);
      block(0x586572,side*4.56,.003,-9,.43,.006,42);
      block(0xeed2a0,side*4.175,.003,-9,.087,.006,42);
      for (let z=-29;z<12;z+=2){
        block(steel,x,.5,z,.17,.8,.17);
        hull(orange,x,0,z,[[.22,.58,1.92],[.45,.4,1.92],[.72,.29,1.92]],0);
        for(const dz of [-.55,.38])
          hull(white,x,0,z+dz,[[.26,.565,.29,0,-.1],[.45,.425,.29],[.72,.31,.29,0,.15]],0);
        if(z%4===-1){
          block(steel,x,.98,z,.25,.25,.28);
          block(0xffc848,x,1.15,z,.22,.22,.23,.25,true);
        }
      }
      const anchor=side*5.54;
      hull(steel,anchor,0,-23,[[-8,1.5,1.5],[.2,1.15,1.2],[8,.76,.83]],.13);
      block(orange,anchor,6.8,-23,.95,1,.94);
      block(0xffdd85,anchor,8.15,-23,.36,.33,.42,.15,true);
      for (const end of [-36,-30,-16,-10,-4])
        beam(0x718293,[anchor,7.8,-23],[side*5.36,.3,end],.085);
      for (let z=-26;z<8;z+=11) {
        const base=side*5.3;
        beam(steel,[base,0,z],[base,3.5,z],.105);
        beam(steel,[base,3.46,z],[side*4.6,4,z],.1);
        block(steel,side*4.42,4,z,.72,.12,.3);
        block(0xfff5c4,side*4.4,3.93,z,.53,.05,.27,0,true);
      }
    }
  }));
  // Road paint and worn tracks repeat over an exact expansion-joint interval.
  const road = pools.fixed(model(({block,beam})=>{
    for(let z=-35;z<10;z+=5) {
      block(0x596470,0,.009,z,9.6,.009,.045);
      block(0x949ba3,0,.009,z+.038,9.6,.009,.025);
      for(const side of [-1,1]){
        block(0xe3dbc4,side*.107,.011,z+1.6,.085,.009,2.2);
        for (const lane of [1.32,2.9]) {
          block(0x6d7886,lane*side,.006,z+2.5,.39,.008,4.94);
          block(0x697482,lane*side+.12,.012,z+1,.035,.007,1.8);
        }
        block(0xacb2b4,side*3.94,.01,z+1,.09,.009,.7);
      }
      for(let j=0;j<28;j++){
        const x=(pick()-.5)*8.8,t=z+pick()*5;
        beam(j%3?0x687583:0x899198,[x,.018,t],[x+.03,.018,t+pick()*.37+.04],.016+pick()*.038,.005);
      }
    }
  }));
  const pedestal=pools.batch(model(({block,hull})=>{
    hull(steel,0,0,0,[[0,.74,.78],[.25,.6,.65],[1.3,.48,.52]],.12);
    block(orange,0,.62,0,.59,.55,.64,.1);
    block(0xffedd7,0,.73,0,.6,.13,.66,.1);
    block(0x172733,0,1.4,0,.65,.49,.63,.16);
  }),2);
  const beacon=pools.batch(model(({block})=>{
    block(0xffffff,0,1.4,.33,.43,.265,.074,.12,true);
    block(0xffffff,0,1.72,0,.38,.15,.34,.2,true);
  }),2);
  const arm=pools.batch(model(({block})=>{
    block(0xf9f2df,1.98,0,0,3.96,.32,.2,.035);
    for(let i=0;i<5;i++) block(0xe35025,.47+i*.75,0,0,.39,.33,.211,.02);
    block(steel,.15,0,0,.48,.42,.34,.12);
  }),2);
  const arrow=pools.batch(model(({beam})=>{
    for (const side of [-1,1])
      beam(0xffffff,[0,0,-.28],[side*.76,0,.27],.15,.025,true);
  }),6);

  return s=>{
    road.position.z=s.motionTime*3.5%5;
    const age=s.firstWave ? s.time-s.firstWave.time : -1;
    if(s.phase!=='playing' || (age<0 && (s.time<18.4 || s.time>=21)) || age>2.2) return;
    const ease=t=>{const v=Math.min(1,Math.max(0,t));return v*v*(3-2*v);};
    const raise=ease(age/.45);
    const z=-12.2+2.55*(s.time-18.4);
    const y=-1.85*(age<0 ? 1-ease((s.time-18.4)/.44) : 3.1*ease((age-1.32)/.86));
    for(const side of [-1,1]){
      const x=side*4.18;
      pedestal(x,y,z);
      beacon(x,y,z,1,1,1,0,0,0,age<0?0xffb224:0x65ffcb);
      arm(x,y+1.08,z,1,1,1,0,side>0?Math.PI:0,raise*1.53);
      if(age<0) continue;
      for(let i=0;i<3;i++){
        const u=age*1.45-i*.17, size=ease(u*6)*(1-ease((age-1.02)*1.75));
        if(size>0) arrow(side*1.5,.049,z+2.5-i*.97,size,1,size,0,0,0,0x6bffce);
      }
    }
  };
}
