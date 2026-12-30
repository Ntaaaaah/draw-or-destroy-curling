# DRAW or DESTROY — 24 Ends, 6 Clubs, 384 Stones

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Ntaaaaah/draw-or-destroy-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Ntaaaaah/draw-or-destroy-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A full curling championship in one dilemma: **DRAW** to score and become the
target, or **DESTROY** to shatter the rival stone — and watch your own stone
shatter with it.

- 24 ends, 6 clubs with named skips and different AI traits, 8 stones per
  team per end: 384 stones thrown across the championship.
- Authentic sheet: hack, hog line, free-guard zone, house, button, hammer,
  curl, sweeping with a visible brush trail, end counting.
- Live standings for all 6 clubs and a top-4 bracket that seeds itself from
  the table as ends finish.
- Keyboard + mouse, fully offline static page, no network references.

## Play

Open `game/index.html` in a browser (or serve the folder). Aim with the
mouse, hold mouse / Space to charge power, release to throw. `A`/`D` set
curl, `X` toggles DRAW / DESTROY, hold `S` (or keep the mouse held) while
the stone runs to sweep it farther. `R` restarts the championship.

Screenshot scenes: `game/index.html?shot=hero|gameplay|action|consequence`.

## Entry

Bounty: https://make.fun/bounty/best-curling-game-20261228-2125

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `MAKEFUN_OUTPUT_DIR` (default `/output`) and writes
`dossier.json` with the vendored make.fun library:

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
