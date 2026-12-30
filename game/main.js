// main.js — game flow: turns, ends, hammer, championship, screenshot scenes.
// Rules live in state.js, motion in physics.js, opponent brains in ai.js,
// drawing in render.js, raw events in input.js.

import {
  VIEW, SHEET, CLUBS, ENDS_TOTAL, createChampionship, opponentForEnd,
  clubById, makeStone, countEnd, simulateOtherClubs, standings,
} from './state.js';
import { launchStone, stepPhysics, stepShards, spawnShards, anyMoving } from './physics.js';
import { planAiShot } from './ai.js';
import { attachInput } from './input.js';
import { render } from './render.js';

const canvas = document.getElementById('ice');
const ctx = canvas.getContext('2d');
let state = createChampionship();
let chargeTime = 0;
let endTimer = 0;

function setMessage(msg) { state.message = msg; }

function startEnd() {
  state.opponent = opponentForEnd(state.end);
  state.stones = [];
  state.shards = [];
  state.trail = [];
  state.thrown = { garuda: 0, opp: 0 };
  state.power = 0;
  state.banner = '';
  // Non-hammer throws first; hammer club throws the last stone of the end.
  state.turn = state.hammer === 'garuda' ? state.opponent : 'garuda';
  const opp = clubById(state.opponent);
  setMessage(state.turn === 'garuda'
    ? `END ${state.end} vs ${opp.name} — YOU THROW FIRST. DRAW OR DESTROY?`
    : `END ${state.end} vs ${opp.name} — ${opp.skip} THROWS FIRST (${opp.trait}).`);
  state.phase = state.turn === 'garuda' ? 'aim' : 'aiWait';
  state.aiTimer = 1.0;
}

function throwStone(team, plan) {
  const stone = makeStone(team, SHEET.centreX, SHEET.hackY);
  stone.thrownBy = team;
  stone.justThrown = true;
  launchStone(stone, plan.aimX, plan.power, plan.curl, plan.mode);
  state.stones.push(stone);
  state.thrown[team === 'garuda' ? 'garuda' : 'opp'] += 1;
  state.trail = [{ x: SHEET.centreX, y: SHEET.hackY - 10 }];
  state.sweeping = team !== 'garuda'; // AI sweepers always brush the path
  state.phase = 'run';
  state.settleTimer = 0;
  if (plan.label) setMessage(plan.label);
  return stone;
}

function finishEnd() {
  const result = countEnd(state.stones, state.opponent);
  const opp = clubById(state.opponent);
  state.table.garuda.points += result.garuda;
  state.table[state.opponent].points += result.opp;
  if (result.garuda > 0) state.table.garuda.endsWon += 1;
  if (result.opp > 0) state.table[state.opponent].endsWon += 1;
  state.history.push({ end: state.end, garuda: result.garuda, opp: result.opp, opponent: state.opponent });
  simulateOtherClubs(state);
  state.lastEndText = `END ${state.end}: GARUDA +${result.garuda} • ${opp.name} +${result.opp}`;
  // Hammer passes to the club that did not score; a blank end keeps it.
  if (result.shot === 'garuda') state.hammer = state.opponent;
  else if (result.shot === state.opponent) state.hammer = 'garuda';
  if (state.end >= ENDS_TOTAL) {
    state.champion = standings(state)[0].id;
    state.phase = 'champion';
    const champ = clubById(state.champion);
    state.banner = `${champ.name} CHAMPIONS\n24 ENDS • 384 STONES`;
    setMessage(`FINAL — ${champ.name} (${champ.skip}) TOP THE 6-CLUB TABLE. PRESS R TO PLAY AGAIN.`);
  } else {
    state.phase = 'endDone';
    endTimer = 3.0;
    setMessage(result.shot === null
      ? `END ${state.end} BLANK — NO SCORE, HAMMER STAYS.`
      : `END ${state.end} COUNTED: ${state.lastEndText}. NEXT END SOON…`);
  }
}

