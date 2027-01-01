// الدراجة: الحركة والبطارية والنقاط
import { CONFIG, laneCenter, ramp } from "./config.js";

export function createPlayer() {
  const lane = CONFIG.player.startLane;
  const x = laneCenter(lane);
  return {
    lane,
    x,
    y: CONFIG.player.y,
    width: CONFIG.player.width,
    height: CONFIG.player.height,
    fromX: x,
    moveSeconds: CONFIG.player.laneChangeSeconds,
    battery: CONFIG.battery.max,
    score: 0,
    multiplier: 1,
  };
}

// يبدأ تغيير الممر، ويرجع false إذا كان الممر خارج الطريق
export function changeLane(player, direction) {
  const nextLane = player.lane + direction;
  if (nextLane < 0 || nextLane >= CONFIG.road.lanes) return false;
  player.lane = nextLane;
  player.fromX = player.x;
  player.moveSeconds = 0;
  return true;
}

// يحرك الدراجة بنعومة نحو الممر الجديد
export function movePlayer(player, dt) {
  const total = CONFIG.player.laneChangeSeconds;
  player.moveSeconds = Math.min(player.moveSeconds + dt, total);
  const progress = player.moveSeconds / total;
  const eased = progress * (2 - progress);
  player.x = player.fromX + (laneCenter(player.lane) - player.fromX) * eased;
}

// سرعة استهلاك البطارية في الثانية
export function drainRate(time) {
  return ramp(CONFIG.battery.drain.start, CONFIG.battery.drain.end, time);
}

export function drainBattery(player, time, dt) {
  player.battery = Math.max(0, player.battery - drainRate(time) * dt);
}

export function chargeBattery(player) {
  player.battery = Math.min(CONFIG.battery.max, player.battery + CONFIG.battery.pickup);
}

// يضيف نقاط الطرد ثم يرفع المضاعف للطرد التالي
export function collectParcel(player) {
  const points = CONFIG.score.parcel * player.multiplier;
  player.score += points;
  player.multiplier = Math.min(player.multiplier + 1, CONFIG.score.maxMultiplier);
  return points;
}

// طرد ضائع: المضاعف يرجع إلى 1
export function missParcel(player) {
  player.multiplier = 1;
}

export function addNearMiss(player) {
  player.score += CONFIG.score.nearMiss;
  return CONFIG.score.nearMiss;
}
