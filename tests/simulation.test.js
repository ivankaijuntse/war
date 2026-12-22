"use strict";
/* Invariant simulation checks (board #254).
 *
 * Deterministic, seeded, headless battles/economy scenarios asserting
 * invariants only: no crash, no NaN/Infinity, gold/resources never
 * negative, battles terminate within bounded steps (win or lose), and
 * upgrades/unlocks apply without corrupting state.
 *
 * Explicitly NO balance or win-rate thresholds: a scenario may win or
 * lose at any time and these checks still pass, so balance tuning never
 * creates snapshot/threshold upkeep or false alarms. The only bound is
 * termination itself (MAX_STEPS), which is the anti-stalemate invariant.
 *
 * The game core has no RNG; the seed drives only the test policy's buy
 * choices (mulberry32 below), so every run reproduces exactly.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const g = require("../game.js");

const DT = 0.1;
const MAX_STEPS = 18000; // 30 simulated minutes: termination bound, not pacing

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLAYER_TYPES = ["knife", "bow", ...g.WEAPON_ORDER];
const ENEMY_TYPES = [...Object.keys(g.CONFIG.enemyTypes), "turret"];

function assertInvariants(s, prev, label) {
  const at = `${label} @${s.elapsed.toFixed(1)}s`;
  assert.ok(["playing", "won", "lost"].includes(s.status), `${at}: status ${s.status}`);
  for (const [name, v] of Object.entries({
    gold: s.gold, elapsed: s.elapsed,
    playerCastleHp: s.playerCastleHp, enemyCastleHp: s.enemyCastleHp,
    enemySpawnTimer: s.enemySpawnTimer, turretTimer: s.turretTimer,
  })) assert.ok(Number.isFinite(v), `${at}: ${name} not finite (${v})`);
  assert.ok(s.gold >= 0, `${at}: gold negative (${s.gold})`);
  assert.ok(Number.isInteger(s.miners) && s.miners >= 1, `${at}: miners ${s.miners}`);
  assert.ok(Number.isInteger(s.kills) && s.kills >= 0, `${at}: kills ${s.kills}`);
  assert.ok(s.playerCastleHp >= 0 && s.playerCastleHp <= g.CONFIG.castleHp,
    `${at}: playerCastleHp ${s.playerCastleHp}`);
  assert.ok(s.enemyCastleHp >= 0 && s.enemyCastleHp <= g.CONFIG.enemyCastleHp,
    `${at}: enemyCastleHp ${s.enemyCastleHp}`);
  if (s.status === "won") assert.equal(s.enemyCastleHp, 0, `${at}: won but enemy castle stands`);
  if (s.status === "lost") assert.equal(s.playerCastleHp, 0, `${at}: lost but player castle stands`);

  for (const track of ["miner", "soldier"]) {
    const lvl = s.upgrades[track];
    assert.ok(Number.isInteger(lvl) && lvl >= 0 && lvl <= g.CONFIG.upgrades[track].maxLevel,
      `${at}: upgrades.${track} ${lvl}`);
  }
  // Unlocks are always the earned in-order prefix of WEAPON_ORDER.
  assert.deepEqual(s.unlocked, g.WEAPON_ORDER.slice(0, s.unlocked.length),
    `${at}: unlocked not a prefix (${s.unlocked})`);
  assert.ok(Number.isFinite(g.minerIncomePerSecond(s)) && g.minerIncomePerSecond(s) >= 0,
    `${at}: miner income not finite/non-negative`);

  // Monotonic state: time/kills/economy never rewind, castles never heal.
  if (prev) {
    assert.ok(s.elapsed >= prev.elapsed, `${at}: elapsed rewound`);
    assert.ok(s.kills >= prev.kills, `${at}: kills rewound`);
    assert.ok(s.miners >= prev.miners, `${at}: miners shrank`);
    assert.ok(s.playerCastleHp <= prev.playerCastleHp, `${at}: player castle healed`);
    assert.ok(s.enemyCastleHp <= prev.enemyCastleHp, `${at}: enemy castle healed`);
    assert.ok(s.upgrades.miner >= prev.upgrades.miner, `${at}: miner level dropped`);
    assert.ok(s.upgrades.soldier >= prev.upgrades.soldier, `${at}: soldier level dropped`);
    assert.ok(s.unlocked.length >= prev.unlocked.length, `${at}: unlock lost`);
  }

  assert.ok(Array.isArray(s.units), `${at}: units not an array`);
  const ids = new Set();
  let fieldEnemies = 0, turrets = 0;
  for (const u of s.units) {
    assert.ok(!ids.has(u.id), `${at}: duplicate unit id ${u.id}`); ids.add(u.id);
    assert.ok(u.side === "player" || u.side === "enemy", `${at}: side ${u.side}`);
    assert.ok((u.side === "player" ? PLAYER_TYPES : ENEMY_TYPES).includes(u.type),
      `${at}: ${u.side} type ${u.type}`);
    for (const f of ["x", "hp", "maxHp", "damage", "range", "speed", "cooldown", "attackTimer"])
      assert.ok(Number.isFinite(u[f]), `${at}: unit ${u.type} ${f} not finite (${u[f]})`);
    assert.ok(u.hp > 0 && u.hp <= u.maxHp, `${at}: unit ${u.type} hp ${u.hp}/${u.maxHp}`);
    assert.ok(u.maxHp > 0 && u.damage > 0, `${at}: unit ${u.type} maxHp/damage`);
    assert.ok(u.range >= 0 && u.speed >= 0 && u.cooldown > 0, `${at}: unit ${u.type} stats`);
    assert.ok(u.x >= 0 && u.x <= g.WORLD.width, `${at}: unit ${u.type} x ${u.x} off-field`);
    assert.ok(Number.isInteger(u.lane) && u.lane >= 0 && u.lane <= 4, `${at}: lane ${u.lane}`);
    assert.ok(Number.isInteger(u.level) && u.level >= 0 && u.level <= 5, `${at}: level ${u.level}`);
    if (u.side === "player") {
      // Soldier upgrades apply exactly: stats are base x level multiplier.
      const mult = g.soldierStatMultiplier(u.level);
      assert.equal(u.maxHp, Math.round(g.CONFIG.soldiers[u.type].hp * mult),
        `${at}: ${u.type} maxHp vs level ${u.level}`);
      assert.equal(u.damage, Math.round(g.CONFIG.soldiers[u.type].damage * mult),
        `${at}: ${u.type} damage vs level ${u.level}`);
    } else {
      assert.equal(u.level, 0, `${at}: enemy ${u.type} took a player upgrade`);
      if (u.type === "turret") turrets += 1; else fieldEnemies += 1;
    }
  }
  assert.ok(fieldEnemies <= g.CONFIG.maxEnemies, `${at}: ${fieldEnemies} field enemies over cap`);
  assert.ok(turrets <= 1, `${at}: ${turrets} turrets`);
}

function snapshot(s) {
  return {
    elapsed: s.elapsed, kills: s.kills, miners: s.miners,
    playerCastleHp: s.playerCastleHp, enemyCastleHp: s.enemyCastleHp,
    upgrades: { ...s.upgrades }, unlocked: [...s.unlocked],
  };
}

/* Run one scenario to termination, checking invariants every tick and a
 * save round-trip every simulated minute. Returns a compact summary. */