function afterThrowSettled() {
  for (const s of state.stones) s.justThrown = false;
  state.stones = state.stones.filter((s) => !s.out && !s.shattered);
  state.sweeping = false;
  state.power = 0;
  if (state.thrown.garuda >= 8 && state.thrown.opp >= 8) { finishEnd(); return; }
  state.turn = state.turn === 'garuda' ? state.opponent : 'garuda';
  const opp = clubById(state.opponent);
  if (state.turn === 'garuda') {
    state.phase = 'aim';
    setMessage(`YOUR STONE ${state.thrown.garuda + 1} OF 8 — DRAW TO SCORE, OR DESTROY AND SHATTER WITH IT?`);
  } else {
    state.phase = 'aiWait';
    state.aiTimer = 0.9;
    setMessage(`${opp.skip} (${opp.trait}) IS READING THE ICE…`);
  }
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'shatter') {
      const a = clubById(ev.by); const b = clubById(ev.victim);
      spawnShards(state, ev.x, ev.y, a.colour, b.colour);
      state.table[ev.by].destroyed += 1;
      state.banner = 'DESTROY CONNECTS!\nBOTH SHATTER';
      setTimeout(() => { if (!state.shotScene) state.banner = ''; }, 1600);
      setMessage(`${a.name} DESTROYED ${b.name}'S STONE — AND SHATTERED WITH IT. THE DILEMMA IS REAL.`);
    } else if (ev.type === 'guardSaved') {
      setMessage('FREE GUARD SAVED BY THE RULES — TOO EARLY TO DESTROY A GUARD.');
    } else if (ev.type === 'hogged') {
      setMessage('HOGGED! THE STONE NEVER CROSSED THE HOG LINE — REMOVED.');
    } else if (ev.type === 'hit') {
      setMessage('CONTACT! STONES CLASH IN THE HOUSE.');
    }
  }
}

function update(dt) {
  if (state.shotScene) return; // screenshot scenes are frozen tableaux
  stepShards(state, dt);

  if (state.phase === 'charge') {
    chargeTime += dt;
    state.power = Math.min(1, chargeTime / 1.15);
  } else if (state.phase === 'aiWait') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) throwStone(state.opponent, planAiShot(state));
  } else if (state.phase === 'run') {
    const steps = 3;
    for (let i = 0; i < steps; i++) handleEvents(stepPhysics(state, dt / steps));
    const runner = state.stones.find((s) => s.moving && s.justThrown);
    if (runner && state.sweeping) {
      state.trail.push({ x: runner.x, y: runner.y + 18 });
      if (state.trail.length > 220) state.trail.shift();
    }
    if (!anyMoving(state)) {
      state.settleTimer += dt;
      if (state.settleTimer > 0.45) afterThrowSettled();
    } else state.settleTimer = 0;
  } else if (state.phase === 'endDone') {
    endTimer -= dt;
    if (endTimer <= 0) { state.end += 1; startEnd(); }
  }
}

