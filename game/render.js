// render.js — all drawing. Hybrid look for thumbnail legibility: a bright
// daylight sheet with big painterly stones and brush trail in the centre,
// flat giant high-contrast text panels on both sides.

import {
  VIEW, SHEET, CLUBS, ENDS_TOTAL, STONES_TOTAL, clubById,
  standings, bracket, stonesLeft, totalStonesThrown, countEnd,
} from './state.js';

const INK = '#10233b';
const PAPER = '#f7fbff';
const RED = '#e63946';
const GOLD = '#ffb703';

function font(size, weight = 900) {
  return `${weight} ${size}px "Arial Black", Arial, Helvetica, sans-serif`;
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = 900) {
  ctx.font = font(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, fill = '#12283f') {
  ctx.fillStyle = fill;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
}

// Deterministic speckle so the ice texture is painterly but stable.
function speckle(i) {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function drawBackdrop(ctx) {
  const g = ctx.createLinearGradient(0, 0, VIEW.w, VIEW.h);
  g.addColorStop(0, '#0d1b2e');
  g.addColorStop(0.55, '#16324f');
  g.addColorStop(1, '#0a1626');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Broad painterly brush strokes behind the panels.
  for (let i = 0; i < 46; i++) {
    const x = speckle(i) * VIEW.w;
    const y = speckle(i + 90) * VIEW.h;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,183,3,0.05)' : 'rgba(120,190,240,0.06)';
    ctx.lineWidth = 10 + speckle(i + 40) * 26;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 90 + speckle(i + 7) * 160, y - 24 + speckle(i + 13) * 48);
    ctx.stroke();
  }
}

