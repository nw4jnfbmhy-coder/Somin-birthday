// 편지 여는/접는 소리 — 음원 파일 없이 Web Audio로 종이 소리를 합성
let ctx = null;
let noiseBuf = null;

// 사용자 클릭/터치 안에서 호출해야 브라우저가 소리를 허용함
// iPhone/iPad 무음 모드에서도 소리가 나도록 오디오 세션을 '재생'으로 전환
let sessionUnlocked = false;
function unlockIosSession() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = "playback";
  } catch {}
  if (sessionUnlocked) return;
  sessionUnlocked = true;
  try {
    // 아주 짧은 무음 WAV를 HTML 오디오로 재생 → 미디어 재생 세션으로 바뀜
    const rate = 8000;
    const n = 800;
    const buf = new ArrayBuffer(44 + n);
    const v = new DataView(buf);
    const w = (o, str) => [...str].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    w(36, "data"); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    const el = new Audio(URL.createObjectURL(new Blob([buf], { type: "audio/wav" })));
    el.setAttribute("playsinline", "");
    el.loop = true;
    el.volume = 0.01;
    el.play().catch(() => (sessionUnlocked = false));
  } catch {
    sessionUnlocked = false;
  }
}

export function unlockAudio() {
  unlockIosSession();
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  } catch {
    ctx = null;
  }
}

function master(gain) {
  const g = ctx.createGain();
  g.gain.value = gain;
  g.connect(ctx.destination);
  return g;
}

// 필터 거친 노이즈 한 덩어리 (종이 스침)
function swish(out, t, dur, { from = 900, to = 3200, q = 0.9, peak = 0.5, attack = 0.35, type = "bandpass" } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + dur * attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 1.5, dur + 0.05);
}

// 바스락거리는 작은 알갱이들
function crinkle(out, t, dur, count, peak = 0.35) {
  for (let i = 0; i < count; i++) {
    const at = t + Math.random() * dur;
    const len = 0.008 + Math.random() * 0.03;
    const fq = 2200 + Math.random() * 4500;
    swish(out, at, len, { from: fq, to: fq * (0.8 + Math.random() * 0.4), q: 2 + Math.random() * 3, peak: peak * (0.4 + Math.random() * 0.6), attack: 0.15 });
  }
}

// 종이가 펄럭이며 펼쳐질 때의 낮은 '툭'
function flap(out, t, peak = 0.5) {
  swish(out, t, 0.09, { from: 380, to: 160, q: 0.7, peak, attack: 0.12, type: "lowpass" });
}

// 봉투에서 편지를 꺼내 두 번 접힌 종이를 펼치는 소리
export function playLetterOpen() {
  if (!ctx || ctx.state !== "running") return;
  const out = master(0.55);
  const t = ctx.currentTime + 0.02;
  // 1) 봉투에서 미끄러져 나오는 소리
  swish(out, t, 0.42, { from: 1400, to: 3800, q: 0.6, peak: 0.28, attack: 0.55 });
  crinkle(out, t + 0.05, 0.35, 8, 0.18);
  // 2) 첫 번째 접힘 펼치기
  swish(out, t + 0.5, 0.22, { from: 700, to: 2600, q: 0.8, peak: 0.5, attack: 0.4 });
  crinkle(out, t + 0.5, 0.2, 10, 0.3);
  flap(out, t + 0.68, 0.45);
  // 3) 두 번째 접힘 펼치기
  swish(out, t + 0.86, 0.2, { from: 800, to: 3000, q: 0.8, peak: 0.42, attack: 0.4 });
  crinkle(out, t + 0.86, 0.18, 8, 0.26);
  flap(out, t + 1.02, 0.35);
}

// 편지를 접어 넣는 소리 (짧고 부드럽게)
export function playLetterClose() {
  if (!ctx || ctx.state !== "running") return;
  const out = master(0.45);
  const t = ctx.currentTime + 0.01;
  swish(out, t, 0.18, { from: 2600, to: 900, q: 0.8, peak: 0.35, attack: 0.3 });
  crinkle(out, t, 0.15, 6, 0.2);
  flap(out, t + 0.16, 0.3);
  swish(out, t + 0.22, 0.3, { from: 3200, to: 1200, q: 0.6, peak: 0.2, attack: 0.3 });
}

// 편지 글자가 나올 때의 타이핑 소리: 부드러운 키 '톡' + 아주 옅은 오르골 음
const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]; // C 펜타토닉
let lastNote = 0;
export function playTypeTick(ch) {
  if (!ctx || ctx.state !== "running") return;
  if (ch === " " || ch === "\n") return;
  const t = ctx.currentTime + 0.005;
  const out = master(0.5);
  // 부드러운 키 소리 (높은 음역을 깎아 따뜻하게)
  const pitch = 900 + Math.random() * 500;
  swish(out, t, 0.035, { from: pitch, to: pitch * 0.6, q: 1.2, peak: 0.22, attack: 0.08, type: "lowpass" });
  swish(out, t, 0.012, { from: 2400, to: 2000, q: 2, peak: 0.05, attack: 0.1 });
  // 옅은 오르골 음 (바로 앞 음과 겹치지 않게)
  let i;
  do i = Math.floor(Math.random() * PENTA.length);
  while (i === lastNote && PENTA.length > 1);
  lastNote = i;
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.value = PENTA[i];
  const g = ctx.createGain();
  const big = /[.?!]/.test(ch);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(big ? 0.05 : 0.022, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (big ? 0.9 : 0.35));
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + (big ? 0.95 : 0.4));
}

