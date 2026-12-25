// ---------- The little town ----------
// Draws a town of plain buildings with one shop that lifts off the ground.
// Shadows are worked out properly: every building casts one onto the street,
// the roofs and the walls behind it.

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const css = (c, alpha = 1) => `rgba(${c.map(Math.round).join(',')},${alpha})`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const random = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const TOWN_COLOURS = {
  morning: { roof: '#D3D5FA', lit: '#FFD3BF', shade: '#8D94E2', cast: '#7F86DB', roofCast: '#A3A9EC', window: '#747BD3', flat: '#A9AFE9', flatWall: '#9BA2E1', people: ['#1A1547', '#FFFFFF', '#FF6B2C', '#4448AE'] },
  night: { roof: '#3E3699', lit: '#4C43AF', shade: '#2A2270', cast: '#120E3C', roofCast: '#2C2578', window: '#1D1756', flat: '#3E3699', flatWall: '#2A2270', people: ['#C9C6F2', '#FFFFFF', '#FFC94F', '#8E86E8'] },
};

// Smallest outline around a set of points
function hull(points) {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return half(points).concat(half(points.slice().reverse()));
}

class Town {
  constructor(canvas, options) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.night = !!options.night;
    this.layout = options.layout;
    this.colours = {};
    for (const [key, value] of Object.entries(TOWN_COLOURS[this.night ? 'night' : 'morning'])) {
      this.colours[key] = Array.isArray(value) ? value : rgb(value);
    }
    this.sign = options.sign;
    this.accent = rgb('#FF6B2C');
    this.accentGoal = this.accent;
    this.sun = 1;        // 0 is overcast, 1 is full sun
    this.lift = 1;       // 0 is an ordinary building, 1 is lifted
    this.angle = -32;    // where the sun is
    this.height = .8;    // how high it is
    this.gathering = true;
    this.visible = false;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.last = 0;

