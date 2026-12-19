import "@fontsource/gowun-batang/korean-400.css";
import "@fontsource/gowun-batang/latin-400.css";
import "@fontsource/gowun-dodum/korean-400.css";
import "@fontsource/gowun-dodum/latin-400.css";
import "./style.css";

import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildCake, CAKE_TOP } from "./cake.js";
import { LETTERS } from "./letters.js";
import { LightParticles } from "./particles.js";
import { unlockAudio as unlockSfx, playLetterOpen, playLetterClose, playTypeTick, startBgm, toggleBgm, playScare } from "./sound.js";

function unlockAudio() {
  unlockSfx();
  startBgm();
}

const $ = (id) => document.getElementById(id);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const sideLayoutMQ = window.matchMedia("(min-aspect-ratio: 6/5) and (min-width: 860px)");

// ---------- 렌더러 ----------
const canvas = $("scene");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
} catch (e) {
  const p = document.createElement("p");
  p.className = "fallback";
  p.textContent = "이 브라우저에서는 3D 케이크를 보여줄 수 없어요. 다른 브라우저로 열어 주세요.";
  document.body.appendChild(p);
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;

const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
const target = new THREE.Vector3(0, 0.86, 0);

// ---------- 조명 ----------
const hemi = new THREE.HemisphereLight(0xffe6cc, 0x2a170f, 0.55);
scene.add(hemi);

const key = new THREE.DirectionalLight(0xfff0dc, 1.7);
key.position.set(3.2, 6.5, 4.2);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -3.2;
key.shadow.camera.right = 3.2;
key.shadow.camera.top = 3.2;
key.shadow.camera.bottom = -3.2;
key.shadow.camera.near = 1;
key.shadow.camera.far = 16;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
key.shadow.radius = 5;
scene.add(key);

const rimLight = new THREE.DirectionalLight(0xffc49a, 0.9);
rimLight.position.set(-4, 3.5, -4);
scene.add(rimLight);

const fill = new THREE.DirectionalLight(0xd9c7ff, 0.18);
fill.position.set(-5, 2, 3);
scene.add(fill);

// 바닥: 그림자만 받는 투명 평면 + 은은한 접지 그림자
const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.38 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// ---------- 케이크 ----------
const { root: cake, candles, glowTex } = buildCake();
scene.add(cake);

const contact = new THREE.Mesh(
  new THREE.PlaneGeometry(6.4, 6.4),
  new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false })
);
contact.rotation.x = -Math.PI / 2;
contact.position.y = 0.002;
scene.add(contact);

// 뒤쪽 따뜻한 후광 (마지막에 밝아짐)
const halo = new THREE.Sprite(
  new THREE.SpriteMaterial({ map: glowTex, color: 0xffb36b, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending })
);
halo.scale.set(9, 6, 1);
halo.position.set(0, 1.4, -3);
scene.add(halo);

// 다음 초 표시용 링
const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.12, 0.2, 48),
  new THREE.MeshBasicMaterial({ color: 0xffd39a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
);
ring.rotation.x = -Math.PI / 2;
scene.add(ring);

// ---------- 연기 ----------
const smokeMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xc9c0b8, transparent: true, opacity: 0, depthWrite: false });
const smokes = [];
function spawnSmoke(c) {
  const base = new THREE.Vector3(0, c.height + 0.06, 0);
  c.group.localToWorld(base);
  const n = reduceMotion ? 3 : 9;
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(smokeMat.clone());
    s.position.copy(base);
    s.scale.setScalar(0.05);
    scene.add(s);
    smokes.push({ s, born: clock.elapsedTime + i * 0.09, life: 2.2 + Math.random() * 0.8, drift: (Math.random() - 0.5) * 0.25, seed: Math.random() * 10, base: base.clone() });
  }
}
function updateSmoke(t) {
  for (let i = smokes.length - 1; i >= 0; i--) {
    const p = smokes[i];
    const age = t - p.born;
    if (age < 0) continue;
    const u = age / p.life;
    if (u >= 1) {
      scene.remove(p.s);
      p.s.material.dispose();
      smokes.splice(i, 1);
      continue;
    }
    p.s.position.set(
      p.base.x + Math.sin(age * 2.2 + p.seed) * 0.05 * u + p.drift * u,
      p.base.y + age * 0.32,
      p.base.z + Math.cos(age * 1.7 + p.seed) * 0.04 * u
    );
    p.s.scale.setScalar(0.06 + u * 0.36);
    p.s.material.opacity = 0.2 * Math.sin(Math.min(1, u * 1.4) * Math.PI) * (1 - u);
  }
}

