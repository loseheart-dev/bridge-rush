import { choose, restart, steer } from '../contracts/index.js';
import { contains, crossesAvoidance, isInteractive, layout } from './layout.js';
import { drawOverlay, overlayModel } from './paint.js';

const TAP_MAX_MS = 350;
const FEED_TAP_GAP_MS = 280;
const ENTRY_RETRY_MS = 900;

export function createControls({ctx, dispatch, enterDetail, back}, detail) {
  let view;
  let gesture;
  let snapshotX;
  let selectedId;
  let phase;
  let geometry;
  let lastPaint;
  let lastTapAt = -Infinity;
  let entryAt = -Infinity;
  let restartPending = false;
  let restartOrigin = null;
  let chosen;
  let initialGroup;
  let wheelX, wheelDirection = 0, wheelAt = -Infinity, stopTail = false;

  function hit(point) {
    if (geometry.back && contains(geometry.back, point)) return {action:'back'};
    if (geometry.retry && contains(geometry.retry, point)) return {action:'restart'};
    if (geometry.entry && contains(geometry.entry, point)) return {action:'entry'};
    if ([geometry.hud, geometry.boss].some(rect => rect && contains(rect, point))) return null;
    const box = geometry.targets.find(box => contains(box, point)) ||
      geometry.targets.find(box => box.body && contains(box.body, point));
    if (box) return {action:'choose', id:box.target.id, group:box.target.group};
    return null;
  }

  function tap(button, timeMs) {
    if (!detail && timeMs - lastTapAt < FEED_TAP_GAP_MS) return;
    if (button.action === 'back') {
      back();
    } else if (button.action === 'entry') {
      if (timeMs - entryAt < ENTRY_RETRY_MS) return;
      entryAt = timeMs;
      enterDetail();
    } else if (button.action === 'restart') {
      if (restartPending) return;
      restartPending = true;
      restartOrigin = phase;
      dispatch(restart());
    } else {
      if (button.id === selectedId || button.id === chosen || button.group === initialGroup || restartPending) return;
      chosen = button.id;
      if (phase === 'waiting') initialGroup = button.group;
      dispatch(choose(button.id));
    }
    lastTapAt = timeMs;
  }

  function cancel() {
    gesture = null;
    wheelX = undefined;
    wheelAt = -Infinity;
    stopTail = false;
  }

  return {
    resize(viewport) {
      view = {...viewport, canGoBack:!!back};
      geometry = null;
      lastPaint = undefined;
      cancel();
    },
    cancel,
    onWheel(point, dx) {
      if (!detail || !geometry || gesture || restartPending || !Number.isFinite(dx) || !dx ||
          (phase !== 'waiting' && phase !== 'playing') || !isInteractive(view, point)) return false;
      const direction = Math.sign(dx);
      if (point.timeMs - wheelAt > 150 || direction !== wheelDirection) stopTail = false;
      wheelAt = point.timeMs;
      wheelDirection = direction;
      if (stopTail) return true;
      // 累积同帧的高频滚动。在有门的方向停在门内，快速甩动也能对准。
      const start = wheelX ?? snapshotX;
      const command = steer(start + 2 * dx / view.safeArea.width);
      const lane = geometry.targets.find(b => Math.sign(b.target.x) === direction)?.target.x;
      if (lane !== undefined && direction * command.x > direction * lane) command.x = lane;
      wheelX = command.x;
      chosen = null;
      dispatch(command);
      return true;
    },
    onPointer(type, point) {
      if (!geometry) return;
      if (type === 'down') {
        if (gesture && gesture.start.id !== point.id) {
          // A second contact invalidates the sequence until the first contact ends.
          gesture.invalid = true;
          return;
        }
        cancel();
        if (!isInteractive(view, point)) return;
        const button = hit(point);
        const canDrag = detail && (phase === 'waiting' || phase === 'playing');
        if (button || canDrag) gesture = {start:point, previous:point, button, canDrag, x:snapshotX};
        return;
      }
      if (!gesture || gesture.start.id !== point.id) return;
      if (type === 'cancel' || !isInteractive(view, point) ||
          crossesAvoidance(view, gesture.previous, point)) {
        cancel();
        return;
      }

      const active = gesture;
      const dx = point.x - active.start.x;
      const dy = point.y - active.start.y;
      const slop = view.width * 8 / 375;
      if (!active.dragged && Math.hypot(dx, dy) > slop) {
        if (active.canDrag && Math.abs(dx) >= Math.abs(dy)) active.dragged = true;
        else active.invalid = true;
      }
      if (!active.invalid && active.dragged) {
        const command = steer(active.x + 2 * dx / view.safeArea.width);
        if (command.x !== active.lastX) {
          active.lastX = command.x;
          chosen = null;
          dispatch(command);
        }
      }
      active.previous = point;
      if (type === 'up') {
        const button = hit(point);
        const elapsed = point.timeMs - active.start.timeMs;
        cancel();
        if (!active.invalid && !active.dragged && elapsed >= 0 && elapsed <= TAP_MAX_MS &&
            button && active.button?.action === button.action && active.button.id === button.id) {
          tap(button, point.timeMs);
        }
      }
    },
    render(snapshot, events, projections) {
      if (restartPending && snapshot.phase !== restartOrigin) {
        restartPending = false;
        restartOrigin = null;
        lastTapAt = entryAt = -Infinity;
        chosen = initialGroup = undefined;
      }
      if (snapshot.phase !== phase && (snapshot.phase === 'won' || snapshot.phase === 'lost')) cancel();
      phase = snapshot.phase;
      snapshotX = snapshot.player.x;
      wheelX = undefined;
      if (events.some(e => e.type === 'reward' || (e.type === 'loss' && e.kind === 'gate'))) {
        stopTail = true;
      }
      selectedId = snapshot.selectedId;
      if (!snapshot.targets.some(target => target.id === chosen)) chosen = null;
      if (!snapshot.targets.some(target => target.group === initialGroup)) initialGroup = null;

      geometry = layout(view, snapshot, projections, detail);
      const model = overlayModel(geometry, snapshot, selectedId ?? chosen);
      const paint = JSON.stringify(model);
      if (paint === lastPaint) return false;
      lastPaint = paint;
      ctx.clearRect(0, 0, view.width, view.height);
      drawOverlay(ctx, model);
      return true;
    },
    dispose() {
      cancel();
      geometry = null;
      lastPaint = undefined;
    }
  };
}
