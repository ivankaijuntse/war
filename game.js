"use strict";
/* War core: miners -> gold -> knife/bow soldiers -> enemy forces + castle.
   Pure logic is exported for Node tests; browser UI boots only with a DOM. */
const WORLD = { width: 1000, height: 420, playerCastleX: 70, enemyCastleX: 930 };
const CONFIG = {
  startGold: 60,
  minerBaseCost: 20, minerCostGrowth: 1.35, minerIncomePerSecond: 2,
  // Balance (#198): target a 3-5 minute game for a player who keeps
  // progressing (miners -> unlocks -> upgrades). The enemy castle is
  // tougher than the player's and defended by a respawning turret, so an
  // early knife rush cannot end the game in the first minute.
  castleHp: 3000, enemyCastleHp: 3800, enemyKillBounty: 5,
  soldiers: {
    knife: { label: "Knife soldier", icon: "🗡", letter: "K", cost: 30, hp: 65, damage: 9, range: 22, speed: 34, cooldown: 0.8 },
    bow: { label: "Bow soldier", icon: "🏹", letter: "B", cost: 50, hp: 42, damage: 7, range: 130, speed: 28, cooldown: 1.2 },
    axe: { label: "Axe soldier", icon: "🪓", letter: "A", cost: 60, hp: 95, damage: 18, range: 22, speed: 30, cooldown: 1.1, unlockCost: 75 },
    pistol: { label: "Pistol soldier", icon: "🔫", letter: "P", cost: 45, hp: 40, damage: 6, range: 110, speed: 32, cooldown: 0.5, unlockCost: 150 },
    machineGun: { label: "Machine gun soldier", icon: "💥", letter: "M", cost: 110, hp: 48, damage: 3, range: 120, speed: 26, cooldown: 0.18, unlockCost: 300 },
    rifle: { label: "Rifle soldier", icon: "🎯", letter: "R", cost: 120, hp: 38, damage: 26, range: 230, speed: 26, cooldown: 2.2, unlockCost: 500 },
    assaultRifle: { label: "Assault rifle soldier", icon: "⚡", letter: "S", cost: 160, hp: 60, damage: 7, range: 150, speed: 30, cooldown: 0.35, unlockCost: 800 },
  },
  enemy: { hp: 45, damage: 8, range: 22, speed: 27, cooldown: 0.9, firstSpawnAt: 12 },
  // Enemy composition (#198): raiders first (forgiving setup window), then
  // archers, brutes, and gunners join as the clock runs, mirroring the
  // player's weapon progression. Stats are pre-scale; enemyScale() applies.
  enemyTypes: {
    raider: { letter: "e", color: "#b71c1c", hp: 45, damage: 8, range: 22, speed: 27, cooldown: 0.9, bounty: 8 },
    archer: { letter: "a", color: "#e65100", hp: 32, damage: 6, range: 125, speed: 26, cooldown: 1.2, bounty: 10, from: 60 },
    brute: { letter: "B", color: "#6a1b9a", hp: 110, damage: 16, range: 24, speed: 20, cooldown: 1.3, bounty: 20, from: 150 },
    gunner: { letter: "g", color: "#880e4f", hp: 40, damage: 5, range: 135, speed: 28, cooldown: 0.4, bounty: 16, from: 240 },
  },
  // Enemy castle defense (#198): a stationary turret in front of the castle
  // that respawns after a delay, so assaults must bring ranged units or
  // numbers instead of trickling melee into the castle.
  turret: { letter: "T", color: "#4e342e", hp: 420, damage: 11, range: 200, speed: 0, cooldown: 0.8, bounty: 40, respawnAfter: 25 },
  maxEnemies: 60,
  // People upgrades (#199): two global tracks, capped so they cannot snowball
  // forever. Miner level adds +25% income per level; soldier level adds +15%
  // HP and damage per level to every player soldier type (generic stat path,
  // so future weapon types from #197 inherit it). Enemies do not upgrade;
  // their strength is #198's scaling, untouched here.
  upgrades: {
    miner: { label: "Miner upgrade", maxLevel: 5, baseCost: 80, costGrowth: 2, incomeBonusPerLevel: 0.25 },
    soldier: { label: "Soldier upgrade", maxLevel: 5, baseCost: 75, costGrowth: 2, statBonusPerLevel: 0.15 },
  },
};
function minerCost(miners) { return Math.ceil(CONFIG.minerBaseCost * Math.pow(CONFIG.minerCostGrowth, miners)); }
function soldierCost(type) { return CONFIG.soldiers[type] ? CONFIG.soldiers[type].cost : Infinity; }
function upgradeLevel(state, track) {
  const lvl = state && state.upgrades ? state.upgrades[track] : 0;
  return Number.isInteger(lvl) ? Math.min(CONFIG.upgrades[track].maxLevel, Math.max(0, lvl)) : 0;
}
function upgradeCost(track, level) {
  const cfg = CONFIG.upgrades[track];
  if (!cfg || level >= cfg.maxLevel) return Infinity;
  return Math.ceil(cfg.baseCost * Math.pow(cfg.costGrowth, level));
}
function minerIncomePerSecond(state) {
  const mult = 1 + CONFIG.upgrades.miner.incomeBonusPerLevel * upgradeLevel(state, "miner");
  return state.miners * CONFIG.minerIncomePerSecond * mult;
}
function soldierStatMultiplier(level) {
  return 1 + CONFIG.upgrades.soldier.statBonusPerLevel * Math.min(CONFIG.upgrades.soldier.maxLevel, Math.max(0, level || 0));
}
// Earnable weapons unlock in this order, each for a one-time gold cost;
// knife and bow are available from the start. Soldier upgrades apply to
// every type through makeUnit/buyUpgrade's generic stat path.
const WEAPON_ORDER = ["axe", "pistol", "machineGun", "rifle", "assaultRifle"];
function isUnlocked(state, type) {
  return !!CONFIG.soldiers[type] && (!CONFIG.soldiers[type].unlockCost || (state.unlocked || []).includes(type));
}
function unlockWeapon(state, type) {
  const def = CONFIG.soldiers[type];
  if (state.status !== "playing" || !def || !def.unlockCost || isUnlocked(state, type)) return false;
  const idx = WEAPON_ORDER.indexOf(type);
  if (idx > 0 && !isUnlocked(state, WEAPON_ORDER[idx - 1])) return false; // earn in order
  if (state.gold < def.unlockCost) return false;
  state.gold -= def.unlockCost;
  if (!Array.isArray(state.unlocked)) state.unlocked = [];
  state.unlocked.push(type);
  state.message = `${def.label} unlocked! Buy one for ${def.cost} gold.`;
  return true;
}
// Enemy strength curve (#198): weak during the first minute while the
// player sets up miners (0.8x -> 1.15x), then linear pressure, then a
// quadratic anti-stalemate term after 6 minutes so turtling forever loses
// even against maxed upgrades (which cap at +75% soldier stats).
function enemyScale(elapsed) {
  const t = Math.max(0, elapsed || 0);
  if (t < 60) return 0.8 + 0.35 * (t / 60);
  const late = Math.max(0, t - 360);
  return 1.15 + (t - 60) / 300 + (late / 100) * (late / 100);
}
function enemySpawnInterval(elapsed) {
  const t = Math.max(0, elapsed || 0);
  return Math.max(2.5, 8.5 - t / 60); // 8.5s early -> 2.5s floor from 6 min
}
// Squads grow as well as individual strength: 1 early, 2 from 3 min, 3 from 5.5 min.
function enemySquadSize(elapsed) { return elapsed >= 330 ? 3 : elapsed >= 180 ? 2 : 1; }
// Deterministic composition rotation (no RNG, so sims/tests reproduce):
// archers join at 60s, brutes at 150s, gunners at 240s.
function enemyTypeForSpawn(elapsed, count) {
  const pattern = elapsed >= 240 ? ["gunner", "raider", "archer", "brute", "raider", "gunner"]
    : elapsed >= 150 ? ["raider", "archer", "raider", "brute"]
    : elapsed >= 60 ? ["raider", "raider", "archer"]
    : ["raider"];
  return pattern[Math.abs(count | 0) % pattern.length];
}
let nextId = 1;
function makeUnit(side, type, x, lane, scale, level) {
  const base = side === "player" ? CONFIG.soldiers[type]
    : type === "turret" ? CONFIG.turret : (CONFIG.enemyTypes[type] || CONFIG.enemy);
  const lvl = side === "player" ? (level || 0) : 0;
  const mult = (scale || 1) * soldierStatMultiplier(lvl);
  const hp = Math.round(base.hp * mult);
  return { id: nextId++, side, type, x, lane, hp, maxHp: hp, level: lvl,
    baseHp: base.hp, baseDamage: base.damage,
    damage: Math.round(base.damage * mult), range: base.range,
    speed: base.speed, cooldown: base.cooldown, attackTimer: 0,
    bounty: base.bounty || CONFIG.enemyKillBounty };
}
function createGame() {
  return { gold: CONFIG.startGold, miners: 1, upgrades: { miner: 0, soldier: 0 },
    elapsed: 0, status: "playing",
    playerCastleHp: CONFIG.castleHp, enemyCastleHp: CONFIG.enemyCastleHp,
    units: [], unlocked: [], enemySpawnTimer: CONFIG.enemy.firstSpawnAt, laneCursor: 0,
    enemySpawnCount: 0, turretTimer: 0,
    kills: 0, message: "Buy miners for gold, then send soldiers at the enemy castle!" };
}
function buyMiner(state) {
  const cost = minerCost(state.miners);
  if (state.status !== "playing" || state.gold < cost) return false;
  state.gold -= cost; state.miners += 1; return true;
}
function buySoldier(state, type) {
  const cost = soldierCost(type);
  if (state.status !== "playing" || !isFinite(cost) || !isUnlocked(state, type) || state.gold < cost) return false;
  state.gold -= cost;
  state.laneCursor = (state.laneCursor + 1) % 5;
  state.units.push(makeUnit("player", type, WORLD.playerCastleX + 45, state.laneCursor, 1,
    upgradeLevel(state, "soldier")));
  return true;
}
function buyUpgrade(state, track) {
  const cfg = CONFIG.upgrades[track];
  if (!cfg || state.status !== "playing") return false;
  if (!state.upgrades) state.upgrades = { miner: 0, soldier: 0 };
  const level = upgradeLevel(state, track);
  const cost = upgradeCost(track, level);
  if (!isFinite(cost) || state.gold < cost) return false;
  state.gold -= cost;
  state.upgrades[track] = level + 1;
  if (track === "soldier") {
    // Existing soldiers level up too: recompute from base stats (generic over
    // type) and heal by the max-HP gain so the upgrade is visible at once.
    const mult = soldierStatMultiplier(level + 1);
    for (const unit of state.units) {
      if (unit.side !== "player" || unit.hp <= 0) continue;
      const newMaxHp = Math.round((unit.baseHp || unit.maxHp) * mult);
      unit.hp += Math.max(0, newMaxHp - unit.maxHp);
      unit.maxHp = newMaxHp;
      unit.damage = Math.round((unit.baseDamage || unit.damage) * mult);
      unit.level = level + 1;
    }
  }
  state.message = track === "miner"
    ? `⛏ Miners upgraded to level ${level + 1}: +${Math.round(cfg.incomeBonusPerLevel * (level + 1) * 100)}% gold income.`
    : `⚔️ Soldiers upgraded to level ${level + 1}: +${Math.round(cfg.statBonusPerLevel * (level + 1) * 100)}% HP and damage.`;
  return true;
}
function spawnEnemy(state, type) {
  state.laneCursor = (state.laneCursor + 1) % 5;
  const kind = type || enemyTypeForSpawn(state.elapsed, state.enemySpawnCount || 0);
  state.enemySpawnCount = (state.enemySpawnCount || 0) + 1;
  state.units.push(makeUnit("enemy", kind, WORLD.enemyCastleX - 45, state.laneCursor, enemyScale(state.elapsed)));
}
function spawnTurret(state) {
  // Slightly softer scaling than field units so a late assault can still
  // break through; it respawns on a timer after being destroyed.
  const turret = makeUnit("enemy", "turret", WORLD.enemyCastleX - 55, 2, 0.8 * enemyScale(state.elapsed));
  state.units.push(turret);
  return turret;
}
function nearestFoe(state, unit) {
  let best = null, bestDist = Infinity;
  for (const other of state.units) {
    if (other.side === unit.side || other.hp <= 0) continue;
    const d = Math.abs(other.x - unit.x);
    if (d < bestDist) { bestDist = d; best = other; }
  }
  return { foe: best, dist: bestDist };
}
function tick(state, dt) {
  if (state.status !== "playing" || !(dt > 0)) return state;
  dt = Math.min(dt, 0.1);
  state.elapsed += dt;
  state.gold += minerIncomePerSecond(state) * dt;
  state.enemySpawnTimer -= dt;
  if (state.enemySpawnTimer <= 0) {
    const alive = state.units.reduce((n, u) => n + (u.side === "enemy" && u.type !== "turret" ? 1 : 0), 0);
    const squad = Math.min(enemySquadSize(state.elapsed), Math.max(0, CONFIG.maxEnemies - alive));
    for (let i = 0; i < squad; i++) spawnEnemy(state);
    state.enemySpawnTimer = enemySpawnInterval(state.elapsed);
  }
  if (!state.units.some(u => u.type === "turret" && u.hp > 0)) {
    state.turretTimer = (state.turretTimer || 0) - dt;
    if (state.turretTimer <= 0) { spawnTurret(state); state.turretTimer = CONFIG.turret.respawnAfter; }
  }
  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    unit.attackTimer -= dt;
    const dir = unit.side === "player" ? 1 : -1;
    const castleX = unit.side === "player" ? WORLD.enemyCastleX : WORLD.playerCastleX;
    const { foe, dist } = nearestFoe(state, unit);
    if (foe && dist <= unit.range) {
      if (unit.attackTimer <= 0) {
        // Fortifications shrug off melee: the turret takes 35% damage from
        // short-range units, so breaking the castle defense wants ranged
        // weapons (bow and the #197 progression), not a pure knife blob.
        foe.hp -= (foe.type === "turret" && unit.range <= 25)
          ? Math.max(1, Math.round(unit.damage * 0.35)) : unit.damage;
        unit.attackTimer = unit.cooldown;
        if (unit.type === "turret") {
          // Splash: clustered melee blobs assaulting the castle take half
          // damage around the target, so ranged units / spreading matter.
          for (const other of state.units)
            if (other.side !== unit.side && other !== foe && other.hp > 0 && Math.abs(other.x - foe.x) <= 45)
              other.hp -= Math.round(unit.damage / 2);
        }
      }
    } else if (Math.abs(castleX - unit.x) <= unit.range + 25) {
      if (unit.attackTimer <= 0) {
        const castleDamage = (unit.side === "player" && unit.range <= 25)
          ? Math.max(1, Math.round(unit.damage * 0.5)) : unit.damage;
        if (unit.side === "player") state.enemyCastleHp -= castleDamage; else state.playerCastleHp -= castleDamage;
        unit.attackTimer = unit.cooldown;
      }
    } else {
      unit.x += dir * unit.speed * dt;
    }
  }
  for (const unit of state.units) {
    if (unit.hp <= 0 && unit.side === "enemy" && !unit.counted) {
      unit.counted = true; state.kills += 1;
      state.gold += Math.round((unit.bounty || CONFIG.enemyKillBounty) * Math.min(3, enemyScale(state.elapsed)));
    }
  }
  state.units = state.units.filter(u => u.hp > 0);
  if (state.enemyCastleHp <= 0) { state.enemyCastleHp = 0; state.status = "won"; state.message = "Victory! The enemy castle has fallen."; }
  else if (state.playerCastleHp <= 0) { state.playerCastleHp = 0; state.status = "lost"; state.message = "Defeat — your castle has fallen. Restart and try a bigger army."; }
  return state;
}
function serialize(state) {
  return JSON.stringify({ v: 1, gold: state.gold, miners: state.miners,
    upgrades: { miner: upgradeLevel(state, "miner"), soldier: upgradeLevel(state, "soldier") },
    elapsed: state.elapsed,
    playerCastleHp: state.playerCastleHp, enemyCastleHp: state.enemyCastleHp, kills: state.kills,
    unlocked: WEAPON_ORDER.filter(t => isUnlocked(state, t)) });
}
function deserialize(text) {
  const state = createGame();
  try {
    const d = JSON.parse(text);
    if (!d || typeof d !== "object") return state;
    const num = (v, fallback, min, max) => (typeof v === "number" && isFinite(v)) ? Math.min(max, Math.max(min, v)) : fallback;
    state.gold = num(d.gold, state.gold, 0, 1e9);
    state.miners = Math.floor(num(d.miners, 1, 1, 10000));
    state.elapsed = num(d.elapsed, 0, 0, 1e9);
    state.playerCastleHp = num(d.playerCastleHp, CONFIG.castleHp, 1, CONFIG.castleHp);
    state.enemyCastleHp = num(d.enemyCastleHp, CONFIG.enemyCastleHp, 1, CONFIG.enemyCastleHp);
    state.kills = Math.floor(num(d.kills, 0, 0, 1e9));
    // Old saves have no upgrades field: they load at level 0.
    const up = (d.upgrades && typeof d.upgrades === "object") ? d.upgrades : {};
    state.upgrades = {
      miner: Math.floor(num(up.miner, 0, 0, CONFIG.upgrades.miner.maxLevel)),
      soldier: Math.floor(num(up.soldier, 0, 0, CONFIG.upgrades.soldier.maxLevel)),
    };
    // Old saves have no unlocked list (knife/bow only). Accept only the
    // earned in-order prefix, so a tampered save cannot skip ahead.
    if (Array.isArray(d.unlocked)) {
      for (const type of WEAPON_ORDER) {
        if (!d.unlocked.includes(type)) break;
        state.unlocked.push(type);
      }
    }
  } catch (e) { /* old/corrupt save: start fresh */ }
  return state;
}
const api = { WORLD, CONFIG, WEAPON_ORDER, minerCost, soldierCost, isUnlocked, unlockWeapon,
  enemyScale, enemySpawnInterval, enemySquadSize, enemyTypeForSpawn, spawnTurret,
  upgradeLevel, upgradeCost, minerIncomePerSecond, soldierStatMultiplier, buyUpgrade,
  createGame, buyMiner, buySoldier, spawnEnemy, tick, serialize, deserialize };