// ---------- 마지막: 빛 입자 ----------
const SPARK_N = 240;
const sparkGeo = new THREE.BufferGeometry();
const sparkPos = new Float32Array(SPARK_N * 3);
const sparkCol = new Float32Array(SPARK_N * 3);
const sparkMeta = [];
for (let i = 0; i < SPARK_N; i++) {
  const a = Math.random() * Math.PI * 2;
  const r = 1.9 + Math.random() * 1.6;
  sparkMeta.push({ a, r, y: Math.random() * 3.4, sp: 0.08 + Math.random() * 0.18, w: 0.1 + Math.random() * 0.25, tw: Math.random() * 6.28, tws: 1 + Math.random() * 2.5 });
}
sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
sparkGeo.setAttribute("color", new THREE.BufferAttribute(sparkCol, 3));
const sparkMat = new THREE.PointsMaterial({
  size: 0.09,
  map: glowTex,
  vertexColors: true,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  sizeAttenuation: true,
});
const sparks = new THREE.Points(sparkGeo, sparkMat);
sparks.visible = false;
scene.add(sparks);
function updateSparks(t, dt) {
  if (!sparks.visible) return;
  for (let i = 0; i < SPARK_N; i++) {
    const m = sparkMeta[i];
    m.y += m.sp * dt;
    m.a += m.w * dt * 0.25;
    if (m.y > 3.6) m.y = 0.05;
    sparkPos[i * 3] = Math.sin(m.a) * m.r;
    sparkPos[i * 3 + 1] = m.y;
    sparkPos[i * 3 + 2] = Math.cos(m.a) * m.r;
    const fadeEdge = Math.min(1, m.y / 0.5) * Math.min(1, (3.6 - m.y) / 0.8);
    const b = (0.45 + 0.55 * Math.sin(t * m.tws + m.tw) ** 2) * fadeEdge;
    sparkCol[i * 3] = 1.0 * b;
    sparkCol[i * 3 + 1] = 0.78 * b;
    sparkCol[i * 3 + 2] = 0.48 * b;
  }
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.attributes.color.needsUpdate = true;
}

// ---------- 트윈 ----------
const tweens = [];
const ease = {
  out: (u) => 1 - Math.pow(1 - u, 3),
  inOut: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  linear: (u) => u,
};
function tween(dur, fn, e = ease.inOut) {
  return new Promise((res) => tweens.push({ start: performance.now(), dur, fn, e, res }));
}
function runTweens(now) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    const u = Math.min(1, (now - tw.start) / tw.dur);
    tw.fn(tw.e(u));
    if (u >= 1) {
      tweens.splice(i, 1);
      tw.res();
    }
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 카메라 / 레이아웃 ----------
let W = 1;
let H = 1;
const view = { dist: 10, intro: 1, shift: 0, shiftTarget: 0, az: 0, azTarget: 0, el: 0, elTarget: 0 };
const fx = new LightParticles($("fx"));

function frameCamera() {
  const aspect = W / H;
  const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
  const needHalfH = 1.6;
  const needHalfW = aspect < 1 ? 1.95 : 2.5;
  const dH = needHalfH / Math.tan(halfV);
  const dW = needHalfW / (Math.tan(halfV) * aspect);
  view.dist = Math.max(dH + 2.9, dW + 1.4);
}

function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  frameCamera();
  fx.resize();
}
window.addEventListener("resize", resize);
resize();