// ---------- 배경음악 (Sakura — Beat by noma) ----------
const BGM_URL = `${import.meta.env.BASE_URL}bgm/sakura.mp3`;
const BGM_VOLUME = 0.2; // 은은하게
let bgmGain = null;
let bgmStarted = false;
let bgmMuted = false;

export async function startBgm() {
  if (bgmStarted || !ctx) return;
  bgmStarted = true;
  try {
    const res = await fetch(BGM_URL);
    const buf = await ctx.decodeAudioData(await res.arrayBuffer());
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true; // 반복 재생
    bgmGain = ctx.createGain();
    bgmGain.gain.value = 0.0001;
    src.connect(bgmGain).connect(ctx.destination);
    src.start();
    if (!bgmMuted) bgmGain.gain.exponentialRampToValueAtTime(BGM_VOLUME, ctx.currentTime + 3);
  } catch {
    bgmStarted = false;
  }
}

export function toggleBgm() {
  bgmMuted = !bgmMuted;
  if (bgmGain && ctx) {
    const g = bgmGain.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setValueAtTime(Math.max(g.value, 0.0001), ctx.currentTime);
    g.exponentialRampToValueAtTime(bgmMuted ? 0.0001 : BGM_VOLUME, ctx.currentTime + 0.6);
  }
  return bgmMuted;
}

// ---------- 깜짝 사진용 무서운 소리 (약 3초) ----------
export function playScare() {
  unlockAudio();
  if (!ctx) return;
  const t = ctx.currentTime + 0.01;
  const END = 3.0;
  // 귀가 아프지 않게 컴프레서로 최대 음량 제한
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 8;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.7, t + 0.02);
  out.gain.setValueAtTime(0.7, t + END - 0.6);
  out.gain.exponentialRampToValueAtTime(0.0001, t + END);
  out.connect(comp).connect(ctx.destination);

  // 배경음악 잠시 줄이기
  if (bgmGain && !bgmMuted) {
    const g = bgmGain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(g.value, 0.0001), t);
    g.exponentialRampToValueAtTime(0.0001, t + 0.05);
    g.setValueAtTime(0.0001, t + END);
    g.exponentialRampToValueAtTime(BGM_VOLUME, t + END + 2);
  }

  // 1) 불협화음 비명 (어긋난 톱니파들이 미끄러지며 떨림)
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) {
    const x = (i / 1023) * 2 - 1;
    curve[i] = Math.tanh(x * 4);
  }
  shaper.curve = curve;
  const scream = ctx.createGain();
  scream.gain.value = 0.18;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1800;
  bp.Q.value = 0.7;
  shaper.connect(bp).connect(scream).connect(out);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 9;
  const lfoAmt = ctx.createGain();
  lfoAmt.gain.value = 40;
  lfo.connect(lfoAmt);
  lfo.start(t);
  lfo.stop(t + END);
  [740, 784, 1046, 1108, 1480].forEach((f, i) => {
    const o = ctx.createOscillator();
    o.type = i % 2 ? "square" : "sawtooth";
    o.frequency.setValueAtTime(f * 1.25, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.25);
    o.frequency.exponentialRampToValueAtTime(f * 0.55, t + END);
    lfoAmt.connect(o.detune);
    o.connect(shaper);
    o.start(t);
    o.stop(t + END);
  });

  // 2) 쾅 하는 충격음 + 거친 노이즈
  swish(out, t, 0.5, { from: 4000, to: 400, q: 0.5, peak: 0.9, attack: 0.03, type: "lowpass" });
  swish(out, t, 1.6, { from: 3000, to: 1200, q: 0.4, peak: 0.25, attack: 0.05 });
  const boom = ctx.createOscillator();
  boom.type = "sine";
  boom.frequency.setValueAtTime(120, t);
  boom.frequency.exponentialRampToValueAtTime(32, t + 1.2);
  const bg = ctx.createGain();
  bg.gain.setValueAtTime(0.9, t);
  bg.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
  boom.connect(bg).connect(out);
  boom.start(t);
  boom.stop(t + 1.5);

  // 3) 낮게 깔리는 웅웅거림
  const drone = ctx.createOscillator();
  drone.type = "sawtooth";
  drone.frequency.value = 55;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 300;
  const dg = ctx.createGain();
  dg.gain.value = 0.3;
  drone.connect(lp).connect(dg).connect(out);
  drone.start(t);
  drone.stop(t + END);
}
