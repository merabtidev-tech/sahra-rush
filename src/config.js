// كل أرقام اللعبة في هذا الملف
// المسافات بالبكسل والأوقات بالثواني

export const CONFIG = {
  // مساحة اللعب
  // horizon هو الخط الذي يبدأ عنده الجمل المشي، وحساب العدل يبدأ منه أيضا
  // الأشياء تظهر بعيدا في الضباب وتختفي بعد مرورها خلف الكاميرا
  view: {
    width: 360,
    height: 640,
    horizon: 90,
    maxPixelRatio: 3,
    spawnDistance: 1500,
    firstRowDistance: 800,
    behindDistance: 260,
  },

  // كاميرا خلف الدراجة، وكاميرا من عيون السائق
  // distance خلف الدراجة، و above الارتفاع، و follow كم تتبع الدراجة بين الممرات
  // كاميرا السائق أعلى قليلا من رأسه حتى تظهر الحفر في الوقت المناسب
  camera: {
    behind: { distance: 350, above: 225, lookAhead: 430, angle: 60, follow: 0.6, near: 40 },
    rider: { distance: 4, above: 92, lookAhead: 330, angle: 75, follow: 1, near: 10 },
    far: 12000,
    switchSeconds: 0.3,
    riderLean: 0.35,
  },

  // بداية الضباب ونهايته، بالمسافة من الكاميرا
  haze: { start: 700, end: 1800 },

  // سرعة الأفق البعيد مقارنة بالطريق
  parallax: { farDunes: 0.05, farKsar: 0.1, nearDunes: 0.16 },

  // الطريق
  road: { left: 60, laneWidth: 80, lanes: 3 },

  // أقصى وقت بين إطارين
  loop: { maxDelta: 0.05 },

  // مدة زيادة الصعوبة من البداية إلى الأقصى
  rampSeconds: 90,

  // سرعة الطريق
  speed: { start: 300, max: 800 },

  // الدراجة
  player: { y: 530, width: 40, height: 70, startLane: 1, laneChangeSeconds: 0.12 },

  // حجم منطقة الاصطدام مقارنة بالرسم
  hitboxScale: 0.8,

  // أحجام الأشياء على الأرض: العرض ثم الطول مع اتجاه الطريق
  sizes: {
    camel: { width: 62, height: 36 },
    pothole: { width: 54, height: 44 },
    rocks: { width: 50, height: 38 },
    truck: { width: 56, height: 110 },
    parcel: { width: 34, height: 34 },
    battery: { width: 28, height: 28 },
  },

  // الجمل: سهم التحذير يظهر من بعيد قبل المشي، ثم يعبر ببطء
  camel: { warningDistance: 1200, crossSeconds: 1.2, chance: 0.5 },

  // توزيع الصفوف على الطريق
  spawn: {
    gapSeconds: { start: 1, end: 0.62 },
    twoLanesChance: { start: 0.35, end: 0.75 },
    parcelChance: 0.8,
    batteryEverySeconds: 5,
  },

  // حساب الممر الآمن: رد فعل اللاعب ووقت إضافي لكل ممر
  fairness: { reactionSeconds: 0.3, spareSecondsPerLane: 0.05 },

  // النقاط
  score: { parcel: 10, maxMultiplier: 5, nearMiss: 5, nearMissSeconds: 0.35 },

  // البطارية
  battery: { max: 100, low: 25, drain: { start: 4, end: 6 }, pickup: 25 },

  // اللمس: أقل مسافة للسحب
  input: { swipeDistance: 24 },

  // انتظار قصير حتى لا تبدأ اللعبة من جديد بالخطأ
  gameOver: { restartDelay: 0.4 },

  // مدة ظهور النص فوق الدراجة
  popup: { seconds: 0.7, rise: 40, spacing: 24 },

  // الغبار واهتزاز الشاشة عند الاصطدام وميل الدراجة
  effects: {
    dustPerSecond: 45,
    dustSeconds: 0.45,
    crashDust: 18,
    shakeSeconds: 0.35,
    shakeSize: 8,
    lean: 0.28,
  },

  // الصوت
  audio: {
    volume: 0.5,
    motor: { volume: 0.035, filter: 700, step: 3, pitch: { base: 90, perSpeed: 0.2 } },
    parcelPitchStep: 0.12,
  },

  storageKey: "sahra-rush-best",
};

// أرقام الممرات: 0 و 1 و 2
export const LANES = Array.from({ length: CONFIG.road.lanes }, (_, lane) => lane);

// وسط الممر على الشاشة
export function laneCenter(lane) {
  return CONFIG.road.left + CONFIG.road.laneWidth * (lane + 0.5);
}

// قيمة تتغير بالتدريج مع وقت اللعب
export function ramp(from, to, time) {
  const progress = Math.min(Math.max(time / CONFIG.rampSeconds, 0), 1);
  return from + (to - from) * progress;
}

// سرعة الطريق في هذا الوقت
export function speedAt(time) {
  return ramp(CONFIG.speed.start, CONFIG.speed.max, time);
}