function placeCamera(t) {
  const baseEl = THREE.MathUtils.degToRad(25);
  view.az += (view.azTarget - view.az) * 0.05;
  view.el += (view.elTarget - view.el) * 0.05;
  view.shift += (view.shiftTarget - view.shift) * 0.06;
  const drift = reduceMotion ? 0 : Math.sin(t * 0.17) * 0.05;
  const az = view.az + drift;
  const el = baseEl + view.el;
  const d = view.dist * (1 + 0.18 * view.intro);
  camera.position.set(target.x + Math.sin(az) * Math.cos(el) * d, target.y + Math.sin(el) * d, target.z + Math.cos(az) * Math.cos(el) * d);
  camera.lookAt(target);
  if (view.shift > 0.0005) {
    if (sideLayoutMQ.matches) camera.setViewOffset(W, H, W * 0.21 * view.shift, 0, W, H);
    else camera.setViewOffset(W, H, 0, H * (state.large ? 0.0 : 0.2) * view.shift, W, H);
  } else camera.clearViewOffset();
}

window.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  view.azTarget = ((e.clientX / W) * 2 - 1) * 0.07;
  view.elTarget = -((e.clientY / H) * 2 - 1) * 0.03;
  updateHover(e.clientX, e.clientY);
});

// ---------- 상태 ----------
const ORDER = [0, 1, 2, 3, 4, 5, 6];
const state = { busy: false, letterOpen: false, current: -1, large: false, finished: false, typing: null };

function nextCandle() {
  for (const i of ORDER) if (candles[i].lit) return candles[i];
  return null;
}

// ---------- 화면 좌표 ----------
const _v = new THREE.Vector3();
function toScreen(v) {
  _v.copy(v).project(camera);
  return { x: (_v.x * 0.5 + 0.5) * W, y: (-_v.y * 0.5 + 0.5) * H };
}
function candlePoints(c) {
  const base = c.group.localToWorld(new THREE.Vector3(0, 0, 0));
  const top = c.group.localToWorld(new THREE.Vector3(0, c.height + c.flameH, 0));
  const flame = c.group.localToWorld(new THREE.Vector3(0, c.height + c.flameH * 0.4, 0));
  return { base: toScreen(base), top: toScreen(top), flame: toScreen(flame) };
}
function distToSeg(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function pickCandle(x, y, touch) {
  const p = { x, y };
  const thr = Math.max(touch ? 34 : 22, Math.min(W, H) * (touch ? 0.07 : 0.045));
  const next = nextCandle();
  let best = null;
  let bestD = Infinity;
  for (const c of candles) {
    const s = candlePoints(c);
    // 불꽃 쪽으로 살짝 연장해 잡기 쉽게
    const d = distToSeg(p, s.base, { x: s.top.x, y: s.top.y - 10 });
    if (c === next && d < thr) return c; // 다음 차례 초가 범위 안이면 우선 선택
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return bestD < thr ? best : null;
}

let hoverCandle = null;
function updateHover(x, y) {
  if (state.busy || state.letterOpen) {
    canvas.style.cursor = "default";
    return;
  }
  hoverCandle = pickCandle(x, y, false);
  canvas.style.cursor = hoverCandle && hoverCandle.lit ? "pointer" : "default";
}

// ---------- 입력 ----------
let down = null;
canvas.addEventListener("pointerdown", (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now() };
});
canvas.addEventListener("pointerup", (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const dt = performance.now() - down.t;
  down = null;
  if (moved > 14 || dt > 900) return;
  unlockAudio();
  handleTap(e.clientX, e.clientY, e.pointerType !== "mouse");
});

let toastTimer = 0;
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
}

function handleTap(x, y, touch) {
  if (state.busy || state.letterOpen || !introDone) return;
  const c = pickCandle(x, y, touch);
  if (!c) return;
  if (!c.lit) {
    // 이미 꺼진 초: 아무 일도 일어나지 않음 (중복 실행 방지)
    return;
  }
  const next = nextCandle();
  if (c !== next) {
    nudge = 1;
    toast(next.big ? "마지막으로 가운데 큰 초를 눌러 줘" : `${next.index + 1}번째 초부터 꺼 줘`);
    return;
  }
  blowOut(c);
}

