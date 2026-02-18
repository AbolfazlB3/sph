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
    this.go = 1;
    this.resizeCanvas();
    window.addEventListener("resize", () => this.resizeCanvas());
  }

  resizeCanvas() {
    this.W = this.cnv.width = this.tmpcnv.width = window.innerWidth * this.canvasScale;
    this.H = this.cnv.height = this.tmpcnv.height = window.innerHeight * this.canvasScale;

    const p = this.physic;
    if (!p) return;

    this.center = [p.XX + p.WW / 2, p.YY + p.HH / 2, p.ZZ + p.DD / 2];
    this.baseScale = Math.min(this.W / (p.WW * 1.3), this.H / (p.HH * 1.3));
    this.cameraZ = p.ZZ - p.DD * 1.2;
    this.focal = this.baseScale * (this.center[2] - this.cameraZ);
    this.scl = this.baseScale;
  }

  setObjects(ps) {
    this.objs = [...ps];
  }

  setCursor(X) {
    this.mouse = [X[0], X[1], X[2] ?? this.center[2]];
  }

  pointerToWorld(offsetX, offsetY, worldZ = this.center[2]) {
    const x = offsetX * this.canvasScale;
    const y = offsetY * this.canvasScale;
    const dz = Math.max(1e-6, worldZ - this.cameraZ);
    const scale = this.focal / dz;
    return [
      (x - this.W / 2) / scale + this.center[0],
      (y - this.H / 2) / scale + this.center[1],
      worldZ,
    ];
  }

  project(world) {
    const dz = world[2] - this.cameraZ;
    if (dz <= 1e-6) return null;
    const scale = this.focal / dz;
    return {
      x: (world[0] - this.center[0]) * scale + this.W / 2,
      y: (world[1] - this.center[1]) * scale + this.H / 2,
      s: scale,
      dz,
    };
  }

  heatmap(value) {
    const h = (1 - value) * 220;
    return h;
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
