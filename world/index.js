import {Scene, PerspectiveCamera, Color, Fog, PlaneGeometry} from '../vendor/three/build/three.module.js';
import {createBatches} from './geometry.js';
import {createBridge,SIDE} from './bridge.js';
import {createFigures} from './figures.js';
import {createTargets} from './targets.js';
import {createEffects} from './effects.js';

function smooth(x) {
  const t=Math.min(1,Math.max(0,x));
  return t*t*(3-2*t);
}

function frame(camera,view,spread) {
  // Fix horizontal coverage at the defense line. Pitch follows formation depth
  // so the final row, not the lead trooper, stays near the bottom of the screen.
  const aspect=view.width/view.height;
  const short=smooth((aspect-.465)/.105);
  const focal=1.64-.12*short*spread, span=8.32+2.64*spread;
  const ratio=.877-spread*(.008+.322*aspect);
  const delta=Math.atan((ratio-.5)/(focal*aspect));
  const tilt=.898-(.051+.122*short)*spread;
  const distance=focal*span/Math.cos(delta);
  camera.aspect=aspect;
  camera.fov=360/Math.PI*Math.atan(.5/(focal*aspect));
  camera.position.set(0,distance*Math.sin(tilt),distance*Math.cos(tilt));
  camera.rotation.x=delta-tilt;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return {span,focal,pitch:tilt-delta};
}

export function createWorld({renderer}) {
  const scene=new Scene();
  scene.background=new Color(0xc4e0e9);
  scene.fog=new Fog(0xb1d2dd,20,64);
  const camera=new PerspectiveCamera(50,1,.2,130);
  const pools=createBatches(scene);
  const shadow=pools.batch(new PlaneGeometry().rotateX(-Math.PI/2),450,pools.shade);
  const bridge=createBridge(pools);
  const figures=createFigures(pools,shadow);
  const targets=createTargets(pools,shadow);
  const effects=createEffects(pools);
  let view, projections=[], lastCount=0, lastTime=-1, joined=-10, previous=0;
  let zoom=0, finishAge=0, bossHit=-1;
  const positions = Array.from({length:100}, () => ({}));
  let departing = [], lossAt = -10;

  function squad(s) {
    const {player:p,motionTime:time}=s, count=p.count;
    if(count>lastCount && lastTime>=0) {
      joined=time;
      previous=lastCount;
    }
    const dt=time-joined;
    const density=Math.min(1,Math.sqrt(Math.max(0,count-2)/98));
    const goal=Math.min(1,density*1.42);
    zoom=lastTime<0 ? goal : zoom+(goal-zoom)*Math.min(1,(time-lastTime)*9);
    const {span,focal,pitch}=frame(camera,view,zoom);
    const columns=Math.max(1,Math.min(count,Math.ceil(1.28*Math.sqrt(count))));
    const size=1.11-.641*density;
    const step=Math.min(.537+(.658*(1-density)),6.56/Math.max(1,columns-1));
    const width=step*(columns-1);
    const rows=Math.ceil(count/columns);
    const stride=Math.min(size*1.392,(2.35+2.22*goal)/Math.max(1,rows-1));
    const depth=(rows-1)*stride+.16;
    // Project the upper outside corner of the last rank back into world units.
    // A fixed lateral shift clips the shoulder nearest the camera on wide squads.
    const half=span*.5-(depth*Math.cos(pitch)+size*1.82*Math.sin(pitch))/(2*focal);
    const travel=Math.max(.12,Math.min(SIDE,half-width*.5-.652*size-.09));
    // The near rank has the least room to strafe. Let the leading ranks turn
    // further into the chosen lane without pushing the back row off the bridge.
    const lead=travel+.87*density;
    const center=p.x*lead;
    const barrel=figures.muzzle[p.weapon];
    const scatter=smooth((time+finishAge-lossAt)/.32);
    if(scatter<1) {
      for(const {x,z,scale,i} of departing) {
        figures.soldier(x,z+scatter*.73,scale*(1-scatter),time,i,p.weapon,0,0);
      }
    }
    for(let i=0;i<count;i++) {
      const row=Math.floor(i/columns), rowSize=Math.min(columns,count-row*columns);
      const col=i%columns-(rowSize-1)*.5;
      const lane=col*step+(row%2-.5)*.16*goal;
      const progress=i<previous ? 1 : smooth((dt-.019*row-.017*(i%4))/.408);
      const dir=col===0?(i%2?-1:1):Math.sign(col);
      const laneCenter=p.x*(lead-(lead-travel)*row/Math.max(1,rows-1));
      let x=laneCenter+lane+(dir*4.7-laneCenter-lane)*(1-progress);
      const z=row*stride+Math.abs(col)*.019+.038*Math.sin(i*3.29);
      // Keep the existing rescuer anchored while the new rows reach the lane.
      if(!i) x+=(center-x)*(1-smooth(dt/.4));
      const yaw=dir*(1-progress)*.87+lane*.043-.18*density*p.x;
      const scale=i===0 ? size+(1.11-size)*(1-smooth(dt/.35)) : size;
      const pos=positions[i];
      pos.x=x; pos.z=z; pos.scale=scale; pos.i=i;
      const kick=s.reason?0:effects.kick(i,time,p.weapon==='pistol' && row%2 && count>6);
      figures.soldier(x,z,scale,time,i,p.weapon,kick,yaw);
      if(kick>0) effects.flash(x+scale*(.405*Math.cos(yaw)-barrel*Math.sin(yaw)),
        scale*(1.29+kick*.12),z-scale*(barrel*Math.cos(yaw)+.405*Math.sin(yaw)),scale,kick);
    }
    effects.fire(s,{width,size,center,columns,barrel,travel:lead},view.scene==='detail');
  }
  return {
    resize(v) { view=v; },
    render(s,events=[],elapsed=0) {
      if(lastTime>s.motionTime || events.some(e=>e.type==='restart')) {
        effects.reset();
        lastTime=bossHit=-1;
        joined=-10;
        lossAt=-10;
        departing=[];
        previous=lastCount=zoom=0;
      }
      // Simulation freezes on the lethal hit. Finish just the recoil, fall
      // and impact particles on the same foreground clock as the battle.
      finishAge=s.reason ? Math.min(1.2,finishAge+elapsed) : 0;
      for (const event of events) {
        if (event.type==='hit' && event.kind==='boss') bossHit=s.motionTime;
        if (event.type==='loss' && event.kind==='gate') {
          lossAt=s.motionTime;
          departing=positions.slice(s.player.count,lastCount);
        }
      }
      pools.begin();
      bridge(s);
      effects.update(s,events,finishAge);
      squad(s);
      for (const e of s.enemies) figures.enemy(e,s.motionTime);
      if (s.boss) {
        const recoil=Math.max(0,1-(s.motionTime-bossHit)/.12);
        if(s.reason==='bossKilled') figures.fallen(s.boss,finishAge);
        else figures.enemy(s.boss,s.motionTime,recoil*.18);
      }
      projections=targets(view,camera,s);
      pools.finish();
      renderer.render(scene,camera);
      lastCount=s.player.count;
      lastTime=s.motionTime;
    },
    projectTargets:()=>projections,
    dispose() {
      projections=[];
      pools.dispose();
    }
  };
}
