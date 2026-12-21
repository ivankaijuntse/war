"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const g = require("../game.js");

test("miner costs scale and income accrues", () => {
  assert.equal(g.minerCost(1), 27);
  assert.ok(g.minerCost(5) > g.minerCost(2));
  const s = g.createGame(); const gold0 = s.gold;
  for (let i = 0; i < 10; i++) g.tick(s, 0.1); // 1s, 1 miner, no enemy yet (first at 4s)
  assert.ok(Math.abs(s.gold - (gold0 + g.CONFIG.minerIncomePerSecond)) < 1e-6);
});

test("buying miners and soldiers spends gold and refuses when broke", () => {
  const s = g.createGame();
  assert.equal(g.buySoldier(s, "knife"), true);
  assert.equal(s.gold, g.CONFIG.startGold - 30);
  assert.equal(s.units.length, 1);
  assert.equal(s.units[0].type, "knife");
  assert.equal(g.buySoldier(s, "bow"), false); // 30 gold left, bow costs 50
  s.gold = 1000;
  assert.equal(g.buyMiner(s), true);
  assert.equal(s.miners, 2);
  assert.equal(g.buySoldier(s, "bow"), true);
  const bow = s.units.find(u => u.type === "bow");
  const knife = s.units.find(u => u.type === "knife");
  assert.ok(bow.range > knife.range, "bow outranges knife");
  assert.ok(knife.hp > bow.hp, "knife is tougher than bow");
});

test("soldiers fight enemies, earn bounty, and damage the enemy castle", () => {
  const s = g.createGame(); s.gold = 10000;
  for (let i = 0; i < 6; i++) g.buySoldier(s, "knife");
  for (let i = 0; i < 4; i++) g.buySoldier(s, "bow");
  for (let t = 0; t < 120 && s.status === "playing"; t += 0.1) g.tick(s, 0.1);
  assert.ok(s.kills > 0 || s.enemyCastleHp < g.CONFIG.castleHp,
    `expected combat progress, kills=${s.kills} enemyCastleHp=${s.enemyCastleHp}`);
});

test("win when enemy castle falls, lose when player castle falls", () => {
  const win = g.createGame(); win.gold = 10000; win.enemyCastleHp = 5;
  g.buySoldier(win, "knife");
  win.units[0].x = g.WORLD.enemyCastleX - 30;
  for (let t = 0; t < 5 && win.status === "playing"; t += 0.1) g.tick(win, 0.1);
  assert.equal(win.status, "won");

  const lose = g.createGame(); lose.playerCastleHp = 5;
  g.spawnEnemy(lose);
  lose.units[0].x = g.WORLD.playerCastleX + 30;
  for (let t = 0; t < 5 && lose.status === "playing"; t += 0.1) g.tick(lose, 0.1);
  assert.equal(lose.status, "lost");
});

test("enemies scale up over time and spawn faster", () => {
  assert.ok(g.enemyScale(360) > g.enemyScale(0));
  assert.ok(g.enemySpawnInterval(600) < g.enemySpawnInterval(0));
  assert.ok(g.enemySpawnInterval(100000) >= 2.5);
});

test("save round-trips and corrupt/old saves fall back safely", () => {
  const s = g.createGame(); s.gold = 123; s.miners = 4; s.enemyCastleHp = 321;
  const loaded = g.deserialize(g.serialize(s));
  assert.equal(loaded.gold, 123); assert.equal(loaded.miners, 4); assert.equal(loaded.enemyCastleHp, 321);
  const fresh = g.deserialize("not json{{{");
  assert.equal(fresh.gold, g.CONFIG.startGold);
  const weird = g.deserialize(JSON.stringify({ gold: "lots", miners: -3 }));
  assert.equal(weird.gold, g.CONFIG.startGold); assert.equal(weird.miners, 1);
});

