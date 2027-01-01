// الرسم والمؤثرات فقط، بدون قواعد اللعب
// العالم يرسم مع WebGL، والنصوص فوقه مع Canvas 2D
import { CONFIG, laneCenter } from "./config.js";
import { isVisible } from "./spawner.js";
import { BACKDROP_STEP, CAMEL_HIP, createModels, LINE_STEP, SAND_STEP, toRgb } from "./models.js";
import {
  add, clearDepth, createCamera, createEngine, createMesh, drawParts, drawShadows, drawSoftParts, moveTo,
  multiply, normalize, projectPoint, scaleBy, startFrame, tilt, turn,
} from "./engine.js";

const { width: WIDTH, height: HEIGHT } = CONFIG.view;
const MIDDLE_X = WIDTH / 2;
const FULL_CIRCLE = Math.PI * 2;

// جانب الطريق: البيوت والنخيل قريبة، والكثبان أبعد
const SCENERY = ["palm", "ksarTower", "shrub", "palm", "ksarHouse", "shrub", "palm", "ksarTower", "palm"];
const SCENERY_STEP = 150;
const SCENERY_X = 196;
const DUNE_STEP = 310;
const DUNE_X = 350;

const COLORS = {
  cream: "#fff3dc",
  gold: "#ffd27a",
  dark: "#2b1a12",
  terracotta: "#b5532f",
  turquoise: "#1bd3c4",
  panel: "rgba(43, 26, 18, 0.9)",
};

// شمس آخر النهار منخفضة ودافئة، من خلف الكاميرا ومن اليمين قليلا
// هكذا تمتد الظلال إلى الأمام ولا تغطي الممرات
const LIGHT = {
  sunDirection: normalize([0.3, 0.62, 0.66]),
  sunColor: [1, 0.74, 0.42],
  skyLight: [0.48, 0.5, 0.64],
  sandLight: [0.52, 0.41, 0.34],
  skyTop: toRgb("#14307a"),
  skyMiddle: toRgb("#3f76bd"),
  hazeColor: toRgb("#f2bf88"),
  hazeRange: [CONFIG.haze.start, CONFIG.haze.end],
  shadowColor: [0.2, 0.1, 0.16, 0.36],
  shadowHeight: 0.5,
};

// الأفق من الأبعد إلى الأقرب، و haze يمنعه من الاختفاء في الضباب
const BACKDROP = [
  { name: "farDunes", z: -9000, y: 0, haze: 0.6 },
  { name: "farKsar", z: -6500, y: 130, haze: 0.35 },
  { name: "nearDunes", z: -6000, y: 0, haze: 0.78 },
];

const ENDING_TEXT = {
  camel: "You hit a camel",
  pothole: "You fell into a pothole",
  rocks: "You hit some rocks",
  truck: "You hit a parked truck",
  battery: "Your battery ran out",
};

// ---------- الشاشة ----------

// game للعالم و hud للنصوص
export function createScreen(gameCanvas, hudCanvas) {
  const screen = { canvases: [gameCanvas, hudCanvas], hud: hudCanvas.getContext("2d"), engine: null, meshes: null };
  buildWorld(screen, gameCanvas);
  // الهاتف قد يوقف WebGL في الخلفية، فنبني العالم من جديد
  gameCanvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  gameCanvas.addEventListener("webglcontextrestored", () => buildWorld(screen, gameCanvas));
  return screen;
}

function buildWorld(screen, canvas) {
  screen.engine = createEngine(canvas);
  if (!screen.engine) return;
  const models = Object.entries(createModels());
  screen.meshes = Object.fromEntries(
    models.map(([name, vertices]) => [name, createMesh(screen.engine, vertices)]),
  );
}

// يضبط حجم اللعبة على الشاشة مع صورة حادة
export function fitScreen({ canvases }) {
  const scale = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
  const ratio = Math.min(window.devicePixelRatio || 1, CONFIG.view.maxPixelRatio);
  const pixelWidth = Math.round(WIDTH * scale * ratio);
  const pixelHeight = Math.round(HEIGHT * scale * ratio);
  for (const canvas of canvases) {
    if (canvas.width === pixelWidth && canvas.height === pixelHeight) continue;
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    canvas.style.width = `${pixelWidth / ratio}px`;
    canvas.style.height = `${pixelHeight / ratio}px`;
  }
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
  effects.popups.push({ text, x: player.x, stack, age: 0 });
}

