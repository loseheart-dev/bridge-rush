const right = box => box.x + box.width;
const bottom = box => box.y + box.height;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function contains(box, point) {
  return point.x >= box.x && point.x <= right(box) && point.y >= box.y && point.y <= bottom(box);
}

function overlaps(a, b) {
  return a.x <= right(b) && right(a) >= b.x && a.y <= bottom(b) && bottom(a) >= b.y;
}

export function isInteractive(view, point) {
  return contains(view.safeArea, point) && !view.avoidAreas.some(box => contains(box, point));
}

// Coalesced pointer updates can skip over an entire host exclusion.
export function crossesAvoidance(view, from, to) {
  return view.avoidAreas.some(box => {
    let enter = 0;
    let exit = 1;
    for (const [axis, size] of [['x', 'width'], ['y', 'height']]) {
      const delta = to[axis] - from[axis];
      const start = box[axis] - from[axis];
      const end = start + box[size];
      if (!delta) {
        if (start > 0 || end < 0) return false;
        continue;
      }
      enter = Math.max(enter, Math.min(start / delta, end / delta));
      exit = Math.min(exit, Math.max(start / delta, end / delta));
      if (enter > exit) return false;
    }
    return true;
  });
}

function place(bounds, obstacles, width, height, center, top, favorCenter = false) {
  const maxX = right(bounds) - width;
  const maxY = bottom(bounds) - height;
  if (maxX < bounds.x || maxY < bounds.y) return null;

  const left = center - width / 2;
  const xs = [left, bounds.x, maxX];
  const ys = [top, bounds.y, maxY];
  for (const box of obstacles) {
    xs.push(box.x - width - 1, right(box) + 1);
    ys.push(box.y - height - 1, bottom(box) + 1);
  }
  let best = null;
  let score = Infinity;
  for (const y of new Set(ys.map(y => clamp(y, bounds.y, maxY)))) {
    for (const x of new Set(xs.map(x => clamp(x, bounds.x, maxX)))) {
      const candidate = {x, y, width, height};
      const dx = Math.abs(x - left);
      const distance = favorCenter ? dx * (bounds.height + 1) + Math.abs(y - top)
        : Math.hypot(dx, y - top);
      if (distance < score && !obstacles.some(box => overlaps(candidate, box))) {
        best = candidate;
        score = distance;
      }
    }
  }
  return best;
}

export function layout(view, snapshot, projections, detail) {
  const {width, height, safeArea, avoidAreas} = view;
  const scale = width / 375;
  const minHit = width * 88 / 720;
  const center = width / 2;
  const blocked = avoidAreas.slice();
  const inBand = (band, w, h, x, y, centered = true) => {
    const box = place(band, blocked, w, h, x, y, centered);
    if (box) blocked.push(box);
    return box;
  };
  const finished = snapshot.phase === 'won' || snapshot.phase === 'lost';
  const top = safeArea.y + 4 * scale;
  let hud = null, entry = null, back = null;
  if (!finished) {
    // Reserve a fixed row before placing moving targets. Neither volleys nor
    // late supplies should cause the detail action to move under the finger.
    const compact = safeArea.width < 248 * scale;
    const buttonWidth = (compact ? 104 : 122) * scale;
    const offset = (buttonWidth + (compact ? 6 : 12) * scale) / 2;
    if (!detail) {
      const row = inBand(safeArea, 2 * offset + 110 * scale, 46 * scale, center, top);
      if (row) {
        entry = {...row, x:right(row) - buttonWidth, width:buttonWidth};
        hud = {...row, width:110 * scale, height:34 * scale, y:row.y + 6 * scale};
      } else {
        entry = inBand(safeArea, 104 * scale, 46 * scale, center, top);
      }
    }
    hud ??= inBand(safeArea, 110 * scale, 34 * scale, center, top + 6 * scale);
    const loss = snapshot.lastGate && snapshot.time - snapshot.lastGate.time < 1.65 ? snapshot.lastGate : null;
    const passed = snapshot.firstWave && snapshot.time - snapshot.firstWave.time < 2.2;
    if (hud && (loss || passed)) {
      const plaque = {x:hud.x, y:bottom(hud), width:hud.width, height:21 * scale};
      if (bottom(plaque) <= bottom(safeArea) && !avoidAreas.some(r => overlaps(r, plaque)) &&
          !(entry && overlaps(entry, plaque))) {
        hud = {...hud, passed:!!passed, loss, height:hud.height + plaque.height};
        blocked.push(hud);
      }
    }
  }
  if (detail && view.canGoBack) {
    back = inBand(safeArea, 46 * scale, 46 * scale, safeArea.x + 23 * scale, top, false);
  }
  const boss = !finished && snapshot.boss && inBand(safeArea, 168 * scale, 28 * scale,
    center, Math.max(hud ? bottom(hud) : top, entry ? bottom(entry) : top) + 8 * scale);

  const targets = [];
  if (!finished) {
    const targetsById = new Map(snapshot.targets.map(target => [target.id, target]));
    for (const projection of projections) {
      const target = targetsById.get(projection.id);
      if (!target) continue;
      const side = target.x < 0 ? -1 : 1;
      const halfEdge = center + side * (5 * scale);
      const left = side < 0 ? safeArea.x : Math.max(safeArea.x, halfEdge);
      const end = side < 0 ? Math.min(right(safeArea), halfEdge) : right(safeArea);
      const half = {...safeArea, x:left, width:end - left};
      const band = half.width >= minHit ? half : safeArea;
      const w = Math.min(band.width, Math.max(minHit, Math.min(112 * scale, projection.width)));
      const h = Math.max(minHit, Math.min(65 * scale, projection.height));
      const box = inBand(band, w, h, projection.x + projection.width / 2,
        projection.y + (projection.height - h) / 2, false);
      if (box && w >= minHit) targets.push({...box, target, body:projection.body});
    }
  }

  let result = null;
  let retry = null;
  if (finished) {
    const w = Math.min(safeArea.width, 185 * scale);
    const h = 118 * scale;
    if (w >= 126 * scale) {
      result = inBand(safeArea, w, h, center, top);
      if (result) retry = {x:result.x + 12 * scale, y:bottom(result) - 54 * scale,
        width:w - 24 * scale, height:46 * scale};
    }
    if (!retry && safeArea.width >= minHit) {
      retry = inBand(safeArea, Math.min(safeArea.width, 144 * scale), 46 * scale,
        center, height * 0.43);
    }
  }

  if (finished && !detail) {
    entry = inBand(safeArea, 124 * scale, 46 * scale, center,
      retry ? bottom(retry) + 14 * scale : top);
  }
  let deduction = null;
  if (!finished && snapshot.lastGate) {
    const age = snapshot.time - snapshot.lastGate.time;
    if (age >= 0 && age < 1.15) {
      const box = inBand(safeArea, 92*scale, 34*scale, center + snapshot.player.x*width*.19,
        height*.62 - scale*26*Math.min(age/.85,1), false);
      if (box) deduction = {...box, loss:snapshot.lastGate.loss, alpha:Math.min(1,(1.15-age)/.3)};
    }
  }
  return {scale, hud, boss, targets, result, retry, entry, back, deduction};
}
