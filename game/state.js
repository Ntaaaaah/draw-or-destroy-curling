// state.js — championship data: clubs, sheet geometry, scoring, standings.
// No rendering, no input, no physics integration lives here.

export const VIEW = { w: 1280, h: 720 };

// The sheet is drawn vertically: hack at the bottom, house at the top.
export const SHEET = {
  left: 452, right: 828, top: 64, bottom: 692,
  centreX: 640,
  hackY: 648,
  hogY: 372,          // a stone that stops short of this line is removed
  guardTopY: 300,     // free-guard zone: hog line to the top of the house
  teeY: 196,          // centre of the house (the button)
  houseR: 104,        // outer ring radius; stones touching it can count
  stoneR: 15,
  backY: 78,          // stones sliding past this line leave play
};

export const ENDS_TOTAL = 24;
export const STONES_PER_TEAM = 8;
export const STONES_TOTAL = ENDS_TOTAL * STONES_PER_TEAM * 2; // 384

// Six clubs. The player skips Garuda; the other five rotate as the opponent
// and play simulated ends against each other for the same standings table.
// destroyBias is tuned by full-championship simulation: DESTROY must stay a
// real dilemma, not the default shot, so even Bjorn holds back sometimes.
export const CLUBS = [
  { id: 'garuda',   name: 'GARUDA',   skip: 'YOU',        trait: 'YOUR CALL',      colour: '#e63946', dark: '#8f1d2c', skill: 0.80, destroyBias: 0.45 },
  { id: 'viking',   name: 'VIKING',   skip: 'BJORN',      trait: 'DESTROYER',      colour: '#f4a261', dark: '#9a5a24', skill: 0.78, destroyBias: 0.60 },
  { id: 'maple',    name: 'MAPLE',    skip: 'JUNE',       trait: 'DRAW MASTER',    colour: '#2a9d8f', dark: '#14554c', skill: 0.84, destroyBias: 0.08 },
  { id: 'alpine',   name: 'ALPINE',   skip: 'LUKAS',      trait: 'GUARD WALL',     colour: '#4361ee', dark: '#22337e', skill: 0.76, destroyBias: 0.18 },
  { id: 'sakura',   name: 'SAKURA',   skip: 'YUKI',       trait: 'CURL ARTIST',    colour: '#ef6f9c', dark: '#93355a', skill: 0.82, destroyBias: 0.22 },
  { id: 'highland', name: 'HIGHLAND', skip: 'FIONA',      trait: 'HAMMER HUNTER',  colour: '#7b5ea7', dark: '#453063', skill: 0.79, destroyBias: 0.38 },
];

// Small deterministic RNG so simulated ends and shot scenes are stable.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

let nextStoneId = 1;
export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    curl: 0, mode: 'draw', moving: false, shattered: false, thrownBy: team,
  };
}

export function createChampionship(seed = 20261228) {
  const rng = makeRng(seed);
  const table = {};
  for (const club of CLUBS) table[club.id] = { points: 0, endsWon: 0, destroyed: 0, drawn: 0 };
  return {
    rng,
    end: 1,
    hammer: 'garuda',           // Garuda throws last in end 1
    opponent: opponentForEnd(1),
    stones: [],                 // stones currently on the sheet
    thrown: { garuda: 0, opp: 0 },
    turn: 'garuda',             // club id to throw next ('garuda' or opponent id)
    phase: 'aim',               // aim | charge | run | aiWait | endDone | champion
    aimX: SHEET.centreX,
    power: 0,
    curlInput: 0,               // -1 left, 0 straight, +1 right
    mode: 'draw',               // player's chosen shot: draw | destroy
    sweeping: false,
    trail: [],                  // brush-trail points {x, y, w}
    shards: [],                 // shatter particles
    message: 'END 1 — DRAW TO SCORE, OR DESTROY AND SHATTER WITH IT',
    lastEndText: '',
    table,
    history: [],                // {end, garuda, opp, opponent} per finished end
    champion: null,
    shotScene: null,
    banner: '',
    aiTimer: 0,
    settleTimer: 0,
  };
}

// Opponents rotate through the other five clubs, end after end.
export function opponentForEnd(end) {
  return CLUBS[1 + ((end - 1) % 5)].id;
}

export function clubById(id) {
  return CLUBS.find((c) => c.id === id);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.centreX, stone.y - SHEET.teeY);
}

export function inHouse(stone) {
  return distanceToButton(stone) <= SHEET.houseR + SHEET.stoneR;
}

export function inFreeGuardZone(stone) {
  return !inHouse(stone) && stone.y >= SHEET.guardTopY && stone.y <= SHEET.hogY
    && Math.abs(stone.x - SHEET.centreX) <= SHEET.houseR;
}

// Counting: the club with the stone closest to the button scores one for
// every stone nearer than the opponent's best. Blank end scores nothing.
export function countEnd(stones, opponentId) {
  const live = stones.filter((s) => !s.shattered && inHouse(s));
  const mine = live.filter((s) => s.team === 'garuda').map(distanceToButton).sort((a, b) => a - b);
  const theirs = live.filter((s) => s.team === opponentId).map(distanceToButton).sort((a, b) => a - b);
  if (mine.length === 0 && theirs.length === 0) return { garuda: 0, opp: 0, shot: null };
  if (theirs.length === 0) return { garuda: mine.length, opp: 0, shot: 'garuda' };
  if (mine.length === 0) return { garuda: 0, opp: theirs.length, shot: opponentId };
  if (mine[0] < theirs[0]) return { garuda: mine.filter((d) => d < theirs[0]).length, opp: 0, shot: 'garuda' };
  return { garuda: 0, opp: theirs.filter((d) => d < mine[0]).length, shot: opponentId };
}

// After each real end, the four clubs not on this sheet play two simulated
// ends, so the 6-club table and the top-4 bracket keep moving for real.
export function simulateOtherClubs(state) {
  const idle = CLUBS.filter((c) => c.id !== 'garuda' && c.id !== state.opponent);
  for (let i = 0; i + 1 < idle.length; i += 2) {
    const a = idle[i]; const b = idle[i + 1];
    const roll = state.rng();
    const pts = 1 + Math.floor(state.rng() * 3); // 1..3
    const winner = roll < a.skill / (a.skill + b.skill) ? a : b;
    state.table[winner.id].points += pts;
    state.table[winner.id].endsWon += 1;
  }
}

export function standings(state) {
  return [...CLUBS].sort((a, b) => {
    const ta = state.table[a.id]; const tb = state.table[b.id];
    return (tb.points - ta.points) || (tb.endsWon - ta.endsWon)
      || (a.id === 'garuda' ? -1 : b.id === 'garuda' ? 1 : a.name.localeCompare(b.name));
  });
}

// Top-4 bracket seeded from the live table: 1v4 and 2v3.
export function bracket(state) {
  const top = standings(state).slice(0, 4);
  return { semiA: [top[0], top[3]], semiB: [top[1], top[2]], top };
}

export function stonesLeft(state, team) {
  const key = team === 'garuda' ? 'garuda' : 'opp';
  return STONES_PER_TEAM - state.thrown[key];
}

export function totalStonesThrown(state) {
  const finished = state.history.length * STONES_PER_TEAM * 2;
  return finished + state.thrown.garuda + state.thrown.opp;
}