function drawSheet(ctx, state) {
  const { left, right, top, bottom, centreX, teeY, houseR, hogY, hackY } = SHEET;
  // Ice slab with a soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.roundRect(left - 8, top + 8, right - left + 16, bottom - top + 8, 18); ctx.fill();
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, '#ffffff');
  ice.addColorStop(0.45, '#e8f4fc');
  ice.addColorStop(1, '#c9e4f6');
  ctx.fillStyle = ice;
  ctx.beginPath(); ctx.roundRect(left, top, right - left, bottom - top, 14); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(left, top, right - left, bottom - top, 14); ctx.clip();

  // Pebbled ice texture + long skate-polish streaks.
  for (let i = 0; i < 520; i++) {
    const x = left + speckle(i + 300) * (right - left);
    const y = top + speckle(i + 700) * (bottom - top);
    ctx.fillStyle = i % 4 === 0 ? 'rgba(90,150,200,0.16)' : 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(x, y, 1 + speckle(i) * 2.2, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 14; i++) {
    const x = left + 24 + i * 26;
    ctx.strokeStyle = 'rgba(140,190,230,0.20)';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(x, bottom); ctx.lineTo(x + (speckle(i) * 30 - 15), top); ctx.stroke();
  }

  // Free-guard zone shading between house top and hog line.
  ctx.fillStyle = 'rgba(255,183,3,0.20)';
  ctx.fillRect(left, teeY + houseR, right - left, hogY - (teeY + houseR));
  text(ctx, 'FREE GUARD ZONE', centreX, (teeY + houseR + hogY) / 2, 17, 'rgba(122,82,0,0.85)', 'center');

  // House rings: red, white, blue, white button.
  const rings = [[houseR, '#d62828'], [houseR * 0.68, '#ffffff'], [houseR * 0.42, '#1d4ed8'], [houseR * 0.18, '#ffffff']];
  for (const [r, colour] of rings) {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(centreX, teeY, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(16,35,59,0.25)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.arc(centreX, teeY, 7, 0, Math.PI * 2); ctx.fill();

  // Lines: centre, tee, back, hog (thick red), hack.
  ctx.strokeStyle = 'rgba(29,78,216,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(centreX, top); ctx.lineTo(centreX, bottom); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(left, teeY); ctx.lineTo(right, teeY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(left, teeY - houseR); ctx.lineTo(right, teeY - houseR); ctx.stroke();
  ctx.strokeStyle = RED; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(left, hogY); ctx.lineTo(right, hogY); ctx.stroke();
  text(ctx, 'HOG LINE', left + 8, hogY - 16, 16, RED, 'left');
  text(ctx, 'HOUSE', right - 8, teeY - houseR - 16, 16, INK, 'right');
  // Hack: two footholds at the delivery end.
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.roundRect(centreX - 34, hackY + 14, 26, 10, 4); ctx.fill();
  ctx.beginPath(); ctx.roundRect(centreX + 8, hackY + 14, 26, 10, 4); ctx.fill();
  text(ctx, 'HACK', centreX, hackY + 42, 15, INK, 'center');
  ctx.restore();

  drawTrail(ctx, state);
  drawAim(ctx, state);
  for (const stone of state.stones) {
    if (!stone.shattered && !stone.out) drawStone(ctx, stone);
  }
  drawShards(ctx, state);
  if (state.banner) drawBanner(ctx, state.banner);
}

function drawTrail(ctx, state) {
  if (state.trail.length < 2) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Thick polished brush trail: pale core, blue edge, bristle streaks.
  for (const pass of [[36, 'rgba(70,150,220,0.38)'], [25, 'rgba(255,255,255,0.88)'], [11, 'rgba(190,225,250,0.9)']]) {
    ctx.strokeStyle = pass[1];
    ctx.lineWidth = pass[0];
    ctx.beginPath();
    state.trail.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  }
  const head = state.trail[state.trail.length - 1];
  drawBrush(ctx, head.x, head.y);
}

// A curler's brush planted at the head of the trail.
function drawBrush(ctx, x, y) {
  ctx.save();
  ctx.translate(x + 20, y - 6);
  ctx.rotate(0.7);
  ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -74); ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.roundRect(-17, -4, 34, 13, 5); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(13,27,46,0.88)';
  ctx.beginPath(); ctx.roundRect(x + 34, y + 20, 92, 30, 8); ctx.fill();
  text(ctx, 'SWEEP!', x + 80, y + 35, 19, GOLD, 'center');
}

function drawAim(ctx, state) {
  if (state.phase !== 'aim' && state.phase !== 'charge') return;
  ctx.save();
  ctx.strokeStyle = state.mode === 'destroy' ? RED : '#1d4ed8';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(SHEET.centreX, SHEET.hackY);
  ctx.quadraticCurveTo(
    SHEET.centreX + state.curlInput * -46, (SHEET.hackY + SHEET.teeY) / 2,
    state.aimX, SHEET.teeY,
  );
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(state.aimX, SHEET.teeY, 24, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawStone(ctx, stone) {
  const club = clubById(stone.team);
  const r = SHEET.stoneR;
  ctx.fillStyle = 'rgba(16,35,59,0.30)';
  ctx.beginPath(); ctx.ellipse(stone.x + 4, stone.y + 7, r, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  const granite = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, r + 2);
  granite.addColorStop(0, '#f2f5f8');
  granite.addColorStop(0.55, '#9fb2c3');
  granite.addColorStop(1, '#54687c');
  ctx.fillStyle = granite;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(16,35,59,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // Coloured handle: the club identity, readable at thumbnail size.
  ctx.fillStyle = club.colour;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, r * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = club.dark; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(stone.x - r * 0.42, stone.y);
  ctx.quadraticCurveTo(stone.x, stone.y - r * 0.5, stone.x + r * 0.42, stone.y);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(stone.x - 6, stone.y - 8, 3.4, 0, Math.PI * 2); ctx.fill();
}

function drawShards(ctx, state) {
  for (const p of state.shards) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.spin);
    ctx.globalAlpha = Math.min(1, p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.moveTo(-p.size, p.size * 0.6);
    ctx.lineTo(0, -p.size);
    ctx.lineTo(p.size, p.size * 0.7);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, banner) {
  const lines = banner.split('\n');
  const w = 500; const h = 50 + lines.length * 50;
  const x = SHEET.centreX - w / 2; const y = 452;
  ctx.fillStyle = 'rgba(13,27,46,0.94)';
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
  lines.forEach((line, i) => {
    text(ctx, line, SHEET.centreX, y + 42 + i * 50, i === 0 ? 34 : 25, i === 0 ? GOLD : PAPER, 'center');
  });
}

function drawLeftPanel(ctx, state) {
  const x = 18; const w = 412;
  text(ctx, 'DRAW', x, 52, 74, RED);
  text(ctx, 'or DESTROY', x, 122, 58, PAPER);
  text(ctx, '24 ENDS • 6 CLUBS • 384 STONES', x, 168, 24, GOLD);
  text(ctx, 'Draw to score — become the target.', x, 198, 19, '#cfe3f5', 'left', 700);
  text(ctx, 'Destroy their stone — yours shatters too.', x, 224, 19, '#cfe3f5', 'left', 700);

  // Live 6-club standings.
  panel(ctx, x, 246, w, 252);
  text(ctx, 'CHAMPIONSHIP STANDINGS', x + 16, 272, 21, GOLD);
  standings(state).forEach((club, i) => {
    const y = 306 + i * 32;
    const row = state.table[club.id];
    if (club.id === 'garuda' || club.id === state.opponent) {
      ctx.fillStyle = club.id === 'garuda' ? 'rgba(230,57,70,0.25)' : 'rgba(255,183,3,0.16)';
      ctx.beginPath(); ctx.roundRect(x + 8, y - 15, w - 16, 30, 8); ctx.fill();
    }
    text(ctx, `${i + 1}`, x + 18, y, 22, PAPER);
    ctx.fillStyle = club.colour;
    ctx.beginPath(); ctx.arc(x + 52, y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, club.name, x + 72, y, 22, PAPER);
    text(ctx, `${club.skip} • ${club.trait}`, x + 208, y, 12, '#9fc3e2', 'left', 700);
    text(ctx, `${row.points}`, x + w - 18, y, 28, GOLD, 'right');
  });

  // Top-4 bracket, seeded live from the table.
  const { semiA, semiB } = bracket(state);
  panel(ctx, x, 512, w, 124);
  text(ctx, 'TOP-4 BRACKET', x + 16, 536, 21, GOLD);
  const semi = (pair, y, label) => {
    text(ctx, label, x + 16, y, 16, '#9fc3e2', 'left', 700);
    text(ctx, `${pair[0].name}  vs  ${pair[1].name}`, x + 92, y, 24, PAPER);
  };
  semi(semiA, 572, 'SF1 1v4');
  semi(semiB, 606, 'SF2 2v3');

  text(ctx, `STONES THROWN ${totalStonesThrown(state)} / ${STONES_TOTAL}`, x, 664, 22, PAPER);
  text(ctx, 'Mouse aim • hold = power • A/D curl • X mode • S sweep', x, 694, 15, '#9fc3e2', 'left', 700);
}

function wrapText(ctx, str, x, y, maxWidth, size, colour, lineHeight) {
  ctx.font = font(size, 800);
  const words = str.split(' ');
  let line = ''; let yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, yy, size, colour, 'left', 800);
      line = word; yy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, size, colour, 'left', 800);
  return yy;
}

function drawRightPanel(ctx, state) {
  const x = 852; const w = 410;
  const opp = clubById(state.opponent);
  const mine = state.table.garuda.points;
  const theirs = state.table[state.opponent].points;

  panel(ctx, x, 18, w, 150);
  text(ctx, `END ${state.end} / ${ENDS_TOTAL}`, x + w / 2, 56, 46, GOLD, 'center');
  text(ctx, `GARUDA ${mine} — ${theirs} ${opp.name}`, x + w / 2, 112, opp.name.length > 6 ? 29 : 34, PAPER, 'center');
  const hammerClub = clubById(state.hammer);
  text(ctx, `HAMMER: ${hammerClub.name} THROWS LAST`, x + w / 2, 146, 18,
    state.hammer === 'garuda' ? '#ff8fa3' : '#ffd166', 'center');

  // Stones remaining this end, 8 v 8 pips.
  panel(ctx, x, 182, w, 104);
  const pipRow = (team, y, label) => {
    const club = clubById(team);
    text(ctx, label, x + 16, y, 19, PAPER);
    for (let i = 0; i < 8; i++) {
      const cx = x + 150 + i * 31;
      ctx.fillStyle = i < stonesLeft(state, team) ? club.colour : 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.arc(cx, y, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    }
  };
  pipRow('garuda', 212, 'YOU');
  pipRow(state.opponent, 252, opp.skip);

  // The dilemma, as two giant buttons.
  const btn = (bx, label, sub, active, colour) => {
    ctx.fillStyle = active ? colour : '#1b3550';
    ctx.strokeStyle = active ? '#ffffff' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = active ? 4 : 2;
    ctx.beginPath(); ctx.roundRect(bx, 300, 198, 92, 14); ctx.fill(); ctx.stroke();
    text(ctx, label, bx + 99, 332, 34, '#ffffff', 'center');
    text(ctx, sub, bx + 99, 368, 15, 'rgba(255,255,255,0.9)', 'center', 800);
  };
  btn(x, 'DRAW', 'SCORE + BE THE TARGET', state.mode === 'draw', '#1d6fb8');
  btn(x + 212, 'DESTROY', 'BOTH STONES SHATTER', state.mode === 'destroy', RED);

  // Power + curl meters.
  panel(ctx, x, 406, w, 96);
  text(ctx, 'POWER', x + 16, 432, 18, PAPER);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.beginPath(); ctx.roundRect(x + 110, 420, 282, 24, 8); ctx.fill();
  const pg = ctx.createLinearGradient(x + 110, 0, x + 392, 0);
  pg.addColorStop(0, '#2a9d8f'); pg.addColorStop(0.6, GOLD); pg.addColorStop(1, RED);
  ctx.fillStyle = pg;
  if (state.power > 0.01) {
    ctx.beginPath(); ctx.roundRect(x + 110, 420, 282 * Math.min(1, state.power), 24, 8); ctx.fill();
  }
  text(ctx, 'CURL', x + 16, 474, 18, PAPER);
  const curlLabel = state.curlInput < 0 ? '◀◀ LEFT' : state.curlInput > 0 ? 'RIGHT ▶▶' : '— STRAIGHT —';
  text(ctx, curlLabel, x + 110, 474, 22, GOLD);

  // Live counting + message.
  const counting = countEnd(state.stones, state.opponent);
  panel(ctx, x, 516, w, 186);
  const countText = counting.shot === null
    ? 'COUNTING: NOBODY IN THE HOUSE'
    : counting.shot === 'garuda'
      ? `COUNTING: YOU +${counting.garuda}`
      : `COUNTING: ${opp.name} +${counting.opp}`;
  text(ctx, countText, x + 16, 544, 22, GOLD);
  wrapText(ctx, state.message, x + 16, 584, w - 32, 21, PAPER, 27);
  if (state.lastEndText) {
    text(ctx, state.lastEndText, x + 16, 676, 17, '#9fc3e2', 'left', 800);
  }
}

export function render(ctx, state) {
  drawBackdrop(ctx);
  drawLeftPanel(ctx, state);
  drawSheet(ctx, state);
  drawRightPanel(ctx, state);
  // The champion banner over the sheet carries the final word; no extra
  // overlay bar, so the END 24 score panel stays readable.
}

export { CLUBS };