// ---- player intents -------------------------------------------------------
const handlers = {
  onAim(x) {
    if (state.phase === 'aim' || state.phase === 'charge') {
      state.aimX = Math.max(SHEET.left + 30, Math.min(SHEET.right - 30, x));
    }
  },
  onPress(x, y) {
    if (state.phase === 'run') { state.sweeping = true; return; }
    if (state.phase === 'endDone') { state.end += 1; startEnd(); return; }
    if (state.phase !== 'aim' || state.turn !== 'garuda') return;
    // Giant DRAW / DESTROY buttons on the right panel.
    if (y >= 300 && y <= 392 && x >= 852 && x <= 1050) { state.mode = 'draw'; return; }
    if (y >= 300 && y <= 392 && x >= 1064 && x <= 1262) { state.mode = 'destroy'; return; }
    state.phase = 'charge';
    chargeTime = 0;
    state.power = 0;
  },
  onRelease() {
    if (state.phase === 'run' && state.turn === 'garuda') state.sweeping = false;
    if (state.phase !== 'charge') return;
    const power = Math.max(0.16, state.power);
    throwStone('garuda', {
      aimX: state.aimX, power, curl: state.curlInput, mode: state.mode,
      label: state.mode === 'destroy'
        ? 'YOU CALL DESTROY — CONNECT AND BOTH STONES SHATTER!'
        : 'YOU DRAW — SCORE, AND BECOME THE TARGET.',
    });
    if (state.mode === 'draw') state.table.garuda.drawn += 1;
  },
  onCurl(dir) {
    state.curlInput = state.curlInput === dir ? 0 : dir;
  },
  onToggleMode() {
    state.mode = state.mode === 'draw' ? 'destroy' : 'draw';
    setMessage(state.mode === 'destroy'
      ? 'DESTROY ARMED — HIT THEIR STONE HARD AND BOTH SHATTER.'
      : 'DRAW SELECTED — TUCK IT INTO THE HOUSE AND SCORE.');
  },
  onSweep(on) {
    if (state.phase === 'run' && state.turn === 'garuda') state.sweeping = on;
  },
  onRestart() {
    state = createChampionship();
    startEnd();
  },
  onConfirm() {
    if (state.phase === 'endDone') { state.end += 1; startEnd(); }
  },
};
attachInput(canvas, VIEW, handlers);

// ---- screenshot scenes (?shot=hero|gameplay|action|consequence) ----------
function trailTo(x, y, bow = 40) {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const px = SHEET.centreX + (x - SHEET.centreX) * t + Math.sin(t * Math.PI) * bow;
    const py = (SHEET.hackY - 8) + (y - SHEET.hackY + 8) * t;
    pts.push({ x: px, y: py });
  }
  return pts;
}

function place(team, x, y) {
  const s = makeStone(team, x, y);
  s.crossedHog = true;
  state.stones.push(s);
  return s;
}

function setTable(points) {
  for (const club of CLUBS) {
    state.table[club.id].points = points[club.id] ?? 0;
    state.table[club.id].endsWon = Math.round((points[club.id] ?? 0) / 2);
  }
}