function randomBetween(from, to) {
  return from + Math.random() * (to - from);
}

// ---------- الإطار الكامل ----------

// view: { state, game, best, effects, overSeconds, riderBlend, isRiderView, muted, calm }
// calm يعني أن اللاعب يفضل حركة أقل
export function render(screen, view) {
  const { hud, engine } = screen;
  hud.setTransform(hud.canvas.width / WIDTH, 0, 0, hud.canvas.height / HEIGHT, 0, 0);
  hud.clearRect(0, 0, WIDTH, HEIGHT);
  if (!engine) return drawNoWebgl(hud);
  const camera = aimCamera(view);
  drawWorld(screen, camera, view);
  drawNotes(hud, camera, view);
  if (view.state !== "start") drawHud(hud, view.game.player);
  if (view.state === "start") drawStart(hud);
  if (view.state === "paused") drawPaused(hud);
  if (view.state === "gameover") drawGameOver(hud, view);
  drawEye(hud, view.isRiderView);
  drawSpeaker(hud, view.muted);
}

// الكاميرا تتبع الدراجة قليلا وتهتز عند الاصطدام
function aimCamera({ game, effects, riderBlend, calm }) {
  const { behind, rider, far, riderLean } = CONFIG.camera;
  const blend = riderBlend * riderBlend * (3 - 2 * riderBlend);
  const mix = (name) => between(behind[name], rider[name], blend);
  const follow = calm ? rider.follow * blend : mix("follow");
  const [shakeX, shakeY] = shakeOffset(effects.shakeLeft);
  const side = toWorldX(game.player.x) * follow + shakeX;
  return createCamera([side, mix("above") + shakeY, mix("distance")], [side, shakeY, -mix("lookAhead")], {
    angle: (mix("angle") * Math.PI) / 180,
    aspect: WIDTH / HEIGHT,
    near: mix("near"),
    far,
    roll: leanOf(game, calm) * riderLean * blend,
  });
}

function between(from, to, progress) {
  return from + (to - from) * progress;
}

function shakeOffset(secondsLeft) {
  if (secondsLeft <= 0) return [0, 0];
  const size = CONFIG.effects.shakeSize * (secondsLeft / CONFIG.effects.shakeSeconds);
  return [Math.sin(secondsLeft * 95) * size, Math.cos(secondsLeft * 75) * size];
}

// ---------- العالم ----------

// وسط الطريق هو 0
function toWorldX(x) {
  return x - MIDDLE_X;
}

// الدراجة عند 0 وما أمامها سالب
function toWorldZ(y) {
  return y - CONFIG.player.y;
}

function drawWorld(screen, camera, view) {
  const { engine, meshes } = screen;
  const withMeshes = (parts) => parts.map((item) => ({ ...item, mesh: meshes[item.name] }));
  const standing = withMeshes([...sceneryParts(view.game.distance), ...itemParts(view)]);
  const scooter = withMeshes([scooterPart(view)]);
  // السائق لا يرى دراجته كاملة، لكن يرى ظلها أمامه
  const isRiderView = view.riderBlend === 1;
  startFrame(engine, camera, LIGHT);
  for (const layer of BACKDROP) drawParts(engine, withMeshes(backdropParts(layer, view)), layer.haze);
  drawParts(engine, withMeshes(groundParts(view.game)));
  drawShadows(engine, [...standing, ...scooter], LIGHT);
  drawParts(engine, [...standing, ...withMeshes(flatParts(view)), ...(isRiderView ? [] : scooter)]);
  drawSoftParts(engine, withMeshes(view.effects.dust.map(dustPart)));
  if (isRiderView) drawHandlebars(engine, withMeshes([handlebarsPart(view)]));
}

// المقود قريب جدا، لذلك يرسم فوق كل شيء
function drawHandlebars(engine, parts) {
  clearDepth(engine);
  drawParts(engine, parts);
}

// كل جزء له اسم الشكل ومكانه
function part(name, matrix) {
  return { name, matrix };
}

