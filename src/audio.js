// الأصوات مصنوعة بالكود، بدون ملفات
import { CONFIG } from "./config.js";

const SILENCE = 0.001;

// كل صوت قائمة من النغمات (tone) أو الهواء (noise)
// from و to ترددات، و at وقت البداية
const SOUNDS = {
  start: [
    { type: "tone", wave: "triangle", from: 392, to: 392, at: 0, seconds: 0.1, volume: 0.4 },
    { type: "tone", wave: "triangle", from: 587, to: 587, at: 0.09, seconds: 0.16, volume: 0.4 },
  ],
  lane: [{ type: "noise", from: 900, to: 2200, at: 0, seconds: 0.1, volume: 0.5 }],
  parcel: [
    { type: "tone", wave: "triangle", from: 523, to: 523, at: 0, seconds: 0.07, volume: 0.4 },
    { type: "tone", wave: "triangle", from: 784, to: 784, at: 0.05, seconds: 0.12, volume: 0.4 },
  ],
  battery: [
    { type: "tone", wave: "sine", from: 330, to: 660, at: 0, seconds: 0.18, volume: 0.45 },
    { type: "tone", wave: "sine", from: 660, to: 990, at: 0.14, seconds: 0.2, volume: 0.35 },
  ],
  nearMiss: [{ type: "noise", from: 2600, to: 500, at: 0, seconds: 0.22, volume: 0.45 }],
  missed: [{ type: "tone", wave: "triangle", from: 260, to: 170, at: 0, seconds: 0.18, volume: 0.35 }],
  crash: [
    { type: "noise", from: 1400, to: 120, at: 0, seconds: 0.45, volume: 1.8 },
    { type: "tone", wave: "square", from: 150, to: 45, at: 0, seconds: 0.35, volume: 0.35 },
  ],
  empty: [
    { type: "tone", wave: "triangle", from: 440, to: 330, at: 0, seconds: 0.2, volume: 0.4 },
    { type: "tone", wave: "triangle", from: 294, to: 110, at: 0.2, seconds: 0.5, volume: 0.4 },
  ],
};

export function createAudio() {
  return { context: null, master: null, noise: null, motor: null, motorSpeed: 0, muted: false };
}

// المتصفح يسمح بالصوت فقط بعد أول ضغطة من اللاعب
export function unlockAudio(audio) {
  try {
    if (!audio.context) connectAudio(audio, new AudioContext());
    if (audio.context.state !== "running") audio.context.resume().catch(() => {});
  } catch {
    // اللعبة تعمل بدون صوت
    audio.context = null;
  }
}

export function connectAudio(audio, context) {
  audio.context = context;
  audio.master = context.createGain();
  audio.master.gain.value = audio.muted ? 0 : CONFIG.audio.volume;
  audio.master.connect(context.destination);
  audio.noise = createNoise(context);
  audio.motor = createMotor(audio);
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (!audio.context) return;
  const volume = muted ? 0 : CONFIG.audio.volume;
  audio.master.gain.setTargetAtTime(volume, audio.context.currentTime, 0.01);
}

// pitch يرفع الصوت، مثلا مع زيادة المضاعف
export function playSound(audio, name, pitch = 1) {
  if (!audio.context || audio.muted) return;
  for (const part of SOUNDS[name]) playPart(audio, part, pitch);
}

function playPart(audio, part, pitch) {
  const start = audio.context.currentTime + part.at;
  const end = start + part.seconds;
  const source = part.type === "tone" ? toneSource(audio, part) : noiseSource(audio);
  source.frequency.setValueAtTime(part.from * pitch, start);
  source.frequency.exponentialRampToValueAtTime(part.to * pitch, end);
  source.output.connect(fadeOut(audio, part.volume, start, end));
  source.player.start(start);
  source.player.stop(end);
}

function toneSource(audio, part) {
  const player = audio.context.createOscillator();
  player.type = part.wave;
  return { player, output: player, frequency: player.frequency };
}

// صوت الهواء يمر من مرشح يغير لونه
function noiseSource(audio) {
  const player = audio.context.createBufferSource();
  player.buffer = audio.noise;
  player.loop = true;
  const filter = audio.context.createBiquadFilter();
  filter.type = "bandpass";
  player.connect(filter);
  return { player, output: filter, frequency: filter.frequency };
}

// بداية سريعة ونهاية ناعمة بدون طقطقة
function fadeOut(audio, volume, start, end) {
  const gain = audio.context.createGain();
  gain.gain.setValueAtTime(SILENCE, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(SILENCE, end);
  gain.connect(audio.master);
  return gain;
}

function createNoise(context) {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

// محرك الدراجة: صوت خفيف يرتفع مع السرعة
function createMotor(audio) {
  const { context, master } = audio;
  const oscillator = context.createOscillator();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  oscillator.type = "sawtooth";
  filter.type = "lowpass";
  filter.frequency.value = CONFIG.audio.motor.filter;
  gain.gain.value = 0;
  oscillator.connect(filter).connect(gain).connect(master);
  oscillator.start();
  return { oscillator, gain };
}

// السرعة 0 تعني إيقاف صوت المحرك
export function setMotor(audio, speed) {
  if (!audio.context || Math.abs(speed - audio.motorSpeed) < CONFIG.audio.motor.step) return;
  const now = audio.context.currentTime;
  const { pitch, volume } = CONFIG.audio.motor;
  audio.motorSpeed = speed;
  audio.motor.gain.gain.setTargetAtTime(speed > 0 ? volume : 0, now, 0.04);
  if (speed > 0) {
    audio.motor.oscillator.frequency.setTargetAtTime(pitch.base + speed * pitch.perSpeed, now, 0.05);
  }
}
