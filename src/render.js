// الرسم والمؤثرات فقط، بدون قواعد اللعب
import { CONFIG, laneCenter } from "./config.js";
import { isObstacle } from "./collision.js";
import { isVisible } from "./spawner.js";

const { width: WIDTH, height: HEIGHT, horizon: HORIZON } = CONFIG.view;
const ROAD_LEFT = CONFIG.road.left;
const ROAD_WIDTH = CONFIG.road.laneWidth * CONFIG.road.lanes;
const ROAD_RIGHT = ROAD_LEFT + ROAD_WIDTH;
const FULL_CIRCLE = Math.PI * 2;
// رسم زائد خارج الحافة حتى لا يظهر فراغ عند الاهتزاز
const BLEED = 12;
const DASH = { length: 30, gap: 30 };
const SCENERY_STEP = 118;
const SIDE_DUNE_STEP = 210;
const KSAR_STEP = 290;

const COLORS = {
  skyTop: "#12296b",
  skyMiddle: "#2b5aa5",
  skyGlow: "#f0a868",
  sun: "#ffe3a3",
  farDune: "#c9805a",
  nearDune: "#dba25f",
  sand: "#e2b272",
  sandLight: "#efcb93",
  sandDark: "#cb9555",
  road: "#6f5d4f",
  roadEdge: "#5b4a3e",
  line: "#f3dfb8",
  terracotta: "#b5532f",
  terracottaLight: "#cf6e43",
  terracottaDark: "#833821",
  cream: "#fff3dc",
  gold: "#ffd27a",
  dark: "#2b1a12",
  panel: "rgba(43, 26, 18, 0.9)",
  shadow: "rgba(43, 26, 18, 0.28)",
  turquoise: "#1bd3c4",
  turquoiseDark: "#0c8f8a",
  glow: "rgba(27, 211, 196, 0.3)",
  palm: "#587a34",
  palmDark: "#3e5a26",
  trunk: "#7d5230",
  camel: "#dba463",
  camelDark: "#ad7438",
  rock: "#b3a596",
  rockLight: "#d3c8ba",
  rockDark: "#75685c",
  truck: "#c43d2b",
  truckDark: "#8b2519",
  tarp: "#ead7ad",
  tarpDark: "#c9ae7a",
  glass: "#243a5c",
  hazard: "#ffa62b",
  box: "#c98d4c",
  boxLight: "#e8ba7a",
  boxLine: "#6b431f",
};

const PAINTERS = {
  camel: paintCamel,
  pothole: paintPothole,
  rocks: paintRocks,
  truck: paintTruck,
  parcel: paintParcel,
  battery: paintBattery,
};

const ENDING_TEXT = {
  camel: "You hit a camel",
  pothole: "You fell into a pothole",
  rocks: "You hit some rocks",
  truck: "You hit a parked truck",
  battery: "Your battery ran out",
};

// ---------- حجم الشاشة ----------

// يضبط حجم اللعبة على الشاشة مع صورة حادة
export function fitCanvas(canvas) {
  const scale = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
  const ratio = Math.min(window.devicePixelRatio || 1, CONFIG.view.maxPixelRatio);
  const pixelWidth = Math.round(WIDTH * scale * ratio);
  const pixelHeight = Math.round(HEIGHT * scale * ratio);
  if (canvas.width === pixelWidth && canvas.height === pixelHeight) return;
  canvas.width = pixelWidth;
  canvas.height = pixelHeight;
  canvas.style.width = `${pixelWidth / ratio}px`;
  canvas.style.height = `${pixelHeight / ratio}px`;
}

// ---------- المؤثرات ----------

export function createEffects() {
  return { dust: [], dustDebt: 0, popups: [], shakeLeft: 0 };
}

export function updateEffects(effects, dt) {
  effects.shakeLeft = Math.max(0, effects.shakeLeft - dt);
  effects.popups.forEach((popup) => (popup.age += dt));
  effects.popups = effects.popups.filter((popup) => popup.age < CONFIG.popup.seconds);
  effects.dust.forEach((grain) => moveDust(grain, dt));
  effects.dust = effects.dust.filter((grain) => grain.age < CONFIG.effects.dustSeconds);
}