// الأفق يتحرك ببطء ويتكرر
function backdropParts({ name, y, z }, { game, calm }) {
  const shift = calm ? 0 : (game.distance * CONFIG.parallax[name]) % BACKDROP_STEP;
  const copies = name === "farKsar" ? [0, BACKDROP_STEP] : [0];
  return copies.map((x) => part(name, moveTo(x - shift, y, z)));
}

function groundParts({ distance }) {
  const sand = [1, 0, -1, -2, -3].map((step) => {
    return part("sandTile", moveTo(0, 0, (distance % SAND_STEP) + step * SAND_STEP));
  });
  return [
    part("ground", moveTo(0, 0, 0)),
    part("laneLines", moveTo(0, 0, distance % LINE_STEP)),
    ...sand,
    ...duneParts(distance),
  ];
}

function duneParts(distance) {
  return alongRoad(distance, DUNE_STEP, (z, index) => [
    part("dune", moveTo(-DUNE_X - ((index * 53) % 90), 0, z)),
    part("dune", multiply(moveTo(DUNE_X + ((index * 71) % 90), 0, z - DUNE_STEP / 2), turn(0.5))),
  ]);
}

function sceneryParts(distance) {
  return alongRoad(distance, SCENERY_STEP, (z, index) => [
    sceneryPart(index, -1, z),
    sceneryPart(index * 2 + 3, 1, z - SCENERY_STEP / 2),
  ]);
}

// side يساوي -1 في اليسار و 1 في اليمين
function sceneryPart(index, side, z) {
  const name = SCENERY[((index % SCENERY.length) + SCENERY.length) % SCENERY.length];
  const x = side * (SCENERY_X + (Math.abs(index * 29) % 34));
  const isPlant = name === "palm" || name === "shrub";
  return part(name, isPlant ? multiply(moveTo(x, 0, z), turn(index * 1.7)) : moveTo(x, 0, z));
}

// يكرر الأشياء على طول الطريق، والرقم index لا يتغير مع الحركة
function alongRoad(distance, step, create) {
  const { behindDistance, spawnDistance } = CONFIG.view;
  const first = Math.ceil((distance - behindDistance) / step);
  const last = Math.floor((distance + spawnDistance + step) / step);
  const count = last - first + 1;
  return Array.from({ length: count }, (_, i) => create(distance - (first + i) * step, first + i)).flat();
}

// ---------- الأشياء على الطريق ----------

// الأشياء الواقفة لها ظل
function itemParts({ game, calm }) {
  const time = calm ? 0 : game.time;
  return game.items.filter((item) => item.kind !== "pothole").flatMap((item) => {
    const place = moveTo(toWorldX(item.x), 0, toWorldZ(item.y));
    if (item.kind === "camel") return camelParts(item, place, calm);
    if (item.kind === "parcel" || item.kind === "battery") return [part(item.kind, multiply(place, float(time)))];
    return [part(item.kind, place)];
  });
}

// الأشياء المفيدة تصعد وتنزل وتدور قليلا
function float(time) {
  return multiply(moveTo(0, 5 + Math.sin(time * 3.5) * 2.5, 0), turn(Math.sin(time * 1.8) * 0.45));
}

// الجمل يلتفت نحو ممره الجديد ويحرك أرجله عند المشي
function camelParts(item, place, calm) {
  const body = multiply(place, turn(item.toLane < item.fromLane ? Math.PI : 0));
  const isWalking = item.crossed > 0 && item.crossed < CONFIG.camel.crossSeconds;
  const swing = isWalking && !calm ? Math.sin(item.crossed * 11) * 0.38 : 0;
  const legs = [[1, 1], [-1, -1], [1, -1], [-1, 1]].map(([x, z]) => {
    const hip = moveTo(x * CAMEL_HIP.x - 3, CAMEL_HIP.y, z * CAMEL_HIP.z);
    return part("camelLeg", multiply(body, hip, tilt(x === z ? swing : -swing)));
  });
  return [part("camelBody", body), ...legs];
}

// الدراجة تميل نحو الممر الجديد، وتسقط عند الاصطدام
function scooterPart({ game, calm }) {
  const { player, cause } = game;
  const place = moveTo(toWorldX(player.x), 0, 0);
  const hasCrashed = cause !== null && cause !== "battery";
  return part("scooter", hasCrashed ? multiply(place, turn(-0.5), tilt(-0.5)) : multiply(place, tilt(-leanOf(game, calm))));
}