// ---------- 초 끄기 → 입자 → 편지 ----------
async function blowOut(c) {
  if (!c.lit || state.busy) return;
  state.busy = true;
  c.lit = false;
  updateProgress();
  document.body.classList.add("reading");

  const from = candlePoints(c).flame;
  const idx = c.index;
  const startOut = c.out;

  // 1) 불꽃이 바람에 휘며 꺼짐
  const outTween = tween(
    reduceMotion ? 250 : 650,
    (u) => {
      c.out = startOut + (1 - startOut) * u;
    },
    ease.out
  );
  c.wick.material.emissiveIntensity = 2.2;
  tween(2600, (u) => (c.wick.material.emissiveIntensity = 2.2 * (1 - u)), ease.out);
  setTimeout(() => spawnSmoke(c), 260);

  // 2) 편지 자리 준비 (보이지 않게 배치해 크기 측정)
  await wait(200);
  prepareLetter(idx);
  view.shiftTarget = 1;
  await wait(60);
  const rect = $("letter").getBoundingClientRect();

  // 3) 빛 입자로 흩어졌다가 편지 모양으로 모임
  const isFinal = c.big;
  if (isFinal) startFinale();
  await fx.burstToRect(from, rect, {
    count: reduceMotion ? 40 : isFinal ? 220 : 130,
    burstMs: reduceMotion ? 200 : 750,
    travelMs: reduceMotion ? 300 : isFinal ? 1100 : 900,
  });
  await outTween;

  // 4) 편지 등장 (종이 펼치는 소리)
  playLetterOpen();
  $("letter").classList.add("show");
  fx.fadeAll(800);
  await wait(reduceMotion ? 100 : 650);

  // 5) 한 글자씩
  await typeLetter(LETTERS[idx], isFinal);
  showLetterFoot(idx);
}

function prepareLetter(idx) {
  const isLarge = idx === 6;
  state.current = idx;
  state.large = isLarge;
  state.letterOpen = true;
  const layer = $("letter-layer");
  const letter = $("letter");
  layer.hidden = false;
  layer.classList.toggle("large", isLarge);
  letter.classList.toggle("large", isLarge);
  letter.classList.remove("show", "leave");
  $("letter-no").textContent = `No. ${idx + 1}`;
  $("letter-text").textContent = "";
  $("letter-full").textContent = LETTERS[idx];
  $("letter-body").scrollTop = 0;
  $("letter-foot").classList.remove("show");
  $("btn-restart").hidden = !isLarge;
  $("btn-close").textContent = isLarge ? "닫기" : "편지 접기";
  $("letter-tip").textContent = "";
  requestAnimationFrame(() => layer.classList.add("on"));
}