function moveDust(grain, dt) {
  grain.age += dt;
  grain.x += grain.speedX * dt;
  grain.y += grain.speedY * dt;
}

// غبار خلف العجلة
export function emitDust(effects, player, speed, dt) {
  effects.dustDebt += CONFIG.effects.dustPerSecond * dt;
  while (effects.dustDebt >= 1) {
    effects.dustDebt -= 1;
    effects.dust.push({
      x: player.x + randomBetween(-7, 7),
      y: player.y + player.height / 2 - 4,
      speedX: randomBetween(-26, 26),
      speedY: speed * randomBetween(0.2, 0.45),
      size: randomBetween(4, 8),
      age: 0,
    });
  }
}

// اهتزاز قصير وسحابة غبار
export function showCrash(effects, player) {
  effects.shakeLeft = CONFIG.effects.shakeSeconds;
  for (let i = 0; i < CONFIG.effects.crashDust; i += 1) {
    const angle = (i / CONFIG.effects.crashDust) * FULL_CIRCLE;
    const speed = randomBetween(60, 150);
    effects.dust.push({
      x: player.x,
      y: player.y - player.height / 3,
      speedX: Math.cos(angle) * speed,
      speedY: Math.sin(angle) * speed,
      size: randomBetween(7, 12),
      age: 0,
    });
  }
}

// نص صغير يصعد فوق الدراجة، والنصوص لا تختلط
export function addPopup(effects, text, player) {
  const stack = effects.popups.length * CONFIG.popup.spacing;
  effects.popups.push({ text, x: player.x, y: player.y - player.height - stack, age: 0 });
}

function randomBetween(from, to) {
  return from + Math.random() * (to - from);
}

// ---------- الإطار الكامل ----------

// view: { state, game, best, effects, overSeconds, muted, calm }
// calm يعني أن اللاعب يفضل حركة أقل
export function render(ctx, view) {
  const { canvas } = ctx;
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  ctx.save();
  shakeScreen(ctx, view.effects.shakeLeft);
  drawWorld(ctx, view);
  ctx.restore();
  if (view.state !== "start") drawHud(ctx, view.game.player);
  if (view.state === "start") drawStart(ctx);
  if (view.state === "paused") drawPaused(ctx);
  if (view.state === "gameover") drawGameOver(ctx, view);
  drawSpeaker(ctx, view.muted);
}

function shakeScreen(ctx, secondsLeft) {
  if (secondsLeft <= 0) return;
  const size = CONFIG.effects.shakeSize * (secondsLeft / CONFIG.effects.shakeSeconds);
  ctx.translate(Math.sin(secondsLeft * 95) * size, Math.cos(secondsLeft * 75) * size);
}

function drawWorld(ctx, view) {
  const { game, effects, calm } = view;
  drawGround(ctx, game.distance, calm);
  drawRoad(ctx, game.distance);
  drawScenery(ctx, game.distance);
  game.items.forEach((item) => drawItem(ctx, item, game.time, calm));
  effects.dust.forEach((grain) => drawDust(ctx, grain));
  drawPlayer(ctx, game, calm);
  drawHorizon(ctx, game, calm);
  game.items.forEach((item) => drawCamelWarning(ctx, item));
  effects.popups.forEach((popup) => drawPopup(ctx, popup, calm));
}

// ---------- الأرض والطريق ----------

function drawGround(ctx, distance, calm) {
  drawRect(ctx, COLORS.sand, -BLEED, -BLEED, WIDTH + BLEED * 2, HEIGHT + BLEED * 2);
  // الكثبان الجانبية أبطأ من الطريق
  const shift = distance * (calm ? 1 : CONFIG.parallax.sideDunes);
  forEachStep(shift, SIDE_DUNE_STEP, 120, (y, index) => {
    drawSideDune(ctx, -BLEED, y, 1);
    drawSideDune(ctx, WIDTH + BLEED, y + (index % 2 ? 90 : 60), -1);
  });
}