function simulate(label, { setup, policy }) {
  const s = g.createGame();
  if (setup) setup(s);
  let prev = null, steps = 0;
  assertInvariants(s, prev, label);
  while (s.status === "playing" && steps < MAX_STEPS) {
    policy(s, steps);
    g.tick(s, DT);
    steps += 1;
    assertInvariants(s, prev, label);
    prev = snapshot(s);
    if (steps % 600 === 0) { // save/load must not corrupt a live state
      const loaded = g.deserialize(g.serialize(s));
      assert.equal(loaded.gold, s.gold, `${label}: save gold`);
      assert.equal(loaded.miners, s.miners, `${label}: save miners`);
      assert.deepEqual(loaded.upgrades, s.upgrades, `${label}: save upgrades`);
      assert.deepEqual(loaded.unlocked, s.unlocked, `${label}: save unlocks`);
      assert.ok(Number.isFinite(loaded.elapsed), `${label}: save elapsed`);
    }
  }
  assert.notEqual(s.status, "playing",
    `${label}: battle did not terminate within ${MAX_STEPS} steps (${MAX_STEPS * DT}s)`);
  assert.ok(steps <= MAX_STEPS, `${label}: steps ${steps}`);
  return {
    status: s.status, steps, elapsed: Math.round(s.elapsed * 10) / 10,
    gold: Math.round(s.gold * 1e6) / 1e6, miners: s.miners, kills: s.kills,
    playerCastleHp: s.playerCastleHp, enemyCastleHp: s.enemyCastleHp,
    upgrades: { ...s.upgrades }, unlocked: [...s.unlocked], units: s.units.length,
  };
}