function typeLetter(text, large) {
  const el = $("letter-text");
  const body = $("letter-body");
  const chars = Array.from(text);
  el.textContent = "";
  el.classList.add("typing");
  const base = reduceMotion ? 8 : large ? 42 : 72;
  let i = 0;
  let acc = 0;
  let last = performance.now();
  let userScrolled = false;
  const onScroll = () => {
    const nearBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 24;
    userScrolled = !nearBottom;
  };
  body.addEventListener("scroll", onScroll, { passive: true });

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      el.textContent = text; // 원문 그대로
      el.classList.remove("typing");
      body.removeEventListener("scroll", onScroll);
      $("letter").removeEventListener("click", skip);
      state.typing = null;
      resolve();
    };
    const skip = (e) => {
      if (e.target.closest("button")) return;
      finish();
    };
    $("letter").addEventListener("click", skip);
    state.typing = { finish };

    const step = (now) => {
      if (done) return;
      acc += now - last;
      last = now;
      let delay = base;
      let typed = false;
      while (i < chars.length) {
        const prev = chars[i - 1];
        delay = base + (prev && /[.?!]/.test(prev) ? 320 : prev === "," ? 140 : 0);
        if (acc < delay) break;
        acc -= delay;
        i++;
        typed = true;
      }
      if (typed && !reduceMotion) playTypeTick(chars[i - 1]);
      el.textContent = chars.slice(0, i).join("");
      if (large && !userScrolled) body.scrollTop = body.scrollHeight;
      if (i >= chars.length) finish();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function showLetterFoot(idx) {
  const remaining = candles.filter((c) => c.lit).length;
  const tip = $("letter-tip");
  if (idx === 6) tip.textContent = "";
  else if (remaining === 1) tip.textContent = "이제 가운데 큰 초가 남았어";
  else tip.textContent = "다 읽었으면 다음 초를 눌러 줘";
  $("letter-foot").classList.add("show");
  $("btn-close").focus({ preventScroll: true });
}

async function closeLetter() {
  if (!state.letterOpen) return;
  if (state.typing) state.typing.finish();
  playLetterClose();
  const layer = $("letter-layer");
  const letter = $("letter");
  letter.classList.remove("show");
  letter.classList.add("leave");
  layer.classList.remove("on");
  view.shiftTarget = 0;
  fx.fadeAll(300);
  await wait(560);
  layer.hidden = true;
  letter.classList.remove("leave");
  state.letterOpen = false;
  state.busy = false;
  document.body.classList.remove("reading");
  updateGuide();
  if (state.finished) $("end-controls").hidden = false;
}

function reopenFinal() {
  if (state.busy || state.letterOpen) return;
  $("end-controls").hidden = true;
  state.busy = true;
  document.body.classList.add("reading");
  prepareLetter(6);
  view.shiftTarget = 1;
  playLetterOpen();
  setTimeout(() => {
    $("letter").classList.add("show");
    $("letter-text").textContent = LETTERS[6];
    showLetterFoot(6);
  }, 120);
}

// iOS Safari는 touchend/click에서만 소리 재생을 허용하므로 여러 이벤트에서 시도
for (const ev of ["pointerdown", "touchend", "click", "keydown"]) document.addEventListener(ev, unlockAudio, { capture: true, passive: true });
$("btn-sound").addEventListener("click", (e) => {
  e.stopPropagation();
  const muted = toggleBgm();
  $("btn-sound").setAttribute("aria-pressed", String(muted));
  $("btn-sound").classList.toggle("muted", muted);
});
$("btn-close").addEventListener("click", closeLetter);
$("letter-layer").addEventListener("click", (e) => {
  // 편지 바깥을 누르면 (다 읽은 뒤) 닫힘
  if (e.target === e.currentTarget && $("letter-foot").classList.contains("show")) closeLetter();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && state.letterOpen && $("letter-foot").classList.contains("show")) closeLetter();
});
// 마지막 버튼을 누르면 사진이 3초간 화면 전체에 나왔다가 사라진 뒤 동작
const surprise = new Image();
surprise.src = `${import.meta.env.BASE_URL}surprise.jpg`;
surprise.alt = "";
surprise.className = "surprise";
surprise.hidden = true;
document.body.appendChild(surprise);
let surprising = false;
function withSurprise(action) {
  return () => {
    if (surprising) return;
    surprising = true;
    surprise.hidden = false;
    playScare();
    setTimeout(() => {
      surprise.hidden = true;
      surprising = false;
      action();
    }, 3000);
  };
}
$("btn-restart").addEventListener("click", withSurprise(restart));
$("btn-restart-end").addEventListener("click", withSurprise(restart));
$("btn-reread").addEventListener("click", withSurprise(reopenFinal));

// ---------- 마지막 연출 ----------
function startFinale() {
  state.finished = true;
  document.body.classList.add("finale");
  sparks.visible = true;
  tween(2600, (u) => {
    sparkMat.opacity = u * 0.95;
    halo.material.opacity = u * 0.32;
    hemi.intensity = 0.55 + u * 0.2;
  });
}

async function restart() {
  if (state.letterOpen) await closeLetter();
  $("end-controls").hidden = true;
  state.finished = false;
  state.busy = true;
  document.body.classList.remove("finale");
  const so = sparkMat.opacity;
  const ho = halo.material.opacity;
  const ss = candles.map((c) => c.out);
  candles.forEach((c) => (c.lit = true));
  await tween(1400, (u) => {
    sparkMat.opacity = so * (1 - u);
    halo.material.opacity = ho * (1 - u);
    hemi.intensity = 0.75 - u * 0.2;
    candles.forEach((c, i) => (c.out = ss[i] * (1 - u)));
  });
  sparks.visible = false;
  state.busy = false;
  updateProgress();
  updateGuide();
}