// side يساوي 1 في اليسار و -1 في اليمين
function drawSideDune(ctx, x, y, side) {
  ctx.fillStyle = COLORS.sandLight;
  ctx.beginPath();
  ctx.moveTo(x, y - 70);
  ctx.quadraticCurveTo(x + side * 62, y - 30, x + side * 64, y + 20);
  ctx.quadraticCurveTo(x + side * 40, y + 50, x, y + 64);
  ctx.fill();
  ctx.fillStyle = COLORS.sandDark;
  ctx.beginPath();
  ctx.moveTo(x, y - 20);
  ctx.quadraticCurveTo(x + side * 34, y - 6, x + side * 64, y + 20);
  ctx.quadraticCurveTo(x + side * 40, y + 50, x, y + 64);
  ctx.fill();
}

function drawRoad(ctx, distance) {
  drawRect(ctx, COLORS.roadEdge, ROAD_LEFT - 4, 0, ROAD_WIDTH + 8, HEIGHT + BLEED);
  drawRect(ctx, COLORS.road, ROAD_LEFT, 0, ROAD_WIDTH, HEIGHT + BLEED);
  drawRect(ctx, COLORS.line, ROAD_LEFT + 4, 0, 2, HEIGHT + BLEED);
  drawRect(ctx, COLORS.line, ROAD_RIGHT - 6, 0, 2, HEIGHT + BLEED);
  drawLaneLines(ctx, distance);
}

function drawLaneLines(ctx, distance) {
  forEachStep(distance, DASH.length + DASH.gap, DASH.length, (y) => {
    for (let line = 1; line < CONFIG.road.lanes; line += 1) {
      drawRect(ctx, COLORS.line, ROAD_LEFT + CONFIG.road.laneWidth * line - 2, y, 4, DASH.length);
    }
  });
}

// يكرر رسما كل مسافة ثابتة، والرقم index لا يتغير مع الحركة
function forEachStep(distance, step, margin, draw) {
  const first = Math.floor((distance - HEIGHT - margin) / step);
  const last = Math.ceil((distance + margin) / step);
  for (let index = first; index <= last; index += 1) draw(distance - index * step, index);
}

// ---------- جوانب الطريق ----------

const SCENERY = [paintPalm, paintKsarTower, paintShrub, paintPalm, paintKsarHouse, paintShrub, paintKsarTower];

function drawScenery(ctx, distance) {
  forEachStep(distance, SCENERY_STEP, 60, (y, index) => {
    drawAt(ctx, 27, y, pickScenery(index));
    drawAt(ctx, WIDTH - 27, y + SCENERY_STEP / 2, pickScenery(index * 3 + 4));
  });
}

function pickScenery(index) {
  const { length } = SCENERY;
  return SCENERY[((index % length) + length) % length];
}

function paintPalm(ctx) {
  fillEllipse(ctx, COLORS.shadow, 8, 34, 20, 5);
  ctx.lineCap = "round";
  strokeCurve(ctx, COLORS.trunk, 6, [2, 34], [-5, 12], [0, -8]);
  const tips = [[-27, 4], [-25, -16], [-12, -32], [9, -33], [25, -18], [27, 3]];
  tips.forEach(([x, y], index) => {
    const color = index % 2 ? COLORS.palm : COLORS.palmDark;
    strokeCurve(ctx, color, 6, [0, -10], [x * 0.55, y - 9], [x, y]);
  });
  fillEllipse(ctx, COLORS.hazard, -4, -5, 3, 4);
  fillEllipse(ctx, COLORS.hazard, 4, -5, 3, 4);
}

// برج القصر أضيق من الأعلى
function paintKsarTower(ctx) {
  fillEllipse(ctx, COLORS.shadow, 6, 36, 26, 6);
  fillShape(ctx, COLORS.terracotta, [[-20, 37], [-15, -28], [15, -28], [20, 37]]);
  fillShape(ctx, COLORS.terracottaDark, [[9, 37], [7, -28], [15, -28], [20, 37]]);
  drawMerlons(ctx, COLORS.terracottaLight, -15, -28, 4, 8);
  drawRect(ctx, COLORS.terracottaLight, -16, -14, 22, 3);
  drawRect(ctx, COLORS.dark, -9, -6, 4, 8);
  drawRect(ctx, COLORS.dark, 0, -6, 4, 8);
  drawDoor(ctx, -4, 37, 10, 18);
}

