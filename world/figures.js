import {model} from './geometry.js';
import {SIDE,TRACK} from './bridge.js';

const navy=0x14253b, blue=0x187aca, sky=0x43bffa, light=0xe8fcff, gold=0xffbb38;
const armor=0x394358, bone=0xa4dac1, teal=0x477d76, hot=0xff512b;

function uniform({hull,block,beam}) {
  hull(navy,0,0,0,[[.59,.53,.4],[.79,.49,.32],[1.23,.68,.43,0,-.09]]);
  hull(blue,0,0,0,[[.82,.53,.4],[1.19,.76,.49,0,-.08],[1.32,.47,.35,0,-.1]]);
  block(navy,0,1.39,-.12,.46,.4,.46,.25);
  // Helmet skirt, ear protection, crown stripe and radio.
  hull(blue,0,0,-.12,[[1.42,.67,.68],[1.62,.68,.69],[1.76,.48,.51],[1.81,.28,.34]],.29);
  block(0x15395a,0,1.465,-.11,.703,.0717,.715,.285);
  block(sky,0,1.525,.238,.29,.045,.034);
  block(light,0,1.819,-.12,.103,.02,.32);
  for(const s of [-1,1]) {
    block(navy,s*.32,1.42,-.08,.107,.226,.231,.17);
    block(blue,s*.36,1.42,-.08,.057,.16,.162);
    block(0x275584,s*.254,.743,.14,.164,.205,.206,.13);
  }
  block(navy,0,1.035,.213,.56,.55,.297,.16);
  block(0x26629e,0,1.066,.313,.48,.41,.178,.12);
  block(0xff912b,0,1.203,.415,.379,.057,.03,0,true);
  block(light,0,1.035,.412,.205,.064,.025,0,true);
  block(light,0,1.035,.413,.065,.208,.026,0,true);
  beam(navy,[-.23,1.24,.29],[-.28,1.61,.315],.035);
}

function gun(kind) {
  return model(({block,beam})=>{
    beam(blue,[0,0,0],[.09,-.24,-.15],.217);
    block(sky,.057,-.042,-.05,.256,.21,.23,.18);
    beam(navy,[.09,-.24,-.15],[.035,-.07,-.53],.162);
    block(armor,.04,-.045,-.526,.155,.17,.168,.175);
    block(navy,.038,.044,-.593,.14,.153,.397,.18);
    block(0x9baab2,.038,.114,-.601,.115,.047,.39);
    if(kind==='pistol') {
      block(gold,.035,.128,-.76,.084,.045,.054);
    } else if(kind==='smg') {
      block(navy,.04,.03,-.78,.157,.19,.47,.15);
      block(sky,.04,.117,-.775,.103,.032,.38);
      block(navy,.04,-.144,-.72,.106,.256,.135);
      block(armor,.04,.04,-1.04,.092,.101,.186);
    } else if(kind==='gatling') {
      block(armor,.04,.026,-.592,.414,.41,.478,.31);
      for(let i=0;i<5;i++) {
        const a=i*Math.PI*.4;
        block(navy,.04+Math.sin(a)*.106,.026+Math.cos(a)*.106,-1.069,.081,.083,.686);
      }
      for (const z of [-.87,-1.23]) block(gold,.04,.026,z,.335,.34,.078,.27);
    } else {
      block(0x59684b,.041,.124,-.44,.36,.36,1.67,.292);
      block(0xf46a32,.041,.124,-1.14,.39,.39,.124,.292);
      block(navy,.041,.124,.38,.44,.44,.236,.31);
      block(gold,.041,.124,-.228,.373,.373,.128,.292);
    }
  });
}

