// أشكال اللعبة ثلاثية الأبعاد، كلها مصنوعة من مثلثات قليلة
// كل شكل قائمة من المثلثات: { color, points }
// المحاور: x يمين، y فوق، و z نحو الكاميرا
import { CONFIG } from "./config.js";
import { add, cross, dot, normalize, scale, subtract } from "./engine.js";

const ROAD_WIDTH = CONFIG.road.laneWidth * CONFIG.road.lanes;
const GROUND_LENGTH = 24000;
// طول الخط المتقطع مع الفراغ بعده
export const LINE_STEP = 60;
const LINE_COUNT = 40;
// طول قطعة الرمل التي تتكرر على جانبي الطريق
export const SAND_STEP = 600;
// عرض الجبال البعيدة قبل أن تتكرر
export const BACKDROP_STEP = 4200;

const COLORS = {
  sand: "#e2b272",
  sandLight: "#ecc48a",
  sandDark: "#d3a061",
  duneFar: "#c98a68",
  duneFarDark: "#b87459",
  duneNear: "#dca066",
  duneNearDark: "#c98a54",
  road: "#6f5d4f",
  line: "#f6e3bd",
  terracotta: "#bf5b35",
  terracottaLight: "#d67c4f",
  cream: "#fff0d4",
  white: "#ffffff",
  gold: "#ffc861",
  dark: "#2b1a12",
  skin: "#a06a45",
  trousers: "#3c4a70",
  // أزرق أكثر قليلا، لأن ضوء الشمس الدافئ يجعله أخضر
  turquoise: "#12d2ee",
  turquoiseDark: "#0a97ad",
  red: "#ff4a38",
  palm: "#6d9440",
  palmDark: "#4c6e2c",
  trunk: "#8d6038",
  trunkDark: "#6f4829",
  dates: "#e88a2a",
  camel: "#dea866",
  camelDark: "#b27c42",
  rock: "#b9aa9a",
  rockDark: "#9a8b7c",
  truck: "#cf4430",
  truckDark: "#8e2a1c",
  tarp: "#f0deb4",
  scarf: "#d9c193",
  rope: "#8d6038",
  glass: "#2c4468",
  hazard: "#ffab33",
  box: "#d59a58",
  boxLight: "#eec182",
  holeRim: "#cbb59a",
  holeSide: "#4a3528",
  holeStone: "#8c7a6a",
  holeDeep: "#0f0a08",
};

// نقاط كل شكل، والمحرك يحولها إلى رسم
export function createModels() {
  const shapes = {
    ground: ground(),
    laneLines: laneLines(),
    sandTile: sandTile(),
    dune: dune(300, 74, 330),
    farDunes: ridge(COLORS.duneFar, COLORS.duneFarDark, 620, 170),
    nearDunes: ridge(COLORS.duneNear, COLORS.duneNearDark, 320, 70),
    farKsar: farKsar(),
    palm: palm(),
    ksarTower: ksarTower(),
    ksarHouse: ksarHouse(),
    shrub: shrub(),
    scooter: [...scooter(), ...rider()],
    handlebars: handlebars(),
    dust: ball(COLORS.sandLight, [0.5, 0.5, 0.5], 6, 10),
    camelBody: camelBody(),
    camelLeg: camelLeg(),
    pothole: pothole(),
    rocks: rocks(),
    truck: truck(),
    truckLights: truckLights(),
    parcel: parcel(),
    battery: battery(),
    pickupRing: ring(COLORS.turquoise, 20, 25),
  };
  return Object.fromEntries(Object.entries(shapes).map(([name, shape]) => [name, toVertices(shape)]));
}

// ---------- الأرض والأفق ----------

function ground() {
  return [
    ...move(box(COLORS.sand, GROUND_LENGTH, 4, GROUND_LENGTH), 0, -6, 0),
    ...move(box(COLORS.line, ROAD_WIDTH + 8, 1, GROUND_LENGTH), 0, -1.6, 0),
    ...move(box(COLORS.road, ROAD_WIDTH, 1, GROUND_LENGTH), 0, -1, 0),
  ];
}