function paintKsarHouse(ctx) {
  fillEllipse(ctx, COLORS.shadow, 4, 32, 29, 6);
  drawRect(ctx, COLORS.terracottaLight, -25, -12, 50, 45);
  drawRect(ctx, COLORS.terracotta, 10, -12, 15, 45);
  drawMerlons(ctx, COLORS.terracotta, -25, -12, 6, 9);
  drawRect(ctx, COLORS.dark, -19, 0, 5, 7);
  drawRect(ctx, COLORS.dark, 15, 0, 5, 7);
  drawDoor(ctx, -3, 33, 12, 20);
}

// أسنان أعلى السور
function drawMerlons(ctx, color, left, top, count, step) {
  for (let i = 0; i < count; i += 1) {
    const x = left + i * step;
    fillShape(ctx, color, [[x, top + 1], [x + 1, top - 7], [x + step - 3, top - 7], [x + step - 2, top + 1]]);
  }
}

function drawDoor(ctx, x, bottom, width, height) {
  ctx.fillStyle = COLORS.dark;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, bottom - height, width, height, [width / 2, width / 2, 0, 0]);
  ctx.fill();
}

function paintShrub(ctx) {
  fillEllipse(ctx, COLORS.shadow, 4, 8, 15, 4);
  ctx.lineCap = "round";
  for (const x of [-12, -6, 0, 6, 12]) {
    strokeCurve(ctx, x % 12 ? COLORS.palm : COLORS.palmDark, 4, [0, 8], [x * 0.5, -2], [x, -8 + Math.abs(x) * 0.5]);
  }
}

// ---------- الأفق ----------

function drawHorizon(ctx, game, calm) {
  // الطبقات البعيدة تتحرك أبطأ، وتميل قليلا مع الدراجة
  const shift = (rate) => (calm ? 0 : game.distance * rate + (game.player.x - WIDTH / 2) * rate * 4);
  const { farDunes, ksar, nearDunes } = CONFIG.parallax;
  drawHaze(ctx);
  drawSky(ctx);
  drawDuneLine(ctx, COLORS.farDune, 68, 7, shift(farDunes), 46);
  drawFarKsar(ctx, shift(ksar));
  drawDuneLine(ctx, COLORS.nearDune, 82, 4, shift(nearDunes), 33);
}

// الأشياء تخرج من غبار الأفق
function drawHaze(ctx) {
  const haze = ctx.createLinearGradient(0, HORIZON, 0, HORIZON + 18);
  haze.addColorStop(0, "rgba(219, 162, 95, 0.95)");
  haze.addColorStop(1, "rgba(219, 162, 95, 0)");
  drawRect(ctx, haze, -BLEED, HORIZON, WIDTH + BLEED * 2, 18);
}

function drawSky(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
  sky.addColorStop(0, COLORS.skyTop);
  sky.addColorStop(0.6, COLORS.skyMiddle);
  sky.addColorStop(0.92, COLORS.skyGlow);
  drawRect(ctx, sky, -BLEED, -BLEED, WIDTH + BLEED * 2, HORIZON + BLEED);
  fillEllipse(ctx, COLORS.sun, 262, 60, 10, 10);
}

function drawDuneLine(ctx, color, top, wave, shift, length) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-BLEED, HORIZON);
  for (let x = -BLEED; x <= WIDTH + BLEED; x += 6) {
    const place = (x + shift) / length;
    ctx.lineTo(x, top + Math.sin(place) * wave + Math.sin(place * 0.43 + 2) * wave * 0.6);
  }
  ctx.lineTo(WIDTH + BLEED, HORIZON);
  ctx.fill();
}

function drawFarKsar(ctx, shift) {
  const start = -(((shift % KSAR_STEP) + KSAR_STEP) % KSAR_STEP);
  for (let x = start; x < WIDTH + BLEED; x += KSAR_STEP) paintFarKsar(ctx, x + 40);
}

function paintFarKsar(ctx, x) {
  const blocks = [[0, 20, 14], [14, 30, 11], [25, 17, 20], [45, 25, 12], [57, 14, 18]];
  blocks.forEach(([left, height, width], index) => {
    const color = index % 2 ? COLORS.terracotta : COLORS.terracottaDark;
    drawRect(ctx, color, x + left, 86 - height, width, height);
    drawRect(ctx, color, x + left, 83 - height, 3, 3);
    drawRect(ctx, color, x + left + width - 3, 83 - height, 3, 3);
    drawRect(ctx, COLORS.gold, x + left + width / 2 - 1, 91 - height, 2, 3);
  });
}

