// توزيع العوائق والطرود والبطاريات مع ضمان ممر آمن
import { CONFIG, LANES, laneCenter, ramp, speedAt } from "./config.js";
import { futureX } from "./collision.js";

const STILL_OBSTACLES = ["pothole", "rocks", "truck"];

export function createSpawner(random = Math.random) {
  return {
    random,
    distanceToNextRow: 0,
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

  const frontY = spawnLine(speed) - spawner.distanceToNextRow;
  const row = createRow(spawner, time, speed, frontY);
  spawner.distanceToNextRow += rowSpacing(row, time, speed);
  return row;
}

// الصفوف تبدأ فوق الأفق حتى يظهر التحذير قبل الجمل
function spawnLine(speed) {
  return CONFIG.view.horizon - speed * CONFIG.camel.warningSeconds;
}

// المسافة بين بداية صف وبداية الصف التالي
function rowSpacing(row, time, speed) {
  const longest = Math.max(...row.map((item) => item.height));
  return longest + CONFIG.player.height + gapSeconds(time) * speed;
}

function gapSeconds(time) {
  return ramp(CONFIG.spawn.gapSeconds.start, CONFIG.spawn.gapSeconds.end, time);
}

function createRow(spawner, time, speed, frontY) {
  const previousLane = spawner.safeLane;
  spawner.safeLane = chooseSafeLane(spawner.random, previousLane);
  const seconds = dodgeSeconds(time, speed);
  const blocked = chooseBlockedLanes(spawner, previousLane, time, seconds);
  const obstacles = createObstacles(spawner.random, blocked, frontY);
  spawner.openLanes = lanesAfterRow(obstacles, blocked);
  return [...obstacles, ...createPickup(spawner, time, frontY)];
}

// الممر الآمن هو نفس الممر السابق أو ممر بجانبه
function chooseSafeLane(random, previousLane) {
  return pick(random, LANES.filter((lane) => Math.abs(lane - previousLane) <= 1));
}

// يغلق ممرا أو ممرين، ثم يفتح ممرا إذا كان الصف غير عادل
function chooseBlockedLanes(spawner, previousLane, time, seconds) {
  const { random, safeLane, openLanes } = spawner;
  const others = LANES.filter((lane) => lane !== safeLane);
  if (random() < 0.5) others.reverse();
  // نغلق الممر السابق أولا حتى لا يبقى اللاعب في مكانه
  others.sort((a, b) => Math.abs(a - previousLane) - Math.abs(b - previousLane));
  const { start, end } = CONFIG.spawn.twoLanesChance;
  const count = random() < ramp(start, end, time) ? 2 : 1;
  const blocked = others.slice(0, count);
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

// الوقت المتاح للاعب، والطريق يكون أسرع عند وصول الصف
function dodgeSeconds(time, speed) {
  const travelSeconds = CONFIG.camel.warningSeconds + visibleSeconds(speed);
  const arrivalSpeed = speedAt(time + travelSeconds);
  return Math.min(gapSeconds(time), visibleSeconds(arrivalSpeed));
}

// الوقت بين ظهور العائق ووصوله إلى الدراجة
export function visibleSeconds(speed) {
  const playerTop = CONFIG.player.y - (CONFIG.player.height * CONFIG.hitboxScale) / 2;
  return (playerTop - CONFIG.view.horizon) / speed;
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

// هل دخل الشيء إلى الجزء الظاهر من الطريق؟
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

// يحذف الأشياء التي خرجت من أسفل الشاشة
export function removePassed(items) {
  return items.filter((item) => item.y - item.height / 2 < CONFIG.view.height);
}

function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}
