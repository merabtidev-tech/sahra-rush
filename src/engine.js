// محرك صغير للرسم ثلاثي الأبعاد مع WebGL 2
// المحاور: x يمين، y فوق، و z نحو الكاميرا، والأمام هو z السالب

const FLOATS_PER_VERTEX = 9;
const BYTES_PER_FLOAT = 4;

// الضباب يزيد مع البعد عن الكاميرا، و hazeLimit هو أقصى ضباب للشيء
const HAZE = `
uniform vec3 eye;
uniform vec2 hazeRange;
uniform float hazeLimit;
float hazeAt(vec3 point) {
  return smoothstep(hazeRange.x, hazeRange.y, distance(point, eye)) * hazeLimit;
}`;

const WORLD_VERTEX = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 color;
uniform mat4 camera;
uniform mat4 model;
out vec3 worldPosition;
out vec3 worldNormal;
out vec3 baseColor;
void main() {
  vec4 world = model * vec4(position, 1.0);
  worldPosition = world.xyz;
  worldNormal = mat3(model) * normal;
  baseColor = color;
  gl_Position = camera * world;
}`;

// ضوء الشمس مع ضوء السماء من فوق وضوء الرمل من تحت
const WORLD_FRAGMENT = `#version 300 es
precision highp float;
in vec3 worldPosition;
in vec3 worldNormal;
in vec3 baseColor;
uniform vec3 sunDirection;
uniform vec3 sunColor;
uniform vec3 skyLight;
uniform vec3 sandLight;
uniform vec3 hazeColor;
uniform float opacity;
${HAZE}
out vec4 pixel;
void main() {
  vec3 normal = normalize(worldNormal);
  float sun = max(dot(normal, sunDirection), 0.0);
  vec3 shade = mix(sandLight, skyLight, normal.y * 0.5 + 0.5);
  vec3 lit = baseColor * (shade + sunColor * sun);
  pixel = vec4(mix(lit, hazeColor, hazeAt(worldPosition)), opacity);
}`;

// الظل هو نفس الشكل لكن مسطح على الأرض
const SHADOW_VERTEX = `#version 300 es
layout(location = 0) in vec3 position;
uniform mat4 camera;
uniform mat4 model;
uniform vec3 sunDirection;
uniform float shadowHeight;
out vec3 worldPosition;
void main() {
  vec3 world = (model * vec4(position, 1.0)).xyz;
  world -= sunDirection * (world.y / sunDirection.y);
  world.y = shadowHeight;
  worldPosition = world;
  gl_Position = camera * vec4(world, 1.0);
}`;

const SHADOW_FRAGMENT = `#version 300 es
precision highp float;
in vec3 worldPosition;
uniform vec4 shadowColor;
${HAZE}
out vec4 pixel;
void main() {
  pixel = vec4(shadowColor.rgb, shadowColor.a * (1.0 - hazeAt(worldPosition)));
}`;

// مثلث كبير يغطي كل الشاشة خلف العالم
const SKY_VERTEX = `#version 300 es
out float height;
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  height = corner.y;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

// من لون الضباب عند الأفق إلى الأزرق العميق في الأعلى
const SKY_FRAGMENT = `#version 300 es
precision highp float;
in float height;
uniform float horizon;
uniform vec3 skyTop;
uniform vec3 skyMiddle;
uniform vec3 hazeColor;
out vec4 pixel;
void main() {
  float up = clamp((height - horizon) / (1.0 - horizon), 0.0, 1.0);
  vec3 low = mix(hazeColor, skyMiddle, smoothstep(0.0, 0.5, up));
  pixel = vec4(mix(low, skyTop, smoothstep(0.35, 1.0, up)), 1.0);
}`;

// ---------- التشغيل ----------

// يرجع null إذا كان المتصفح لا يدعم WebGL 2
export function createEngine(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, stencil: true });
  if (!gl) return null;
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  return {
    gl,
    world: createProgram(gl, WORLD_VERTEX, WORLD_FRAGMENT),
    shadow: createProgram(gl, SHADOW_VERTEX, SHADOW_FRAGMENT),
    sky: createProgram(gl, SKY_VERTEX, SKY_FRAGMENT),
    emptyArray: gl.createVertexArray(),
  };
}

function createProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  gl.attachShader(program, createShader(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, createShader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  const isReady = gl.getProgramParameter(program, gl.LINK_STATUS) || gl.isContextLost();
  if (!isReady) throw new Error(gl.getProgramInfoLog(program));
  return { program, uniforms: findUniforms(gl, program) };
}

function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  const isReady = gl.getShaderParameter(shader, gl.COMPILE_STATUS) || gl.isContextLost();
  if (!isReady) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}

function findUniforms(gl, program) {
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) ?? 0;
  const names = Array.from({ length: count }, (_, index) => gl.getActiveUniform(program, index).name);
  return Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]));
}

// ---------- الرسم ----------

// vertices: لكل نقطة 9 أرقام: المكان ثم الاتجاه ثم اللون
export function createMesh({ gl }, vertices) {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  for (let part = 0; part < 3; part += 1) {
    const stride = FLOATS_PER_VERTEX * BYTES_PER_FLOAT;
    gl.enableVertexAttribArray(part);
    gl.vertexAttribPointer(part, 3, gl.FLOAT, false, stride, part * 3 * BYTES_PER_FLOAT);
  }
  return { array, count: vertices.length / FLOATS_PER_VERTEX };
}

