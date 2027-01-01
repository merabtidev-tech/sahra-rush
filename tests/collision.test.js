// اختبارات الاصطدام
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG, LANES, laneCenter } from "../src/config.js";
import { findCrash, hitbox, touches } from "../src/collision.js";
import { createPlayer } from "../src/player.js";
import { stepGame } from "../src/main.js";
import { createItem } from "../src/spawner.js";
import { addCamel, addItem, createEmptyGame, playFor } from "./helpers.js";

const OBSTACLES = ["camel", "pothole", "rocks", "truck"];
const PICKUPS = ["parcel", "battery"];
const MIDDLE = 1;

// يضع الشيء بجانب الدراجة أو فوقها
function itemAtPlayer(kind, lane) {
  const player = createPlayer();
  const item = createItem(kind, lane, player.y);
  item.y = player.y;
  return { player, item };
}

test("hitboxes are 20% smaller than the drawings", () => {
  const box = hitbox({ x: 100, y: 200, width: 50, height: 80 });
  assert.deepEqual(box, { left: 80, right: 120, top: 168, bottom: 232 });
});

test("drawings that only touch at the edge do not collide", () => {
  const { player, item } = itemAtPlayer("rocks", MIDDLE);
  const drawnDistance = (player.height + item.height) / 2;
  item.y = player.y - drawnDistance * 0.81;
  assert.equal(touches(player, item), false);
  item.y = player.y - drawnDistance * 0.79;
  assert.equal(touches(player, item), true);
});

for (const kind of OBSTACLES) {
  test(`${kind} in the same lane is a crash`, () => {
    const { player, item } = itemAtPlayer(kind, MIDDLE);
    assert.equal(findCrash(player, [item]), item);
  });

  test(`${kind} in the next lane is not a crash`, () => {
    for (const lane of [0, 2]) {
      const { player, item } = itemAtPlayer(kind, lane);
      assert.equal(findCrash(player, [item]), null);
    }
  });

  test(`hitting ${kind} ends the run with the right cause`, () => {
    const game = createEmptyGame();
    const front = game.player.y - 100;
    if (kind === "camel") addCamel(game, MIDDLE, 2, front);
    else addItem(game, kind, MIDDLE, front);
    playFor(game, 1);
    assert.equal(game.cause, kind);
  });
}

test("pickups never cause a crash", () => {
  for (const kind of PICKUPS) {
    const { player, item } = itemAtPlayer(kind, MIDDLE);
    assert.equal(findCrash(player, [item]), null);
  }
});

test("nothing is skipped at top speed with the longest frame", () => {
  const { maxDelta } = CONFIG.loop;
  for (let offset = 0; offset < 40; offset += 1) {
    const game = createEmptyGame();
    game.time = 90;
    addItem(game, "pothole", MIDDLE, game.player.y - 200 - offset);
    for (let i = 0; i < 12 && !game.cause; i += 1) stepGame(game, maxDelta);
    assert.equal(game.cause, "pothole", `offset ${offset}`);
  }
});

test("a camel waits outside the road view, then walks slowly to the next lane", () => {
  const game = createEmptyGame();
  const camel = addCamel(game, 0, 1, CONFIG.view.horizon - 60);
  game.player.x = laneCenter(2);
  game.player.lane = 2;
  game.player.fromX = game.player.x;
  playFor(game, 0.15);
  assert.equal(camel.x, laneCenter(0));
  playFor(game, 0.65);
  assert.ok(camel.x > laneCenter(0) && camel.x < laneCenter(1));
  playFor(game, 0.9);
  assert.equal(camel.x, laneCenter(1));
});

test("a camel in the middle of its walk blocks both lanes but not the third", () => {
  const blocked = LANES.filter((lane) => {
    const { player, item } = itemAtPlayer("camel", 0);
    item.x = (laneCenter(0) + laneCenter(1)) / 2;
    player.x = laneCenter(lane);
    return findCrash(player, [item]) !== null;
  });
  assert.deepEqual(blocked, [0, 1]);
});
