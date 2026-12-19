// 2D 오버레이 캔버스: 꺼진 불꽃 → 빛 입자 → 편지 모양으로 모이는 연출
export class LightParticles {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.parts = [];
    this.running = false;
    this.dpr = 1;
    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(window.innerWidth * this.dpr);
    this.canvas.height = Math.round(window.innerHeight * this.dpr);
  }

  // from: {x,y} 화면 좌표, rect: 편지지 DOMRect
  // 반환 Promise: 입자가 편지 자리에 도착했을 때 resolve
  burstToRect(from, rect, { count = 140, burstMs = 750, travelMs = 900 } = {}) {
    const parts = [];
    const targets = [];
    // 편지 테두리 + 안쪽 일부
    for (let i = 0; i < count; i++) {
      const t = Math.random();
      if (i < count * 0.65) {
        const p = (i / (count * 0.65)) * 2 * (rect.width + rect.height);
        let x, y;
        if (p < rect.width) [x, y] = [rect.left + p, rect.top];
        else if (p < rect.width + rect.height) [x, y] = [rect.right, rect.top + (p - rect.width)];
        else if (p < 2 * rect.width + rect.height) [x, y] = [rect.right - (p - rect.width - rect.height), rect.bottom];
        else [x, y] = [rect.left, rect.bottom - (p - 2 * rect.width - rect.height)];
        targets.push({ x, y });
      } else {
        targets.push({ x: rect.left + Math.random() * rect.width, y: rect.top + t * rect.height });
      }
    }
    const now = performance.now();
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 20 + Math.random() * 90;
      parts.push({
        x0: from.x,
        y0: from.y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp * 0.6 - 60 - Math.random() * 50,
        tx: targets[i].x,
        ty: targets[i].y,
        size: 0.8 + Math.random() * 1.8,
        delay: Math.random() * 180,
        hue: 32 + Math.random() * 18,
        tw: Math.random() * Math.PI * 2,
        start: now,
        burstMs,
        travelMs: travelMs * (0.8 + Math.random() * 0.4),
        fadeAt: Infinity,
      });
    }
    this.parts.push(...parts);
    this._loop();
    return new Promise((res) => setTimeout(res, burstMs + travelMs * 0.85));
  }

  fadeAll(ms = 650) {
    const now = performance.now();
    for (const p of this.parts) {
      p.fadeAt = now;
      p.fadeMs = ms * (0.6 + Math.random() * 0.8);
    }
  }

  clear() {
    this.parts = [];
  }

  _loop() {
    if (this.running) return;
    this.running = true;
    const step = () => {
      const { ctx, dpr } = this;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalCompositeOperation = "lighter";
      const now = performance.now();
      this.parts = this.parts.filter((p) => !(p.fadeAt !== Infinity && now - p.fadeAt > p.fadeMs));
      for (const p of this.parts) {
        const t = Math.max(0, now - p.start - p.delay);
        // 1단계: 흩어짐 (감속)
        const tb = Math.min(t, p.burstMs) / 1000;
        const drag = 2.2;
        const k = (1 - Math.exp(-drag * tb)) / drag;
        const bx = p.x0 + p.vx * k;
        const by = p.y0 + p.vy * k + Math.sin(tb * 6 + p.tw) * 4;
        // 2단계: 편지 자리로 모임
        let x = bx;
        let y = by;
        if (t > p.burstMs) {
          const u = Math.min(1, (t - p.burstMs) / p.travelMs);
          const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
          const cx = (bx + p.tx) / 2 + Math.sin(p.tw) * 40;
          const cy = Math.min(by, p.ty) - 60;
          // 2차 베지어 곡선
          x = (1 - e) * (1 - e) * bx + 2 * (1 - e) * e * cx + e * e * p.tx;
          y = (1 - e) * (1 - e) * by + 2 * (1 - e) * e * cy + e * e * p.ty;
        }
        let alpha = Math.min(1, t / 160) * (0.6 + 0.4 * Math.sin(now / 120 + p.tw));
        if (p.fadeAt !== Infinity) alpha *= Math.max(0, 1 - (now - p.fadeAt) / p.fadeMs);
        const r = p.size * 3.2;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `hsla(${p.hue},100%,88%,${alpha})`);
        g.addColorStop(0.35, `hsla(${p.hue},95%,65%,${alpha * 0.55})`);
        g.addColorStop(1, `hsla(${p.hue},90%,50%,0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (this.parts.length) requestAnimationFrame(step);
      else {
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.running = false;
      }
    };
    requestAnimationFrame(step);
  }
}
