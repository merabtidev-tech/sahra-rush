// لوحة المفاتيح واللمس
import { CONFIG } from "./config.js";

const LEFT = -1;
const RIGHT = 1;

// handlers: onMove(direction), onTap(direction), onConfirm(), onPause(), onView()
export function attachInput(target, handlers) {
  attachKeyboard(target, handlers);
  attachPointer(target, handlers);
}

// نقرأ الحرف ومكان الزر معا حتى تعمل لوحات AZERTY والعربية
function keyAction(event) {
  const key = event.key.toLowerCase();
  const code = event.code;
  if (code === "ArrowLeft" || code === "KeyA" || key === "a") return "left";
  if (code === "ArrowRight" || code === "KeyD" || key === "d") return "right";
  if (code === "KeyP" || key === "p" || key === "escape") return "pause";
  if (code === "KeyC" || key === "c") return "view";
  if (key === " " || key === "enter") return "confirm";
  return null;
}

// أزرار الزاوية لها ضغطتها الخاصة وليست جزءا من اللعب
function isOnButton(event) {
  return event.target instanceof Element && event.target.closest("button") !== null;
}

function attachKeyboard(target, handlers) {
  target.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const action = keyAction(event);
    if (!action || (action === "confirm" && isOnButton(event))) return;
    event.preventDefault();
    // الضغط الطويل لا يكرر الحركة
    if (event.repeat) return;
    if (action === "left") handlers.onMove(LEFT);
    if (action === "right") handlers.onMove(RIGHT);
    if (action === "pause") handlers.onPause();
    if (action === "confirm") handlers.onConfirm();
    if (action === "view") handlers.onView();
  });
}

function attachPointer(target, handlers) {
  // كل إصبع له بداية خاصة به
  const starts = new Map();

  target.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || isOnButton(event)) return;
    starts.set(event.pointerId, { x: event.clientX, y: event.clientY, swiped: false });
  });

  // السحب يعمل فورا بدون انتظار رفع الإصبع
  target.addEventListener("pointermove", (event) => {
    const start = starts.get(event.pointerId);
    if (!start || start.swiped) return;
    const moveX = event.clientX - start.x;
    const moveY = event.clientY - start.y;
    if (Math.hypot(moveX, moveY) < CONFIG.input.swipeDistance) return;
    start.swiped = true;
    if (Math.abs(moveX) > Math.abs(moveY)) handlers.onMove(moveX < 0 ? LEFT : RIGHT);
  });

  // رفع الإصبع بدون سحب يعني نقرة
  target.addEventListener("pointerup", (event) => {
    const start = starts.get(event.pointerId);
    starts.delete(event.pointerId);
    if (!start || start.swiped) return;
    handlers.onTap(event.clientX < window.innerWidth / 2 ? LEFT : RIGHT);
  });

  target.addEventListener("pointercancel", (event) => starts.delete(event.pointerId));
}
