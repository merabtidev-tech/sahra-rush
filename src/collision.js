// الاصطدام والنجاة في آخر لحظة
import { CONFIG, laneCenter } from "./config.js";

const PICKUPS = ["parcel", "battery"];

export function isObstacle(item) {
  return !PICKUPS.includes(item.kind);
}

// منطقة الاصطدام أصغر من الرسم
export function hitbox(body, x = body.x) {
  const halfWidth = (body.width * CONFIG.hitboxScale) / 2;
  const halfHeight = (body.height * CONFIG.hitboxScale) / 2;
  return {
    left: x - halfWidth,
    right: x + halfWidth,
    top: body.y - halfHeight,
    bottom: body.y + halfHeight,
  };
}

function overlapsX(a, b) {
  return a.left < b.right && a.right > b.left;
}

function overlapsY(a, b) {
  return a.top < b.bottom && a.bottom > b.top;
}

export function touches(a, b) {
  const boxA = hitbox(a);
  const boxB = hitbox(b);
  return overlapsX(boxA, boxB) && overlapsY(boxA, boxB);
}

// أول عائق يلمس الدراجة
export function findCrash(player, items) {
  return items.find((item) => isObstacle(item) && touches(player, item)) ?? null;
}

// هل مر الشيء خلف الدراجة؟
export function isBehind(player, item) {
  return hitbox(item).top > hitbox(player).bottom;
}

// هل وصل العائق إلى مقدمة الدراجة؟
export function hasReached(player, item) {
  return hitbox(item).bottom >= hitbox(player).top;
}

// مكان الجمل بعد وقت قصير، وباقي العوائق لا تتحرك
export function futureX(item, seconds) {
  if (item.kind !== "camel") return item.x;
  const progress = Math.min((item.crossed + seconds) / CONFIG.camel.crossSeconds, 1);
  const from = laneCenter(item.fromLane);
  return from + (laneCenter(item.toLane) - from) * progress;
}

// هل كان الاصطدام قريبا جدا في الممر الذي تركه اللاعب؟
export function isNearMiss(player, leftLane, item, speed) {
  if (!isObstacle(item) || hasReached(player, item)) return false;
  const distance = hitbox(player).top - hitbox(item).bottom;
  const seconds = distance / speed;
  if (seconds > CONFIG.score.nearMissSeconds) return false;
  return overlapsX(hitbox(player, laneCenter(leftLane)), hitbox(item, futureX(item, seconds)));
}