test("restart state is a fresh game", () => {
  const s = g.createGame();
  assert.equal(s.status, "playing");
  assert.equal(s.playerCastleHp, g.CONFIG.castleHp);
  assert.equal(s.enemyCastleHp, g.CONFIG.castleHp);
  assert.equal(s.units.length, 0);
});

test("upgrade costs scale, cap at level 5, and refuse when broke or maxed (#199)", () => {
  assert.equal(g.upgradeCost("miner", 0), 80);
  assert.equal(g.upgradeCost("miner", 1), 160);
  assert.equal(g.upgradeCost("miner", 4), 1280);
  assert.equal(g.upgradeCost("soldier", 0), 75);
  assert.equal(g.upgradeCost("soldier", 4), 1200);
  assert.equal(g.upgradeCost("miner", 5), Infinity);
  assert.equal(g.upgradeCost("nope", 0), Infinity);
  const s = g.createGame(); // 60 gold: cannot afford either upgrade yet
  assert.equal(g.buyUpgrade(s, "miner"), false);
  assert.equal(g.buyUpgrade(s, "soldier"), false);
  s.gold = 100000;
  for (let i = 0; i < 5; i++) assert.equal(g.buyUpgrade(s, "miner"), true);
  assert.equal(s.upgrades.miner, 5);
  assert.equal(g.buyUpgrade(s, "miner"), false, "capped at max level");
  assert.equal(g.buyUpgrade(s, "nope"), false);
});

test("miner upgrades raise income per level (#199)", () => {
  const s = g.createGame(); s.gold = 100000; s.miners = 4;
  assert.equal(g.minerIncomePerSecond(s), 8); // 4 miners x 2 gold/s
  g.buyUpgrade(s, "miner");
  assert.equal(g.minerIncomePerSecond(s), 10); // +25%
  const gold0 = s.gold;
  for (let i = 0; i < 10; i++) g.tick(s, 0.1); // 1s, before first enemy
  assert.ok(Math.abs(s.gold - (gold0 + 10)) < 1e-6);
  for (let i = 0; i < 4; i++) g.buyUpgrade(s, "miner");
  assert.equal(g.minerIncomePerSecond(s), 18); // level 5: +125%, capped
});

test("soldier upgrades buff existing and new soldiers of every type (#199)", () => {
  const s = g.createGame(); s.gold = 100000;
  g.buySoldier(s, "knife"); g.buySoldier(s, "bow");
  const knife = s.units.find(u => u.type === "knife");
  const bow = s.units.find(u => u.type === "bow");
  assert.equal(knife.maxHp, 65); assert.equal(knife.damage, 9); assert.equal(knife.level, 0);
  knife.hp = 40; // wounded: upgrade heals by the max-HP gain
  assert.equal(g.buyUpgrade(s, "soldier"), true);
  assert.equal(knife.level, 1);
  assert.equal(knife.maxHp, Math.round(65 * 1.15));
  assert.equal(knife.hp, 40 + (knife.maxHp - 65));
  assert.equal(knife.damage, Math.round(9 * 1.15));
  assert.equal(bow.maxHp, Math.round(42 * 1.15));
  assert.equal(bow.damage, Math.round(7 * 1.15));
  assert.equal(bow.range, 130, "range stays the weapon's identity");
  g.buySoldier(s, "knife");
  const fresh = s.units[s.units.length - 1];
  assert.equal(fresh.level, 1);
  assert.equal(fresh.maxHp, knife.maxHp);
  for (let i = 0; i < 4; i++) g.buyUpgrade(s, "soldier");
  assert.equal(s.upgrades.soldier, 5);
  assert.equal(knife.maxHp, Math.round(65 * 1.75), "level 5: +75%, capped");
  assert.equal(g.buyUpgrade(s, "soldier"), false);
  // Enemies never take the player upgrade.
  g.spawnEnemy(s);
  const enemy = s.units.find(u => u.side === "enemy");
  assert.equal(enemy.level, 0);
  assert.equal(enemy.maxHp, Math.round(g.CONFIG.enemy.hp * g.enemyScale(s.elapsed)));
});