// ---------- الدراجة ----------

function drawPlayer(ctx, game, calm) {
  const { player } = game;
  const isCrashed = game.cause !== null && game.cause !== "battery";
  const toTarget = (laneCenter(player.lane) - player.x) / CONFIG.road.laneWidth;
  ctx.save();
  ctx.translate(player.x, player.y);
  fillEllipse(ctx, COLORS.shadow, 5, 8, 17, 28);
  if (isCrashed) ctx.rotate(0.45);
  else if (!calm) ctx.rotate(toTarget * CONFIG.effects.lean);
  paintScooter(ctx);
  paintRider(ctx);
  ctx.restore();
}

function paintScooter(ctx) {
  fillRound(ctx, COLORS.dark, -4, -35, 8, 16, 4);
  fillRound(ctx, COLORS.dark, -5, 20, 10, 15, 4);
  // مقدمة الدراجة
  fillShape(ctx, COLORS.turquoise, [[-6, -30], [6, -30], [11, -14], [-11, -14]]);
  // الجسم
  fillRound(ctx, COLORS.turquoiseDark, -12, -4, 24, 33, 9);
  fillRound(ctx, COLORS.turquoise, -12, -4, 19, 31, 9);
  // المقود والمرايا
  ctx.lineCap = "round";
  strokeLine(ctx, COLORS.dark, 4, [[-17, -18], [17, -18]]);
  fillEllipse(ctx, COLORS.turquoise, -16, -25, 4, 3);
  fillEllipse(ctx, COLORS.turquoise, 16, -25, 4, 3);
  // الضوء الخلفي
  fillRound(ctx, "#ff4a38", -6, 23, 12, 4, 2);
}

// سائق بقميص فاتح وشاش أبيض
function paintRider(ctx) {
  ctx.lineCap = "round";
  strokeLine(ctx, COLORS.cream, 6, [[-9, 2], [-16, -8], [-14, -17]]);
  strokeLine(ctx, COLORS.cream, 6, [[9, 2], [16, -8], [14, -17]]);
  fillRound(ctx, COLORS.cream, -12, -5, 24, 20, 9);
  fillRound(ctx, COLORS.terracotta, -2, -3, 4, 17, 2);
  fillEllipse(ctx, COLORS.dark, 0, -7, 10, 10);
  fillEllipse(ctx, "#ffffff", 0, -7, 8.5, 8.5);
  strokeCurve(ctx, COLORS.tarpDark, 1.5, [-7, -9], [0, -4], [7, -11]);
  strokeCurve(ctx, COLORS.tarpDark, 1.5, [-7, -4], [0, 1], [7, -6]);
}

function drawDust(ctx, grain) {
  const progress = grain.age / CONFIG.effects.dustSeconds;
  ctx.globalAlpha = 0.65 * (1 - progress);
  const size = grain.size * (1 + progress * 1.4);
  fillEllipse(ctx, COLORS.sandLight, grain.x, grain.y, size, size);
  ctx.globalAlpha = 1;
}

// ---------- العوائق والأشياء المفيدة ----------

function drawItem(ctx, item, time, calm) {
  ctx.save();
  ctx.translate(item.x, item.y);
  if (!isObstacle(item)) fillEllipse(ctx, COLORS.glow, 0, 0, 25, 25);
  PAINTERS[item.kind](ctx, item, calm ? 0 : time);
  ctx.restore();
}

