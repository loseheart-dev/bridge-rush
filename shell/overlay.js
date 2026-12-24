import {
  CanvasTexture, LinearFilter, Mesh, MeshBasicMaterial, OrthographicCamera,
  PlaneGeometry, Scene, SRGBColorSpace
} from '../vendor/three/build/three.module.js';

export function createOverlay(renderer) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  function makeTexture() {
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = LinearFilter;
    return texture;
  }
  let texture = makeTexture();
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 5);
  camera.position.z = 1;
  const material = new MeshBasicMaterial({
    map:texture, transparent:true, depthTest:false, depthWrite:false, toneMapped:false
  });
  const plane = new PlaneGeometry(2, 2);
  scene.add(new Mesh(plane, material));
  return {
    ctx,
    resize({width, height, dpr}) {
      const w = Math.round(width * dpr), h = Math.round(height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        // Three r160 allocates immutable WebGL2 storage for each texture size.
        texture.dispose();
        canvas.width = w;
        canvas.height = h;
        material.map = texture = makeTexture();
      }
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    },
    draw(dirty) {
      if (dirty) texture.needsUpdate = true;
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.autoClear = auto;
    },
    dispose() {
      texture.dispose();
      material.dispose();
      plane.dispose();
    }
  };
}