// كل الخطوط في شكل واحد، ويتكرر مع حركة الطريق
function laneLines() {
  const lines = [];
  for (let index = 0; index < LINE_COUNT; index += 1) {
    const z = CONFIG.view.behindDistance - index * LINE_STEP;
    for (let line = 1; line < CONFIG.road.lanes; line += 1) {
      const x = CONFIG.road.laneWidth * line - ROAD_WIDTH / 2;
      lines.push(...move(box(COLORS.line, 4, 1, LINE_STEP / 2), x, -0.8, z));
    }
  }
  return lines;
}

// بقع رمل وحجارة صغيرة تعطي إحساسا بالسرعة
function sandTile() {
  const random = steadyRandom(7);
  const parts = [];
  for (let index = 0; index < 44; index += 1) {
    const side = index % 2 ? 1 : -1;
    const x = side * (150 + random() * 520);
    const z = -random() * SAND_STEP;
    const size = 16 + random() * 44;
    const color = random() < 0.5 ? COLORS.sandLight : COLORS.sandDark;
    parts.push(...move(disc(color, size, size * 0.45, 7), x, -1.6 + index * 0.02, z));
    if (index % 3 === 0) parts.push(...move(stone(COLORS.rockDark, 5 + random() * 5, index), x - side * 20, -2, z));
  }
  return parts;
}

// كثيب على جانب الطريق، له قمة مائلة
function dune(width, tall, length) {
  const steps = 7;
  const at = (column, row) => {
    const u = (column / steps) * 2 - 1;
    const v = (row / steps) * 2 - 1;
    const lean = u < 0.25 ? (u + 1) / 1.25 : (1 - u) / 0.75;
    const round = Math.max(0, 1 - v * v);
    return [(u * width) / 2, lean ** 1.3 * round * tall - 3, (v * length) / 2];
  };
  const faces = [];
  for (let column = 0; column < steps; column += 1) {
    for (let row = 0; row < steps; row += 1) {
      const corners = [at(column, row), at(column + 1, row), at(column + 1, row + 1), at(column, row + 1)];
      faces.push(...solidFace(COLORS.sand, [0, -500, 0], corners));
    }
  }
  return faces;
}

// كثبان بعيدة ناعمة تتكرر، والجهة المقابلة للشمس أفتح
function ridge(light, shade, tall, wave) {
  const step = BACKDROP_STEP / 60;
  const turnOf = (x) => (x / BACKDROP_STEP) * Math.PI * 2;
  const top = (x) => tall + Math.sin(turnOf(x) * 2) * wave + Math.sin(turnOf(x) * 3 + 1) * wave * 0.5;
  // الظل ينزل مائلا من القمة
  const low = (x) => [x - 900, -400, 0];
  const faces = [];
  for (let x = -BACKDROP_STEP * 1.5; x < BACKDROP_STEP * 1.5; x += step) {
    const color = top(x + step) < top(x) ? light : shade;
    faces.push(...face(color, low(x), low(x + step), [x + step, top(x + step), 0], [x, top(x), 0]));
  }
  return faces;
}

// قصر بعيد على الأفق
function farKsar() {
  const blocks = [[-420, 260, 200], [-240, 420, 150], [-90, 230, 210], [90, 350, 160], [250, 200, 220]];
  return blocks.flatMap(([x, tall, width], index) => {
    const color = index % 2 ? COLORS.terracottaLight : COLORS.terracotta;
    const corner = box(color, 36, 46, 36);
    return [
      ...move(box(color, width, tall + 300, 150), x, -300, 0),
      ...move(corner, x - width / 2 + 18, tall, 50),
      ...move(corner, x + width / 2 - 18, tall, 50),
      ...move(box(COLORS.gold, 20, 34, 4), x, tall - 110, 76),
    ];
  });
}