// الجمل مرسوم نحو اليمين، ونقلبه إذا ذهب إلى اليسار
function paintCamel(ctx, item, time) {
  ctx.scale(item.toLane < item.fromLane ? -1 : 1, 1);
  const step = Math.sin(time * 9) * 4;
  fillEllipse(ctx, COLORS.shadow, 0, 25, 27, 5);
  ctx.lineCap = "round";
  strokeLine(ctx, COLORS.camelDark, 5, [[-12, 4], [-12 + step, 24]]);
  strokeLine(ctx, COLORS.camelDark, 5, [[11, 4], [11 - step, 24]]);
  strokeLine(ctx, COLORS.camel, 5, [[-19, 3], [-19 - step, 24]]);
  strokeLine(ctx, COLORS.camel, 5, [[5, 4], [5 + step, 24]]);
  strokeLine(ctx, COLORS.camelDark, 3, [[-25, -4], [-29, 7]]);
  fillEllipse(ctx, COLORS.camel, -7, -1, 20, 10);
  fillEllipse(ctx, COLORS.camel, -7, -12, 11, 13);
  strokeCurve(ctx, COLORS.camel, 8, [9, 0], [21, 4], [20, -18]);
  paintCamelHead(ctx);
  // غطاء ملون على السنام
  fillShape(ctx, COLORS.terracotta, [[-17, -14], [3, -14], [6, 4], [-20, 4]]);
  drawRect(ctx, COLORS.gold, -19, -2, 24, 3);
}

function paintCamelHead(ctx) {
  fillEllipse(ctx, COLORS.camel, 23, -20, 8, 5);
  fillEllipse(ctx, COLORS.camelDark, 29, -18, 3, 3);
  fillEllipse(ctx, COLORS.camelDark, 17, -25, 2, 3);
  fillEllipse(ctx, COLORS.dark, 23, -22, 1.6, 1.6);
}

function paintPothole(ctx) {
  const edge = [[-26, 2], [-19, -12], [-4, -17], [12, -13], [25, -4], [22, 10], [7, 17], [-13, 14]];
  const inside = edge.map(([x, y]) => [x * 0.86, y * 0.82]);
  const deep = edge.map(([x, y]) => [x * 0.74, y * 0.62 - 2]);
  fillShape(ctx, "#cdb79c", edge);
  fillShape(ctx, "#4a3528", inside);
  fillShape(ctx, "#0f0a08", deep);
}

function paintRocks(ctx) {
  fillEllipse(ctx, COLORS.shadow, 2, 15, 25, 5);
  paintRock(ctx, -9, 0, 1);
  paintRock(ctx, 12, 4, 0.8);
  paintRock(ctx, 0, 12, 0.45);
}

function paintRock(ctx, x, y, size) {
  const at = (points) => points.map(([px, py]) => [x + px * size, y + py * size]);
  fillShape(ctx, COLORS.rockDark, at([[-16, 16], [-15, -4], [-5, -19], [8, -16], [16, 0], [15, 16]]));
  fillShape(ctx, COLORS.rock, at([[-13, 13], [-12, -3], [-4, -16], [6, -13], [5, 13]]));
  fillShape(ctx, COLORS.rockLight, at([[-12, -3], [-4, -16], [6, -13], [0, -3]]));
}

// شاحنة واقفة مثل ما نراها من الخلف ومن الأعلى
function paintTruck(ctx, item, time) {
  fillRound(ctx, COLORS.shadow, -22, -48, 56, 106, 6);
  for (const y of [-42, 12, 30]) {
    fillRound(ctx, COLORS.dark, -28, y, 8, 17, 3);
    fillRound(ctx, COLORS.dark, 20, y, 8, 17, 3);
  }
  // المقصورة
  fillRound(ctx, COLORS.truckDark, -24, -55, 48, 34, 8);
  fillRound(ctx, COLORS.glass, -20, -52, 40, 10, 4);
  fillRound(ctx, COLORS.truck, -21, -43, 42, 19, 4);
  paintCargo(ctx);
  paintTruckBack(ctx, time);
}

// حمولة مغطاة ومربوطة بالحبال
function paintCargo(ctx) {
  drawRect(ctx, COLORS.truckDark, -26, -20, 52, 64);
  fillRound(ctx, COLORS.tarpDark, -22, -18, 44, 60, 7);
  fillRound(ctx, COLORS.tarp, -22, -18, 35, 57, 7);
  ctx.lineCap = "butt";
  strokeLine(ctx, COLORS.trunk, 2, [[-22, -4], [22, -4]]);
  strokeLine(ctx, COLORS.trunk, 2, [[-22, 12], [22, 12]]);
  strokeLine(ctx, COLORS.trunk, 2, [[-22, 28], [22, 28]]);
  strokeLine(ctx, COLORS.trunk, 2, [[0, -18], [0, 42]]);
}

