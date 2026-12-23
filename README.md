# War

A tiny real-time strategy game in your browser: miners dig gold, gold buys
soldiers, and your soldiers march on the enemy castle while enemy forces
march on yours. Destroy the enemy castle to win; if yours falls, you lose.
A game lasts about 3–5 minutes if you keep progressing — turtle too long
and the enemy outscales you.

**▶ Play: https://ivankaijuntse.github.io/war/**

No install, no account. Progress auto-saves in the browser.

## How to play

You start with one miner and 60 gold. Your castle has 3000 HP, the enemy
castle 3800 HP and a guarding turret, so an early rush won't end the game.

1. **Buy miners** (`1`) — each miner digs 2 gold/second, and each extra
   miner costs more than the last. Economy first: a handful of miners
   funds everything else.
2. **Buy soldiers** (`2`–`8`) — they march on the enemy castle on their
   own, fighting whatever they meet. Killing an enemy earns a gold bounty.
3. **Unlock stronger weapons** in order (see below), and **upgrade your
   people** (`9` / `0`) as gold allows.
4. **Break the castle.** Its turret respawns and splashes clustered
   attackers, and fortifications take reduced melee damage — bring ranged
   weapons, not a pure knife blob.

Enemy soldiers march on your castle and grow stronger over time: raiders
from the start, archers from 1:00, brutes from 2:30, and gunners from
4:00. The first enemy arrives at 12 seconds, so the opening is forgiving
while you set up miners. Your units are blue; enemy units are
red/orange/purple with HP bars, and the canvas shows elapsed time and
current enemy strength.

### Soldiers and weapon progression

Knife and bow soldiers are available from the start. Five more weapons
are earned in order, each unlocked once for gold — the same button/key
then buys that soldier. Locked weapons stay visible with their unlock
requirement, and a weapon can only be unlocked after the previous one.

| Key | Soldier | Unlock | Cost | HP | Damage | Range | Cooldown | Role |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `2` | 🗡 Knife | — | 30 | 65 | 9 | 22 | 0.8s | tough melee |
| `3` | 🏹 Bow | — | 50 | 42 | 7 | 130 | 1.2s | ranged |
| `4` | 🪓 Axe | 75 | 60 | 95 | 18 | 22 | 1.1s | heavy melee |
| `5` | 🔫 Pistol | 150 | 45 | 40 | 6 | 110 | 0.5s | cheap, fast ranged |
| `6` | 💥 Machine gun | 300 | 110 | 48 | 3 | 120 | 0.18s | rapid, low damage |
| `7` | 🎯 Rifle | 500 | 120 | 38 | 26 | 230 | 2.2s | longest range, slow, heavy |
| `8` | ⚡ Assault rifle | 800 | 160 | 60 | 7 | 150 | 0.35s | balanced rapid |

### Upgrades

Two global upgrade tracks, each capped at level 5. Buttons show the
current level, the next level's effect, and its gold cost before you buy;
upgraded people are drawn bigger with a gold ring and a level badge.

- ⛏⬆ **Upgrade miners** (`9`) — +25% gold income per level (level 5:
  +125%). Costs 80 / 160 / 320 / 640 / 1280 gold.
- ⚔️⬆ **Upgrade soldiers** (`0`) — +15% HP and damage per level (level 5:
  +75%) for every soldier type, existing and newly bought; wounded
  soldiers heal by the max-HP gain. Costs 75 / 150 / 300 / 600 / 1200 gold.

### Controls

- `1` — buy a miner. `2`–`8` — buy/unlock soldiers (knife, bow, axe,
  pistol, machine gun, rifle, assault rifle). `9` / `0` — upgrade
  miners / soldiers. Every action also has an on-screen button.
- **Pause** and **Restart** are on screen.
- The **GitHub** link in the top-right corner opens the source repository
  in a new tab.
- Progress auto-saves in `localStorage`, including unlocks and upgrade
  levels.

## Running it yourself

Plain HTML and JavaScript — no build step, no dependencies. Open
`index.html` in a browser, or serve the folder with any static host.
The live site is GitHub Pages serving the `main` branch root.

Contributors and agents: see `NOTES.md` for the code map, balance and
scaling numbers, test setup, and workflow rules.