// ---------- جوانب الطريق ----------

function palm() {
  const top = [5, 104, 0];
  const points = [[0, -2, 0], [-5, 36, 0], [-2, 72, 0], top];
  const widths = [6.5, 5.2, 4.4, 3.8];
  const trunk = points.slice(1).flatMap((to, index) => {
    const color = index % 2 ? COLORS.trunkDark : COLORS.trunk;
    return rod(color, points[index], to, widths[index], widths[index + 1], 6);
  });
  const leaves = Array.from({ length: 9 }, (_, index) => {
    const color = index % 2 ? COLORS.palm : COLORS.palmDark;
    return move(turnShape(palmLeaf(color), (index / 9) * Math.PI * 2), ...top);
  });
  const dates = [[-6, 97, 5], [8, 96, 7], [14, 98, -2]];
  return [...trunk, ...leaves.flat(), ...dates.flatMap((at) => move(ball(COLORS.dates, [4, 6, 4], 3, 5), ...at))];
}

// ورقة تصعد ثم تنحني إلى الأسفل
function palmLeaf(color) {
  const spine = [[0, 0, 0], [20, 13, 0], [42, 8, 0], [60, -14, 0]];
  const widths = [3, 9, 8, 0.5];
  return spine.slice(1).flatMap((to, index) => {
    const from = spine[index];
    const edge = (point, width, side) => [point[0], point[1] - width * 0.45, width * side];
    return [-1, 1].flatMap((side) => {
      const corners = [from, to, edge(to, widths[index + 1], side), edge(from, widths[index], side)];
      return [...face(color, ...corners), ...face(color, ...corners.reverse())];
    });
  });
}

// برج القصر: جدران مائلة وأركان عالية
function ksarTower() {
  const tall = 112;
  const walls = slope(COLORS.terracotta, [54, 54], [40, 40], tall);
  const corner = slope(COLORS.terracottaLight, [11, 11], [6, 6], 17);
  const corners = [[-15, -15], [15, -15], [-15, 15], [15, 15]].flatMap(([x, z]) => move(corner, x, tall, z));
  const band = move(slope(COLORS.terracottaLight, [45, 45], [43.5, 43.5], 5), 0, 84, 0);
  const openings = onThreeWalls((place) => [
    ...place(box(COLORS.dark, 6, 12, 2), -7, 64, 23.6),
    ...place(box(COLORS.dark, 6, 12, 2), 7, 64, 23.6),
    ...place(box(COLORS.dark, 6, 9, 2), 0, 95, 21.4),
    ...place(box(COLORS.dark, 14, 25, 3), 0, 0, 26),
  ]);
  return [...walls, ...corners, ...band, ...openings];
}

// بيت بطابقين وسطح له أسنان
function ksarHouse() {
  const merlon = slope(COLORS.terracotta, [9, 9], [5, 5], 9);
  const places = [-26, -9, 9, 26];
  const merlons = places.flatMap((x) => [...move(merlon, x, 52, 23), ...move(merlon, x, 52, -23)]);
  const sides = places.slice(1, 3).flatMap((z) => [...move(merlon, 26, 52, z), ...move(merlon, -26, 52, z)]);
  const openings = onThreeWalls((place) => [
    ...place(box(COLORS.dark, 8, 11, 2), -18, 26, 29.6),
    ...place(box(COLORS.dark, 8, 11, 2), 18, 26, 29.6),
    ...place(box(COLORS.dark, 15, 27, 2), 0, 0, 30),
    ...place(box(COLORS.trunkDark, 54, 3, 6), 0, 44, 29),
  ]);
  return [
    ...slope(COLORS.terracottaLight, [64, 60], [60, 56], 53),
    ...move(slope(COLORS.terracotta, [34, 32], [30, 28], 30), -8, 52, -4),
    ...move(box(COLORS.dark, 7, 10, 2), -8, 62, 11.4),
    ...merlons,
    ...sides,
    ...openings,
  ];
}

