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
