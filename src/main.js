// حلقة اللعبة والحالات: البداية، اللعب، التوقف، النهاية
import { CONFIG, speedAt } from "./config.js";
import * as rider from "./player.js";
import { findCrash, hasReached, isBehind, isNearMiss, isObstacle, touches } from "./collision.js";
import { createSpawner, moveItems, removePassed, spawnItems } from "./spawner.js";
import { attachInput } from "./input.js";
import {
  addPopup, createEffects, createScreen, emitDust, fitScreen, render, showCrash, updateEffects,
} from "./render.js";
import { createAudio, playSound, setMotor, setMuted, unlockAudio } from "./audio.js";

// ---------- قواعد اللعب، بدون رسم ----------

export function createGame(random = Math.random) {
  return {
    time: 0,
    distance: 0,
    cause: null,
    player: rider.createPlayer(),
    spawner: createSpawner(random),
    items: [],
  };
}

// يحرك اللعبة خطوة واحدة ويرجع ما حدث فيها
export function stepGame(game, dt) {
  const { player } = game;
  game.time += dt;
  const speed = speedAt(game.time);
  game.distance += speed * dt;
  rider.movePlayer(player, dt);
  moveItems(game.items, speed, dt);
  game.items.push(...spawnItems(game.spawner, game.time, speed, dt));
  game.cause = findCrash(player, game.items)?.kind ?? null;
  const events = [...takePickups(game), ...checkMissedParcels(game), ...payNearMisses(game)];
  rider.drainBattery(player, game.time, dt);
  if (!game.cause && player.battery === 0) game.cause = "battery";
  game.items = removePassed(game.items);
  return events;
}

// يغير الممر ويتذكر العوائق التي نجا منها اللاعب في آخر لحظة
export function steer(game, direction) {
  const { player } = game;
  const leftLane = player.lane;
  if (!rider.changeLane(player, direction)) return false;
  const speed = speedAt(game.time);
  for (const item of game.items) {
    if (isNearMiss(player, leftLane, item, speed)) item.nearMiss = true;
  }
  return true;
}

function takePickups(game) {
  const taken = game.items.filter((item) => !isObstacle(item) && touches(game.player, item));
  game.items = game.items.filter((item) => !taken.includes(item));
  return taken.map((item) => takePickup(game.player, item));
}

function takePickup(player, item) {
  if (item.kind === "parcel") return { type: "parcel", points: rider.collectParcel(player) };
  rider.chargeBattery(player);
  return { type: "battery" };
}

function checkMissedParcels(game) {
  const missed = game.items.filter(
    (item) => item.kind === "parcel" && !item.missed && isBehind(game.player, item),
  );
  missed.forEach((item) => {
    item.missed = true;
    rider.missParcel(game.player);
  });
  return missed.map(() => ({ type: "missed" }));
}

// النقاط تأتي عندما يصل العائق ولا يلمس الدراجة
function payNearMisses(game) {
  if (game.cause) return [];
  const passed = game.items.filter((item) => item.nearMiss && hasReached(game.player, item));
  return passed.map((item) => {
    item.nearMiss = false;
    return { type: "nearMiss", points: rider.addNearMiss(game.player) };
  });
}

// ---------- التطبيق في المتصفح ----------

function createApp() {
  return {
    state: "start",
    game: createGame(),
    best: loadBest(),
    overSeconds: 0,
    effects: createEffects(),
    audio: createAudio(),
    // blend من 0 (خلف الدراجة) إلى 1 (عيون السائق)
    riderView: { isOn: false, blend: 0 },
    // اللاعب قد يطلب من جهازه حركة أقل
    motion: window.matchMedia("(prefers-reduced-motion: reduce)"),
  };
}

export function startApp() {
  const screen = createScreen(document.getElementById("game"), document.getElementById("hud"));
  const app = createApp();

  const muteButton = document.getElementById("mute");
  const viewButton = document.getElementById("view");
  const toggleView = () => {
    app.riderView.isOn = !app.riderView.isOn;
    viewButton.setAttribute("aria-pressed", String(app.riderView.isOn));
  };
  const toggleMute = () => {
    setMuted(app.audio, !app.audio.muted);
    muteButton.setAttribute("aria-pressed", String(app.audio.muted));
  };

  attachInput(window, {
    onMove: (direction) => move(app, direction),
    onTap: (direction) => (app.state === "playing" ? move(app, direction) : confirm(app)),
    onConfirm: () => confirm(app),
    onPause: () => togglePause(app),
    onView: toggleView,
  });
  window.addEventListener("blur", () => pause(app));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause(app);
  });
  attachButton(muteButton, toggleMute);
  attachButton(viewButton, toggleView);
  runLoop(app, screen);
}