function infected(fast) {
  return model(({block,hull,beam})=>{
    hull(fast ? 0x9e442d : 0x254752,0,0,0,[[.51,.41,.324],[1.06,.613,.38,.047,.17]],.12);
    block(fast ? 0xe26828 : teal,.046,1.045,.159,.687,.246,.372,.16);
    hull(fast ? 0xbac979 : bone,0,0,.33,[[1.039,.321,.31],[1.426,.49,.45,-.042,.012],[1.505,.355,.318,-.033,.02]],.225);
    block(0x253336,-.02,1.29,.56,.405,.108,.05);
    for(const s of [-1,1]) block(0xff5c31,s*.117-.02,1.294,.592,.091,.056,.039,0,true);
    block(0x436159,-.025,1.136,.521,.194,.048,.036);
    if(fast) for(const s of [-1,1]) beam(hot,[s*.228,1.11,.12],[s*.32,1.47,-.17],.112);
  });
}

function juggernaut({block,hull,beam}) {
  hull(navy,0,0,0,[[.48,.65,.45],[1.17,1.01,.64,0,.067]]);
  hull(armor,0,0,.01,[[.72,.76,.6],[1.123,1.25,.79,0,.096],[1.28,.8,.614,0,.08]]);
  block(0x566473,0,.967,.409,.728,.442,.266,.211);
  for(const s of [-1,1]){
    beam(hot,[0,.835,.57],[s*.295,1.053,.569],.068,.061,true);
    block(navy,s*.647,1.148,.057,.529,.44,.737,.197);
    block(0x8c392b,s*.647,1.265,.057,.55,.298,.773,.189);
    block(0xfb7831,s*.647,1.418,.057,.126,.029,.69);
    block(armor,s*.36,1.328,-.208,.18,.464,.188,.22);
    block(hot,s*.36,1.563,-.208,.11,.021,.118,0,true);
  }
  hull(0x82928c,0,0,.332,[[1.125,.429,.357],[1.477,.544,.485],[1.57,.399,.381]],.226);
  block(navy,0,1.376,.558,.493,.155,.113,.16);
  block(hot,0,1.389,.62,.421,.07,.024,0,true);
  block(armor,0,1.207,.556,.34,.155,.167,.18);
  for(const x of [-.095,0,.095]) block(navy,x,1.21,.644,.04,.102,.014);
}