// light: كل ألوان الضوء والسماء والضباب والظل
export function startFrame(engine, camera, light) {
  const { gl } = engine;
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
  drawSky(engine, camera, light);
  for (const { program, uniforms } of [engine.shadow, engine.world]) {
    gl.useProgram(program);
    gl.uniformMatrix4fv(uniforms.camera, false, camera.matrix);
    gl.uniform3fv(uniforms.eye, camera.eye);
    gl.uniform3fv(uniforms.sunDirection, light.sunDirection);
    gl.uniform2fv(uniforms.hazeRange, light.hazeRange);
    gl.uniform1f(uniforms.hazeLimit, 1);
  }
  const { uniforms } = engine.world;
  for (const name of ["sunColor", "skyLight", "sandLight", "hazeColor"]) {
    gl.uniform3fv(uniforms[name], light[name]);
  }
}

function drawSky({ gl, sky, emptyArray }, camera, light) {
  const farAway = projectPoint(camera, [camera.eye[0], camera.eye[1], -1e6]);
  gl.useProgram(sky.program);
  gl.uniform1f(sky.uniforms.horizon, 1 - farAway.y * 2);
  for (const name of ["skyTop", "skyMiddle", "hazeColor"]) gl.uniform3fv(sky.uniforms[name], light[name]);
  gl.disable(gl.DEPTH_TEST);
  gl.bindVertexArray(emptyArray);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
}

// parts: قائمة من { mesh, matrix }
export function drawParts({ gl, world }, parts, hazeLimit = 1) {
  gl.useProgram(world.program);
  gl.uniform1f(world.uniforms.hazeLimit, hazeLimit);
  gl.uniform1f(world.uniforms.opacity, 1);
  drawAll(gl, world.uniforms, parts);
}

// أشياء شفافة مثل الغبار، ولكل جزء شفافيته opacity
export function drawSoftParts({ gl, world }, parts) {
  gl.useProgram(world.program);
  gl.enable(gl.BLEND);
  gl.depthMask(false);
  for (const soft of parts) {
    gl.uniform1f(world.uniforms.opacity, soft.opacity);
    drawAll(gl, world.uniforms, [soft]);
  }
  gl.depthMask(true);
  gl.disable(gl.BLEND);
}

// ما يرسم بعدها يظهر فوق كل العالم
export function clearDepth({ gl }) {
  gl.clear(gl.DEPTH_BUFFER_BIT);
}

// كل نقطة من الأرض تظلم مرة واحدة فقط، حتى إذا تقاطعت الظلال
export function drawShadows({ gl, shadow }, parts, { shadowColor, shadowHeight }) {
  gl.useProgram(shadow.program);
  gl.uniform4fv(shadow.uniforms.shadowColor, shadowColor);
  gl.uniform1f(shadow.uniforms.shadowHeight, shadowHeight);
  gl.enable(gl.BLEND);
  gl.enable(gl.STENCIL_TEST);
  gl.disable(gl.CULL_FACE);
  gl.depthMask(false);
  gl.stencilFunc(gl.EQUAL, 0, 0xff);
  gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
  drawAll(gl, shadow.uniforms, parts);
  gl.depthMask(true);
  gl.enable(gl.CULL_FACE);
  gl.disable(gl.STENCIL_TEST);
  gl.disable(gl.BLEND);
}

function drawAll(gl, uniforms, parts) {
  for (const { mesh, matrix } of parts) {
    gl.uniformMatrix4fv(uniforms.model, false, matrix);
    gl.bindVertexArray(mesh.array);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }
}

// ---------- الكاميرا ----------

// view: { angle, aspect, near, far, roll } و roll هو ميل الكاميرا
export function createCamera(eye, target, view) {
  const matrix = multiply(perspective(view), tilt(view.roll), lookAt(eye, target));
  return { eye, matrix };
}

// يحول نقطة من العالم إلى مكان على الشاشة من 0 إلى 1
// depth هي المسافة أمام الكاميرا
export function projectPoint(camera, [x, y, z]) {
  const m = camera.matrix;
  const depth = m[3] * x + m[7] * y + m[11] * z + m[15];
  const clipX = m[0] * x + m[4] * y + m[8] * z + m[12];
  const clipY = m[1] * x + m[5] * y + m[9] * z + m[13];
  return { x: 0.5 + clipX / depth / 2, y: 0.5 - clipY / depth / 2, depth };
}

function perspective({ angle, aspect, near, far }) {
  const zoom = 1 / Math.tan(angle / 2);
  const range = 1 / (near - far);
  return [
    zoom / aspect, 0, 0, 0,
    0, zoom, 0, 0,
    0, 0, (near + far) * range, -1,
    0, 0, 2 * near * far * range, 0,
  ];
}

function lookAt(eye, target) {
  const back = normalize(subtract(eye, target));
  const right = normalize(cross([0, 1, 0], back));
  const up = cross(back, right);
  return [
    right[0], up[0], back[0], 0,
    right[1], up[1], back[1], 0,
    right[2], up[2], back[2], 0,
    -dot(right, eye), -dot(up, eye), -dot(back, eye), 1,
  ];
}

// ---------- المصفوفات: كل عمود بعد الآخر ----------

export function multiply(...matrices) {
  return matrices.reduce(multiplyPair);
}

function multiplyPair(a, b) {
  const result = new Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let i = 0; i < 4; i += 1) sum += a[i * 4 + row] * b[column * 4 + i];
      result[column * 4 + row] = sum;
    }
  }
  return result;
}

export function moveTo(x, y, z) {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
}

export function scaleBy(x, y = x, z = x) {
  return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
}

// دوران حول المحور العمودي
export function turn(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}

// ميل إلى اليمين أو اليسار
export function tilt(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

// ---------- المتجهات ----------

export function add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function subtract(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function scale(vector, size) {
  return vector.map((value) => value * size);
}

export function normalize(vector) {
  const length = Math.hypot(...vector);
  return vector.map((value) => value / length);
}