function attachButton(button, toggle) {
  button.addEventListener("click", (event) => {
    toggle();
    // بعد الفأرة أو اللمس يرجع زر المسافة للعبة
    if (event.detail > 0) button.blur();
  });
}

function runLoop(app, screen) {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(Math.max((now - last) / 1000, 0), CONFIG.loop.maxDelta);
    last = now;
    update(app, dt);
    fitScreen(screen);
    render(screen, toView(app));
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// ما يحتاجه ملف الرسم فقط
function toView(app) {
  const { state, game, best, effects, overSeconds } = app;
  const { isOn, blend } = app.riderView;
  return {
    state, game, best, effects, overSeconds, riderBlend: blend, isRiderView: isOn,
    muted: app.audio.muted, calm: app.motion.matches,
  };
}

function update(app, dt) {
  if (app.state === "gameover") app.overSeconds += dt;
  if (app.state === "playing") play(app, dt);
  if (app.state !== "paused") updateEffects(app.effects, dt);
  moveCamera(app, dt);
}

// تنتقل الكاميرا بسرعة بين المكانين
// بعد الاصطدام ترجع إلى الخلف حتى يرى اللاعب ما حدث
function moveCamera({ riderView, game, motion }, dt) {
  const hasCrashed = game.cause !== null && game.cause !== "battery";
  const goal = riderView.isOn && !hasCrashed ? 1 : 0;
  const step = motion.matches ? 1 : dt / CONFIG.camera.switchSeconds;
  const change = Math.min(Math.max(goal - riderView.blend, -step), step);
  riderView.blend += change;
}

function play(app, dt) {
  const events = stepGame(app.game, dt);
  events.forEach((event) => showEvent(app, event));
  const speed = speedAt(app.game.time);
  setMotor(app.audio, speed);
  if (!app.motion.matches) emitDust(app.effects, app.game.player, speed, dt);
  if (app.game.cause) endGame(app);
}

// صوت ونص صغير لكل حدث
function showEvent(app, event) {
  addPopup(app.effects, popupText(event), app.game.player);
  playSound(app.audio, event.type, eventPitch(event));
}

// صوت الطرد يرتفع مع المضاعف
function eventPitch(event) {
  if (event.type !== "parcel") return 1;
  return 1 + (event.points / CONFIG.score.parcel - 1) * CONFIG.audio.parcelPitchStep;
}

function move(app, direction) {
  if (app.state === "playing" && steer(app.game, direction)) playSound(app.audio, "lane");
}

// زر واحد للبداية والمتابعة وإعادة اللعب
function confirm(app) {
  unlockAudio(app.audio);
  if (app.state === "paused") app.state = "playing";
  else if (app.state === "start") startGame(app);
  else if (app.state === "gameover" && app.overSeconds >= CONFIG.gameOver.restartDelay) startGame(app);
}

function startGame(app) {
  app.game = createGame();
  app.effects = createEffects();
  app.state = "playing";
  playSound(app.audio, "start");
}

function pause(app) {
  if (app.state !== "playing") return;
  app.state = "paused";
  setMotor(app.audio, 0);
}

function togglePause(app) {
  if (app.state === "paused") app.state = "playing";
  else pause(app);
}

function endGame(app) {
  app.state = "gameover";
  app.overSeconds = 0;
  setMotor(app.audio, 0);
  showEnding(app);
  if (app.game.player.score <= app.best) return;
  app.best = app.game.player.score;
  saveBest(app.best);
}

// البطارية الفارغة هادئة، والاصطدام فيه صوت وغبار واهتزاز
function showEnding(app) {
  if (app.game.cause === "battery") return playSound(app.audio, "empty");
  playSound(app.audio, "crash");
  if (!app.motion.matches) showCrash(app.effects, app.game.player);
}

function popupText(event) {
  if (event.type === "parcel") return `+${event.points}`;
  if (event.type === "nearMiss") return `Near miss +${event.points}`;
  if (event.type === "battery") return "Charged";
  return "Missed";
}

// المتصفح قد يمنع التخزين، واللعبة تعمل بدونه
function loadBest() {
  try {
    const saved = Number(localStorage.getItem(CONFIG.storageKey));
    return Number.isFinite(saved) && saved > 0 ? saved : 0;
  } catch {
    return 0;
  }
}

function saveBest(best) {
  try {
    localStorage.setItem(CONFIG.storageKey, String(best));
  } catch {
    // لا نفعل شيئا
  }
}
