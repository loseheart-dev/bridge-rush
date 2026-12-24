import { WebGLRenderer } from '../vendor/three/build/three.module.js';
import { createWorld } from '../world/index.js';
import { createScene as createFeed } from '../scenes/feed.js';
import { createOverlay } from './overlay.js';
import { createClock } from './clock.js';
import { viewportFor, pointerPoint } from './viewport.js';

export function start(host, battle) {
  const renderer = new WebGLRenderer({ antialias:true, alpha:false });
  const canvas = renderer.domElement;
  document.body.appendChild(canvas);
  const world = createWorld({renderer});
  const overlay = createOverlay(renderer);
  const clock = createClock(battle);
  const rootStyle = document.documentElement.style;
  const previousOverscroll = rootStyle.overscrollBehaviorX;
  let page, controls, viewport, safe, stopSafe;
  let visible = false, ready = false, disposed = false, failed = false;
  let frame = null, generation = 0, dirty = true;

  function layout() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    if (!w || !h || !page) return;
    const next = viewportFor(page, w, h, window.devicePixelRatio, safe ?? host.safeArea?.(w,h));
    if (!viewport || viewport.width !== w || viewport.height !== h || viewport.dpr !== next.dpr) {
      renderer.setPixelRatio(next.dpr);
      renderer.setSize(w,h,false);
      overlay.resize(next);
    }
    viewport = next;
    controls?.cancel();
    world.resize(viewport);
    controls?.resize(viewport);
    dirty = true;
  }

  function schedule() {
    if (!disposed && visible && controls && viewport && frame === null) {
      frame = requestAnimationFrame(paint);
    }
  }

  function paint(now) {
    frame = null;
    if (!visible || disposed || !controls || !viewport) return;
    const elapsed = clock.advance(now);
    const snapshot = battle.snapshot();
    const events = battle.drainEvents();
    world.render(snapshot, events, elapsed);
    const changed = controls.render(snapshot, events, world.projectTargets());
    overlay.draw(changed !== false || dirty);
    dirty = false;
    if (!ready) {
      ready = true;
      host.ready();
    }
    schedule();
  }

  function pause() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    clock.reset();
    controls?.cancel();
  }

  function mount(create) {
    let entering = false;
    const options = {
      ctx:overlay.ctx, dispatch:clock.dispatch,
      back:host.back,
      async enterDetail() {
        if (page !== 'feed' || !visible || entering) return;
        entering = true;
        try {
          const result = await host.enterDetail();
          if (result?.ok === false) console.warn('进入详情失败', result.code);
        } catch (error) {
          console.warn('进入详情失败', error);
        } finally {
          entering = false;
        }
      }
    };
    controls = create(options);
    if (viewport) controls.resize(viewport);
    dirty = true;
    schedule();
  }

  function showLoadError(error) {
    console.error('详情加载失败', error);
    failed = true;
    renderer.clear();
    const {ctx} = overlay;
    ctx.clearRect(0, 0, viewport.width, viewport.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('加载失败，点按重试', viewport.width / 2, viewport.height / 2);
    overlay.draw(true);
  }

  function switchPage(next) {
    const token = ++generation;
    pause();
    controls?.dispose();
    controls = null;
    stopSafe?.();
    page = next;
    viewport = null;
    failed = false;
    canvas.style.touchAction = page === 'detail' ? 'none' : 'pan-y';
    // 本地详情页由游戏响应双指横扫。返回推荐页就恢复浏览器的左右导航。
    canvas.removeEventListener('wheel', wheel);
    rootStyle.overscrollBehaviorX = page === 'detail' ? 'none' : previousOverscroll;
    if (page === 'detail') canvas.addEventListener('wheel', wheel, {passive:false});
    safe = null;
    stopSafe = host.watchSafeArea(value => {
      if (token !== generation) return;
      safe = value;
      layout();
    });
    host.refreshSafeArea?.();
    if (next === 'feed') {
      mount(createFeed);
    } else {
      // 仅最后一次场景请求能挂载，过期的分包回调不得复活旧手势或另开循环。
      import('../scenes/detail.js').then(module => {
        if (token === generation) mount(module.createScene);
      }, error => {
        if (token === generation) showLoadError(error);
      });
    }
  }

  function lifecycle(state) {
    visible = state.visible !== false;
    const next = state.scene === 'detail' ? 'detail' : 'feed';
    if (page !== next) switchPage(next);
    if (!visible) pause();
    else schedule();
  }

  function resize() {
    layout();
    host.refreshSafeArea?.();
    schedule();
  }

  function pointer(e) {
    if (!visible || !viewport) return;
    const type = e.type.slice(7);
    const p = pointerPoint(e, canvas, viewport);
    // 浏览器仍可处理上下文菜单。混合鼠标按键也不能完成先前的选门或拖动。
    if (e.pointerType !== 'touch' && (e.ctrlKey || (e.buttons & ~1) ||
        ((type === 'down' || type === 'up') && e.button !== 0))) {
      controls?.onPointer('cancel', p);
      return;
    }
    if (failed && type === 'up') {
      const a = viewport.safeArea;
      if (p.x >= a.x && p.x <= a.x + a.width && p.y >= a.y && p.y <= a.y + a.height &&
          !viewport.avoidAreas.some(r => p.x >= r.x && p.x <= r.x+r.width && p.y >= r.y && p.y <= r.y+r.height)) {
        switchPage(page);
      }
      return;
    }
    if (dirty) return;
    if (page === 'detail' && type === 'down' && e.pointerType === 'mouse') {
      canvas.setPointerCapture?.(e.pointerId);
    }
    controls?.onPointer(type, p);
  }

  function wheel(e) {
    if (page !== 'detail' || !visible || dirty || !viewport || !controls ||
        e.ctrlKey || e.metaKey || e.altKey || e.buttons || e.defaultPrevented) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewport.safeArea.width : 1;
    if (!e.deltaX || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    // 自然滚动时，手指向右的位移对应页面向左滚动。
    if (controls.onWheel(pointerPoint(e, canvas, viewport), -e.deltaX * unit) && e.cancelable) {
      e.preventDefault();
    }
  }

  const pointers = ['pointerdown','pointermove','pointerup','pointercancel'];
  for (const name of pointers) canvas.addEventListener(name, pointer);
  window.addEventListener('resize', resize);
  const stopLife = host.watchLifecycle(lifecycle);
  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      ++generation;
      pause();
      stopLife();
      stopSafe?.();
      for (const name of pointers) canvas.removeEventListener(name, pointer);
      canvas.removeEventListener('wheel', wheel);
      rootStyle.overscrollBehaviorX = previousOverscroll;
      window.removeEventListener('resize', resize);
      controls?.dispose();
      world.dispose();
      overlay.dispose();
      renderer.dispose();
      canvas.remove();
    }
  };
}
