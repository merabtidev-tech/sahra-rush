// اختبارات العدل: يوجد دائما ممر آمن يصل إليه اللاعب
import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG, LANES, laneCenter, speedAt } from "../src/config.js";
import { hasReached, isBehind, isObstacle } from "../src/collision.js";
import { changeLane, createPlayer, movePlayer } from "../src/player.js";
import { createGame, stepGame } from "../src/main.js";
import { canReach, isFairRow, isVisible } from "../src/spawner.js";
import { FRAME, blockedLanes, laneOf, openLanes, playWithBot, seededRandom } from "./helpers.js";

const REACTION_SECONDS = 0.3;
const LANE_CHANGE_SECONDS = 0.12;
// أطول من أطول جولة ممكنة
const LONG_RUN = 160;

test("the road speed goes from 300 to 800 over 90 seconds, then stays", () => {
  assert.equal(speedAt(0), 300);
  assert.equal(speedAt(45), 550);
  assert.equal(speedAt(90), 800);
  assert.equal(speedAt(300), 800);
});

test("a lane change takes 0.12 seconds and moves smoothly", () => {
  const player = createPlayer();
  changeLane(player, 1);
  const places = Array.from({ length: 6 }, () => {
    movePlayer(player, 0.02);
    return player.x;
  });
  places.reduce((before, after) => {
    assert.ok(after > before);
    return after;
  }, laneCenter(1));
  assert.ok(places[4] < laneCenter(2));
  assert.ok(Math.abs(places[5] - laneCenter(2)) < 0.001);
});

test("the scooter cannot leave the road", () => {
  const player = createPlayer();
  assert.equal(changeLane(player, -1), true);
  assert.equal(changeLane(player, -1), false);
  assert.equal(player.lane, 0);
});

test("two lanes need more time than one lane", () => {
  assert.equal(canReach(1, 1, 0), true);
  assert.equal(canReach(0, 1, 0.4), false);
  assert.equal(canReach(0, 1, 0.5), true);
  assert.equal(canReach(0, 2, 0.5), false);
  assert.equal(canReach(0, 2, 0.7), true);
});

test("a row is fair only if every possible lane has a way out", () => {
  assert.equal(isFairRow([0, 2], [0], 0.5), false);
  assert.equal(isFairRow([0, 2], [0], 0.7), true);
  assert.equal(isFairRow([0, 2], [1], 0.5), true);
  assert.equal(isFairRow([1], [], 10), false);
});

// نقيس الأوقات الحقيقية من اللعبة ولا نثق بحساب spawner
test("every row leaves a safe lane that can be reached in time", () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const rows = recordRows(createGame(seededRandom(seed)), LONG_RUN);
    assert.ok(rows.length > 150);
    rows.forEach((row, index) => assertRowIsFair(row, rows[index - 1], seed));
  }
});

// أين يمكن أن يكون اللاعب بعد الصف السابق؟
function assertRowIsFair(row, previous, seed) {
  const free = openLanes(row.items);
  const fromLanes = previous && !hasCamel(previous) ? openLanes(previous.items) : LANES;
  const startAt = Math.max(row.visibleAt, previous?.passedAt ?? 0);
  const seconds = row.reachedAt - startAt - REACTION_SECONDS;
  for (const from of fromLanes) {
    const steps = Math.min(...free.map((lane) => Math.abs(lane - from)));
    const place = `seed ${seed}, ${row.visibleAt.toFixed(1)} s, lane ${from}`;
    assert.ok(steps === 0 || steps * LANE_CHANGE_SECONDS <= seconds, place);
  }
}

function hasCamel(row) {
  return row.items.some((item) => item.kind === "camel");
}

// يسجل متى يظهر كل صف ومتى يصل ومتى يمر
function recordRows(game, seconds) {
  const rows = [];
  let known = new Set();
  while (game.time < seconds) {
    stepGame(game, FRAME);
    const added = game.items.filter((item) => !known.has(item));
    if (added.length > 0) rows.push({ items: added });
    known = new Set(game.items);
    rows.slice(-4).forEach((row) => recordTimes(row, game));
  }
  return rows.filter((row) => row.passedAt !== undefined);
}

function recordTimes(row, game) {
  const obstacles = row.items.filter(isObstacle);
  if (obstacles.some(isVisible)) row.visibleAt ??= game.time;
  if (obstacles.some((item) => hasReached(game.player, item))) row.reachedAt ??= game.time;
  if (obstacles.every((item) => isBehind(game.player, item))) row.passedAt ??= game.time;
}

test("parcels and batteries are never in a blocked lane", () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    for (const { items } of recordRows(createGame(seededRandom(seed)), LONG_RUN)) {
      const pickups = items.filter((item) => !isObstacle(item));
      pickups.forEach((item) => assert.ok(!blockedLanes(items).includes(laneOf(item))));
    }
  }
});

test("the next pickup is never more than one lane away", () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const rows = recordRows(createGame(seededRandom(seed)), LONG_RUN);
    const lanes = rows.map(({ items }) => items.filter((item) => !isObstacle(item)).map(laneOf)[0]);
    lanes.slice(1).forEach((lane, index) => {
      const previous = lanes[index];
      // بعض الصفوف بدون طرد أو بطارية
      if (lane === undefined || previous === undefined) return;
      assert.ok(Math.abs(lane - previous) <= 1, `seed ${seed}, row ${index + 1}`);
    });
  }
});

test("a player who picks any open lane always survives the obstacles", () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const game = createGame(seededRandom(seed));
    const random = seededRandom(seed + 1000);
    const chooseLane = (row, lane) => randomReachableLane(game, row, lane, random);
    playWithBot(game, LONG_RUN, chooseLane, () => (game.player.battery = CONFIG.battery.max));
    assert.equal(game.cause, null, `seed ${seed}, ${game.time.toFixed(1)} s`);
  }
});

// أي ممر مفتوح يكفي الوقت للوصول إليه
function randomReachableLane(game, row, lane, random) {
  const playerTop = game.player.y - (game.player.height * 0.8) / 2;
  const rowFront = Math.max(...row.map((item) => item.y + item.height / 2));
  const seconds = (playerTop - rowFront) / speedAt(game.time);
  const lanes = openLanes(row).filter((to) => Math.abs(to - lane) * LANE_CHANGE_SECONDS <= seconds);
  return lanes[Math.floor(random() * lanes.length)] ?? lane;
}

test("a perfect player can collect every parcel, and the run lasts 1-3 minutes", () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const game = createGame(seededRandom(seed));
    let missed = 0;
    playWithBot(game, 300, followPickups, (events) => {
      missed += events.filter((event) => event.type === "missed").length;
    });
    assert.equal(missed, 0, `seed ${seed}`);
    assert.equal(game.cause, "battery", `seed ${seed}`);
    assert.ok(game.time >= 60 && game.time <= 180, `${game.time} s`);
  }
});

function followPickups(row, lane) {
  const pickup = row.find((item) => !isObstacle(item));
  if (pickup) return laneOf(pickup);
  const free = openLanes(row);
  return free.includes(lane) ? lane : free[0];
}