// ---------- 안내 UI ----------
function updateProgress() {
  const lis = $("progress").children;
  candles.forEach((c, i) => lis[i].classList.toggle("out", !c.lit));
}
function updateGuide() {
  const next = nextCandle();
  const n = candles.filter((c) => !c.lit).length;
  const g = $("guide-text");
  if (!next) g.textContent = "일곱 개의 초를 모두 껐어";
  else if (n === 0) g.textContent = "빛나는 초를 눌러 불을 꺼 줘";
  else if (next.big) g.textContent = "마지막으로 가운데 큰 초를 눌러 줘";
  else g.textContent = "다음 초를 눌러 줘";
  $("guide").style.display = next ? "" : "none";
}

// ---------- 루프 ----------
const t0 = performance.now();
const clock = { get elapsedTime() { return (performance.now() - t0) / 1000; }, getElapsedTime() { return (performance.now() - t0) / 1000; } };
let introDone = false;
let nudge = 0;
const tag = $("candle-tag");
const tagSpan = tag.querySelector("span");
let tagText = "";

function updateCandles(t) {
  const next = nextCandle();
  for (const c of candles) {
    const o = c.out;
    const flick = reduceMotion ? 1 : 0.86 + 0.08 * Math.sin(t * 9.1 + c.index) + 0.06 * Math.sin(t * 23.7 + c.index * 2.3);
    c.flameMat.uniforms.uTime.value = t;
    c.flameMat.uniforms.uIntensity.value = (1 - o) * (0.92 + 0.08 * flick);
    c.flameMat.uniforms.uBend.value = o * 0.35;
    c.flamePivot.scale.set(1 - o * 0.55, Math.max(0.001, (1 - o * 0.85) * (0.95 + 0.05 * flick)), 1);
    c.flame.visible = o < 0.995;
    // 불꽃 평면이 카메라를 향하도록 (Y축 기준)
    c.flamePivot.rotation.y = Math.atan2(camera.position.x - c.group.position.x, camera.position.z - c.group.position.z);
    c.light.intensity = c.baseLight * (1 - o) * flick;
    const pulse = c === next && introDone && !state.busy ? 0.18 * (0.5 + 0.5 * Math.sin(t * 3)) + nudge * 0.4 : 0;
    c.glow.material.opacity = (0.5 + pulse) * (1 - o) * flick;
    const gs = (c.big ? 0.95 : 0.7) * (1 + pulse * 0.6);
    c.glow.scale.set(gs, gs, 1);
    c.wax.emissiveIntensity = 0.05 * (1 - o);
  }
  // 다음 초 링 & 번호표
  const showTag = next && introDone && !state.busy && !state.letterOpen;
  if (next) {
    ring.position.set(next.group.position.x, CAKE_TOP + 0.012, next.group.position.z);
    const rs = next.big ? 1.25 : 0.8;
    ring.scale.setScalar(rs * (1 + 0.12 * Math.sin(t * 3)));
  }
  ring.material.opacity += ((showTag ? 0.35 + nudge * 0.4 : 0) - ring.material.opacity) * 0.08;
  tag.classList.toggle("show", !!showTag);
  if (next) {
    const p = candlePoints(next).top;
    tag.style.transform = `translate(${p.x}px, ${p.y - 8}px)`;
    const txt = next.big ? "7" : String(next.index + 1);
    if (txt !== tagText) {
      tagText = txt;
      tagSpan.textContent = txt;
    }
  }
  nudge = Math.max(0, nudge - 0.02);
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = clock.getElapsedTime();
  runTweens(now);
  placeCamera(t);
  updateCandles(t);
  updateSmoke(t);
  updateSparks(t, dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// 인트로: 카메라가 천천히 다가옴
requestAnimationFrame(() => {
  canvas.classList.add("ready");
  tween(reduceMotion ? 10 : 2400, (u) => (view.intro = 1 - u), ease.inOut).then(() => {
    introDone = true;
  });
});
updateGuide();
requestAnimationFrame(loop);

// 테스트/디버그용 (화면 상 초 위치 조회)
window.__bday = {
  get introDone() {
    return introDone;
  },
  get state() {
    return { ...state, lit: candles.map((c) => c.lit) };
  },
  candlePoint(i) {
    const c = candles[i];
    const s = candlePoints(c);
    return { x: (s.base.x + s.flame.x) / 2, y: (s.base.y * 0.35 + s.flame.y * 0.65) };
  },
  letters: LETTERS,
};