const armySize = s => s.units.filter(u => u.side === "player").length;
const unlockedTypes = s => PLAYER_TYPES.filter(t => g.isUnlocked(s, t));

/* Seeded buyer: economy to a seed-chosen miner target, then seeded picks
 * among soldiers/unlock/upgrades. Saving for miners first keeps the
 * economy representative instead of starving it on early soldiers. */
function seededPolicy(seed) {
  const rand = mulberry32(seed);
  const minerTarget = 6 + Math.floor(rand() * 8); // 6..13
  return s => {
    if (s.miners < minerTarget) { g.buyMiner(s); return; }
    const r = rand();
    const next = g.WEAPON_ORDER.find(t => !g.isUnlocked(s, t));
    if (next && r < 0.25) g.unlockWeapon(s, next);
    else if (r < 0.35) g.buyUpgrade(s, rand() < 0.5 ? "miner" : "soldier");
    else {
      const types = unlockedTypes(s);
      g.buySoldier(s, types[Math.floor(rand() * types.length)]);
    }
  };
}

test("simulation invariants: idle and turtle economies terminate", () => {
  simulate("idle", { policy: () => {} });
  simulate("turtle", { policy: s => { if (!g.buyMiner(s)) g.buyUpgrade(s, "miner"); } });
});

test("simulation invariants: greedy economy and bow line terminate", () => {
  simulate("greedy-knife", {
    policy: s => { if (s.miners < 10) g.buyMiner(s); else g.buySoldier(s, "knife"); },
  });
  simulate("bow-line", {
    policy: s => { if (s.miners < 8) g.buyMiner(s); else g.buySoldier(s, "bow"); },
  });
});

test("simulation invariants: weapon progression and upgrade-heavy play terminate", () => {
  simulate("progression", {
    policy: s => {
      if (s.miners < 9) { g.buyMiner(s); return; }
      const next = g.WEAPON_ORDER.find(t => !g.isUnlocked(s, t));
      if (next && armySize(s) >= 10 && g.unlockWeapon(s, next)) return;
      if (!next && g.buyUpgrade(s, "soldier")) return;
      const types = unlockedTypes(s);
      g.buySoldier(s, types[types.length - 1]);
    },
  });
  simulate("upgrade-heavy", {
    policy: s => {
      if (s.miners < 9) { g.buyMiner(s); return; }
      if (armySize(s) >= 8 && (g.buyUpgrade(s, "soldier") || g.buyUpgrade(s, "miner"))) return;
      g.buySoldier(s, armySize(s) % 3 ? "knife" : "bow");
    },
  });
});

test("simulation invariants: seeded policy sweep terminates (24 seeds)", () => {
  for (let seed = 1; seed <= 24; seed++)
    simulate(`seeded-${seed}`, { policy: seededPolicy(seed * 7919) });
});

