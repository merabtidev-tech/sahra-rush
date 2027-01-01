// توزيع العوائق والطرود والبطاريات مع ضمان ممر آمن
import { CONFIG, LANES, laneCenter, ramp, speedAt } from "./config.js";
import { futureX } from "./collision.js";

const STILL_OBSTACLES = ["pothole", "rocks", "truck"];
// مقدمة الدراجة في حساب الاصطدام
const PLAYER_TOP = CONFIG.player.y - (CONFIG.player.height * CONFIG.hitboxScale) / 2;

export function createSpawner(random = Math.random) {
  return {
    random,
    // رقم سالب يعني أن الصفوف الأولى أقرب إلى اللاعب
    distanceToNextRow: CONFIG.view.firstRowDistance - CONFIG.view.spawnDistance,
    safeLane: CONFIG.player.startLane,
    // الممرات التي يمكن أن يكون فيها اللاعب بعد آخر صف
    openLanes: [...LANES],
    nextBatteryAt: CONFIG.spawn.batteryEverySeconds,
  };
}

// يرجع الأشياء الجديدة التي ظهرت في هذا الإطار
export function spawnItems(spawner, time, speed, dt) {
  spawner.distanceToNextRow -= speed * dt;
  if (spawner.distanceToNextRow > 0) return [];

  const frontY = CONFIG.player.y - CONFIG.view.spawnDistance - spawner.distanceToNextRow;
  const arrival = arrivalTime(time, frontY);
  const row = createRow(spawner, time, arrival, frontY);
  spawner.distanceToNextRow += rowSpacing(row, arrival);
  return row;
}

// متى يصل الصف إلى الدراجة؟ الطريق يسرع أثناء ذلك
function arrivalTime(time, frontY) {
  const distance = PLAYER_TOP - frontY;
  const halfWay = distance / speedAt(time) / 2;
  return time + distance / speedAt(time + halfWay);
}

// المسافة بين بداية صف وبداية الصف التالي
function rowSpacing(row, arrival) {
  const longest = Math.max(...row.map((item) => item.height));
  return longest + CONFIG.player.height + gapSeconds(arrival) * speedAt(arrival);
}

function gapSeconds(time) {
  return ramp(CONFIG.spawn.gapSeconds.start, CONFIG.spawn.gapSeconds.end, time);
}

function createRow(spawner, time, arrival, frontY) {
  const previousLane = spawner.safeLane;
  spawner.safeLane = chooseSafeLane(spawner.random, previousLane);
  const blocked = chooseBlockedLanes(spawner, previousLane, arrival);
  const obstacles = createObstacles(spawner.random, blocked, frontY);
  spawner.openLanes = lanesAfterRow(obstacles, blocked);
  return [...obstacles, ...createPickup(spawner, time, frontY)];
}

// الممر الآمن هو نفس الممر السابق أو ممر بجانبه
function chooseSafeLane(random, previousLane) {
  return pick(random, LANES.filter((lane) => Math.abs(lane - previousLane) <= 1));
}

// يغلق ممرا أو ممرين، ثم يفتح ممرا إذا كان الصف غير عادل
function chooseBlockedLanes(spawner, previousLane, arrival) {
  const { random, safeLane, openLanes } = spawner;
  const others = LANES.filter((lane) => lane !== safeLane);
  if (random() < 0.5) others.reverse();
  // نغلق الممر السابق أولا حتى لا يبقى اللاعب في مكانه
  others.sort((a, b) => Math.abs(a - previousLane) - Math.abs(b - previousLane));
  const { start, end } = CONFIG.spawn.twoLanesChance;
  const count = random() < ramp(start, end, arrival) ? 2 : 1;
  const blocked = others.slice(0, count);
  const seconds = dodgeSeconds(arrival);
  while (!isFairRow(openLanes, freeLanes(blocked), seconds)) blocked.pop();
  return blocked;
}

export function freeLanes(blocked) {
  return LANES.filter((lane) => !blocked.includes(lane));
}

// من كل ممر ممكن يجب أن يصل اللاعب إلى ممر مفتوح
export function isFairRow(openLanes, nextFree, seconds) {
  return openLanes.every((from) => nextFree.some((to) => canReach(from, to, seconds)));
}

// هل الوقت يكفي لرد الفعل وتغيير الممر؟
export function canReach(from, to, seconds) {
  const steps = Math.abs(from - to);
  if (steps === 0) return true;
  const { reactionSeconds, spareSecondsPerLane } = CONFIG.fairness;
  const secondsPerLane = CONFIG.player.laneChangeSeconds + spareSecondsPerLane;
  return reactionSeconds + steps * secondsPerLane <= seconds;
}

// الوقت المتاح للاعب عند وصول الصف
function dodgeSeconds(arrival) {
  return Math.min(gapSeconds(arrival), visibleSeconds(speedAt(arrival)));
}

// الوقت بين خط الأفق والدراجة
// اللاعب يرى أبعد من ذلك، لكن الجمل يبدأ المشي هنا
export function visibleSeconds(speed) {
  return (PLAYER_TOP - CONFIG.view.horizon) / speed;
}

// الجمل يتحرك، لذلك يمكن أن يكون اللاعب في أي ممر بعده
function lanesAfterRow(obstacles, blocked) {
  const hasCamel = obstacles.some((item) => item.kind === "camel");
  return hasCamel ? [...LANES] : freeLanes(blocked);
}

function createObstacles(random, blocked, frontY) {
  const sideBySide = blocked.length === 2 && Math.abs(blocked[0] - blocked[1]) === 1;
  if (sideBySide && random() < CONFIG.camel.chance) {
    return [createCamel(random, blocked, frontY)];
  }
  return blocked.map((lane) => createItem(pick(random, STILL_OBSTACLES), lane, frontY));
}

// الجمل يحجز ممرين: ممره الحالي والممر الذي يذهب إليه
function createCamel(random, blocked, frontY) {
  const fromLane = pick(random, blocked);
  const toLane = blocked.find((lane) => lane !== fromLane);
  return { ...createItem("camel", fromLane, frontY), fromLane, toLane, crossed: 0 };
}

// الطرود والبطاريات تظهر فقط في الممر الآمن
function createPickup(spawner, time, frontY) {
  if (time >= spawner.nextBatteryAt) {
    spawner.nextBatteryAt += CONFIG.spawn.batteryEverySeconds;
    return [createItem("battery", spawner.safeLane, frontY)];
  }
  if (spawner.random() >= CONFIG.spawn.parcelChance) return [];
  return [createItem("parcel", spawner.safeLane, frontY)];
}

export function createItem(kind, lane, frontY) {
  const { width, height } = CONFIG.sizes[kind];
  return { kind, x: laneCenter(lane), y: frontY - height / 2, width, height };
}

// هل وصل الشيء إلى خط الأفق؟ الجمل يبدأ المشي هنا
export function isVisible(item) {
  return item.y + item.height / 2 >= CONFIG.view.horizon;
}

// يحرك كل الأشياء مع الطريق
export function moveItems(items, speed, dt) {
  for (const item of items) {
    item.y += speed * dt;
    if (item.kind === "camel" && isVisible(item)) {
      item.crossed += dt;
      item.x = futureX(item, 0);
    }
  }
}

// يحذف الأشياء التي أصبحت خلف الكاميرا
export function removePassed(items) {
  const end = CONFIG.player.y + CONFIG.view.behindDistance;
  return items.filter((item) => item.y - item.height / 2 < end);
}

function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}
