// أدوات مشتركة بين الاختبارات
import { CONFIG, LANES } from "../src/config.js";
import { isBehind, isObstacle } from "../src/collision.js";
import { createGame, steer, stepGame } from "../src/main.js";
import { createItem, isVisible } from "../src/spawner.js";

export const FRAME = 1 / 60;
const REACTION_SECONDS = 0.3;
const LANE_CHANGE_SECONDS = 0.12;

// أرقام عشوائية ثابتة حتى تكون النتيجة نفسها في كل مرة
export function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

// لعبة بطريق فارغ، والاختبار يضع الأشياء بنفسه
export function createEmptyGame() {
  const game = createGame(seededRandom(1));
  game.spawner.distanceToNextRow = Infinity;
  return game;
}

// frontY هو مكان الحافة الأمامية للشيء
export function addItem(game, kind, lane, frontY) {
  const item = createItem(kind, lane, frontY);
  game.items.push(item);
  return item;
}

export function addCamel(game, fromLane, toLane, frontY, crossed = 0) {
  return Object.assign(addItem(game, "camel", fromLane, frontY), { fromLane, toLane, crossed });
}

// يشغل اللعبة مدة معينة ويجمع الأحداث، ويتوقف عند النهاية
export function playFor(game, seconds) {
  const events = [];
  const frames = Math.round(seconds / FRAME);
  for (let i = 0; i < frames && !game.cause; i += 1) events.push(...stepGame(game, FRAME));
  return events;
}

export function laneOf(item) {
  return Math.round((item.x - CONFIG.road.left) / CONFIG.road.laneWidth - 0.5);
}

// الجمل يحجز ممرين
export function blockedLanes(row) {
  const lanes = row.filter(isObstacle).flatMap((item) => {
    return item.kind === "camel" ? [item.fromLane, item.toLane] : [laneOf(item)];
  });
  return [...new Set(lanes)];
}

export function openLanes(row) {
  const blocked = blockedLanes(row);
  return LANES.filter((lane) => !blocked.includes(lane));
}

export function front(item) {
  return item.y + item.height / 2;
}

// لاعب آلي يرى الصف، ينتظر وقت رد الفعل، ثم يتحرك ممرا بعد ممر
// chooseLane(row, currentLane) يقرر إلى أين يذهب
export function playWithBot(game, seconds, chooseLane, onStep = () => {}) {
  const bot = { row: null, seenAt: 0, target: game.player.lane, movedAt: -1 };
  while (game.time < seconds && !game.cause) {
    onStep(stepGame(game, FRAME));
    lookAhead(game, bot, chooseLane);
    steerBot(game, bot);
  }
}

function lookAhead(game, bot, chooseLane) {
  const row = nextRow(game);
  if (!row.some(isVisible)) return;
  if (bot.row !== row[0]) Object.assign(bot, { row: row[0], seenAt: game.time, hasChosen: false });
  if (bot.hasChosen || game.time - bot.seenAt < REACTION_SECONDS) return;
  bot.target = chooseLane(row, game.player.lane);
  bot.hasChosen = true;
}

// آخر صف ظهر، بعد أن يمر الصف الذي بجانب الدراجة
function nextRow(game) {
  const ahead = game.items.filter((item) => !isBehind(game.player, item));
  const nearest = Math.max(...ahead.map(front));
  return ahead.filter((item) => nearest - front(item) < 1);
}

function steerBot(game, bot) {
  const isMoving = game.time - bot.movedAt < LANE_CHANGE_SECONDS;
  if (isMoving || bot.target === game.player.lane) return;
  steer(game, Math.sign(bot.target - game.player.lane));
  bot.movedAt = game.time;
}