function handlebarsPart({ game, calm }) {
  // الميل حول وسط المقود، حتى يبقى أمام السائق
  const middle = 49;
  const place = moveTo(toWorldX(game.player.x), middle, 0);
  return part("handlebars", multiply(place, tilt(-leanOf(game, calm)), moveTo(0, -middle, 0)));
}

// زاوية الميل أثناء تغيير الممر، والموجب نحو اليمين
function leanOf({ player }, calm) {
  if (calm) return 0;
  return ((laneCenter(player.lane) - player.x) / CONFIG.road.laneWidth) * CONFIG.effects.lean;
}

// أشياء بدون ظل: الحفر والحلقات والأضواء
function flatParts({ game, calm }) {
  const isLightOn = calm || game.time % 0.8 < 0.45;
  return game.items.flatMap((item) => {
    const place = moveTo(toWorldX(item.x), 0, toWorldZ(item.y));
    if (item.kind === "pothole") return [part("pothole", place)];
    if (item.kind === "truck") return isLightOn ? [part("truckLights", place)] : [];
    if (item.kind === "parcel" || item.kind === "battery") return [part("pickupRing", multiply(place, moveTo(0, 1, 0)))];
    return [];
  });
}

// سحب الغبار تصعد وتكبر وتختفي
function dustPart(grain) {
  const progress = grain.age / CONFIG.effects.dustSeconds;
  const place = moveTo(toWorldX(grain.x), 4 + progress * 14, toWorldZ(grain.y));
  const matrix = multiply(place, scaleBy(grain.size * (1.6 + progress * 2.4)));
  return { ...part("dust", matrix), opacity: 0.42 * (1 - progress) };
}

// ---------- ملاحظات فوق العالم ----------

function drawNotes(ctx, camera, { game, effects, riderBlend, calm }) {
  game.items.forEach((item) => drawCamelWarning(ctx, camera, item));
  // فوق السائق، أو فوق المقود في منظور السائق
  const place = [0, between(105, 34, riderBlend), between(0, -112, riderBlend)];
  effects.popups.forEach((popup) => drawPopup(ctx, toScreen(camera, add(place, [toWorldX(popup.x), 0, 0])), popup, calm));
}

// من مكان في العالم إلى مكان على الشاشة
function toScreen(camera, point) {
  const { x, y } = projectPoint(camera, point);
  return { x: x * WIDTH, y: y * HEIGHT };
}

// سهم يبين من أين يأتي الجمل وإلى أين يذهب
function drawCamelWarning(ctx, camera, item) {
  const isNear = -toWorldZ(item.y) < CONFIG.camel.warningDistance;
  if (item.kind !== "camel" || isVisible(item) || !isNear) return;
  const middle = (laneCenter(item.fromLane) + laneCenter(item.toLane)) / 2;
  const place = toScreen(camera, [toWorldX(middle), 110, toWorldZ(item.y)]);
  const side = Math.sign(item.toLane - item.fromLane);
  ctx.save();
  ctx.translate(place.x, place.y);
  fillRound(ctx, COLORS.panel, -46, -15, 92, 30, 15);
  drawText(ctx, "!", -side * 32, 1, 22, COLORS.gold);
  fillRound(ctx, COLORS.gold, side > 0 ? -18 : -16, -3, 34, 6, 2);
  fillShape(ctx, COLORS.gold, [[side * 36, 0], [side * 16, -10], [side * 16, 10]]);
  ctx.restore();
}

// ---------- معلومات اللعب ----------

function drawHud(ctx, player) {
  drawOutlined(ctx, String(player.score), 14, 24, 26, COLORS.cream, "left");
  drawOutlined(ctx, `x${player.multiplier}`, 264, 24, 26, COLORS.gold, "right");
  drawBatteryBar(ctx, player.battery);
}