// أضواء التوقف تومض ببطء
function paintTruckBack(ctx, time) {
  fillRound(ctx, COLORS.truck, -27, 41, 54, 14, 3);
  drawRect(ctx, COLORS.cream, -9, 45, 18, 6);
  const isOn = time % 0.8 < 0.45;
  drawRect(ctx, isOn ? COLORS.hazard : COLORS.truckDark, -24, 44, 9, 8);
  drawRect(ctx, isOn ? COLORS.hazard : COLORS.truckDark, 15, 44, 9, 8);
}

function paintParcel(ctx) {
  fillRound(ctx, COLORS.boxLine, -17, -17, 34, 34, 4);
  drawRect(ctx, COLORS.box, -15, -6, 30, 21);
  drawRect(ctx, COLORS.boxLight, -15, -15, 30, 9);
  // شريط بلون الأشياء المفيدة
  drawRect(ctx, COLORS.turquoise, -4, -15, 8, 30);
  drawRect(ctx, COLORS.turquoise, -15, 2, 30, 6);
  drawRect(ctx, COLORS.turquoiseDark, -4, -7, 8, 2);
}

function paintBattery(ctx) {
  fillRound(ctx, COLORS.dark, -6, -19, 12, 8, 2);
  fillRound(ctx, COLORS.dark, -14, -14, 28, 33, 5);
  fillRound(ctx, COLORS.turquoise, -11, -11, 22, 27, 3);
  paintBolt(ctx, COLORS.cream, 0, 2, 1);
}

function paintBolt(ctx, color, x, y, size) {
  const points = [[3, -11], [-7, 2], [-1, 2], [-3, 11], [7, -3], [1, -3]];
  fillShape(ctx, color, points.map(([px, py]) => [x + px * size, y + py * size]));
}

// سهم يبين من أين يأتي الجمل وإلى أين يذهب
function drawCamelWarning(ctx, item) {
  if (item.kind !== "camel" || isVisible(item)) return;
  const from = laneCenter(item.fromLane);
  const to = laneCenter(item.toLane);
  const side = Math.sign(to - from);
  const y = HORIZON + 24;
  const left = Math.min(from, to) - 32;
  fillRound(ctx, COLORS.panel, left, y - 17, CONFIG.road.laneWidth + 64, 34, 17);
  fillRound(ctx, COLORS.gold, Math.min(from + side * 12, to - side * 8), y - 4, 60, 8, 2);
  fillShape(ctx, COLORS.gold, [
    [to + side * 16, y],
    [to - side * 6, y - 12],
    [to - side * 6, y + 12],
  ]);
  drawText(ctx, "!", from - side * 10, y + 1, 26, COLORS.gold);
}

// ---------- معلومات اللعب ----------

function drawHud(ctx, player) {
  drawOutlined(ctx, String(player.score), 14, 24, 26, COLORS.cream, "left");
  drawOutlined(ctx, `x${player.multiplier}`, 306, 24, 26, COLORS.gold, "right");
  drawBatteryBar(ctx, player.battery);
}

function drawBatteryBar(ctx, charge) {
  const bar = { x: 112, y: 14, width: 138, height: 20 };
  const isLow = charge <= CONFIG.battery.low;
  const level = charge / CONFIG.battery.max;
  fillRound(ctx, COLORS.dark, bar.x, bar.y, bar.width, bar.height, 5);
  fillRound(ctx, COLORS.dark, bar.x + bar.width, bar.y + 6, 4, 8, 2);
  drawRect(ctx, isLow ? "#ff6a4d" : COLORS.turquoise, bar.x + 3, bar.y + 3, (bar.width - 6) * level, bar.height - 6);
  paintBolt(ctx, COLORS.cream, bar.x - 12, bar.y + 10, 0.9);
}

// رسم السماعة تحت الزر الشفاف
function drawSpeaker(ctx, muted) {
  ctx.save();
  ctx.translate(336, 24);
  fillShape(ctx, COLORS.cream, [[-10, -4], [-5, -4], [1, -10], [1, 10], [-5, 4], [-10, 4]]);
  ctx.lineCap = "round";
  if (muted) {
    strokeLine(ctx, COLORS.cream, 2.5, [[5, -4], [12, 4]]);
    strokeLine(ctx, COLORS.cream, 2.5, [[12, -4], [5, 4]]);
  } else {
    strokeCurve(ctx, COLORS.cream, 2.5, [5, -4], [8, 0], [5, 4]);
    strokeCurve(ctx, COLORS.cream, 2.5, [9, -8], [15, 0], [9, 8]);
  }
  ctx.restore();
}

