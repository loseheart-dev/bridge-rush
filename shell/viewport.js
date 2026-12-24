function clip(rect, width, height) {
  if (!rect) return null;
  const left = rect.left ?? rect.x;
  const top = rect.top ?? rect.y;
  const right = rect.right ?? left + rect.width;
  const bottom = rect.bottom ?? top + rect.height;
  const x = Math.max(0, left);
  const y = Math.max(0, top);
  const w = Math.min(width, right) - x;
  const h = Math.min(height, bottom) - y;
  return w > 0 && h > 0 ? {x, y, width:w, height:h} : null;
}

export function viewportFor(scene, width, height, ratio, snapshot) {
  const detail = scene === 'detail';
  const side = detail ? 0.12 : 0.2;
  const safeArea = clip(snapshot?.safeArea, width, height) || {
    x:width * side, y:height * 0.15,
    width:width * (1 - side * 2), height:height * (detail ? 0.75 : 0.6)
  };
  const avoidAreas = (snapshot?.avoidAreas || []).map(r => clip(r, width, height)).filter(Boolean);
  if (detail) avoidAreas.push({x:Math.max(0,width-44), y:0, width:Math.min(44,width), height});
  return {scene, width, height, dpr:Math.min(ratio || 1, 1.5), safeArea, avoidAreas};
}

export function pointerPoint(e, canvas, viewport) {
  const rect = canvas.getBoundingClientRect();
  return {
    id:e.pointerId ?? 1, timeMs:performance.now(),
    x:(e.clientX - rect.left) * viewport.width / (rect.width || viewport.width),
    y:(e.clientY - rect.top) * viewport.height / (rect.height || viewport.height)
  };
}