// نوافذ وأبواب على الجدران الثلاثة التي تراها الكاميرا
function onThreeWalls(create) {
  return [-Math.PI / 2, 0, Math.PI / 2].flatMap((angle) => {
    return create((shape, x, y, z) => turnShape(move(shape, x, y, z), angle));
  });
}

function shrub() {
  return Array.from({ length: 8 }, (_, index) => {
    const angle = (index / 8) * Math.PI * 2;
    const tip = [Math.cos(angle) * 17, 15 + (index % 3) * 5, Math.sin(angle) * 17];
    return rod(index % 2 ? COLORS.palm : COLORS.palmDark, [0, -3, 0], tip, 3.4, 0.4, 4);
  }).flat();
}

// ---------- الدراجة والسائق ----------

function scooter() {
  const shield = tiltForward(slope(COLORS.turquoise, [25, 7], [18, 4], 32), -0.25);
  return [
    ...wheel(0, 9, 25, 9, 7),
    ...wheel(0, 9, -27, 9, 6),
    // الجسم الخلفي والأرضية
    ...move(slope(COLORS.turquoise, [25, 38], [20, 30], 16), 0, 10, 14),
    ...move(box(COLORS.turquoiseDark, 26, 4, 39), 0, 8, 14),
    ...move(box(COLORS.turquoiseDark, 15, 4, 26), 0, 8, -10),
    ...move(shield, 0, 10, -20),
    ...move(box(COLORS.dark, 15, 5, 20), 0, 25, 7),
    // صندوق التوصيل خلف السائق
    ...move(slope(COLORS.turquoise, [24, 15], [22, 13], 15), 0, 26, 26),
    ...move(box(COLORS.turquoiseDark, 25, 3, 16), 0, 38, 26),
    ...move(box(COLORS.cream, 9, 3, 1), 0, 32, 33.6),
    // المقود والمرايا
    ...rod(COLORS.dark, [0, 38, -25], [0, 47, -21], 2.2, 2.2, 5),
    ...rod(COLORS.dark, [-19, 48, -18], [19, 48, -18], 2, 2, 5),
    ...rod(COLORS.dark, [-16, 48, -19], [-20, 53, -20], 1, 1, 4),
    ...rod(COLORS.dark, [16, 48, -19], [20, 53, -20], 1, 1, 4),
    ...move(ball(COLORS.turquoise, [3.8, 2.6, 1.6], 3, 6), -21, 54.5, -20),
    ...move(ball(COLORS.turquoise, [3.8, 2.6, 1.6], 3, 6), 21, 54.5, -20),
    // الضوء الخلفي
    ...move(box(COLORS.red, 14, 5, 3), 0, 16, 32.5),
  ];
}

// قميص فاتح وشاش أبيض
function rider() {
  const sides = [-1, 1].flatMap((side) => [
    ...rod(COLORS.trousers, [side * 6, 31, 10], [side * 10, 29, -7], 5, 4.4, 6),
    ...rod(COLORS.trousers, [side * 10, 29, -7], [side * 7, 12, -9], 4.4, 3.4, 6),
    ...rod(COLORS.cream, [side * 11, 50, 5], [side * 17, 41, -4], 4, 3.5, 6),
    ...rod(COLORS.cream, [side * 17, 41, -4], [side * 16, 48, -17], 3.5, 2.8, 6),
  ]);
  return [
    ...sides,
    ...move(slope(COLORS.cream, [19, 13], [24, 12], 25), 0, 29, 9),
    ...move(box(COLORS.terracotta, 4, 23, 1.5), 0, 30, 15.2),
    ...move(ball(COLORS.skin, [6.5, 8, 7], 4, 7), 0, 61, 6),
    // لفات الشاش
    ...move(ball(COLORS.white, [10, 7.5, 10], 5, 9), 0, 67, 6),
    ...move(tiltForward(ball(COLORS.scarf, [11.2, 2.2, 11.2], 4, 9), 0.5), 0, 67.5, 6),
    ...move(tiltForward(ball(COLORS.scarf, [11, 2, 11], 4, 9), -0.3), 0, 64, 6),
    ...move(slope(COLORS.white, [3.5, 2], [6, 2.5], 16), 3, 46, 16),
  ];
}