    this.resize();
    new ResizeObserver(() => { this.resize(); this.draw(); }).observe(canvas);
    new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.start();
    }).observe(canvas);
  }

  resize() {
    const box = this.canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    this.w = box.width;
    this.h = box.height;
    this.canvas.width = Math.round(box.width * ratio);
    this.canvas.height = Math.round(box.height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    Object.assign(this, this.layout(this.w, this.h)); // sets u (size), ox, oy and keep()
    this.build();
  }

  build() {
    this.buildings = [];
    for (let i = -6; i <= 6; i++) {
      for (let j = -6; j <= 6; j++) {
        if (!i && !j) continue;
        if ((i === 0 || i === 1) && (j === 0 || j === 1)) continue; // open square in front of the shop
        const [x, y] = this.point(i, j, 0);
        if (x < -this.u || x > this.w + this.u || y < -this.u || y > this.h + this.u * 1.6) continue;
        if (!this.keep(x, y)) continue;
        const n = i * 13 + j * 7;
        const near = Math.abs(i) < 2 && Math.abs(j) < 2;
        const front = i + j > 1 && i > -2 && j > -2 && i + j < 5;
        const tall = front ? .24 + random(n) * .2 : near ? .42 + random(n) * .34 : .4 + random(n) * .48;
        const wide = .33 + random(n + 3) * .04;
        this.buildings.push({ x0: i - wide, x1: i + wide, y0: j - wide, y1: j + wide, z0: 0, z1: tall, n });
        // Some roofs have a water tank
        if (random(n + 9) > .52 && !(i === 1 && j === 1)) {
          const tx = i - .14 + random(n + 4) * .16;
          const ty = j - .16 + random(n + 5) * .16;
          this.buildings.push({ x0: tx - .09, x1: tx + .09, y0: ty - .09, y1: ty + .09, z0: tall, z1: tall + .17, n, tank: true, order: i + j + .01 });
        }
      }
    }
    if (!this.people) {
      this.people = Array.from({ length: 13 }, (_, k) => ({
        x: Math.round(random(k) * 4 - 2) + .5 * (k % 2),
        y: Math.round(random(k + 40) * 4 - 1) + .5 * ((k + 1) % 2),
        dx: k % 2 ? 0 : 1, dy: k % 2 ? 1 : 0,
        pace: .28 + random(k + 80) * .16, step: random(k) * 6, k,
      }));
      // Start a few of them at the shop already
      this.people.slice(0, 5).forEach((p, k) => { p.x = -1.2 + k * .5; p.y = .5; });
    }
  }

  point(x, y, z) {
    return [this.ox + (x - y) * .866 * this.u, this.oy + (x + y) * .5 * this.u - z * this.u * .95];
  }

  fill(points, colour) {
    const { ctx } = this;
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }

  // A flat patch on one side of a box. side 'y' faces left, side 'x' faces right.
  patch(box, side, a0, a1, b0, b1, colour) {
    const h = box.z1 - box.z0;
    const at = (a, b) => (side === 'y'
      ? this.point(box.x0 + (box.x1 - box.x0) * a, box.y1, box.z0 + h * b)
      : this.point(box.x1, box.y1 + (box.y0 - box.y1) * a, box.z0 + h * b));
    this.fill([at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)], colour);
  }

  // Shadows that other boxes throw onto a level surface at height z
  castOnLevel(z, colour, area) {
    const { lx, ly, lz } = this;
    for (const b of this.casters) {
      if (b.z1 <= z + .001) continue;
      if (area && (Math.abs(b.x0 - area.x0) > 3 || Math.abs(b.y0 - area.y0) > 3 || b === area)) continue;
      const low = Math.max(b.z0, z);
      const points = [];
      for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) for (const h of [low, b.z1]) {
        const t = (h - z) / lz;
        points.push(this.point(x + lx * t, y + ly * t, z));
      }
      this.fill(hull(points), colour);
    }
  }

  // Shadows on the left-facing wall of a box
  castOnWall(box, colour) {
    const { lx, ly, lz } = this;
    if (ly >= -.05) return;
    for (const b of this.casters) {
      if (b === box || b.y1 <= box.y1 + .001 || b.x0 > box.x1 || b.x1 < box.x0 - 3 || b.y0 > box.y1 + 3) continue;
      const points = [];
      for (const x of [b.x0, b.x1]) for (const y of [Math.max(b.y0, box.y1), b.y1]) for (const z of [b.z0, b.z1]) {
        const t = (y - box.y1) / -ly;
        points.push(this.point(x + lx * t, box.y1, z - lz * t));
      }
      this.fill(hull(points), colour);
    }
  }

  box(b, roof, lit, shade, cast) {
    const { ctx } = this;
    const { x0, x1, y0, y1, z0, z1 } = b;
    const P = (x, y, z) => this.point(x, y, z);
    const left = [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)];
    const right = [P(x1, y1, z0), P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1)];
    const top = [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)];
    const clip = (shape, draw) => {
      ctx.save();
      ctx.beginPath();
      shape.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.clip();
      draw();
      ctx.restore();
    };
    this.fill(right, css(shade));
    this.fill(left, css(lit));
    clip(left, () => this.castOnWall(b, css(mix(lit, shade, this.sun))));
    this.fill(top, css(roof));
    clip(top, () => this.castOnLevel(z1, css(mix(roof, cast, this.sun)), b));
  }

  building(b) {
    const c = this.colours;
    const warm = clamp(-this.ly * 1.7, .25, 1);
    const roof = mix(c.flat, c.roof, this.sun);
    const lit = mix(c.flatWall, mix(c.shade, c.lit, warm), this.sun);
    this.box(b, roof, lit, c.shade, c.roofCast);
    if (b.tank) return;
    const rows = b.z1 > .62 ? 3 : b.z1 > .4 ? 2 : 1;
    for (let r = 0; r < rows; r++) for (let k = 0; k < 3; k++) {
      const a = .13 + k * .27, low = .16 + (r * .78) / rows, high = low + .42 / rows;
      const glowLeft = this.night && random(b.n + r * 5 + k) > .8;
      const glowRight = this.night && random(b.n + r * 7 + k + 50) > .82;
      this.patch(b, 'y', a, a + .19, low, high, glowLeft ? '#FFC94F' : css(c.window, .55));
      this.patch(b, 'x', a, a + .19, low, high, glowRight ? '#F0A93C' : css(c.window, .8));
    }
  }

  shop(ground, body) {
    const c = this.colours;
    const t = clamp(this.lift, 0, 1);
    const day = !this.night;
    const plain = { roof: mix(c.flat, c.roof, this.sun), lit: mix(c.flatWall, c.lit, this.sun) };
    const accent = this.accent;
    const accentDark = mix(accent, rgb('#3A1B6E'), .38);

    // The piece of street it stands on
    this.box(ground, mix(plain.roof, day ? [255, 255, 255] : rgb('#8E86E8'), t), mix(plain.lit, accent, t), mix(c.shade, accentDark, t), c.roofCast);
    this.box(body, mix(plain.roof, day ? rgb('#FFF4EC') : rgb('#B9B2F5'), t), mix(plain.lit, day ? [255, 255, 255] : rgb('#F4EEFF'), t), mix(c.shade, day ? rgb('#C2C4F5') : rgb('#8C83DE'), t), c.roofCast);

    // Windows and door
    const glass = css(mix(c.window, this.night ? rgb('#FFD166') : rgb('#2B267A'), t));
    this.patch(body, 'y', .08, .58, .1, .48, glass);
    this.patch(body, 'y', .68, .92, 0, .48, css(mix(c.window, accentDark, t)));
    this.patch(body, 'x', .1, .9, .1, .48, css(mix(c.window, this.night ? rgb('#F2B04A') : rgb('#231E68'), t)));
    this.patch(body, 'x', .48, .52, .1, .48, css(mix(c.shade, accent, t)));
    if (t < .02) return;

    this.ctx.globalAlpha = t;
    // Striped awnings on both sides
    const h = body.z1 - body.z0, high = body.z0 + h * .72, low = body.z0 + h * .52, out = .15;
    const w = body.x1 - body.x0;
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * w, b = ((k + 1) / 7) * w, odd = k % 2;
      this.fill([this.point(body.x1, body.y1 - a, high), this.point(body.x1, body.y1 - b, high), this.point(body.x1 + out, body.y1 - b, low), this.point(body.x1 + out, body.y1 - a, low)], css(odd ? rgb('#D5D4F7') : mix(accent, accentDark, .55)));
      this.fill([this.point(body.x0 + a, body.y1, high), this.point(body.x0 + b, body.y1, high), this.point(body.x0 + b, body.y1 + out, low), this.point(body.x0 + a, body.y1 + out, low)], css(odd ? [255, 255, 255] : accent));
    }
    // The sign on the roof
    const s = { x0: body.x0 - .04, x1: body.x1 + .04, y0: body.y1 - .1, y1: body.y1 - .02, z0: body.z1 + .02, z1: body.z1 + .36 };
    this.box(s, mix(accent, [255, 255, 255], .35), accent, accentDark, accent);
    this.writeSign(s);
    this.ctx.globalAlpha = 1;
  }

  writeSign(s) {
    const { ctx, u } = this;
    const [x, y] = this.point((s.x0 + s.x1) / 2, s.y1, (s.z0 + s.z1) / 2);
    const room = (s.x1 - s.x0) * u * .9;
    let text = this.sign.trim() || 'Your business';
    if (text.length > 22) text = text.slice(0, 21).trim() + '…';
    ctx.save();
    ctx.transform(.866, .5, 0, .95, x, y);
    ctx.font = '800 100px Gabarito, system-ui, sans-serif';
    const size = Math.min((s.z1 - s.z0) * u * .72, (100 * room) / ctx.measureText(text).width);
    ctx.font = `800 ${size}px Gabarito, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1A1547';
    ctx.fillText(text, 0, size * .04);
    ctx.restore();
  }

  person(p) {
    const { ctx, u } = this;
    const [x, y] = this.point(p.x, p.y, 0);
    const bob = p.waiting ? 0 : Math.abs(Math.sin(p.step)) * .025;
    const [, top] = this.point(p.x, p.y, .19 + bob);
    ctx.lineCap = 'round';
    if (this.sun > .1) {
      const t = .2 / this.lz;
      const [sx, sy] = this.point(p.x + this.lx * t, p.y + this.ly * t, 0);
      ctx.strokeStyle = css(this.colours.cast, this.sun);
      ctx.lineWidth = u * .05;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(sx, sy); ctx.stroke();
    }
    ctx.strokeStyle = this.colours.people[p.k % 4];
    ctx.lineWidth = u * .085;
    ctx.beginPath(); ctx.moveTo(x, y - u * .04); ctx.lineTo(x, top + u * .035); ctx.stroke();
    ctx.fillStyle = ['#6B3F2A', '#8A5638', '#4F2D20'][p.k % 3];
    ctx.beginPath(); ctx.arc(x, top - u * .035, u * .042, 0, 7); ctx.fill();
  }

  // People keep to the streets. When the shop is lifted they queue at it.
  walk(dt) {
    let queue = 0;
    for (const p of this.people) {
      const place = this.gathering && p.k < 9 ? -.3 + queue++ * .2 : null;
      if (place !== null && Math.abs(p.y - .8) < .02 && Math.abs(p.x - place) < .03) { p.waiting = true; continue; }
      p.waiting = false;
      p.step += dt * 11;
      const go = p.pace * dt * (place !== null ? 2.1 : 1);
      const onRow = Math.abs(p.y - Math.floor(p.y) - .5) < .02;     // street running along x
      if (place !== null) {
        if (Math.abs(p.y - .8) < .02) { p.y = .8; p.x += clamp(place - p.x, -go, go); continue; }
        const lane = Math.floor(p.x) + .5;
        if (Math.abs(p.x - lane) > .02) { p.x += clamp(lane - p.x, -go, go); continue; }
        p.x = lane; p.y += clamp(.8 - p.y, -go, go);
        continue;
      }
      if (!onRow && Math.abs(p.x - Math.floor(p.x) - .5) > .02) { p.y += clamp(.5 - p.y, -go, go); continue; } // back to the street
      if (onRow) {
        p.dy = 0; p.dx = p.dx || (random(p.k + p.step) > .5 ? 1 : -1);
      } else if (!p.dy) {
        p.dx = 0; p.dy = random(p.k + p.step) > .5 ? 1 : -1;
        p.x = Math.floor(p.x) + .5;
      }
      const before = onRow ? p.x : p.y;
      p.x += p.dx * go; p.y += p.dy * go;
      const after = onRow ? p.x : p.y;
      // Now and then, turn at a crossing
      if (Math.floor(before - .5) !== Math.floor(after - .5) && random(p.step * 3 + p.k) > .55) {
        if (onRow) { p.x = Math.round(after - .5) + .5; p.y += (p.dy = random(p.step) > .5 ? 1 : -1) * .03; p.dx = 0; }
        else { p.y = Math.round(after - .5) + .5; p.dx = random(p.step) > .5 ? 1 : -1; p.dy = 0; }
      }
      if (Math.abs(p.x) > 3) p.dx = -Math.sign(p.x);
      if (Math.abs(p.y) > 3) p.dy = -Math.sign(p.y);
    }
  }

  draw() {
    const { ctx } = this;
    const a = (this.angle * Math.PI) / 180;
    this.lx = Math.cos(a); this.ly = Math.sin(a); this.lz = this.height;
    ctx.clearRect(0, 0, this.w, this.h);

    // Your shop: size and height depend on how far it is lifted
    const t = this.lift, half = .35 + .15 * t, base = Math.max(0, t) * .92;
    const ground = { x0: -half, x1: half, y0: -half, y1: half, z0: base, z1: base + .05 + .05 * t };
    const inner = half - .02 - .06 * clamp(t, 0, 1);
    const body = { x0: -inner, x1: inner, y0: -inner, y1: inner, z0: ground.z1, z1: ground.z1 + .48 + .24 * t };
    this.casters = [...this.buildings, ground, body];

    if (this.sun > .01) this.castOnLevel(0, css(this.colours.cast, this.sun));

    if (this.night) {
      // Light spilling from the shop onto the street
      const [x, y] = this.point(.25, .45, 0);
      ctx.save();
      ctx.translate(x, y); ctx.scale(1, .56);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, this.u * 1.9);
      glow.addColorStop(0, 'rgba(255,190,80,.75)'); glow.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, this.u * 1.9, 0, 7); ctx.fill();
      ctx.restore();
    }

    const things = this.buildings.map((b) => ({ at: b.order ?? (b.x0 + b.x1 + b.y0 + b.y1) / 2, go: () => this.building(b) }));
    for (const p of this.people) {
      const [x, y] = this.point(p.x, p.y, 0);
      if (this.keep(x, y)) things.push({ at: p.x + p.y, go: () => this.person(p) });
    }
    things.push({ at: base > .8 ? 99 : 0, go: () => this.shop(ground, body) });
    things.sort((p, q) => p.at - q.at).forEach((thing) => thing.go());
  }

  // Slide a value (like lift) to a new number
  to(name, goal, ms, ease = (x) => 1 - (1 - x) ** 3) {
    if (this.still) { this[name] = goal; this.draw(); return; }
    this.moves = (this.moves || []).filter((m) => m.name !== name);
    this.moves.push({ name, from: this[name], goal, ms, ease, begin: performance.now() });
    this.start();
  }

  start() {
    if (this.still) { this.draw(); return; }
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now) => {
      if (!this.visible) { this.running = false; return; }
      const dt = Math.min(.05, (now - this.last) / 1000);
      this.last = now;
      this.moves = (this.moves || []).filter((m) => {
        const x = clamp((now - m.begin) / m.ms, 0, 1);
        this[m.name] = m.from + (m.goal - m.from) * m.ease(x);
        return x < 1;
      });
      this.accent = mix(this.accent, this.accentGoal, .12);
      if (this.onframe) this.onframe();
      this.walk(dt);
      this.draw();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