test("simulation invariants: late-game states with full unlocks/upgrades terminate", () => {
  // Start mid/late game so archers, brutes, gunners, the turret, and
  // high upgrade levels are exercised even if early play would end sooner.
  for (const [seed, elapsed, level] of [[1, 300, 3], [42, 300, 3], [777, 420, 5], [2026, 240, 2]]) {
    simulate(`late-${seed}`, {
      setup: s => {
        s.elapsed = elapsed; s.gold = 2500; s.miners = 12;
        s.upgrades = { miner: level, soldier: level };
        s.unlocked = [...g.WEAPON_ORDER];
        s.enemySpawnTimer = DT;
      },
      policy: seededPolicy(seed),
    });
  }
});

test("simulation is deterministic: same seed, identical outcome", () => {
  const a = simulate("det-a", { policy: seededPolicy(424242) });
  const b = simulate("det-b", { policy: seededPolicy(424242) });
  assert.deepEqual(b, a);
});

test("upgrades/unlocks apply without corrupting state; refused buys are no-ops", () => {
  const s = g.createGame();
  s.gold = 100000;
  const rand = mulberry32(254);
  // Field one of every type as it unlocks, interleaved with upgrades in
  // seeded order, checking invariants after every single purchase.
  const purchases = [
    ...g.WEAPON_ORDER.map(t => () => { assert.equal(g.unlockWeapon(s, t), true, `unlock ${t}`); }),
    ...Array.from({ length: 5 }, () => () => assert.equal(g.buyUpgrade(s, "miner"), true)),
    ...Array.from({ length: 5 }, () => () => assert.equal(g.buyUpgrade(s, "soldier"), true)),
  ];
  // Unlocks must stay in order; shuffle only the upgrade purchases around them.
  const upgrades = purchases.splice(g.WEAPON_ORDER.length);
  for (let i = upgrades.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [upgrades[i], upgrades[j]] = [upgrades[j], upgrades[i]];
  }
  g.buySoldier(s, "knife"); g.buySoldier(s, "bow");
  let prev = null;
  for (const buy of [...purchases, ...upgrades]) {
    buy();
    for (const t of unlockedTypes(s)) g.buySoldier(s, t);
    assertInvariants(s, prev, "rich-upgrades");
    prev = snapshot(s);
    g.tick(s, DT);
    assertInvariants(s, prev, "rich-upgrades");
    prev = snapshot(s);
  }
  assert.deepEqual(s.upgrades, { miner: 5, soldier: 5 });
  assert.deepEqual(s.unlocked, g.WEAPON_ORDER);
  assert.ok(s.gold >= 0 && Number.isFinite(s.gold));

  // Maxed / already-unlocked / unknown purchases change nothing.
  const before = JSON.stringify({ ...snapshot(s), gold: s.gold, units: s.units.length });
  assert.equal(g.buyUpgrade(s, "miner"), false);
  assert.equal(g.buyUpgrade(s, "soldier"), false);
  assert.equal(g.buyUpgrade(s, "nope"), false);
  assert.equal(g.unlockWeapon(s, "axe"), false);
  assert.equal(g.buySoldier(s, "nope"), false);
  assert.equal(JSON.stringify({ ...snapshot(s), gold: s.gold, units: s.units.length }), before);

  // Broke purchases change nothing and never drive gold negative.
  const poor = g.createGame(); poor.gold = 1;
  const poorBefore = JSON.stringify({ ...snapshot(poor), gold: poor.gold });
  assert.equal(g.buyMiner(poor), false);
  assert.equal(g.buySoldier(poor, "knife"), false);
  assert.equal(g.buyUpgrade(poor, "miner"), false);
  assert.equal(g.unlockWeapon(poor, "axe"), false);
  assert.equal(JSON.stringify({ ...snapshot(poor), gold: poor.gold }), poorBefore);
  assert.ok(poor.gold >= 0);
});
