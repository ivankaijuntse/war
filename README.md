# war

A tiny dependency-free browser game: miners dig gold, gold buys soldiers,
soldiers fight enemy forces and knock down the enemy castle.

**Play:** https://ivankaijuntse.github.io/war/ (once GitHub Pages is enabled
for this repo: Settings → Pages → deploy from `main`, root). Or just open
`index.html` in a browser — no build step, no dependencies.

## How to play

- ⛏ **Miners** produce gold over time. Each extra miner costs more than the last.
- 🗡 **Knife soldiers** (30 gold) are tough melee fighters.
- 🏹 **Bow soldiers** (50 gold) shoot from far away but have less health.
- Enemy soldiers march on your castle and grow stronger over time.
  Killing one earns a small gold bounty.
- **Win:** destroy the enemy castle. **Lose:** your castle falls.
- Buttons or keys `1` / `2` / `3` buy a miner / knife / bow soldier.
  Pause and Restart are on screen. Progress auto-saves in `localStorage`.

Weapon progression (axe, pistol, machine gun, rifle, assault rifle) and
people upgrades are planned follow-ups.

## Develop

- `index.html` — page, HUD, and controls.
- `game.js` — game logic (exported for Node tests) plus the canvas UI.
- `tests/game.test.js` — economy, combat, win/lose, scaling, and save tests.

Run tests with:

```sh
node --test
```

CI (`.github/workflows/ci.yml`) runs the same tests on every push and PR.

## People upgrades

Two global upgrade tracks (buttons or keys `4` / `5`), each capped at level 5
so they cannot snowball forever. Buttons show the current level, the next
level's effect, and its gold cost before you buy; upgraded people are drawn
bigger with a gold ring and a level badge.

- ⛏⬆ **Upgrade miners** — +25% gold income per level (level 5: +125%).
  Costs 80 / 160 / 320 / 640 / 1280 gold.
- ⚔️⬆ **Upgrade soldiers** — +15% HP and damage per level (level 5: +75%)
  for every soldier type, existing and newly bought; wounded soldiers heal
  by the max-HP gain. Costs 75 / 150 / 300 / 600 / 1200 gold.

Enemy people do not upgrade; enemy strength comes from the time scaling.
Upgrade levels auto-save with the rest of the game, and older saves load at
level 0.
