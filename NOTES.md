# NOTES.md

Internal/operational notes for War. `README.md` is written for outside
readers (what the game is, how to play, controls, features, play link);
this file holds the developer and balance detail.

Standing rule for every agent: **after every change — code, behavior,
balance, docs, or deployment — update the context files (`NOTES.md`, plus
`README.md` when player-facing behavior changes) in the same commit/PR**,
in the reference sections, not just a recent-work entry. Other agents
start cold from this repo, so what you learned belongs here.

## Code map

- `index.html` — page, HUD, and controls; the header's top-right
  "GitHub ↗" link opens https://github.com/ivankaijuntse/war in a new tab
  (board #362).
- `game.js` — game logic (pure helpers exported for Node tests) plus the
  canvas UI, guarded so Node can require the file without a DOM.
- `tests/game.test.js` — economy, combat, win/lose, scaling, and save
  tests.
- `tests/simulation.test.js` — deterministic invariant simulations
  (see below).

War is dependency-free with no build step, deployed to GitHub Pages at
https://ivankaijuntse.github.io/war/ from the `main` branch root.

## Save compatibility

Progress auto-saves in `localStorage`, including weapon unlocks and
people-upgrade levels. Saves from before weapon progression load with
knife/bow only; saves from before people upgrades load at level 0. Enemy
people do not upgrade; enemy strength comes from the time scaling below.
The soldier upgrade multiplier applies to all seven soldier types,
including newly unlocked weapons.

## Migrated from README (2026-12-23, board #352)

README.md was rewritten for outside readers; the internal sections below
were moved here verbatim so nothing was lost (develop/test setup, enemy
scaling and pacing detail, invariant simulation checks). The stale
"once GitHub Pages is enabled" wording was dropped from the README after
live-checking https://ivankaijuntse.github.io/war/ (HTTP 200), and the
soldier/upgrade numbers were re-verified against `game.js` (`CONFIG`).
Recent work: docs-only change, no code or save format touched.

## Develop

- `index.html` — page, HUD, and controls.
- `game.js` — game logic (exported for Node tests) plus the canvas UI.
- `tests/game.test.js` — economy, combat, win/lose, scaling, and save tests.

Run tests with:

```sh
node --test
```

CI (`.github/workflows/ci.yml`) runs the same tests on every push and PR.

## Enemy scaling and castle defense

The enemy side is a real opponent with a clock. Target game length is
**3–5 minutes** for a player who keeps progressing. Simulated pacing
(headless, deterministic): greedy economy (10 miners, then knives) wins in
~3:00; a weapon-progression run reaches machine guns and nearly breaks the
castle by ~5:00; weak economy (≤6 miners) is overrun around 4:00; doing
nothing or turtling on miners only loses at ~1:55.

- **Composition:** raiders (`e`, melee) from the start, archers (`a`,
  ranged) from 1:00, brutes (`B`, tanky melee) from 2:30, gunners (`g`,
  rapid ranged) from 4:00 — mirroring your weapon progression. First enemy
  arrives at 12s so the opening is forgiving while you set up miners.
- **Castle defense:** the enemy castle (3800 HP vs your 3000) is guarded by
  a respawning turret (`T`, 25s respawn) with splash damage against
  clustered attackers. Fortifications take reduced melee damage (turret
  35%, castle 50%), so breaking the defense wants ranged weapons, not a
  pure knife blob.
- **Anti-stalemate:** enemy strength grows quadratically after 6:00,
  outrunning the capped soldier upgrades — turtling forever loses.
- Kill bounties scale with enemy strength (capped at 3x base).

| Time | Enemy strength | Spawn interval | Squad | 6 miners income | 10 miners income |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0:00 | x0.80 | 8.5s | 1 | 12 gold/s | 20 gold/s |
| 1:00 | x1.15 | 7.5s | 1 | 12 gold/s | 20 gold/s |
| 2:00 | x1.35 | 6.5s | 1 | 12 gold/s | 20 gold/s |
| 3:00 | x1.55 | 5.5s | 2 | 12 gold/s | 20 gold/s |
| 4:00 | x1.75 | 4.5s | 2 | 12 gold/s | 20 gold/s |
| 5:00 | x1.95 | 3.5s | 2 | 12 gold/s | 20 gold/s |
| 6:00 | x2.15 | 2.5s | 3 | 12 gold/s | 20 gold/s |
| 8:00 | x3.99 | 2.5s | 3 | 12 gold/s | 20 gold/s |

Soldier costs for reference: knife 30, bow 50, axe 60, pistol 45,
machine gun 110, rifle 120, assault rifle 160 gold (plus one-time unlocks).
The canvas shows elapsed time and current enemy strength; your units are
blue, enemy units are red/orange/purple with HP bars.

## Invariant simulation checks

`tests/simulation.test.js` runs deterministic, seeded, headless
battles/economy scenarios (idle, turtle, greedy economy, bow line, weapon
progression, upgrade-heavy, a 24-seed policy sweep, and late-game states
with full unlocks/upgrades) in CI on every push and PR. They assert
invariants only — no crash, no NaN/Infinity in gold/health/state,
gold/resources never negative, battles terminate within bounded steps
(win or lose), and upgrades/unlocks apply without corrupting state.
There are explicitly no balance or win-rate thresholds, so tuning never
creates snapshot/threshold upkeep. Run them with
`node --test tests/simulation.test.js` (a few seconds).
