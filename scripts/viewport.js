const WORLD_UP = [0, 1, 0];
const DEG = Math.PI / 180;

function add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function mul(v, s) {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function len(v) {
  return Math.sqrt(dot(v, v));
}

function norm(v) {
  const l = len(v);
  if (l < 1e-8) return [0, 0, 0];
  return [v[0] / l, v[1] / l, v[2] / l];
}

class Viewport {
  constructor(id, canvasScale = 1, physic = null) {
    this.cnv = document.getElementById(id);
    this.tmpcnv = this.cnv.cloneNode(false);
    this.ctx = this.cnv.getContext("2d");
    this.tmpctx = this.tmpcnv.getContext("2d");
    this.physic = physic;
    this.objs = [];
    this.canvasScale = canvasScale;
    this.mouse = [null, null, null];
    this.debug = false;
    this.fov = 55 * DEG;
    this.minDistance = 3;
    this.maxDistance = 500;
    this.resizeCanvas();
    window.addEventListener("resize", () => this.resizeCanvas());
  }

  resizeCanvas() {
    this.W = this.cnv.width = this.tmpcnv.width = window.innerWidth * this.canvasScale;
    this.H = this.cnv.height = this.tmpcnv.height = window.innerHeight * this.canvasScale;
    this.focal = 0.5 * this.H / Math.tan(this.fov * 0.5);

    const p = this.physic;
    if (!p) return;
    if (!this.cameraInit) {
      this.resetCamera();
      this.cameraInit = true;
    } else {
      this.updateCameraFrame();
    }
  }

  resetCamera() {
    const p = this.physic;
    if (!p) return;
    this.target = [p.XX + p.WW / 2, p.YY + p.HH / 2, p.ZZ + p.DD / 2];
    this.defaultTarget = [...this.target];
    this.yaw = 0;
    this.pitch = -0.2;
    this.distance = Math.max(p.WW, p.HH, p.DD) * 1.8;
    this.defaultYaw = this.yaw;
    this.defaultPitch = this.pitch;
    this.defaultDistance = this.distance;
    this.updateCameraFrame();
  }

  updateCameraFrame() {
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);

    this.forward = norm([sy * cp, sp, cy * cp]);
    this.right = norm(cross(WORLD_UP, this.forward));
    this.up = norm(cross(this.forward, this.right));
    this.cameraPos = sub(this.target, mul(this.forward, this.distance));
  }

  setObjects(ps) {
    this.objs = [...ps];
  }

  setCursor(X) {
    this.mouse = [X[0], X[1], X[2] ?? this.target[2]];
  }

  orbit(deltaX, deltaY) {
    this.yaw += deltaX * 0.005;
    this.pitch += deltaY * 0.005;
    const lim = 89 * DEG;
    this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
    this.updateCameraFrame();
  }

  pan(deltaX, deltaY) {
    const scale = (this.distance / this.focal) * 1.2;
    const moveRight = mul(this.right, -deltaX * scale);
    const moveUp = mul(this.up, -deltaY * scale);
    this.target = add(this.target, add(moveRight, moveUp));
    this.updateCameraFrame();
  }

  toggleDebug() {
    this.debug = !this.debug;
    return this.debug;
  }

  setDebug(enabled) {
    this.debug = !!enabled;
  }

  getDebugInfo() {
    const d = this.distance;
    return {
      enabled: this.debug,
      camera: [...this.cameraPos],
      target: [...this.target],
      distance: d,
      zoom: 1 / Math.max(1e-6, d),
      yawDeg: (this.yaw * 180) / Math.PI,
      pitchDeg: (this.pitch * 180) / Math.PI,
      fovDeg: (this.fov * 180) / Math.PI,
    };
  }

  zoom(delta) {
    const factor = Math.exp(delta * 0.0015);
    this.distance *= factor;
    this.distance = Math.max(this.minDistance, Math.min(this.maxDistance, this.distance));
    this.updateCameraFrame();
  }

  moveForward(amount) {
    this.target = add(this.target, mul(this.forward, amount));
    this.updateCameraFrame();
  }

  moveSide(amount) {
    this.target = add(this.target, mul(this.right, amount));
    this.updateCameraFrame();
  }

  moveUp(amount) {
    this.target = add(this.target, mul(WORLD_UP, amount));
    this.updateCameraFrame();
  }

  getRay(offsetX, offsetY) {
    const x = offsetX * this.canvasScale;
    const y = offsetY * this.canvasScale;
    const nx = (x - this.W * 0.5) / this.focal;
    const ny = (y - this.H * 0.5) / this.focal;
    const dir = norm(add(this.forward, add(mul(this.right, nx), mul(this.up, ny))));
    return { origin: this.cameraPos, dir };
  }

  pointerToWorld(offsetX, offsetY, worldZ = this.target[2]) {
    const ray = this.getRay(offsetX, offsetY);
    const dz = ray.dir[2];
    if (Math.abs(dz) < 1e-6) return [null, null, null];
    const t = (worldZ - ray.origin[2]) / dz;
    if (t <= 0) return [null, null, null];
    return add(ray.origin, mul(ray.dir, t));
  }

  project(world) {
    const v = sub(world, this.cameraPos);
    const zc = dot(v, this.forward);
    if (zc <= 1e-4) return null;
    const xc = dot(v, this.right);
    const yc = dot(v, this.up);
    const s = this.focal / zc;
    return {
      x: this.W * 0.5 + xc * s,
      y: this.H * 0.5 + yc * s,
      s,
      dz: zc,
    };
  }

  heatmap(value) {
    return (1 - value) * 220;
  }

  drawBounds(ctx) {
    if (!this.physic) return;
    const p = this.physic;
    const x0 = p.XX;
    const x1 = p.XX + p.WW;
    const y0 = p.YY;
    const y1 = p.YY + p.HH;
    const z0 = p.ZZ;
    const z1 = p.ZZ + p.DD;

    const corners = [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y1, z0],
      [x0, y1, z0],
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
    ].map((c) => this.project(c));

    const edges = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ];

    ctx.strokeStyle = "rgba(5, 20, 40, 0.35)";
    ctx.lineWidth = 2;
    for (const [a, b] of edges) {
      const pa = corners[a];
      const pb = corners[b];
      if (!pa || !pb) continue;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
  }

  draw() {
    const ctx = this.ctx;
    const ttx = this.tmpctx;
    const { W, H } = this;

    ctx.clearRect(0, 0, W, H);
    ttx.clearRect(0, 0, W, H);
    ttx.fillStyle = "rgb(40, 43, 48)";
    ttx.fillRect(0, 0, W, H);

    this.drawBounds(ctx);

    const particles = [];
    for (const p of this.objs) {
      const proj = this.project(p.X);
      if (!proj) continue;
      particles.push({ p, proj });
    }

    particles.sort((a, b) => b.proj.dz - a.proj.dz);

    for (const { p, proj } of particles) {
      const speedValue = Math.min(1, p.getSpeed() / 80) + 0.05;
      const hue = this.heatmap(speedValue);
      const depthT = Math.max(
        0,
        Math.min(1, (p.X[2] - this.physic.ZZ) / this.physic.DD)
      );
      const light = 35 + depthT * 30;
      const alpha = 0.45 + (1 - depthT) * 0.45;
      const r = Math.max(1, p.r * proj.s);

      ttx.beginPath();
      ttx.fillStyle = `hsla(${hue}, 95%, ${light}%, ${alpha})`;
      ttx.arc(proj.x, proj.y, r, 0, 2 * Math.PI, 0);
      ttx.fill();
    }

    ctx.drawImage(this.tmpcnv, 0, 0);

    if (this.debug) {
      const c = this.project(this.target);
      if (c) {
        ctx.beginPath();
        ctx.fillStyle = "rgba(255, 40, 40, 1)";
        ctx.arc(c.x, c.y, 4, 0, 2 * Math.PI, 0);
        ctx.fill();
      }
    }

    if (this.mouse[0] != null) {
      const m = this.project(this.mouse);
      if (m) {
        ctx.beginPath();
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.arc(m.x, m.y, Math.max(2, 0.5 * m.s), 0, 2 * Math.PI, 0);
        ctx.fill();
      }
    }
  }
}

export default Viewport;
