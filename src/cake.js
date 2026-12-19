import * as THREE from "three";

// ---------- 치수 ----------
export const PLATE_TOP = 0.07;
export const CAKE_R = 1.5;
export const CAKE_H = 1.0;
export const CAKE_TOP = PLATE_TOP + CAKE_H;
const SMALL_RING_R = 0.82;

// ---------- 텍스처 유틸 ----------
function canvasTex(w, h, draw, { srgb = true, repeat = null } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

// 무작위지만 매번 같은 모양이 나오도록 시드 고정
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 스패출러로 바른 초코 크림 결 (옆면) — bump 용 회색 맵
function frostingBump() {
  const r = rng(7);
  return canvasTex(
    1024,
    256,
    (g, w, h) => {
      g.fillStyle = "#808080";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        const y = r() * h;
        const x = r() * w;
        const len = 80 + r() * 260;
        const tilt = (r() - 0.5) * 18;
        const lw = 2 + r() * 7;
        const v = Math.floor(90 + r() * 90);
        g.strokeStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.35})`;
        g.lineWidth = lw;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(x + len * 0.3, y + tilt, x + len * 0.6, y - tilt, x + len, y + tilt * 0.5);
        g.stroke();
      }
    },
    { srgb: false, repeat: [2, 1] }
  );
}

// 딸기 표면 (씨앗 무늬)
function strawberryTex() {
  const r = rng(21);
  return canvasTex(512, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#e2493f");
    grad.addColorStop(0.55, "#c4161f");
    grad.addColorStop(1, "#9c0f18");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const rows = 11;
    const cols = 18;
    for (let j = 1; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = ((i + (j % 2) * 0.5) / cols) * w + (r() - 0.5) * 6;
        const y = (j / rows) * h + (r() - 0.5) * 4;
        g.fillStyle = "rgba(120,10,15,0.55)";
        g.beginPath();
        g.ellipse(x, y, 5, 6.5, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#f2d27a";
        g.beginPath();
        g.ellipse(x, y - 0.5, 2.2, 3.4, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
}

// 양초 줄무늬 (아이보리 + 은은한 금빛 나선)
function candleTex(stripe) {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = "#f6ecda";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = stripe;
    g.lineWidth = 16;
    for (let k = -6; k < 10; k++) {
      g.beginPath();
      g.moveTo(-20, k * 80);
      g.lineTo(w + 20, k * 80 + 160);
      g.stroke();
    }
  });
}

export function radialGlowTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.25, "rgba(255,255,255,0.55)");
    grad.addColorStop(0.6, "rgba(255,255,255,0.12)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
}

// ---------- 지오메트리 ----------
function rosetteGeometry() {
  // 짤주머니로 짠 생크림 모양: 회전체 + 별 깍지 홈 + 비틀림
  const pts = [
    [0, 0],
    [0.15, 0],
    [0.165, 0.035],
    [0.155, 0.08],
    [0.12, 0.13],
    [0.075, 0.175],
    [0.03, 0.205],
    [0.0, 0.215],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(pts, 64);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const th = Math.atan2(v.z, v.x);
    const k = 1 + 0.16 * Math.cos(8 * (th + v.y * 9));
    pos.setXYZ(i, v.x * k, v.y, v.z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

function strawberryGeometry() {
  const geo = new THREE.SphereGeometry(0.14, 40, 28);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = v.y / 0.14; // -1..1
    // 위쪽(끝)으로 갈수록 뾰족, 아래는 살짝 납작
    const taper = t > 0 ? 1 - 0.58 * Math.pow(t, 1.35) : 1 - 0.12 * t * t;
    const y = t > 0 ? v.y * 1.35 : v.y * 0.75;
    pos.setXYZ(i, v.x * taper, y, v.z * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

function plateGeometry() {
  const pts = [
    [0, 0.012],
    [1.6, 0.012],
    [1.76, 0.02],
    [1.9, 0.05],
    [1.98, 0.085],
    [2.0, 0.095],
    [1.99, 0.1],
    [1.88, 0.07],
    [1.72, PLATE_TOP],
    [0, PLATE_TOP],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 128);
}

// ---------- 불꽃 셰이더 ----------
const flameVert = /* glsl */ `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const flameFrag = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uIntensity;
  uniform float uBend;
  varying vec2 vUv;
  void main(){
    float y = vUv.y;
    float sway = (sin(uTime*6.3 + uSeed)*0.55 + sin(uTime*11.7 + uSeed*1.7)*0.3 + sin(uTime*23.0+uSeed*3.1)*0.15) * 0.07;
    float x = vUv.x - 0.5 - (sway + uBend) * y * y;
    float yy = clamp(y, 0.0, 1.0);
    float w = 0.62 * sqrt(max(yy*(1.0-yy), 0.0)) * (1.0 - yy*0.55) + 0.0001;
    float d = abs(x) / w;
    float shape = 1.0 - smoothstep(0.55, 1.0, d);
    shape *= smoothstep(0.0, 0.06, y) * (1.0 - smoothstep(0.9, 1.0, y));
    float core = (1.0 - smoothstep(0.0, 0.7, d)) * (1.0 - smoothstep(0.15, 0.6, y));
    vec3 outer = vec3(1.0, 0.48, 0.12);
    vec3 mid   = vec3(1.0, 0.80, 0.42);
    vec3 inner = vec3(1.0, 0.97, 0.88);
    vec3 col = mix(outer, mid, 1.0 - smoothstep(0.2, 0.95, d));
    col = mix(col, inner, core);
    float blueBase = (1.0 - smoothstep(0.04, 0.2, y)) * (1.0 - smoothstep(0.2, 0.9, d));
    col = mix(col, vec3(0.35, 0.5, 1.0), blueBase * 0.65);
    float a = shape * uIntensity;
    gl_FragColor = vec4(col * a, a);
  }
`;

// ---------- 케이크 생성 ----------
export function buildCake() {
  const root = new THREE.Group();

  // 접시
  const plate = new THREE.Mesh(
    plateGeometry(),
    new THREE.MeshPhysicalMaterial({ color: 0xf3eee6, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 })
  );
  plate.castShadow = true;
  plate.receiveShadow = true;
  root.add(plate);

  // 케이크 몸통 (초콜릿 크림)
  const bump = frostingBump();
  const frostMat = new THREE.MeshPhysicalMaterial({
    color: 0x5b3322,
    roughness: 0.55,
    bumpMap: bump,
    bumpScale: 2.2,
    sheen: 0.5,
    sheenColor: new THREE.Color(0x8a5a3c),
    sheenRoughness: 0.6,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(CAKE_R, CAKE_R, CAKE_H - 0.02, 128, 1, true), frostMat);
  body.position.y = PLATE_TOP + (CAKE_H - 0.02) / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  // 아래쪽 크림 테두리 (바닥과 만나는 부분)
  const baseBorder = new THREE.Mesh(
    new THREE.TorusGeometry(CAKE_R + 0.005, 0.045, 16, 160),
    new THREE.MeshPhysicalMaterial({ color: 0x6a3c27, roughness: 0.5, sheen: 0.4, sheenColor: new THREE.Color(0x9a6a48) })
  );
  baseBorder.rotation.x = Math.PI / 2;
  baseBorder.position.y = PLATE_TOP + 0.035;
  baseBorder.castShadow = true;
  root.add(baseBorder);

  // 윗면 가나슈 (광택)
  const ganacheMat = new THREE.MeshPhysicalMaterial({
    color: 0x2b150c,
    roughness: 0.34,
    clearcoat: 0.4,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.3,
  });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(CAKE_R + 0.012, CAKE_R + 0.012, 0.06, 128), ganacheMat);
  top.position.y = CAKE_TOP - 0.03;
  top.castShadow = true;
  top.receiveShadow = true;
  root.add(top);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(CAKE_R + 0.004, 0.032, 16, 180), ganacheMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = CAKE_TOP - 0.005;
  root.add(rim);

  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(CAKE_R + 0.014, CAKE_R + 0.014, 0.11, 128, 1, true),
    ganacheMat
  );
  band.position.y = CAKE_TOP - 0.06;
  root.add(band);

  // 흘러내리는 가나슈
  const r = rng(3);
  const dripCount = 34;
  for (let i = 0; i < dripCount; i++) {
    const a = (i / dripCount) * Math.PI * 2 + (r() - 0.5) * 0.08;
    const len = 0.08 + Math.pow(r(), 1.6) * 0.42;
    const rad = 0.038 + r() * 0.03;
    const drip = new THREE.Mesh(new THREE.CapsuleGeometry(rad, len, 6, 14), ganacheMat);
    const rr = CAKE_R + 0.008;
    drip.position.set(Math.sin(a) * rr, CAKE_TOP - 0.06 - len / 2, Math.cos(a) * rr);
    drip.rotation.y = a;
    drip.scale.set(1, 1, 0.45);
    drip.castShadow = true;
    root.add(drip);
  }

  // 크림 로제트 (밀크 초코 크림)
  const creamMat = new THREE.MeshPhysicalMaterial({
    color: 0x8c5a3a,
    roughness: 0.5,
    sheen: 0.7,
    sheenColor: new THREE.Color(0xc79a74),
    sheenRoughness: 0.5,
  });
  const rosGeo = rosetteGeometry();
  const rosettes = 14;
  for (let i = 0; i < rosettes; i++) {
    const a = (i / rosettes) * Math.PI * 2;
    const m = new THREE.Mesh(rosGeo, creamMat);
    const rr = CAKE_R - 0.17;
    m.position.set(Math.sin(a) * rr, CAKE_TOP, Math.cos(a) * rr);
    m.rotation.y = r() * Math.PI;
    const s = 0.95 + r() * 0.1;
    m.scale.setScalar(s);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
  }

  // 딸기
  const sbGeo = strawberryGeometry();
  const sbTex = strawberryTex();
  const sbMat = new THREE.MeshPhysicalMaterial({
    map: sbTex,
    roughness: 0.32,
    clearcoat: 0.7,
    clearcoatRoughness: 0.18,
    bumpMap: sbTex,
    bumpScale: 0.6,
  });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7a2d, roughness: 0.6, side: THREE.DoubleSide });
  const leafGeo = new THREE.ConeGeometry(0.03, 0.12, 6);
  leafGeo.translate(0, 0.06, 0);
  const smallAngles = [];
  for (let i = 0; i < 6; i++) smallAngles.push(THREE.MathUtils.degToRad(-30 - i * 60));
  for (let i = 0; i < 7; i++) {
    const a = THREE.MathUtils.degToRad(-i * (360 / 7) + 12);
    const g = new THREE.Group();
    const sb = new THREE.Mesh(sbGeo, sbMat);
    sb.castShadow = true;
    sb.receiveShadow = true;
    g.add(sb);
    for (let k = 0; k < 6; k++) {
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.scale.set(1.3, 1, 0.35);
      leaf.rotation.order = "YXZ";
      leaf.rotation.y = (k / 6) * Math.PI * 2;
      leaf.rotation.x = Math.PI / 2 + 0.25;
      leaf.position.y = -0.085;
      g.add(leaf);
    }
    const rr = CAKE_R - 0.5;
    g.position.set(Math.sin(a) * rr, CAKE_TOP + 0.1, Math.cos(a) * rr);
    g.rotation.y = a;
    g.rotation.x = 0.28; // 바깥쪽으로 살짝 기울임
    root.add(g);
  }

  // 초 생성
  const candles = [];
  const smallTex = candleTex("#d9b26b");
  const bigTex = candleTex("#c9a06a");
  bigTex.repeat.set(1, 1);
  const glowTex = radialGlowTexture();

  function makeCandle({ radius, height, x, z, tex, index, big }) {
    const group = new THREE.Group();
    group.position.set(x, CAKE_TOP, z);
    const wax = new THREE.MeshPhysicalMaterial({
      map: tex,
      roughness: 0.45,
      transmission: 0.0,
      sheen: 0.3,
      emissive: new THREE.Color(0xffb070),
      emissiveIntensity: 0.0,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 32), wax);
    body.position.y = height / 2;
    body.castShadow = true;
    group.add(body);

    const wickMat = new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 0.9, emissive: new THREE.Color(0xff5a1a), emissiveIntensity: 0 });
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.07, 8), wickMat);
    wick.position.y = height + 0.03;
    group.add(wick);

    const flameH = big ? 0.4 : 0.3;
    const flameW = flameH * 0.55;
    const flameMat = new THREE.ShaderMaterial({
      vertexShader: flameVert,
      fragmentShader: flameFrag,
      uniforms: {
        uTime: { value: 0 },
        uSeed: { value: index * 1.37 + 0.5 },
        uIntensity: { value: 1 },
        uBend: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(flameW, flameH), flameMat);
    flame.geometry.translate(0, flameH / 2, 0);
    const flamePivot = new THREE.Group();
    flamePivot.position.y = height + 0.02;
    flamePivot.add(flame);
    group.add(flamePivot);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffa04a,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const gs = big ? 0.95 : 0.7;
    glow.scale.set(gs, gs, 1);
    glow.position.y = height + flameH * 0.4;
    group.add(glow);

    const light = new THREE.PointLight(0xffa458, big ? 1.4 : 0.75, 4.5, 1.6);
    light.position.y = height + flameH * 0.45;
    group.add(light);

    root.add(group);
    return {
      index,
      big,
      group,
      body,
      wax,
      wick,
      flame,
      flamePivot,
      flameMat,
      glow,
      light,
      height,
      flameH,
      baseLight: light.intensity,
      lit: true,
      out: 0, // 0 = 켜짐, 1 = 완전히 꺼짐
    };
  }

  smallAngles.forEach((a, i) => {
    candles.push(
      makeCandle({
        radius: 0.052,
        height: 0.72,
        x: Math.sin(a) * SMALL_RING_R,
        z: Math.cos(a) * SMALL_RING_R,
        tex: smallTex,
        index: i,
        big: false,
      })
    );
  });
  candles.push(makeCandle({ radius: 0.11, height: 1.12, x: 0, z: 0, tex: bigTex, index: 6, big: true }));

  return { root, candles, glowTex };
}