function drawBatteryBar(ctx, charge) {
  const bar = { x: 115, y: 14, width: 100, height: 20 };
  const isLow = charge <= CONFIG.battery.low;
  const level = charge / CONFIG.battery.max;
  fillRound(ctx, COLORS.dark, bar.x, bar.y, bar.width, bar.height, 5);
  fillRound(ctx, COLORS.dark, bar.x + bar.width, bar.y + 6, 4, 8, 2);
  drawRect(ctx, isLow ? "#ff6a4d" : COLORS.turquoise, bar.x + 3, bar.y + 3, (bar.width - 6) * level, bar.height - 6);
  paintBolt(ctx, COLORS.cream, bar.x - 12, bar.y + 10, 0.9);
}

// رسم العين تحت زر المنظور، وتصبح ذهبية في منظور السائق
function drawEye(ctx, isOn) {
  const color = isOn ? COLORS.gold : COLORS.cream;
  ctx.save();
  ctx.translate(292, 24);
  ctx.lineCap = "round";
  strokeCurve(ctx, color, 2.5, [-12, 0], [0, -14], [12, 0]);
  strokeCurve(ctx, color, 2.5, [-12, 0], [0, 14], [12, 0]);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, FULL_CIRCLE);
  ctx.fill();
  ctx.restore();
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

function drawPopup(ctx, place, popup, calm) {
  const progress = popup.age / CONFIG.popup.seconds;
  const rise = calm ? 0 : CONFIG.popup.rise * progress;
  ctx.globalAlpha = 1 - progress * progress;
  drawOutlined(ctx, popup.text, place.x, place.y - popup.stack - rise, 18, COLORS.cream, "center");
  ctx.globalAlpha = 1;
}

// ---------- الشاشات ----------

function drawStart(ctx) {
  drawPanel(ctx, 64, 304);
  drawText(ctx, "Sahra Rush", WIDTH / 2 + 2, 115, 48, COLORS.terracotta);
  drawText(ctx, "Sahra Rush", WIDTH / 2, 112, 48, COLORS.cream);
  drawText(ctx, "Collect parcels, dodge obstacles,", WIDTH / 2, 162, 17);
  drawText(ctx, "keep the battery charged", WIDTH / 2, 185, 17);
  drawText(ctx, "Arrows or A / D: change lane", WIDTH / 2, 229, 16);
  drawText(ctx, "Phone: swipe or tap left / right", WIDTH / 2, 253, 16);
  drawText(ctx, "P or Esc: pause, C: change view", WIDTH / 2, 277, 16);
  drawText(ctx, "Space, Enter or tap to start", WIDTH / 2, 332, 20, COLORS.gold);
}

function drawPaused(ctx) {
  drawPanel(ctx, 130, 170);
  drawText(ctx, "Paused", WIDTH / 2, 192, 44);
  drawText(ctx, "P, Space or tap to continue", WIDTH / 2, 252, 20, COLORS.gold);
}

// تظهر بالتدريج حتى يرى اللاعب الاصطدام
function drawGameOver(ctx, view) {
  const { player, cause } = view.game;
  ctx.save();
  ctx.globalAlpha = Math.min(view.overSeconds / CONFIG.gameOver.restartDelay, 1);
  drawPanel(ctx, 64, 304);
  drawText(ctx, "Game over", WIDTH / 2, 106, 42);
  drawText(ctx, ENDING_TEXT[cause], WIDTH / 2, 146, 19);
  drawText(ctx, "Score", WIDTH / 2, 186, 17);
  drawText(ctx, String(player.score), WIDTH / 2, 226, 54);
  drawText(ctx, `Best ${view.best}`, WIDTH / 2, 276, 22);
  drawText(ctx, "Space, Enter or tap to restart", WIDTH / 2, 332, 20, COLORS.gold);
  ctx.restore();
}

function drawNoWebgl(ctx) {
  drawPanel(ctx, 220, 170);
  drawText(ctx, "This game needs WebGL 2", WIDTH / 2, 285, 22);
  drawText(ctx, "Please try another browser", WIDTH / 2, 325, 18);
}

function drawPanel(ctx, top, height) {
  fillRound(ctx, COLORS.panel, 20, top, WIDTH - 40, height, 22);
}

// ---------- أدوات الرسم ----------

function paintBolt(ctx, color, x, y, size) {
  const points = [[3, -11], [-7, 2], [-1, 2], [-3, 11], [7, -3], [1, -3]];
  fillShape(ctx, color, points.map(([px, py]) => [x + px * size, y + py * size]));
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