// ما يراه السائق أمامه: المقود واليدان والمرايا
function handlebars() {
  const sides = [-1, 1].flatMap((side) => [
    ...rod(COLORS.dark, [side * 13, 49, -51], [side * 21, 48, -45], 1.9, 2.4, 7),
    ...move(ball(COLORS.skin, [3.8, 3, 4.2], 5, 8), side * 19.5, 49.5, -46),
    ...rod(COLORS.cream, [side * 20, 48.5, -43], [side * 25, 36, -20], 3.8, 5, 8),
    ...rod(COLORS.dark, [side * 13, 49, -52], [side * 19, 54, -55], 0.8, 0.8, 5),
    ...move(ball(COLORS.turquoise, [4.2, 2.7, 1.4], 5, 9), side * 20.5, 55.5, -55),
    ...move(ball(COLORS.glass, [3.4, 2, 0.8], 5, 9), side * 20.5, 55.5, -54),
  ]);
  return [
    ...sides,
    ...rod(COLORS.dark, [-13, 49, -51], [13, 49, -51], 1.9, 1.9, 7),
    ...move(slope(COLORS.turquoise, [32, 16], [17, 7], 41), 0, 8, -57),
    ...move(slope(COLORS.turquoiseDark, [14, 7], [12, 4], 5), 0, 47, -54),
    ...move(box(COLORS.cream, 7, 1, 2.6), 0, 51.6, -54),
  ];
}

function wheel(x, y, z, radius, width) {
  return [
    ...rod(COLORS.dark, [x - width / 2, y, z], [x + width / 2, y, z], radius, radius, 10),
    ...rod(COLORS.rock, [x - width / 2 - 0.4, y, z], [x + width / 2 + 0.4, y, z], radius * 0.45, radius * 0.45, 8),
  ];
}

// ---------- العوائق ----------

// الجمل ينظر إلى اليمين، والأرجل منفصلة حتى تمشي
function camelBody() {
  return [
    ...move(ball(COLORS.camel, [21, 11, 12], 5, 9), -4, 35, 0),
    ...move(ball(COLORS.camel, [11, 15, 9], 5, 8), -5, 43, 0),
    // غطاء ملون على الظهر
    ...move(slope(COLORS.terracotta, [17, 26], [13, 17], 20), -5, 29, 0),
    ...move(slope(COLORS.gold, [17.6, 26.4], [16.6, 24.6], 3), -5, 31, 0),
    // الرقبة والرأس
    ...rod(COLORS.camel, [13, 34, 0], [22, 38, 0], 7, 5, 7),
    ...rod(COLORS.camel, [21, 36, 0], [24, 58, 0], 5, 3.8, 7),
    ...move(ball(COLORS.camel, [8.5, 5, 5], 4, 7), 27, 60, 0),
    ...move(ball(COLORS.camelDark, [3.5, 3.4, 3.8], 3, 6), 33, 58.5, 0),
    ...rod(COLORS.camelDark, [22, 63, -3], [20, 69, -4], 1.8, 0.4, 4),
    ...rod(COLORS.camelDark, [22, 63, 3], [20, 69, 4], 1.8, 0.4, 4),
    ...move(ball(COLORS.dark, [1.2, 1.2, 5.4], 3, 5), 28, 62, 0),
    ...rod(COLORS.camelDark, [-24, 38, 0], [-29, 22, 0], 1.6, 2.2, 5),
  ];
}

