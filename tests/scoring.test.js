// اختبارات النقاط والمضاعف والنجاة في آخر لحظة
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG, speedAt } from "../src/config.js";
import { collectParcel, createPlayer } from "../src/player.js";
import { steer } from "../src/main.js";
import { addCamel, addItem, createEmptyGame, FRAME, playFor } from "./helpers.js";

const MIDDLE = 1;
const LEFT = -1;
const RIGHT = 1;

// يضع عائقا يصل إلى الدراجة بعد هذا الوقت
function addObstacleArriving(game, seconds, add = addRocks) {
  const playerTop = game.player.y - (game.player.height * 0.8) / 2;
  const item = add(game);
  const hitboxFront = (item.height * 0.8) / 2;
  item.y = playerTop - seconds * speedAt(game.time) - hitboxFront;
  return item;
}

function addRocks(game) {
  return addItem(game, "rocks", MIDDLE, 0);
}

function typesOf(events) {
  return events.map((event) => event.type);
}

test("parcels in a row give 10, 20, 30, 40, 50 and stay at 50", () => {
  const player = createPlayer();
  const points = Array.from({ length: 7 }, () => collectParcel(player));
  assert.deepEqual(points, [10, 20, 30, 40, 50, 50, 50]);
  assert.equal(player.score, 250);
  assert.equal(player.multiplier, 5);
});

test("riding over a parcel collects it once", () => {
  const game = createEmptyGame();
  addItem(game, "parcel", MIDDLE, game.player.y - 100);
  const events = playFor(game, 1.5);
  assert.deepEqual(typesOf(events), ["parcel"]);
  assert.equal(game.player.score, 10);
  assert.equal(game.player.multiplier, 2);
});

test("a missed parcel resets the multiplier once and keeps the score", () => {
  const game = createEmptyGame();
  game.player.multiplier = 4;
  game.player.score = 60;
  addItem(game, "parcel", 0, game.player.y - 100);
  const events = playFor(game, 1.5);
  assert.deepEqual(typesOf(events), ["missed"]);
  assert.equal(game.player.multiplier, 1);
  assert.equal(game.player.score, 60);
});

test("batteries never change the score or the multiplier", () => {
  for (const lane of [0, MIDDLE]) {
    const game = createEmptyGame();
    game.player.multiplier = 3;
    addItem(game, "battery", lane, game.player.y - 100);
    playFor(game, 1.5);
    assert.equal(game.player.multiplier, 3);
    assert.equal(game.player.score, 0);
  }
});

test("leaving a lane just before a collision gives 5 points, not multiplied", () => {
  const game = createEmptyGame();
  game.player.multiplier = 5;
  addObstacleArriving(game, 0.3);
  steer(game, LEFT);
  const events = playFor(game, 1.5);
  assert.deepEqual(events, [{ type: "nearMiss", points: 5 }]);
  assert.equal(game.player.score, 5);
});

test("the near miss limit is 0.35 seconds", () => {
  for (const [seconds, score] of [[0.34, 5], [0.37, 0]]) {
    const game = createEmptyGame();
    addObstacleArriving(game, seconds);
    steer(game, RIGHT);
    playFor(game, 1.5);
    assert.equal(game.player.score, score, `${seconds} s`);
  }
});

test("one obstacle pays only one near miss", () => {
  const game = createEmptyGame();
  addObstacleArriving(game, 0.34);
  steer(game, LEFT);
  steer(game, RIGHT);
  steer(game, LEFT);
  playFor(game, 1.5);
  assert.equal(game.player.score, 5);
});

test("leaving too late is a crash without points", () => {
  const game = createEmptyGame();
  addObstacleArriving(game, FRAME);
  steer(game, LEFT);
  playFor(game, 1);
  assert.equal(game.cause, "rocks");
  assert.equal(game.player.score, 0);
});

test("leaving an empty lane gives nothing", () => {
  const game = createEmptyGame();
  addItem(game, "rocks", 2, game.player.y - 100);
  steer(game, LEFT);
  playFor(game, 1.5);
  assert.equal(game.player.score, 0);
});

test("a camel that has already left the lane is not a near miss", () => {
  const game = createEmptyGame();
  const almostDone = CONFIG.camel.crossSeconds - 0.1;
  addObstacleArriving(game, 0.3, () => addCamel(game, MIDDLE, 2, 0, almostDone));
  steer(game, LEFT);
  playFor(game, 1.5);
  assert.equal(game.cause, null);
  assert.equal(game.player.score, 0);
});
