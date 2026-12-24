const labels = {
  plus1:'+1', plus99:'+99', rescue:'救援', smg:'冲锋枪', rate:'射速 +50%',
  damage:'伤害 ×2.5', gatling:'加特林', rocket:'火箭筒', drone:'无人机',
  toll:'−25 人', halve:'人数 ÷2'
};
const failure = {breach:'巨人冲破防线', eliminated:'小队全员阵亡', gate:'过门后无人幸存'};
const font = 'Inter, "PingFang SC", "Hiragino Sans GB", sans-serif';

// Silhouettes for pistol, SMG, Gatling, and launcher in a 24 × 16 grid.
const weapons = {
  pistol:[[2,3],[20,3],[20,5],[24,5],[24,8],[11,8],[9,15],[4,15],[6,8],[2,8]],
  smg:[[0,6],[5,6],[5,4],[19,4],[19,6],[24,6],[24,8],[13,8],[15,14],[10,14],
    [9,9],[6,9],[2,11],[0,11]],
  gatling:[[1,7],[4,7],[4,4],[11,4],[11,3],[23,3],[23,5],[12,5],[12,6],[24,6],
    [24,8],[12,8],[12,9],[23,9],[23,11],[11,11],[11,13],[5,13],[5,10],[1,10]],
  rocket:[[1,4],[19,4],[21,2],[24,2],[24,10],[21,10],[19,8],[15,8],[14,14],
    [10,14],[11,8],[1,8],[0,6]]
};
const pickupIcons = {
  ...weapons,
  rescue:[[9,0],[15,0],[15,5],[21,5],[21,11],[15,11],[15,16],[9,16],[9,11],[3,11],[3,5],[9,5]],
  drone:[[0,2],[10,2],[10,4],[6,4],[6,7],[8,7],[9,6],[15,6],[16,7],[18,7],[18,4],
    [14,4],[14,2],[24,2],[24,4],[21,4],[21,10],[16,10],[15,13],[9,13],[8,10],[3,10],[3,4],[0,4]],
  rate:[[1,1],[7,1],[13,8],[7,15],[1,15],[7,8]],
  damage:[[12,0],[14,5],[21,1],[18,7],[24,9],[16,10],[17,16],[12,12],[7,16],[8,10],[0,9],[6,7],[3,1],[10,5]]
};

function rounded(ctx, box, radius, fill, stroke) {
  const inset = stroke ? ctx.lineWidth / 2 : 0;
  ctx.beginPath();
  ctx.roundRect(box.x + inset, box.y + inset, box.width - 2 * inset, box.height - 2 * inset,
    Math.max(0, radius - inset));
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function text(ctx, value, x, y, size, color, weight = 750, width) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  if (width && ctx.measureText) {
    const actual = ctx.measureText(value).width;
    if (actual > width) ctx.font = `${weight} ${size * width / actual}px ${font}`;
  }
  ctx.fillText(value, x, y);
}

