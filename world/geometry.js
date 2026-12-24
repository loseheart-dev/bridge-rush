import {
  BufferGeometry, Float32BufferAttribute, Color, InstancedMesh,
  DynamicDrawUsage, Object3D, MeshBasicMaterial, Mesh, DataTexture, LinearFilter
} from '../vendor/three/build/three.module.js';

// Build hard-edged, chamfered shells from cross sections. Bake the key and sky
// light into each facet once, so the entire outfit can share a single draw.
export function model(build) {
  const positions = [], colors = [], indices = [];
  const color = new Color();
  function face(points, tint, intensity) {
    const start = positions.length / 3;
    color.setHex(tint);
    for (const p of points) {
      positions.push(...p);
      colors.push(color.r * intensity, color.g * intensity, color.b * intensity);
    }
    for (let i = 2; i < points.length; i++) indices.push(start,start+i-1,start+i);
  }

  // Sections are ordered bottom to top, with optional offsets for leaning limbs.
  function hull(tint, x, y, z, sections, bevel = 0.24, bright = false) {
    let last;
    for (const [dy,w,d,dx=0,dz=0] of sections) {
      const a = w/2, b = d/2, k = Math.min(w,d) * bevel;
      const ring = (k ? [[a-k,b],[a,b-k],[a,-b+k],[a-k,-b],[-a+k,-b],[-a,-b+k],[-a,b-k],[-a+k,b]]
        : [[a,b],[a,-b],[-a,-b],[-a,b]]).map(([u,v]) => [x+u+dx,y+dy,z+v+dz]);
      if (last) {
        for (let i=0; i<ring.length; i++) {
          const j=(i+1)%ring.length;
          const shade = (k ? [0.56,0.45,0.52,0.69,0.98,1.04,0.84,0.65] : [0.45,0.69,1.04,0.65])[i];
          face([last[i],last[j],ring[j],ring[i]],tint,bright ? 1 : shade);
        }
      } else face(ring.slice().reverse(),tint,0.37);
      last=ring;
    }
    face(last,tint,bright ? 1 : 1.12);
  }

  function block(tint,x,y,z,w,h,d,bevel=0,bright=false) {
    hull(tint,x,y,z,[[-h/2,w,d],[h/2,w,d]],bevel,bright);
  }

  // A rectangular section swept between arbitrary points.
  function beam(tint,from,to,w,d=w,bright=false) {
    const [x,y,z]=from, ax=to[0]-x, ay=to[1]-y, az=to[2]-z;
    const len=Math.hypot(ax,ay,az), flat=Math.hypot(ax,az);
    const u=flat ? az/flat : 1, v=flat ? -ax/flat : 0;
    const a=v*ay/len, b=(az*u-ax*v)/len, c=-u*ay/len;
    const section = ([px,py,pz]) => [[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j]) =>
      [px+(u*i*w+a*j*d)/2,py+b*j*d/2,pz+(v*i*w+c*j*d)/2]);
    const f=section(from), t=section(to);
    face(f.slice().reverse(),tint,bright ? 1 : 0.6);
    face(t,tint,1);
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      face([f[i],f[j],t[j],t[i]],tint,bright ? 1 : [1.1,0.8,0.47,0.58][i]);
    }
  }
  build({hull,block,beam,face});
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  return geometry;
}

function contactMap() {
  const bytes = new Uint8Array(32*32*4);
  for (let i=0;i<1024;i++) {
    const r = Math.hypot(i%32-15.5,Math.floor(i/32)-15.5)/16;
    bytes.set([255,255,255,Math.round(175*Math.max(0,1-r*r)**2)],i*4);
  }
  const map = new DataTexture(bytes,32,32);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate=true;
  return map;
}

export function createBatches(scene) {
  const solid = new MeshBasicMaterial({vertexColors:true});
  const glow = new MeshBasicMaterial({vertexColors:true,transparent:true,opacity:0.38,depthWrite:false});
  const map=contactMap();
  const shade=new MeshBasicMaterial({map,color:0x142336,transparent:true,depthWrite:false});
  const transform=new Object3D(), tint=new Color();
  const all=[], dynamic=[];
  function fixed(geometry) {
    const mesh=new Mesh(geometry,solid);
    scene.add(mesh);
    all.push(mesh);
    return mesh;
  }
  function batch(geometry,capacity,material=solid) {
    if (material.vertexColors && !geometry.hasAttribute('color')) {
      const white=new Float32Array(geometry.attributes.position.count*3).fill(1);
      geometry.setAttribute('color',new Float32BufferAttribute(white,3));
    }
    const mesh = new InstancedMesh(geometry,material,capacity);
    mesh.count=0;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled=false;
    mesh.renderOrder=material===glow ? 2 : material===shade ? 1 : 0;
    scene.add(mesh);
    dynamic.push(mesh);
    all.push(mesh);
    return (x,y,z,sx=1,sy=sx,sz=sx,rx=0,ry=0,rz=0,color=0xffffff) => {
      if (mesh.count>=capacity) return;
      transform.position.set(x,y,z);
      transform.scale.set(sx,sy,sz);
      transform.rotation.set(rx,ry,rz,'YXZ');
      transform.updateMatrix();
      mesh.setMatrixAt(mesh.count,transform.matrix);
      mesh.setColorAt(mesh.count++,tint.setHex(color));
    };
  }
  return {
    batch,fixed,glow,shade,
    begin() {
      for (const mesh of dynamic) mesh.count=0;
    },
    finish() {
      for (const mesh of dynamic) {
        mesh.visible=mesh.count>0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate=true;
        mesh.instanceColor.needsUpdate=true;
      }
    },
    dispose() {
      for (const mesh of all) {
        scene.remove(mesh);
        mesh.dispose?.();
        mesh.geometry.dispose();
      }
      for (const resource of [solid,glow,shade,map]) resource.dispose();
    }
  };
}