// أعلى الرجل هو نقطة الصفر
export const CAMEL_HIP = { x: 13, y: 30, z: 6 };

function camelLeg() {
  return [
    ...rod(COLORS.camel, [0, 2, 0], [0.5, -14, 0], 4.2, 2.7, 6),
    ...rod(COLORS.camelDark, [0.5, -14, 0], [0, -28, 0], 2.7, 2.4, 6),
    ...move(box(COLORS.camelDark, 7, 3, 6), 0.6, -30, 0),
  ];
}

// حفرة سوداء وحولها قطع إسفلت مكسورة
function pothole() {
  const { width, height } = CONFIG.sizes.pothole;
  const layer = (color, size, y) => move(disc(color, (width / 2) * size, (height / 2) * size, 9), 0, y, 0);
  const pieces = Array.from({ length: 7 }, (_, index) => {
    const angle = index * 0.9 + (index % 2) * 0.35;
    const piece = stretch(stone(COLORS.holeStone, 5 + (index % 3) * 2, index + 20), 1.2, 0.45, 0.8);
    return move(piece, Math.cos(angle) * width * 0.45, 0, Math.sin(angle) * height * 0.43);
  });
  return [
    ...layer(COLORS.holeRim, 1, 0.7),
    ...layer(COLORS.holeSide, 0.88, 1.1),
    ...move(layer(COLORS.holeDeep, 0.78, 1.5), 0, 0, -1.5),
    ...pieces.flat(),
  ];
}

function rocks() {
  return [
    ...move(stretch(stone(COLORS.rock, 17, 3), 1, 1.35, 0.95), -9, 0, -2),
    ...move(stretch(stone(COLORS.rockDark, 13, 5), 1, 1.2, 1), 13, 0, 3),
    ...move(stone(COLORS.rock, 7, 9), 1, 0, 14),
  ];
}

// شاحنة واقفة، ونحن نراها من الخلف
function truck() {
  const wheels = [-22, 22].flatMap((x) => [36, 16, -38].flatMap((z) => wheel(x, 10, z, 10, 9)));
  return [
    ...wheels,
    ...move(box(COLORS.dark, 42, 6, 104), 0, 11, 0),
    // المقصورة
    ...move(slope(COLORS.truck, [50, 32], [44, 24], 46), 0, 16, -38),
    ...move(box(COLORS.glass, 47.6, 13, 17), 0, 42, -38),
    // الصندوق الخشبي
    ...move(box(COLORS.truck, 55, 21, 70), 0, 17, 19),
    ...move(box(COLORS.gold, 56, 3, 71), 0, 31, 19),
    ...move(box(COLORS.truckDark, 56, 3, 71), 0, 23, 19),
    ...cargo(),
    // الباب الخلفي
    ...move(box(COLORS.cream, 18, 7, 1.5), 0, 23, 54.8),
    ...move(box(COLORS.dark, 54, 5, 3), 0, 10, 53.5),
    ...move(box(COLORS.truckDark, 9, 9, 1.5), -20, 22, 54.6),
    ...move(box(COLORS.truckDark, 9, 9, 1.5), 20, 22, 54.6),
  ];
}

// حمولة مغطاة ومربوطة بالحبال
function cargo() {
  const ropes = [-4, 18, 40].flatMap((z) => {
    const points = [[-25, 38, z], [-18.5, 66, z], [18.5, 66, z], [25, 38, z]];
    return points.slice(1).flatMap((to, index) => rod(COLORS.rope, points[index], to, 1.3, 1.3, 4));
  });
  return [...move(slope(COLORS.tarp, [50, 64], [36, 52], 28), 0, 37, 19), ...ropes];
}

// أضواء التوقف شكل منفصل حتى تومض
function truckLights() {
  return [-20, 20].flatMap((x) => move(box(COLORS.hazard, 9.4, 9.4, 2), x, 21.8, 55));
}

// ---------- الأشياء المفيدة ----------