export function createFigures({batch},shadow) {
  const body=batch(model(uniform),100);
  const sleeve=batch(model(({block,beam})=>{
    block(sky,0,-.078,-.025,.237,.23,.221,.21);
    beam(blue,[0,0,0],[-.057,-.34,.072],.196);
    beam(navy,[-.057,-.34,.072],[-.031,-.54,-.117],.143);
    block(armor,-.031,-.54,-.117,.16,.149,.182,.15);
  }),100);
  const legs=batch(model(({block,beam})=>{
    beam(0x243e5c,[0,.04,0],[0,-.303,-.057],.222);
    beam(navy,[0,-.303,-.057],[0,-.578,.025],.204);
    block(0x0c1a28,0,-.571,-.033,.234,.179,.349,.126);
  }),200);
  const weapons={}, muzzle={pistol:.8,smg:1.13,gatling:1.41,rocket:1.28};
  for(const key in muzzle) weapons[key]=batch(gun(key),100);
  const walker=batch(infected(false),320),runner=batch(infected(true),320);
  const giant=batch(model(juggernaut),1);
  const claw=batch(model(({beam,block})=>{
    beam(teal,[0,0,0],[0,-.348,.092],.165);
    beam(bone,[0,-.348,.092],[0,-.41,.439],.128);
    block(0xbdd697,0,-.407,.46,.157,.177,.168);
  }),640);
  const gauntlet=batch(model(({block,beam})=>{
    beam(armor,[0,0,0],[0,-.46,.08],.286);
    block(0x763b34,0,-.48,.166,.437,.448,.479,.191);
    block(hot,0,-.384,.164,.45,.079,.486,.19);
    block(navy,0,-.658,.281,.413,.259,.407,.17);
  }),2);
  const limp=batch(model(({beam,block})=>{
    beam(0x243746,[0,.07,0],[0,-.22,.069],.181);
    beam(0x364958,[0,-.22,.069],[0,-.477,-.026],.154);
    block(navy,0,-.49,.047,.18,.143,.272);
  }),644);
  const palette=[0xffffff,0xe4eecd,0xafd7ee,0xcedae3];
  function enemy(e,time,recoil=0) {
    const boss=e.kind==='boss',fast=e.kind==='fast';
    let seed=0;
    for(let i=0;i<e.id.length;i++) seed=(31*seed+e.id.charCodeAt(i))>>>0;
    const gait=time*(boss?5.1:fast?15:8.2+seed%5*.37)+seed%79;
    const swing=Math.sin(gait), size=boss?2.55:fast?.866:.942+seed%9*.019;
    const bob=.042*Math.abs(swing),x=e.x*SIDE,z=-e.z*TRACK-recoil;
    const sway=.045*Math.cos(gait),yaw=.11*swing;
    const scale=size*(boss?1.13:1), tint=palette[seed%4];
    shadow(x,.032,z,1.47*scale,1,1.023*size);
    (boss ? giant : fast ? runner : walker)(x,bob*size,z,size,size,size,-recoil*.2,yaw,sway,
      boss?(recoil>.12 ? 0xffb19a : 0xffffff):tint);
    for (const s of [-1,1]) {
      const arm=boss?.622:.31;
      (boss ? gauntlet : claw)(x+size*(s*arm-sway),size*(bob+(boss?1.106:1.034)),z+(.15-s*arm*yaw)*size,
        size,size,size,(boss?-.22:-.935)+s*swing*.44,yaw,s*.133);
      limp(x+s*scale*(boss?.192:.112),(.553+bob)*size,z,size*(boss?1.7:1),size,size*(boss?1.35:1),s*swing*(fast?.77:.524),yaw);
    }
  }

  function fallen(e,age) {
    const size=2.55, x=e.x*SIDE;
    const progress=Math.min(1,age/.53);
    const fall=progress*progress;
    const bounce=Math.max(0,1-Math.abs(age-.61)/.08);
    const angle=-Math.PI/2*fall+.072*bounce;
    const sin=Math.sin(angle), cos=Math.cos(angle);
    const z=-e.z*TRACK-1.75*(1-(1-progress)**3);
    const lift=size*(.34*fall+.19*Math.sin(progress*Math.PI)+.05*bounce);
    const tint=progress<.3 ? 0xffdcba : progress<1 ? 0xffffff : 0x9ca4ac;
    // Rotate the shoulders and hip joints around the same pivot as the
    // armoured shell. The feet stay on the approach side of the impact.
    shadow(x,.032,z+sin*size*.86,1.8*size,1,size*(1.1+1.1*fall));
    giant(x,lift,z,size,size,size,angle,0,0,tint);
    for(const sign of [-1,1]) {
      const armY=1.106*size, armZ=.13*size;
      gauntlet(x+size*sign*.622,lift+armY*cos-armZ*sin,z+armY*sin+armZ*cos,
        size,size,size,angle-.22-.15*fall,0,sign*(.13+.9*progress),tint);
      const hip=.553*size;
      limp(x+sign*size*.217,lift+hip*cos,z+hip*sin,size*1.7,size,size*1.35,
        angle-.19*progress,0,sign*.24*progress,tint);
    }
  }

  function soldier(x,z,size,time,i,weapon,kick,yaw) {
    const stride=Math.sin(time*13+i*2.62), rise=Math.abs(stride)*.054;
    const y=rise*size, dx=Math.cos(yaw)*size, dz=-Math.sin(yaw)*size;
    shadow(x+.04*size,.034,z+.034*size,size*1.78,1,size*1.27);
    body(x,y,z,size,size,size,kick*.033,yaw,stride*.031);
    for(const s of [-1,1])
      legs(x+s*.153*dx,y+.662*size,z+s*.153*dz,size,size,size,s*stride*.633,yaw);
    sleeve(x-.37*dx,y+1.173*size,z-.37*dz,size,size,size,-stride*.86,yaw);
    weapons[weapon](x+.366*dx,y+1.193*size,z+.366*dz+kick*.116*size,size,size,size,kick*.145,yaw);
  }
  return {soldier,enemy,fallen,muzzle};
}