test("upgrade levels save, old saves load at level 0, corrupt levels clamp (#199)", () => {
  const s = g.createGame(); s.gold = 100000;
  g.buyUpgrade(s, "miner"); g.buyUpgrade(s, "miner"); g.buyUpgrade(s, "soldier");
  const loaded = g.deserialize(g.serialize(s));
  assert.deepEqual(loaded.upgrades, { miner: 2, soldier: 1 });
  const old = g.deserialize(JSON.stringify({ v: 1, gold: 50, miners: 3 }));
  assert.deepEqual(old.upgrades, { miner: 0, soldier: 0 });
  assert.equal(old.miners, 3);
  const weird = g.deserialize(JSON.stringify({ upgrades: { miner: 99, soldier: -2 } }));
  assert.deepEqual(weird.upgrades, { miner: 5, soldier: 0 });
});

test("weapons unlock in order for gold and locked soldiers cannot be bought (#197)", () => {
  const s = g.createGame(); s.gold = 10000;
  assert.deepEqual(g.WEAPON_ORDER, ["axe", "pistol", "machineGun", "rifle", "assaultRifle"]);
  for (const type of g.WEAPON_ORDER) {
    assert.equal(g.isUnlocked(s, type), false, `${type} starts locked`);
    assert.equal(g.buySoldier(s, type), false, `${type} cannot be bought while locked`);
  }
  assert.equal(g.unlockWeapon(s, "pistol"), false, "cannot skip axe");
  assert.equal(g.unlockWeapon(s, "knife"), false, "knife needs no unlock");
  for (const type of g.WEAPON_ORDER) {
    const before = s.gold;
    assert.equal(g.unlockWeapon(s, type), true, `${type} unlocks in order`);
    assert.equal(s.gold, before - g.CONFIG.soldiers[type].unlockCost);
    assert.equal(g.unlockWeapon(s, type), false, `${type} unlocks only once`);
    assert.equal(g.buySoldier(s, type), true, `${type} fieldable once unlocked`);
    assert.ok(s.units.some(u => u.type === type));
  }
  const poor = g.createGame(); poor.gold = 10;
  assert.equal(g.unlockWeapon(poor, "axe"), false, "unlock refuses when broke");
  assert.equal(poor.gold, 10);
});

test("weapon stats keep their identities vs knife and bow (#197)", () => {
  const w = g.CONFIG.soldiers, dps = t => w[t].damage / w[t].cooldown;
  assert.ok(w.axe.hp > w.knife.hp && w.axe.damage > w.knife.damage && w.axe.range <= 25, "axe: heavy melee");
  assert.ok(w.pistol.cost < w.bow.cost && w.pistol.range > 100 && w.pistol.cooldown < w.bow.cooldown, "pistol: cheap ranged");
  assert.ok(w.machineGun.cooldown < w.pistol.cooldown && w.machineGun.damage < w.pistol.damage, "machine gun: rapid, low damage");
  assert.ok(w.rifle.range > w.bow.range && w.rifle.damage > w.axe.damage && w.rifle.cooldown > w.bow.cooldown, "rifle: long range, slow, heavy");
  assert.ok(dps("assaultRifle") > dps("machineGun") && w.assaultRifle.hp > w.machineGun.hp, "assault rifle: balanced rapid");
  for (const type of g.WEAPON_ORDER) assert.ok(w[type].unlockCost > 0 && w[type].cost > 0);
  const costs = g.WEAPON_ORDER.map(t => w[t].unlockCost);
  assert.deepEqual(costs, [...costs].sort((a, b) => a - b), "unlock costs rise along the progression");
});

