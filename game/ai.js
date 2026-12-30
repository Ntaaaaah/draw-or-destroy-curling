// ai.js — opponent skip brains. Each club trait bends the same decision:
// draw to score, guard the house, or destroy the shot stone and shatter
// with it. Returns a shot plan {aimX, power, curl, mode, label}.

import { SHEET, clubById, distanceToButton, inHouse } from './state.js';

function bestStone(stones, team) {
  const inPlay = stones.filter((s) => s.team === team && !s.shattered && !s.out && inHouse(s));
  if (inPlay.length === 0) return null;
  return inPlay.sort((a, b) => distanceToButton(a) - distanceToButton(b))[0];
}

function guardStone(stones, team) {
  return stones.find((s) => s.team === team && !s.shattered && !s.out
    && !inHouse(s) && s.y > SHEET.teeY && s.y < SHEET.hogY
    && Math.abs(s.x - SHEET.centreX) < SHEET.houseR);
}

export function planAiShot(state) {
  const club = clubById(state.opponent);
  const rng = state.rng;
  const error = (1 - club.skill) * 46;          // aim error in px
  const jitter = () => (rng() * 2 - 1) * error;
  const myBest = bestStone(state.stones, club.id);
  const rivalBest = bestStone(state.stones, 'garuda');
  const thrown = state.thrown.garuda + state.thrown.opp;
  const lastStone = state.thrown.opp === 7;

  const drawPlan = (targetX, targetY, label) => {
    // Power from distance: hack-to-button is the reference draw.
    const dist = SHEET.hackY - targetY;
    const ref = SHEET.hackY - SHEET.teeY;
    const power = Math.max(0.12, Math.min(0.92, 0.52 * (dist / ref) + (rng() * 2 - 1) * 0.05));
    return { aimX: targetX + jitter(), power, curl: Math.round(rng() * 2 - 1), mode: 'draw', label };
  };

  // 1) Rival holds shot stone: destroy it if this skip's trait says so —
  //    knowing the AI stone shatters too. Draw masters rarely do.
  if (rivalBest && (!myBest || distanceToButton(rivalBest) < distanceToButton(myBest))) {
    const urge = club.destroyBias + (lastStone ? 0.25 : 0) + (thrown > 10 ? 0.1 : 0);
    if (rng() < urge) {
      return {
        aimX: rivalBest.x + jitter() * 0.7,
        power: 0.86 + rng() * 0.12,
        curl: 0,
        mode: 'destroy',
        label: `${club.skip} CALLS DESTROY — BOTH STONES SHATTER`,
      };
    }
    // Otherwise draw around it, to the other side of the button.
    const side = rivalBest.x <= SHEET.centreX ? 52 : -52;
    return drawPlan(SHEET.centreX + side, SHEET.teeY + 18, `${club.skip} DRAWS AROUND YOUR STONE`);
  }

  // 2) Guard-wall skips park a guard in front of the house early.
  if (club.trait === 'GUARD WALL' && thrown < 6 && !guardStone(state.stones, club.id) && rng() < 0.8) {
    return drawPlan(SHEET.centreX + jitter(), SHEET.teeY + 150, `${club.skip} BUILDS THE GUARD WALL`);
  }

  // 3) Hammer hunter plays patient: guard until the last stones, then draw.
  if (club.trait === 'HAMMER HUNTER' && state.hammer === club.id && thrown < 8 && rng() < 0.6) {
    return drawPlan(SHEET.centreX + (rng() < 0.5 ? -46 : 46), SHEET.teeY + 132,
      `${club.skip} WAITS WITH THE HAMMER`);
  }

  // 4) Curl artist bends it in from wide; everyone else draws to the button,
  //    or tucks behind their own guard if they have one.
  const myGuard = guardStone(state.stones, club.id);
  if (myGuard && rng() < 0.65) {
    return drawPlan(myGuard.x, SHEET.teeY + 6, `${club.skip} TUCKS BEHIND THE GUARD`);
  }
  if (club.trait === 'CURL ARTIST') {
    const plan = drawPlan(SHEET.centreX + (rng() < 0.5 ? -78 : 78), SHEET.teeY - 6,
      `${club.skip} CURLS IT IN FROM WIDE`);
    plan.curl = plan.aimX < SHEET.centreX ? 1 : -1;
    return plan;
  }
  return drawPlan(SHEET.centreX + jitter() * 0.6, SHEET.teeY + (rng() * 36 - 10),
    `${club.skip} DRAWS TO THE BUTTON`);
}