function drawPopup(ctx, popup, calm) {
  const progress = popup.age / CONFIG.popup.seconds;
  const rise = calm ? 0 : CONFIG.popup.rise * progress;
  ctx.globalAlpha = 1 - progress * progress;
  drawOutlined(ctx, popup.text, popup.x, popup.y - rise, 18, COLORS.cream, "center");
  ctx.globalAlpha = 1;
}

// ---------- الشاشات ----------

function drawStart(ctx) {
  drawPanel(ctx, 116, 352);
  drawText(ctx, "Sahra Rush", WIDTH / 2 + 2, 174, 48, COLORS.terracotta);
  drawText(ctx, "Sahra Rush", WIDTH / 2, 171, 48, COLORS.cream);
  drawText(ctx, "Collect parcels, dodge obstacles,", WIDTH / 2, 226, 17);
  drawText(ctx, "keep the battery charged", WIDTH / 2, 249, 17);
  drawText(ctx, "Arrows or A / D: change lane", WIDTH / 2, 306, 16);
  drawText(ctx, "Phone: swipe or tap left / right", WIDTH / 2, 331, 16);
  drawText(ctx, "P or Esc: pause", WIDTH / 2, 356, 16);
  drawText(ctx, "Space, Enter or tap to start", WIDTH / 2, 424, 20, COLORS.gold);
}

function drawPaused(ctx) {
  drawPanel(ctx, 220, 170);
  drawText(ctx, "Paused", WIDTH / 2, 282, 44);
  drawText(ctx, "P, Space or tap to continue", WIDTH / 2, 342, 20, COLORS.gold);
}

// تظهر بالتدريج حتى يرى اللاعب الاصطدام
function drawGameOver(ctx, view) {
  const { player, cause } = view.game;
  ctx.save();
  ctx.globalAlpha = Math.min(view.overSeconds / CONFIG.gameOver.restartDelay, 1);
  drawPanel(ctx, 116, 352);
  drawText(ctx, "Game over", WIDTH / 2, 166, 42);
  drawText(ctx, ENDING_TEXT[cause], WIDTH / 2, 210, 19);
  drawText(ctx, "Score", WIDTH / 2, 262, 18);
  drawText(ctx, String(player.score), WIDTH / 2, 304, 56);
  drawText(ctx, `Best ${view.best}`, WIDTH / 2, 358, 22);
  drawText(ctx, "Space, Enter or tap to restart", WIDTH / 2, 424, 20, COLORS.gold);
  ctx.restore();
}

function drawPanel(ctx, top, height) {
  fillRound(ctx, COLORS.panel, 20, top, WIDTH - 40, height, 22);
}

// ---------- أدوات الرسم ----------

function drawAt(ctx, x, y, paint) {
  ctx.save();
  ctx.translate(x, y);
  paint(ctx);
  ctx.restore();
}

function drawRect(ctx, color, x, y, width, height) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function fillRound(ctx, color, x, y, width, height, radius) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();
}

function fillEllipse(ctx, color, x, y, radiusX, radiusY) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, 0, FULL_CIRCLE);
  ctx.fill();
}

function tracePoints(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
}

function fillShape(ctx, color, points) {
  ctx.fillStyle = color;
  tracePoints(ctx, points);
  ctx.fill();
}

function strokeLine(ctx, color, width, points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  tracePoints(ctx, points);
  ctx.stroke();
}

function strokeCurve(ctx, color, width, from, bend, to) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...from);
  ctx.quadraticCurveTo(...bend, ...to);
  ctx.stroke();
}

function setFont(ctx, size, align) {
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
}

function drawText(ctx, text, x, y, size, color = COLORS.cream, align = "center") {
  setFont(ctx, size, align);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// نص بحدود داكنة يقرأ فوق أي لون
function drawOutlined(ctx, text, x, y, size, color, align) {
  setFont(ctx, size, align);
  ctx.strokeStyle = COLORS.dark;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.strokeText(text, x, y);
  drawText(ctx, text, x, y, size, color, align);
}