if (typeof module !== "undefined" && module.exports) module.exports = api;

/* ---------------- Browser UI ---------------- */
if (typeof document !== "undefined") {
  let state = createGame();
  try { const saved = localStorage.getItem("war-save-v1"); if (saved) state = deserialize(saved); } catch (e) {}
  const $ = id => document.getElementById(id);
  const canvas = $("game"), ctx = canvas.getContext("2d");
  let paused = false, last = performance.now(), saveTimer = 0;
  function refreshButtons() {
    $("gold").textContent = Math.floor(state.gold);
    $("miners").textContent = state.miners;
    $("income").textContent = Math.round(minerIncomePerSecond(state) * 10) / 10;
    $("playerHp").textContent = Math.ceil(state.playerCastleHp);
    $("enemyHp").textContent = Math.ceil(state.enemyCastleHp);
    $("message").textContent = state.message;
    $("buyMiner").textContent = `⛏ Buy miner — ${minerCost(state.miners)} gold (1)`;
    $("buyMiner").disabled = state.gold < minerCost(state.miners) || state.status !== "playing";
    // Keys 2-8 buy/unlock weapons in order; 9/0 are the people upgrades.
    WEAPON_BUTTONS.forEach(([id, type], i) => {
      const def = CONFIG.soldiers[type], btn = $(id);
      if (!btn) return;
      if (isUnlocked(state, type)) {
        btn.textContent = `${def.icon} ${def.label} — ${def.cost} gold (${i + 2})`;
        btn.disabled = state.gold < def.cost || state.status !== "playing";
      } else {
        const prev = WEAPON_ORDER[WEAPON_ORDER.indexOf(type) - 1];
        const needsPrev = prev && !isUnlocked(state, prev);
        btn.textContent = needsPrev
          ? `🔒 ${def.label} — unlock ${CONFIG.soldiers[prev].label} first (${i + 2})`
          : `🔒 ${def.label} — unlock for ${def.unlockCost} gold (${i + 2})`;
        btn.disabled = needsPrev || state.gold < def.unlockCost || state.status !== "playing";
      }
    });
    const mLvl = upgradeLevel(state, "miner"), sLvl = upgradeLevel(state, "soldier");
    const mCost = upgradeCost("miner", mLvl), sCost = upgradeCost("soldier", sLvl);
    $("upgradeMiner").textContent = isFinite(mCost)
      ? `⛏⬆ Upgrade miners Lv${mLvl}→${mLvl + 1} (+25% income) — ${mCost} gold (9)`
      : `⛏⬆ Miners Lv${mLvl} MAX (+125% income)`;
    $("upgradeSoldier").textContent = isFinite(sCost)
      ? `⚔️⬆ Upgrade soldiers Lv${sLvl}→${sLvl + 1} (+15% HP/damage) — ${sCost} gold (0)`
      : `⚔️⬆ Soldiers Lv${sLvl} MAX (+75% HP/damage)`;
    $("upgradeMiner").disabled = !isFinite(mCost) || state.gold < mCost || state.status !== "playing";
    $("upgradeSoldier").disabled = !isFinite(sCost) || state.gold < sCost || state.status !== "playing";
  }
  const WEAPON_BUTTONS = [["buyKnife", "knife"], ["buyBow", "bow"], ["buyAxe", "axe"],
    ["buyPistol", "pistol"], ["buyMachineGun", "machineGun"], ["buyRifle", "rifle"],
    ["buyAssaultRifle", "assaultRifle"]];
  function weaponAction(type) {
    if (isUnlocked(state, type)) buySoldier(state, type); else unlockWeapon(state, type);
    refreshButtons();
  }
  $("buyMiner").onclick = () => { buyMiner(state); refreshButtons(); };
  for (const [id, type] of WEAPON_BUTTONS) { const b = $(id); if (b) b.onclick = () => weaponAction(type); }
  $("upgradeMiner").onclick = () => { buyUpgrade(state, "miner"); refreshButtons(); };
  $("upgradeSoldier").onclick = () => { buyUpgrade(state, "soldier"); refreshButtons(); };
  $("restart").onclick = () => { state = createGame(); paused = false; $("pause").textContent = "Pause"; refreshButtons(); };
  $("pause").onclick = () => { paused = !paused; $("pause").textContent = paused ? "Resume" : "Pause"; };
  document.addEventListener("keydown", e => {
    if (e.key === "1") buyMiner(state);
    else if (e.key === "9") buyUpgrade(state, "miner");
    else if (e.key === "0") buyUpgrade(state, "soldier");
    else { const wb = WEAPON_BUTTONS[Number(e.key) - 2]; if (wb) weaponAction(wb[1]); }
    refreshButtons();
  });
  function castle(x, color, hp, label, maxHp) {
    ctx.fillStyle = color; ctx.fillRect(x - 32, 190, 64, 170);
    ctx.fillRect(x - 38, 165, 20, 45); ctx.fillRect(x + 18, 165, 20, 45);
    ctx.fillStyle = "#222"; ctx.fillRect(x - 10, 300, 20, 60);
    ctx.fillStyle = "#fff"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(label, x, 150);
    ctx.fillStyle = "#444"; ctx.fillRect(x - 40, 128, 80, 10);
    ctx.fillStyle = "#4caf50"; ctx.fillRect(x - 40, 128, 80 * Math.max(0, hp) / (maxHp || CONFIG.castleHp), 10);
  }
  function draw() {
    ctx.clearRect(0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = "#87b7d9"; ctx.fillRect(0, 0, WORLD.width, 300);
    ctx.fillStyle = "#7a9a52"; ctx.fillRect(0, 300, WORLD.width, 120);
    ctx.fillStyle = "#f6c945"; ctx.beginPath(); ctx.arc(150, 345, 18, 0, 7); ctx.fill();
    ctx.fillStyle = "#222"; ctx.font = "12px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("gold mine", 150, 380);
    const minerLvl = upgradeLevel(state, "miner");
    for (let i = 0; i < Math.min(state.miners, 12); i++) {
      ctx.fillStyle = "#ffcf5c"; ctx.beginPath();
      ctx.arc(120 + (i % 6) * 14, 322 + Math.floor(i / 6) * 16, 6 + minerLvl, 0, 7); ctx.fill();
      if (minerLvl > 0) { ctx.strokeStyle = "#b8860b"; ctx.lineWidth = 2; ctx.stroke(); }
    }
    if (minerLvl > 0) {
      ctx.fillStyle = "#7a5200"; ctx.font = "bold 12px sans-serif";
      ctx.fillText(`miners Lv${minerLvl}`, 150, 395);
    }
    castle(WORLD.playerCastleX, "#4a6fa5", state.playerCastleHp, "Your castle", CONFIG.castleHp);
    castle(WORLD.enemyCastleX, "#a54a4a", state.enemyCastleHp, "Enemy castle", CONFIG.enemyCastleHp);
    const mins = Math.floor(state.elapsed / 60), secs = Math.floor(state.elapsed % 60);
    ctx.fillStyle = "#222"; ctx.font = "bold 15px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(`⏱ ${mins}:${String(secs).padStart(2, "0")} · enemy strength x${enemyScale(state.elapsed).toFixed(1)}`, WORLD.width / 2, 28);
    for (const u of state.units) {
      const y = 315 + u.lane * 18;
      const lvl = u.level || 0, radius = u.type === "turret" ? 16 : u.type === "brute" ? 14 : 11 + lvl;
      ctx.fillStyle = u.side === "player" ? "#1565c0"
        : u.type === "turret" ? CONFIG.turret.color : (CONFIG.enemyTypes[u.type] || CONFIG.enemyTypes.raider).color;
      if (u.type === "turret") ctx.fillRect(u.x - radius, y - radius, radius * 2, radius * 2);
      else { ctx.beginPath(); ctx.arc(u.x, y, radius, 0, 7); ctx.fill(); }
      if (lvl > 0) { ctx.strokeStyle = "#f6c945"; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.fillStyle = "#fff"; ctx.font = "bold 11px sans-serif";
      ctx.fillText(u.side === "enemy"
        ? (u.type === "turret" ? CONFIG.turret.letter : (CONFIG.enemyTypes[u.type] || CONFIG.enemyTypes.raider).letter)
        : CONFIG.soldiers[u.type].letter, u.x, y + 4);
      if (lvl > 0) {
        ctx.fillStyle = "#7a5200"; ctx.font = "bold 10px sans-serif";
        ctx.fillText(`Lv${lvl}`, u.x, y + radius + 11);
      }
      ctx.fillStyle = "#444"; ctx.fillRect(u.x - 12, y - 18, 24, 4);
      ctx.fillStyle = "#4caf50"; ctx.fillRect(u.x - 12, y - 18, 24 * Math.max(0, u.hp) / u.maxHp, 4);
    }
    if (state.status !== "playing") {
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, 0, WORLD.width, WORLD.height);
      ctx.fillStyle = "#fff"; ctx.font = "bold 44px sans-serif";
      ctx.fillText(state.status === "won" ? "🏆 Victory!" : "💀 Defeat", WORLD.width / 2, 200);
      ctx.font = "18px sans-serif"; ctx.fillText("Press Restart to play again.", WORLD.width / 2, 240);
    }
  }
  function frame(now) {
    const dt = (now - last) / 1000; last = now;
    if (!paused) tick(state, dt);
    saveTimer += dt;
    if (saveTimer > 2) { saveTimer = 0; try { localStorage.setItem("war-save-v1", serialize(state)); } catch (e) {} }
    draw(); refreshButtons();
    requestAnimationFrame(frame);
  }
  refreshButtons(); draw();
  requestAnimationFrame(frame);
  window.__war = { getState: () => state, buyMiner: () => buyMiner(state),
    buySoldier: t => buySoldier(state, t), buyUpgrade: t => buyUpgrade(state, t),
    unlockWeapon: t => unlockWeapon(state, t), isUnlocked: t => isUnlocked(state, t),
    tick: dt => tick(state, dt) };
}
