// اختبارات البطارية
import test from "node:test";
import assert from "node:assert/strict";
import { chargeBattery, createPlayer, drainBattery, drainRate } from "../src/player.js";
import { createGame, stepGame } from "../src/main.js";
import { addItem, createEmptyGame, FRAME, playFor, seededRandom } from "./helpers.js";

const MIDDLE = 1;

function assertClose(actual, expected, tolerance) {
  const message = `${actual} should be close to ${expected}`;
  assert.ok(Math.abs(actual - expected) <= tolerance, message);
}

test("the battery starts at 100", () => {
  assert.equal(createPlayer().battery, 100);
});

test("the drain goes from 4 to 6 per second over 90 seconds, then stays", () => {
  assert.equal(drainRate(0), 4);
  assert.equal(drainRate(45), 5);
  assert.equal(drainRate(90), 6);
  assert.equal(drainRate(300), 6);
});

test("one second of play uses about 4 percent", () => {
  const game = createEmptyGame();
  playFor(game, 1);
  assertClose(game.player.battery, 96, 0.05);
});

test("the drain does not depend on the frame rate", () => {
  const [slow, fast] = [20, 120].map((framesPerSecond) => {
    const game = createEmptyGame();
    for (let i = 0; i < framesPerSecond * 10; i += 1) stepGame(game, 1 / framesPerSecond);
    return game.player.battery;
  });
  assertClose(slow, fast, 0.05);
});

test("a battery pickup gives 25 and never goes over 100", () => {
  const player = createPlayer();
  player.battery = 40;
  chargeBattery(player);
  assert.equal(player.battery, 65);
  player.battery = 90;
  chargeBattery(player);
  assert.equal(player.battery, 100);
});

test("riding over a battery charges it once", () => {
  const game = createEmptyGame();
  game.player.battery = 50;
  addItem(game, "battery", MIDDLE, game.player.y - 100);
  const events = playFor(game, 1);
  assert.deepEqual(events, [{ type: "battery" }]);
  assertClose(game.player.battery, 50 + 25 - 4, 0.05);
});

test("the battery never goes below 0", () => {
  const player = createPlayer();
  player.battery = 1;
  drainBattery(player, 0, 10);
  assert.equal(player.battery, 0);
});

test("an empty battery ends the run", () => {
  const game = createEmptyGame();
  playFor(game, 60);
  assert.equal(game.cause, "battery");
  assert.equal(game.player.battery, 0);
  // من 100 مع استهلاك يبدأ من 4 ويزيد ببطء
  assertClose(game.time, 23.5, 0.5);
});

test("a battery taken in the last moment saves the run", () => {
  const game = createEmptyGame();
  game.player.battery = 0.01;
  const battery = addItem(game, "battery", MIDDLE, game.player.y);
  battery.y = game.player.y;
  stepGame(game, FRAME);
  assert.equal(game.cause, null);
  assert.ok(game.player.battery > 24);
});

test("a battery appears about every 5 seconds", () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const times = batteryTimes(createGame(seededRandom(seed)), 120);
    const gaps = times.slice(1).map((time, index) => time - times[index]);
    const average = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    assertClose(average, 5, 0.1);
    gaps.forEach((gap) => assertClose(gap, 5, 1.7));
  }
});

// أوقات ظهور كل بطارية جديدة
function batteryTimes(game, seconds) {
  const seen = new Set();
  const times = [];
  while (game.time < seconds) {
    stepGame(game, FRAME);
    for (const item of game.items) {
      if (item.kind !== "battery" || seen.has(item)) continue;
      seen.add(item);
      times.push(game.time);
    }
  }
  return times;
}