function buildShotScene(name) {
  state = createChampionship(777);
  state.shotScene = name;
  // Finished ends behind the scene, so the stones-thrown counter is honest:
  // end 13 means 12 full ends (192 stones) already thrown, and so on.
  const sceneEnd = { hero: 1, gameplay: 13, action: 18, consequence: 24 }[name];
  for (let e = 1; e < sceneEnd; e++) {
    state.history.push({ end: e, garuda: 0, opp: 0, opponent: opponentForEnd(e) });
  }
  const cx = SHEET.centreX; const ty = SHEET.teeY;

  if (name === 'hero') {
    state.end = 1; state.opponent = 'viking'; state.hammer = 'garuda';
    setTable({});
    state.thrown = { garuda: 3, opp: 3 };
    place('garuda', cx - 18, ty + 8); place('garuda', cx + 44, ty + 138); place('garuda', cx - 66, ty + 52);
    place('viking', cx + 30, ty - 26); place('viking', cx - 40, ty + 112); place('viking', cx + 72, ty + 34);
    state.trail = trailTo(cx - 18, ty + 26, 34);
    state.mode = 'draw'; state.power = 0.55; state.phase = 'aim'; state.aimX = cx - 10;
    state.banner = '24 ENDS • 6 CLUBS\n384 STONES — ONE DILEMMA';
    setMessage('END 1 vs VIKING — DRAW TO SCORE, OR DESTROY AND SHATTER WITH IT?');
  } else if (name === 'gameplay') {
    state.end = 13; state.opponent = 'maple'; state.hammer = 'maple';
    setTable({ garuda: 9, maple: 8, viking: 7, sakura: 8, alpine: 6, highland: 5 });
    state.thrown = { garuda: 8, opp: 7 };
    const spots = [
      ['garuda', -14, 6], ['maple', 26, -18], ['garuda', 52, 40], ['maple', -58, 30],
      ['garuda', -34, 128], ['maple', 18, 104], ['garuda', 76, -34], ['maple', -84, -8],
      ['garuda', 8, 66], ['maple', -22, 168], ['garuda', 96, 84], ['maple', 64, 140],
      ['garuda', -96, 96], ['maple', -6, -62], ['garuda', 40, -70],
    ];
    for (const [team, dx, dy] of spots) place(team, cx + dx, ty + dy);
    state.trail = trailTo(cx - 14, ty + 24, -46);
    state.mode = 'draw'; state.power = 0.62; state.phase = 'run'; state.turn = 'maple';
    state.lastEndText = 'END 12: GARUDA +2 • MAPLE +0';
    setMessage('END 13 — 15 STONES DOWN, HOUSE PACKED. JUNE HOLDS THE HAMMER FOR THE LAST STONE.');
  } else if (name === 'action') {
    state.end = 18; state.opponent = 'viking'; state.hammer = 'garuda';
    setTable({ garuda: 12, viking: 11, maple: 10, sakura: 9, alpine: 8, highland: 7 });
    state.thrown = { garuda: 7, opp: 7 };
    const spots = [
      ['garuda', -64, 44], ['viking', 58, 30], ['garuda', 30, 128], ['viking', -36, 112],
      ['garuda', 84, -28], ['viking', -88, -16], ['garuda', -12, 76], ['viking', 96, 92],
      ['garuda', 66, 150], ['viking', -70, 158],
    ];
    for (const [team, dx, dy] of spots) place(team, cx + dx, ty + dy);
    // The two shattered stones at the button: shards frozen mid-burst.
    spawnShards(state, cx + 4, ty - 4, clubById('garuda').colour, clubById('viking').colour);
    for (const p of state.shards) { p.life = 2; p.x += p.vx * 0.22; p.y += p.vy * 0.22; }
    state.trail = trailTo(cx + 4, ty + 16, 22);
    state.mode = 'destroy'; state.power = 0.94; state.phase = 'run'; state.turn = 'garuda';
    state.banner = 'DESTROY CONNECTS!\nBOTH SHATTER';
    state.lastEndText = 'END 17: GARUDA +1 • VIKING +0';
    setMessage('END 18 — BJORN\'S SHOT STONE DESTROYED. YOURS SHATTERED WITH IT. WORTH IT?');
  } else if (name === 'consequence') {
    state.end = 24; state.opponent = 'highland'; state.hammer = 'garuda';
    setTable({ garuda: 17, viking: 14, maple: 13, sakura: 12, highland: 10, alpine: 9 });
    state.thrown = { garuda: 8, opp: 8 };
    const spots = [
      ['garuda', -10, 2], ['garuda', 34, 26], ['highland', -48, -20], ['garuda', 62, -36],
      ['highland', 20, 72], ['garuda', -58, 58], ['highland', 88, 40], ['garuda', -24, 118],
      ['highland', 52, 124], ['garuda', 6, -58], ['highland', -92, 22], ['garuda', 96, 96],
    ];
    for (const [team, dx, dy] of spots) place(team, cx + dx, ty + dy);
    state.trail = trailTo(cx - 10, ty + 20, -30);
    state.mode = 'draw'; state.power = 0.58; state.phase = 'champion'; state.champion = 'garuda';
    state.banner = 'GARUDA CHAMPIONS\n24 ENDS • 384 STONES';
    state.lastEndText = 'END 24: GARUDA +3 • HIGHLAND +0';
    setMessage('FINAL — GARUDA TOP THE 6-CLUB TABLE AFTER 384 STONES. DRAWN, DESTROYED, CHAMPIONS.');
  }
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot && ['hero', 'gameplay', 'action', 'consequence'].includes(shot)) buildShotScene(shot);
else startEnd();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__drawOrDestroy = () => state;
