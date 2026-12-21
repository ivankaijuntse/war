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
