// physics.js — stone motion: friction, curl, sweeping, collisions, shatter.
// Pure simulation step over the state object; rendering reads the result.

import { SHEET, inFreeGuardZone } from './state.js';

const FRICTION = 300;         // px/s^2 on clean ice (tuned by full-championship sim)
const SWEPT_FRICTION = 262;   // sweeping polishes the path: stone runs farther
const CURL_ACCEL = 34;        // lateral px/s^2 at full curl, scaled by speed
const RESTITUTION = 0.92;
const SHATTER_SPEED = 150;    // closing speed at which DESTROY connects

// Launch a stone from the hack toward aimX with the given power (0..1).
// Power is tuned so a full-power draw reaches the back of the house and a
// destroy shot arrives hot enough to shatter.
export function launchStone(stone, aimX, power, curl, mode) {
  const dx = aimX - SHEET.centreX;
  const speed = 240 + power * 460;            // 240..700 px/s; ~0.52 draws to the button
  const len = Math.hypot(dx, SHEET.hackY - SHEET.teeY);
  stone.x = SHEET.centreX;
  stone.y = SHEET.hackY;
  stone.vx = (dx / len) * speed;
  stone.vy = (-(SHEET.hackY - SHEET.teeY) / len) * speed;
  stone.curl = curl;
  stone.mode = mode;
  stone.moving = true;
  stone.crossedHog = false;
  return stone;
}

export function anyMoving(state) {
  return state.stones.some((s) => s.moving && !s.shattered);
}

// Advance every stone by dt seconds. Returns events for messages/particles:
// [{type:'shatter', x, y, by, victim}, {type:'guardSaved', x, y}, ...]
export function stepPhysics(state, dt) {
  const events = [];
  const live = state.stones.filter((s) => !s.shattered);

  for (const s of live) {
    if (!s.moving) continue;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed < 4) { s.vx = 0; s.vy = 0; s.moving = false; continue; }

    // Curl bends the path sideways, stronger as the stone slows (real ice
    // behaviour, exaggerated so the player can feel A/D).
    const curlForce = s.curl * CURL_ACCEL * Math.min(1, 220 / Math.max(speed, 60));
    s.vx += curlForce * dt;

    const friction = state.sweeping && s.thrownBy === state.turn ? SWEPT_FRICTION : FRICTION;
    const decel = Math.min(speed, friction * dt);
    s.vx -= (s.vx / speed) * decel;
    s.vy -= (s.vy / speed) * decel;

    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.y < SHEET.hogY) s.crossedHog = true;

    // Side boards bounce; the back line and side gutters remove the stone.
    if (s.x < SHEET.left + SHEET.stoneR) { s.x = SHEET.left + SHEET.stoneR; s.vx = Math.abs(s.vx) * 0.55; }
    if (s.x > SHEET.right - SHEET.stoneR) { s.x = SHEET.right - SHEET.stoneR; s.vx = -Math.abs(s.vx) * 0.55; }
    if (s.y < SHEET.backY - 30 || s.y > SHEET.bottom + 40) {
      s.moving = false; s.out = true; s.vx = 0; s.vy = 0;
      events.push({ type: 'out', stone: s });
    }
  }

  // Pairwise collisions, equal mass.
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i]; const b = live[j];
      if (a.shattered || b.shattered || a.out || b.out) continue;
      const dx = b.x - a.x; const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = SHEET.stoneR * 2;
      if (dist === 0 || dist >= minDist) continue;

      const nx = dx / dist; const ny = dy / dist;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;

      // THE DILEMMA: a DESTROY stone that connects hard shatters BOTH
      // stones — unless the victim is a protected free guard early in the
      // end (first four stones), which the rules save.
      const attacker = a.moving && a.mode === 'destroy' ? a : (b.moving && b.mode === 'destroy' ? b : null);
      const victim = attacker === a ? b : a;
      const stonesThrown = state.thrown.garuda + state.thrown.opp;
      if (attacker && victim.team !== attacker.team && closing > SHATTER_SPEED) {
        if (stonesThrown <= 4 && inFreeGuardZone(victim)) {
          events.push({ type: 'guardSaved', x: victim.x, y: victim.y });
        } else {
          attacker.shattered = true; attacker.moving = false;
          victim.shattered = true; victim.moving = false;
          events.push({
            type: 'shatter', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
            by: attacker.team, victim: victim.team,
          });
          continue;
        }
      }

      // Ordinary elastic hit: separate, then swap the normal components.
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      if (closing > 0) {
        const impulse = closing * RESTITUTION;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.moving = Math.hypot(a.vx, a.vy) >= 4;
        b.moving = Math.hypot(b.vx, b.vy) >= 4;
        if (closing > 90) events.push({ type: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
  }

  // Hog-line rule: a thrown stone that stops short of the hog line (and was
  // never knocked there) is removed. Guards must cross to count.
  for (const s of live) {
    if (!s.moving && !s.shattered && !s.out && s.justThrown && !s.crossedHog && s.y > SHEET.hogY) {
      s.out = true;
      events.push({ type: 'hogged', stone: s });
    }
  }
  return events;
}

// Spawn granite shards where two stones shattered.
export function spawnShards(state, x, y, colourA, colourB) {
  for (let i = 0; i < 42; i++) {
    const angle = state.rng() * Math.PI * 2;
    const speed = 40 + state.rng() * 260;
    state.shards.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      size: 2 + state.rng() * 7,
      life: 0.9 + state.rng() * 0.9,
      colour: i % 2 === 0 ? colourA : colourB,
      spin: state.rng() * Math.PI,
    });
  }
}

export function stepShards(state, dt) {
  for (const p of state.shards) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 190 * dt; // shards arc and settle on the ice
    p.vx *= 0.985;
    p.spin += dt * 6;
  }
  state.shards = state.shards.filter((p) => p.life > 0);
}