function parcel() {
  return [
    ...box(COLORS.box, 31, 24, 31),
    ...move(box(COLORS.boxLight, 34, 7, 34), 0, 24, 0),
    ...box(COLORS.turquoise, 8, 31.6, 34.6),
    ...box(COLORS.turquoise, 34.6, 31.6, 8),
    ...move(ball(COLORS.turquoise, [6, 3.5, 3.5], 3, 6), -6, 34, 0),
    ...move(ball(COLORS.turquoise, [6, 3.5, 3.5], 3, 6), 6, 34, 0),
  ];
}

function battery() {
  return [
    ...rod(COLORS.dark, [0, 0, 0], [0, 6, 0], 14, 14, 8),
    ...rod(COLORS.turquoise, [0, 6, 0], [0, 36, 0], 13, 13, 8),
    ...rod(COLORS.dark, [0, 36, 0], [0, 41, 0], 14, 14, 8),
    ...rod(COLORS.dark, [0, 41, 0], [0, 47, 0], 5.5, 5.5, 8),
    ...bolt(COLORS.cream, 13.2),
  ];
}

// برق على الوجه المقابل للكاميرا
function bolt(color, z) {
  const at = (x, y) => [x, 21 + y * 1.1, z];
  const [top, left, innerLeft, bottom, right, innerRight] = [
    at(3, 11), at(-7, -2), at(-1, -2), at(-3, -11), at(7, 3), at(1, 3),
  ];
  return [
    ...face(color, top, left, innerLeft, innerRight),
    ...face(color, bottom, right, innerRight, innerLeft),
  ];
}

// حلقة على الأرض تحت الأشياء المفيدة
function ring(color, inside, outside) {
  const sides = 20;
  const at = (index, radius) => {
    const angle = (index / sides) * Math.PI * 2;
    return [Math.cos(angle) * radius, 0, Math.sin(angle) * radius];
  };
  return Array.from({ length: sides }, (_, index) => {
    const corners = [at(index, inside), at(index + 1, inside), at(index + 1, outside), at(index, outside)];
    return solidFace(color, [0, -100, 0], corners);
  }).flat();
}

// ---------- أشكال أساسية، وقاعدتها على الأرض ----------

function box(color, width, tall, length) {
  return slope(color, [width, length], [width, length], tall);
}

// صندوق أعلاه أصغر من أسفله
function slope(color, [lowWidth, lowLength], [topWidth, topLength], tall) {
  const ringOf = (width, length, y) => [
    [-width / 2, y, -length / 2], [width / 2, y, -length / 2], [width / 2, y, length / 2], [-width / 2, y, length / 2],
  ];
  return tube(color, ringOf(lowWidth, lowLength, 0), ringOf(topWidth, topLength, tall));
}

