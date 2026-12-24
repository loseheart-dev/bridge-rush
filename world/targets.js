import {Vector3} from '../vendor/three/build/three.module.js';
import {SIDE,TRACK} from './bridge.js';
import {model} from './geometry.js';

const clamp = (x,l,r) => Math.max(l,Math.min(r,x));

// Keep both choices symmetric about the camera axis, even when the platform
// reserves only the right edge. Try the next clear band if the pair cannot fit.
function label(view,target,px,py) {
  const {width,safeArea:a,avoidAreas}=view, mid=width*.5, u=width/375;
  const h=(target.kind==='gate'?61:55)*u, gap=7*u, min=88*width/720;
  const top=a.y+46*u, bottom=Math.max(top,a.y+a.height-h-(view.scene==='feed'?75:4)*u);
  const ys=[py-h/2,top,bottom];
  for (const r of avoidAreas) ys.push(r.y-h-1,r.y+r.height+1);
  let best, cost=Infinity;
  for (const value of ys) {
    const y=clamp(value,top,bottom);
    let half=Math.min(mid-a.x,a.x+a.width-mid);
    for (const r of avoidAreas) {
      if (y+h<=r.y || y>=r.y+r.height) continue;
      half=Math.min(half,Math.max(r.x-mid,mid-r.x-r.width)-1);
    }
    const w=Math.min(106*u,Math.max(min,half-gap));
    const offset=clamp(Math.abs(px-mid),gap+w*.5,half-w*.5);
    const distance=Math.max(0,gap+w-half)*100+Math.abs(y+h/2-py);
    if (distance<cost) {
      cost=distance;
      best={id:target.id,x:mid+Math.sign(target.x)*offset-w*.5,y,width:w,height:h};
    }
  }
  return best;
}

export function createTargets({batch,glow},shadow) {
  const point=new Vector3();
  const gate=batch(model(({block,hull,beam})=>{
    for (const s of [-1,1]){
      const x=1.67*s;
      hull(0x465c73,x,0,0,[[0,.46,.74],[.34,.382,.535],[.51,.22,.34]],.15);
      block(0xffffff,x,1.34,0,.158,2.21,.246,.2,true);
      block(0xffffff,x,2.36,0,.288,.35,.349,.18);
      block(0xffffff,x,.24,.341,.288,.085,.064,0,true);
      for(const z of [.34,.91])
        beam(0xffffff,[0,.047,z],[s*.561,.047,z+.338],.13,.02,true);
    }
    block(0xffffff,0,2.452,0,3.36,.122,.23,0,true);
    block(0xffffff,0,.04,0,3.42,.033,.107,0,true);
  }),4);
  const field=batch(model(({block})=>block(0xffffff,0,1.19,0,3.21,2.32,.031,0,true)),4,glow);
  const barrier=batch(model(({block,beam})=>{
    block(0x3c2830,0,.48,.14,3.22,.33,.14,.09);
    for(let i=-3;i<=3;i++) {
      const x=i*.437;
      beam(0xffcd7b,[x-.11,.32,.222],[x+.11,.64,.222],.129,.022,true);
    }
    for(const side of [-1,1]){
      block(0xff4e44,side*1.67,2.61,0,.24,.19,.24,.2,true);
      block(0xffe3d7,side*1.67,2.61,.128,.12,.12,.011,0,true);
    }
  }),2);
  const car=batch(model(({block,hull})=>{
    for(const s of [-1,1]) for (const z of [-.69,.68])
      block(0x172533,s*.804,.304,z,.209,.602,.576,.2);
    block(0xccdce0,0,.689,0,1.677,.79,2.176,.1);
    hull(0xd4ecea,0,0,-.392,[[.902,1.66,1.481],[1.71,1.614,1.44]],.073);
    block(0x216885,0,1.261,.341,1.447,.566,.051);
    block(0xff5c32,0,1.003,.05,1.714,.156,2.084);
    block(0x182e40,0,.579,1.084,.853,.274,.084);
    for(const s of [-1,1]) {
      block(0xfff3b1,s*.607,.671,1.084,.281,.165,.081,0,true);
      block(s>0?0xff4c24:0x00baff,s*.338,1.761,.103,.456,.137,.208,0,true);
    }
    block(0xea4f36,0,1.727,-.555,.604,.02,.193);
    block(0xea4f36,0,1.728,-.555,.193,.021,.614);
  }),2);
  const crate=batch(model(({block,beam})=>{
    block(0x2e3943,0,.621,0,1.613,1.217,1.273,.096);
    block(0xf8af3c,0,1.136,0,1.711,.227,1.324,.084);
    for(const s of [-1,1]) {
      block(0x8c9c9d,s*.561,.656,0,.157,1.316,1.381);
      beam(0xffb83c,[0,.815,.664],[s*.301,.496,.664],.091,.092);
    }
    block(0xffbd46,0,.884,.705,.258,.304,.12);
  }),3);

  return (view,camera,snapshot)=>snapshot.targets.map(t=>{
    const z=-t.z*TRACK, x=t.x*SIDE;
    point.set(x,t.kind==='gate'?2.466:2.798,z).project(camera);
    const box=label(view,t,(point.x+1)*view.width/2,(1-point.y)*view.height/2);
    // Aiming at the actual vehicle or the lower half of a gate should work even
    // when the label has been pulled towards the centre to clear a host button.
    const span=Math.min(1.04,(4.534-Math.abs(x))/1.67);
    const half=t.kind==='gate'?span*1.72:.92;
    const nearZ=z+(t.kind==='gate'?.37:t.reward==='rescue'?1.2:.75);
    point.set(x-half,0,nearZ).project(camera);
    const left=(point.x+1)*view.width/2, bottom=(1-point.y)*view.height/2;
    point.set(x+half,0,nearZ).project(camera);
    const right=(point.x+1)*view.width/2;
    point.set(x,t.kind==='gate'?2.5:t.reward==='rescue'?1.78:1.32,z).project(camera);
    const top=(1-point.y)*view.height/2;
    box.body={x:left,y:top,width:right-left,height:bottom-top};
    if(t.kind==='gate') {
      const selected=snapshot.selectedId===t.id;
      const color=t.loss ? (selected?0xffad91:0xff3737) : selected ? 0xfffceb : t.x<0 ? 0x41c7ff : 0xffb421;
      gate(x,0,z,span,1,1,0,0,0,color);
      field(x,0,z,span,1,1,0,0,0,color);
      if (t.loss) barrier(x,0,z,span,1,1);
      for (const side of [-1,1]) shadow(x+side*1.67*span,.03,z,.875,1,1.096);
    } else {
      (t.reward==='rescue'?car:crate)(x,0,z,1.053);
      shadow(x,.03,z,3,1,2.686);
    }
    return box;
  });
}
