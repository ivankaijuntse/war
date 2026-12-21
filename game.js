"use strict";
/* War core: miners -> gold -> knife/bow soldiers -> enemy forces + castle.
   Pure logic is exported for Node tests; browser UI boots only with a DOM. */
const WORLD = { width: 1000, height: 420, playerCastleX: 70, enemyCastleX: 930 };
const CONFIG = {
  startGold: 60,
  minerBaseCost: 20, minerCostGrowth: 1.35, minerIncomePerSecond: 2,
  castleHp: 500, enemyKillBounty: 5,
  soldiers: {
    knife: { label: "Knife soldier", cost: 30, hp: 65, damage: 9, range: 22, speed: 34, cooldown: 0.8 },
    bow: { label: "Bow soldier", cost: 50, hp: 42, damage: 7, range: 130, speed: 28, cooldown: 1.2 },
  },
  enemy: { hp: 55, damage: 7, range: 22, speed: 26, cooldown: 0.9, firstSpawnAt: 4 },
};
function minerCost(miners) { return Math.ceil(CONFIG.minerBaseCost * Math.pow(CONFIG.minerCostGrowth, miners)); }
function soldierCost(type) { return CONFIG.soldiers[type] ? CONFIG.soldiers[type].cost : Infinity; }
function enemyScale(elapsed) { return 1 + elapsed / 180; } // +100% strength every 3 min
function enemySpawnInterval(elapsed) { return Math.max(2.5, 6 - elapsed / 60); }
let nextId = 1;
function makeUnit(side, type, x, lane, scale) {
  const base = side === "player" ? CONFIG.soldiers[type] : CONFIG.enemy;
  const hp = Math.round(base.hp * (scale || 1));
  return { id: nextId++, side, type, x, lane, hp, maxHp: hp,
    damage: Math.round(base.damage * (scale || 1)), range: base.range,
    speed: base.speed, cooldown: base.cooldown, attackTimer: 0 };
}
function createGame() {
  return { gold: CONFIG.startGold, miners: 1, elapsed: 0, status: "playing",
    playerCastleHp: CONFIG.castleHp, enemyCastleHp: CONFIG.castleHp,
    units: [], enemySpawnTimer: CONFIG.enemy.firstSpawnAt, laneCursor: 0,
    kills: 0, message: "Buy miners for gold, then send soldiers at the enemy castle!" };
}
function buyMiner(state) {
  const cost = minerCost(state.miners);
  if (state.status !== "playing" || state.gold < cost) return false;
  state.gold -= cost; state.miners += 1; return true;
}
function buySoldier(state, type) {
  const cost = soldierCost(type);
  if (state.status !== "playing" || !isFinite(cost) || state.gold < cost) return false;
  state.gold -= cost;
  state.laneCursor = (state.laneCursor + 1) % 5;
  state.units.push(makeUnit("player", type, WORLD.playerCastleX + 45, state.laneCursor, 1));
  return true;
}
function spawnEnemy(state) {
  state.laneCursor = (state.laneCursor + 1) % 5;
  state.units.push(makeUnit("enemy", "enemy", WORLD.enemyCastleX - 45, state.laneCursor, enemyScale(state.elapsed)));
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
  state.gold += state.miners * CONFIG.minerIncomePerSecond * dt;
  state.enemySpawnTimer -= dt;
  if (state.enemySpawnTimer <= 0) { spawnEnemy(state); state.enemySpawnTimer = enemySpawnInterval(state.elapsed); }
  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    unit.attackTimer -= dt;
    const dir = unit.side === "player" ? 1 : -1;
    const castleX = unit.side === "player" ? WORLD.enemyCastleX : WORLD.playerCastleX;
    const { foe, dist } = nearestFoe(state, unit);
    if (foe && dist <= unit.range) {
      if (unit.attackTimer <= 0) { foe.hp -= unit.damage; unit.attackTimer = unit.cooldown; }
    } else if (Math.abs(castleX - unit.x) <= unit.range + 25) {
      if (unit.attackTimer <= 0) {
        if (unit.side === "player") state.enemyCastleHp -= unit.damage; else state.playerCastleHp -= unit.damage;
        unit.attackTimer = unit.cooldown;
      }
    } else {
      unit.x += dir * unit.speed * dt;
    }
  }
  for (const unit of state.units) {
    if (unit.hp <= 0 && unit.side === "enemy" && !unit.counted) {
      unit.counted = true; state.kills += 1; state.gold += CONFIG.enemyKillBounty;
    }
  }
  state.units = state.units.filter(u => u.hp > 0);
  if (state.enemyCastleHp <= 0) { state.enemyCastleHp = 0; state.status = "won"; state.message = "Victory! The enemy castle has fallen."; }
  else if (state.playerCastleHp <= 0) { state.playerCastleHp = 0; state.status = "lost"; state.message = "Defeat — your castle has fallen. Restart and try a bigger army."; }
  return state;
}
function serialize(state) {
  return JSON.stringify({ v: 1, gold: state.gold, miners: state.miners, elapsed: state.elapsed,
    playerCastleHp: state.playerCastleHp, enemyCastleHp: state.enemyCastleHp, kills: state.kills });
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
    state.enemyCastleHp = num(d.enemyCastleHp, CONFIG.castleHp, 1, CONFIG.castleHp);
    state.kills = Math.floor(num(d.kills, 0, 0, 1e9));
  } catch (e) { /* old/corrupt save: start fresh */ }
  return state;
}
const api = { WORLD, CONFIG, minerCost, soldierCost, enemyScale, enemySpawnInterval,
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
    $("income").textContent = state.miners * CONFIG.minerIncomePerSecond;
    $("playerHp").textContent = Math.ceil(state.playerCastleHp);
    $("enemyHp").textContent = Math.ceil(state.enemyCastleHp);
    $("message").textContent = state.message;
    $("buyMiner").textContent = `⛏ Buy miner — ${minerCost(state.miners)} gold (1)`;
    $("buyKnife").textContent = `🗡 Knife soldier — ${soldierCost("knife")} gold (2)`;
    $("buyBow").textContent = `🏹 Bow soldier — ${soldierCost("bow")} gold (3)`;
    $("buyMiner").disabled = state.gold < minerCost(state.miners) || state.status !== "playing";
    $("buyKnife").disabled = state.gold < soldierCost("knife") || state.status !== "playing";
    $("buyBow").disabled = state.gold < soldierCost("bow") || state.status !== "playing";
  }
  $("buyMiner").onclick = () => { buyMiner(state); refreshButtons(); };
  $("buyKnife").onclick = () => { buySoldier(state, "knife"); refreshButtons(); };
  $("buyBow").onclick = () => { buySoldier(state, "bow"); refreshButtons(); };
  $("restart").onclick = () => { state = createGame(); paused = false; $("pause").textContent = "Pause"; refreshButtons(); };
  $("pause").onclick = () => { paused = !paused; $("pause").textContent = paused ? "Resume" : "Pause"; };
  document.addEventListener("keydown", e => {
    if (e.key === "1") buyMiner(state); else if (e.key === "2") buySoldier(state, "knife");
    else if (e.key === "3") buySoldier(state, "bow"); refreshButtons();
  });
  function castle(x, color, hp, label) {
    ctx.fillStyle = color; ctx.fillRect(x - 32, 190, 64, 170);
    ctx.fillRect(x - 38, 165, 20, 45); ctx.fillRect(x + 18, 165, 20, 45);
    ctx.fillStyle = "#222"; ctx.fillRect(x - 10, 300, 20, 60);
    ctx.fillStyle = "#fff"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(label, x, 150);
    ctx.fillStyle = "#444"; ctx.fillRect(x - 40, 128, 80, 10);
    ctx.fillStyle = "#4caf50"; ctx.fillRect(x - 40, 128, 80 * Math.max(0, hp) / CONFIG.castleHp, 10);
  }
  function draw() {
    ctx.clearRect(0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = "#87b7d9"; ctx.fillRect(0, 0, WORLD.width, 300);
    ctx.fillStyle = "#7a9a52"; ctx.fillRect(0, 300, WORLD.width, 120);
    ctx.fillStyle = "#f6c945"; ctx.beginPath(); ctx.arc(150, 345, 18, 0, 7); ctx.fill();
    ctx.fillStyle = "#222"; ctx.font = "12px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("gold mine", 150, 380);
    for (let i = 0; i < Math.min(state.miners, 12); i++) {
      ctx.fillStyle = "#ffcf5c"; ctx.beginPath();
      ctx.arc(120 + (i % 6) * 14, 322 + Math.floor(i / 6) * 16, 6, 0, 7); ctx.fill();
    }
    castle(WORLD.playerCastleX, "#4a6fa5", state.playerCastleHp, "Your castle");
    castle(WORLD.enemyCastleX, "#a54a4a", state.enemyCastleHp, "Enemy castle");
    for (const u of state.units) {
      const y = 315 + u.lane * 18;
      ctx.fillStyle = u.side === "player" ? (u.type === "bow" ? "#2e7d32" : "#1565c0") : "#b71c1c";
      ctx.beginPath(); ctx.arc(u.x, y, 11, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold 11px sans-serif";
      ctx.fillText(u.side === "enemy" ? "E" : (u.type === "bow" ? "B" : "K"), u.x, y + 4);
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
    buySoldier: t => buySoldier(state, t), tick: dt => tick(state, dt) };
}