test("soldier upgrade multiplier applies to all 7 types, incl. newly unlocked (#197+#199)", () => {
  const s = g.createGame(); s.gold = 100000;
  for (const type of g.WEAPON_ORDER) assert.equal(g.unlockWeapon(s, type), true);
  g.buyUpgrade(s, "soldier"); g.buyUpgrade(s, "soldier"); // Lv2: +30%
  for (const type of ["knife", "bow", ...g.WEAPON_ORDER]) {
    assert.equal(g.buySoldier(s, type), true, type);
    const u = s.units[s.units.length - 1];
    assert.equal(u.level, 2, type);
    assert.equal(u.maxHp, Math.round(g.CONFIG.soldiers[type].hp * 1.3), type);
    assert.equal(u.damage, Math.round(g.CONFIG.soldiers[type].damage * 1.3), type);
  }
  // Upgrading after buying also buffs already-fielded new-weapon soldiers.
  const rifle = s.units.find(u => u.type === "rifle");
  g.buyUpgrade(s, "soldier"); // Lv3: +45%
  assert.equal(rifle.maxHp, Math.round(g.CONFIG.soldiers.rifle.hp * 1.45));
  assert.equal(rifle.damage, Math.round(g.CONFIG.soldiers.rifle.damage * 1.45));
});

test("combined save round-trips unlocks + upgrade levels; partial old saves load (#212)", () => {
  const s = g.createGame(); s.gold = 100000;
  g.unlockWeapon(s, "axe"); g.unlockWeapon(s, "pistol");
  g.buyUpgrade(s, "miner"); g.buyUpgrade(s, "miner"); g.buyUpgrade(s, "soldier");
  const loaded = g.deserialize(g.serialize(s));
  assert.deepEqual(loaded.unlocked, ["axe", "pistol"]);
  assert.deepEqual(loaded.upgrades, { miner: 2, soldier: 1 });
  // Only upgrades (pre-weapon save): knife/bow only, levels kept.
  const upOnly = g.deserialize(JSON.stringify({ v: 1, gold: 50, miners: 2, upgrades: { miner: 3, soldier: 2 } }));
  assert.deepEqual(upOnly.unlocked, []);
  assert.deepEqual(upOnly.upgrades, { miner: 3, soldier: 2 });
  // Only unlocks (pre-upgrade save): levels 0, unlocks kept.
  const unOnly = g.deserialize(JSON.stringify({ v: 1, gold: 50, miners: 2, unlocked: ["axe"] }));
  assert.deepEqual(unOnly.unlocked, ["axe"]);
  assert.deepEqual(unOnly.upgrades, { miner: 0, soldier: 0 });
  // Neither field, and tampered non-prefix unlocks.
  const old = g.deserialize(JSON.stringify({ v: 1, gold: 50, miners: 2 }));
  assert.deepEqual(old.unlocked, []); assert.deepEqual(old.upgrades, { miner: 0, soldier: 0 });
  const tampered = g.deserialize(JSON.stringify({ gold: 50, unlocked: ["rifle", "assaultRifle", "bogus"] }));
  assert.deepEqual(tampered.unlocked, [], "non-prefix unlocks are dropped");
});

test("hotkeys are distinct: 1 miner, 2-8 weapons, 9/0 upgrades (#212)", () => {
  const fs = require("node:fs"), path = require("node:path");
  const game = fs.readFileSync(path.join(__dirname, "..", "game.js"), "utf8");
  const index = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.ok(game.includes('e.key === "9") buyUpgrade(state, "miner")'));
  assert.ok(game.includes('e.key === "0") buyUpgrade(state, "soldier")'));
  assert.ok(!game.includes('e.key === "4") buyUpgrade') && !game.includes('e.key === "5") buyUpgrade'),
    "upgrades no longer collide with weapon keys 4/5");
  for (const id of ["buyAxe", "buyPistol", "buyMachineGun", "buyRifle", "buyAssaultRifle", "upgradeMiner", "upgradeSoldier"])
    assert.ok(index.includes(`id="${id}"`), `${id} button exists`);
  assert.ok(index.includes("9 / 0 upgrade"), "help text states upgrade keys");
});