function icon(ctx, points, x, y, scale, color) {
  ctx.beginPath();
  points.forEach(([px, py], i) => {
    if (!i) ctx.moveTo(x + px * scale, y + py * scale);
    else ctx.lineTo(x + px * scale, y + py * scale);
  });
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function bar(ctx, box, fraction, color, track) {
  rounded(ctx, box, box.height / 2, track);
  if (fraction > 0) rounded(ctx, {...box, width:box.width * fraction}, box.height / 2, color);
}

const proportion = ({hp, maxHp}) => maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;

export function overlayModel(geometry, snapshot, selection) {
  const {hud, boss, result, targets, ...boxes} = geometry;
  const {count, weapon} = snapshot.player;
  return {
    ...boxes,
    hud:hud && {...hud, count, weapon},
    boss:boss && {...boss, hp:Math.max(0, Math.ceil(snapshot.boss.hp)), maxHp:snapshot.boss.maxHp,
      health:proportion(snapshot.boss)},
    result:result && {...result, won:snapshot.phase === 'won', count, kills:snapshot.kills,
      reason:failure[snapshot.reason]},
    targets:targets.map(({target, body, ...box}) => ({
      ...box, id:target.id, reward:target.reward, loss:target.loss,
      label:target.reward === 'damage' && target.loss >= count ? '全员阵亡' : labels[target.reward],
      inPath:target.group === 'hazard' && (snapshot.player.x < 0) === (target.x < 0),
      selected:selection === target.id, durability:target.kind === 'box' ? proportion(target) : null
    }))
  };
}

function drawHud(ctx, box, u) {
  const {x, y, width, height, count, weapon} = box;
  rounded(ctx, box, 9 * u, box.loss ? '#441f27' : 'rgba(12,23,27,.88)',
    box.loss ? '#ff9988' : box.passed ? '#74fad1' : 'rgba(209,231,234,.42)');
  const mid = y + 17 * u;
  if (box.loss) {
    text(ctx, box.loss.before+' → '+box.loss.after+' 人',x+width/2,y+height-13*u,14*u,'#ffb8a5',800,width-8*u);
  } else if (box.passed) {
    const row=y + height - 13 * u;
    icon(ctx, [[0,6],[3,3],[8,8],[17,0],[20,3],[8,15]], x+17*u,row-5*u,.65*u,'#8fffe0');
    text(ctx, '首波通过', x+63*u, row, 13*u, '#8fffe0', 800);
  }
  ctx.fillStyle = '#9ed8e6';
  ctx.beginPath();
  ctx.arc(x + 17 * u, mid - 4 * u, 3 * u, 0, Math.PI * 2);
  ctx.fill();
  rounded(ctx, {x:x + 12 * u, y:mid, width:10 * u, height:6 * u}, 2 * u, '#9ed8e6');
  text(ctx, count, x + 39 * u, mid + u, 17 * u, '#f3fbff', 800);
  ctx.fillStyle = '#61737a';
  ctx.fillRect(x + 63 * u, mid - 7 * u, u, 14 * u);
  icon(ctx, weapons[weapon], x + width - 37 * u, mid - 8 * u, u, '#f1f4ed');
}

function drawBoss(ctx, box, u) {
  const {x, y, width, height, hp, maxHp, health} = box;
  rounded(ctx, box, 6 * u, 'rgba(32,16,15,.92)', 'rgba(255,180,153,.42)');
  ctx.textAlign = 'left';
  text(ctx, '装甲巨人', x + 9 * u, y + 10 * u, 11 * u, '#ffe6dc');
  ctx.textAlign = 'right';
  text(ctx, `${hp} / ${maxHp}`, x + width - 9 * u, y + 10 * u, 11 * u, '#fff4eb');
  ctx.textAlign = 'center';
  bar(ctx, {x:x + 9 * u, y:y + height - 9 * u, width:width - 18 * u, height:4 * u},
    health, '#ff674c', '#66342d');
}

function drawTarget(ctx, box, u) {
  const {x, y, width, height, reward, selected, durability, label} = box;
  const primary = reward === 'plus99';
  const firstGate = primary || reward === 'plus1';
  const danger = box.loss > 0;
  const fill = danger ? (selected ? '#d43236' : '#96202d') :
    primary ? '#ffc34c' : firstGate ? '#175db4' : selected ? '#105151' : '#162c36';
  const ink = primary ? '#231900' : '#f0fbff';
  const rim = selected || box.inPath ? '#fff9db' : danger ? '#ff9a83' :
    primary ? '#ffebaf' : firstGate ? '#94d9ff' : '#9ed8e6';
  ctx.lineWidth = (selected || box.inPath ? 3 : 1.5) * u;
  rounded(ctx, box, 8 * u, fill, rim);
  ctx.lineWidth = u;
  const mid = x + width / 2;
  if (danger && reward === 'damage') {
    text(ctx, '−' + box.loss + ' 人', mid, y+height*.34, 23*u, '#fff9ed', 900, width-12*u);
    text(ctx, label, mid, y+height*.75, 15*u, '#ffe29c', 800, width-12*u);
  } else if (danger) {
    text(ctx, label, mid, y + height * .53, 25 * u, '#fff9ed', 900, width - 12 * u);
  } else if (firstGate) {
    const arrow = [[0,4],[4,0],[8,4],[8,7],[4,3],[0,7]];
    if (width >= 63 * u) {
      icon(ctx, arrow, x + 7 * u, y + 7 * u, .8 * u, rim);
      icon(ctx, arrow, x + width - 14 * u, y + 7 * u, .8 * u, rim);
    }
    text(ctx, label, mid, y + height * .53, (primary ? 37 : 32) * u, ink, 900, width - 10 * u);
  } else {
    const accent = ['rocket','smg','damage'].includes(reward) ? '#ffca69' : '#81e9f5';
    const hasIcon = height >= 51 * u;
    if (hasIcon) {
      const ox = mid - 12 * u, oy = y + (durability === null ? 8 : 4) * u;
      icon(ctx, pickupIcons[reward], ox, oy, u, accent);
      if (reward === 'rate') icon(ctx, pickupIcons.rate, ox + 10 * u, oy, u, accent);
    }
    text(ctx, label, mid, y + height * (durability === null ? (hasIcon ? .69 : .53) : (hasIcon ? .58 : .43)), 15 * u, ink, 800,
      width - 12 * u);
    if (durability !== null) {
      bar(ctx, {x:x + 8 * u, y:y + height - 12 * u, width:width - 16 * u, height:4 * u},
        durability, accent, '#375453');
    }
  }
}

function drawResult(ctx, box, u) {
  const {x, y, width, won, count, kills, reason} = box;
  const mid = x + width / 2;
  const accent = won ? '#9af5df' : '#ffb298';
  rounded(ctx, box, 9 * u, 'rgba(14,25,27,.94)', accent);
  text(ctx, won ? '突围成功' : '突围失败', mid, y + 16 * u, 21 * u, accent, 850, width - 12 * u);
  if (reason) text(ctx, reason, mid, y + 35 * u, 11 * u, '#f9e6dc', 700, width - 12 * u);
  text(ctx, `击杀 ${kills} · 剩余 ${count} 人`, mid, y + (reason ? 51 : 43) * u,
    12 * u, '#f6fcff', 700, width - 12 * u);
}

function drawButton(ctx, box, u, repeat) {
  const {x, y, width, height} = box;
  const mid = y + height / 2;
  const ink = repeat ? '#2b1c05' : '#ffdfa3';
  rounded(ctx, box, 8 * u, repeat ? '#ffca64' : 'rgba(28,33,29,.93)', '#ffc76d');
  text(ctx, repeat ? '再来一次' : '继续突围', x + width / 2 - (repeat ? 0 : 6 * u),
    mid + u, 15 * u, ink, 800, width - 28 * u);
  if (!repeat) icon(ctx, [[0,0],[4,0],[8,5],[4,10],[0,10],[4,5]],
    x + width - 23 * u, mid - 5 * u, u, ink);
}

export function drawOverlay(ctx, model) {
  const {scale, hud, boss, targets, result, retry, entry} = model;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = scale;
  if (hud) drawHud(ctx, hud, scale);
  if (boss) drawBoss(ctx, boss, scale);
  for (const box of targets) drawTarget(ctx, box, scale);
  if (model.deduction) {
    const d = model.deduction;
    ctx.save();
    ctx.globalAlpha = d.alpha;
    rounded(ctx, d, 8*scale, 'rgba(137,21,34,.94)', '#ffac96');
    text(ctx, '−' + d.loss + ' 人', d.x+d.width/2, d.y+d.height*.54, 22*scale, '#fff7e3', 900);
    ctx.restore();
  }
  if (result) drawResult(ctx, result, scale);
  if (retry) drawButton(ctx, retry, scale, true);
  if (entry) drawButton(ctx, entry, scale, false);
  if (model.back) {
    const box = model.back;
    rounded(ctx, box, 10 * scale, 'rgba(12,23,27,.88)', 'rgba(209,231,234,.42)');
    icon(ctx, [[9,0],[12,3],[6,9],[12,15],[9,18],[0,9]],
      box.x + 16 * scale, box.y + 14 * scale, scale, '#f0fbff');
  }
  ctx.restore();
}