// أسطوانة أو مخروط بين نقطتين
function rod(color, from, to, fromRadius, toRadius, sides) {
  const along = normalize(subtract(to, from));
  const side = normalize(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const other = cross(side, along);
  const ringOf = (center, radius) => Array.from({ length: sides }, (_, index) => {
    const angle = ((index + 0.5) / sides) * Math.PI * 2;
    const spoke = add(scale(side, Math.cos(angle) * radius), scale(other, Math.sin(angle) * radius));
    return add(center, spoke);
  });
  return tube(color, ringOf(from, fromRadius), ringOf(to, toRadius));
}

// يربط حلقتين من النقاط ويغلق الطرفين
function tube(color, low, high) {
  const center = scale([...low, ...high].reduce(add), 1 / (low.length + high.length));
  const sides = low.map((point, index) => {
    const next = (index + 1) % low.length;
    return solidFace(color, center, [point, low[next], high[next], high[index]]);
  });
  return [...sides.flat(), ...solidFace(color, center, low), ...solidFace(color, center, high)];
}

// كرة بأنصاف أقطار مختلفة
function ball(color, [radiusX, radiusY, radiusZ], rings, sides) {
  const at = (ringIndex, sideIndex) => {
    const down = (ringIndex / rings) * Math.PI;
    const around = (sideIndex / sides) * Math.PI * 2;
    const wide = Math.sin(down);
    return [Math.cos(around) * wide * radiusX, Math.cos(down) * radiusY, Math.sin(around) * wide * radiusZ];
  };
  const faces = [];
  for (let row = 0; row < rings; row += 1) {
    for (let side = 0; side < sides; side += 1) {
      const corners = [at(row, side), at(row, side + 1), at(row + 1, side + 1), at(row + 1, side)];
      if (row === 0) corners.shift();
      if (row === rings - 1) corners.pop();
      faces.push(...solidFace(color, [0, 0, 0], corners));
    }
  }
  return faces;
}

// حجر بأوجه غير منتظمة، ونصفه السفلي تحت الأرض
function stone(color, size, seed) {
  const rough = ball(color, [size, size, size], 4, 6).map((part) => ({
    ...part,
    points: part.points.map((point) => scale(point, 0.78 + 0.32 * steadyNoise(point, seed))),
  }));
  return move(rough, 0, size * 0.3, 0);
}

// قرص مسطح على الأرض
function disc(color, radiusX, radiusZ, sides) {
  const points = Array.from({ length: sides }, (_, index) => {
    const angle = (index / sides) * Math.PI * 2;
    const radius = index % 2 ? 1 : 0.88;
    return [Math.cos(angle) * radiusX * radius, 0, Math.sin(angle) * radiusZ * radius];
  });
  return solidFace(color, [0, -100, 0], points);
}

// وجه محدب يتحول إلى مثلثات
function face(color, first, ...rest) {
  return rest.slice(1).map((point, index) => ({ color, points: [first, rest[index], point] }));
}

// وجه ينظر دائما إلى خارج الشكل
function solidFace(color, center, points) {
  return face(color, ...points).map((part) => {
    const isOutside = dot(normalOf(part.points), subtract(part.points[0], center)) >= 0;
    return isOutside ? part : { ...part, points: [...part.points].reverse() };
  });
}

// ---------- تحريك الأشكال ----------

function changePoints(shape, change) {
  return shape.map(({ color, points }) => ({ color, points: points.map(change) }));
}

function move(shape, x, y, z) {
  return changePoints(shape, (point) => add(point, [x, y, z]));
}

function stretch(shape, x, y, z) {
  return changePoints(shape, (point) => [point[0] * x, point[1] * y, point[2] * z]);
}

// دوران حول المحور العمودي
function turnShape(shape, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return changePoints(shape, ([x, y, z]) => [x * c + z * s, y, z * c - x * s]);
}

// ميل إلى الأمام أو الخلف
function tiltForward(shape, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return changePoints(shape, ([x, y, z]) => [x, y * c - z * s, y * s + z * c]);
}

// ---------- أدوات ----------

function normalOf([a, b, c]) {
  return cross(subtract(b, a), subtract(c, a));
}

// لكل نقطة 9 أرقام: المكان ثم الاتجاه ثم اللون
function toVertices(shape) {
  return shape.flatMap(({ color, points }) => {
    const normal = normalOf(points);
    // مثلث بدون مساحة لا يظهر
    if (Math.hypot(...normal) < 1e-9) return [];
    const same = [...normalize(normal), ...toRgb(color)];
    return points.flatMap((point) => [...point, ...same]);
  });
}

// من لون مثل #ff8800 إلى ثلاثة أرقام من 0 إلى 1
export function toRgb(color) {
  return [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16) / 255);
}

// أرقام ثابتة حتى يكون الشكل نفسه في كل مرة
function steadyRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function steadyNoise(point, seed) {
  const [x, y, z] = point.map((value) => Math.round(value * 10));
  const wave = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 11.3) * 43758.5453;
  return wave - Math.floor(wave);
}
