import Particle from "./particle.js";
import * as Kernels from "./sph_kernels.js";

const gC = 9.8;
const E = 0.5;

const XX = 1,
  YY = 1,
  ZZ = 1,
  WW = 90,
  HH = 40,
  DD = 40;

const CR = 5; // Cursor radius
const BS = 1; // Spatial hash cell size
const RR = 2; // Neighbour radius
const PR = 1;
const D0 = 0.0015;
const K = 50;
const U = 0.01;
const incompressibility = 6;
const EPS = 1e-8;

class Physics {
  constructor(n = 30, iters = 1, time = 1, bounds = {}) {
    this.iters = iters;
    this.time = time;
    this.ps = [];

    this.XX = bounds.x ?? XX;
    this.YY = bounds.y ?? YY;
    this.ZZ = bounds.z ?? ZZ;
    this.WW = bounds.width ?? WW;
    this.HH = bounds.height ?? HH;
    this.DD = bounds.depth ?? DD;
    this.BS = BS;

    for (let i = 0; i < n; i++) {
      const p = new Particle(
        Math.random() * this.WW + this.XX,
        (Math.random() * this.HH) / 2 + this.YY,
        Math.random() * this.DD + this.ZZ,
        i,
        this
      );
      this.ps.push(p);
    }

    this.forces = [];
    this.initMap();
    this.kernel = new Kernels.Poly6Kernel(RR);
  }

  tick() {
    this.clearMap();
    this.fitMap();
    this.fitNeighbours();
    this.setDensities();
    this.setPressures();
    for (let i = 0; i < this.iters; i++) this.singleTick();
    this.forces = [];
  }

  singleTick() {
    for (const p of this.ps) p.clearForce();

    for (const p of this.ps) {
      for (const q of p.neighbours) {
        if (p === q) continue;
        p.addForce(this.getPressureForce(p, q));
        p.addForce(this.getViscosityForce(p, q));
        p.addForce(this.getElectricalPush(p, q));
      }
    }

    for (const f of this.forces) for (const p of this.ps) this.applyForce(p, f);

    for (const p of this.ps) {
      p.addForce(this.getNaturalGravity(p));
      this.border(p);
      p.move();
    }
  }

  getNaturalGravity(p) {
    return [0, gC * p.M, 0];
  }

  getElectricalPush(a, b) {
    if (!this.doCollide(a, b)) return [0, 0, 0];

    const x = b.X[0] - a.X[0];
    const y = b.X[1] - a.X[1];
    const z = b.X[2] - a.X[2];
    const r2 = x * x + y * y + z * z;
    const r = Math.sqrt(r2);
    if (r <= EPS) return [0, 0, 0];

    const sr = a.vr + b.vr;
    const t = sr - r;
    const f = E * Math.pow(Math.max(0, t), 1.2);
    return [(-f * x) / r, (-f * y) / r, (-f * z) / r];
  }

  doCollide(a, b) {
    const dr = a.vr + b.vr;
    const x = b.X[0] - a.X[0];
    const y = b.X[1] - a.X[1];
    const z = b.X[2] - a.X[2];
    if (Math.abs(x) > dr || Math.abs(y) > dr || Math.abs(z) > dr) return false;
    const r2 = x * x + y * y + z * z;
    return r2 < dr * dr;
  }

  border(p) {
    const x0 = this.XX;
    const y0 = this.YY;
    const z0 = this.ZZ;
    const x1 = this.XX + this.WW;
    const y1 = this.YY + this.HH;
    const z1 = this.ZZ + this.DD;

    const f = 0.9;
    const af = 1 - f;
    const d = 0.3 * Math.random();

    const damp = -0.9;
    const dampo = 0.95;

    if (p.X[0] < x0 && p.V[0] < 0) {
      p.V[0] *= damp;
      p.V[1] *= dampo;
      p.V[2] *= dampo;
    }
    if (p.X[0] < x0) p.X[0] = f * p.X[0] + af * (x0 + d);

    if (p.X[1] < y0 && p.V[1] < 0) {
      p.V[1] *= damp;
      p.V[0] *= dampo;
      p.V[2] *= dampo;
    }
    if (p.X[1] < y0) p.X[1] = f * p.X[1] + af * (y0 + d);

    if (p.X[2] < z0 && p.V[2] < 0) {
      p.V[2] *= damp;
      p.V[0] *= dampo;
      p.V[1] *= dampo;
    }
    if (p.X[2] < z0) p.X[2] = f * p.X[2] + af * (z0 + d);

    if (p.X[0] > x1 && p.V[0] > 0) {
      p.V[0] *= damp;
      p.V[1] *= dampo;
      p.V[2] *= dampo;
    }
    if (p.X[0] > x1) p.X[0] = f * p.X[0] + af * (x1 - d);

    if (p.X[1] > y1 && p.V[1] > 0) {
      p.V[1] *= damp;
      p.V[0] *= dampo;
      p.V[2] *= dampo;
    }
    if (p.X[1] > y1) p.X[1] = f * p.X[1] + af * (y1 - d);

    if (p.X[2] > z1 && p.V[2] > 0) {
      p.V[2] *= damp;
      p.V[0] *= dampo;
      p.V[1] *= dampo;
    }
    if (p.X[2] > z1) p.X[2] = f * p.X[2] + af * (z1 - d);
  }

  checkAllCollision(p) {
    for (const q of this.ps) if (this.doCollide(p, q)) return 1;
    return 0;
  }

  distance(v, w) {
    return Math.sqrt(this.distance2(v, w));
  }

  distance2(v, w) {
    const x = v[0] - w[0];
    const y = v[1] - w[1];
    const z = v[2] - w[2];
    return x * x + y * y + z * z;
  }

  addForce(X, F) {
    this.forces.push([
      [X[0] || 0, X[1] || 0, X[2] || 0],
      [F[0] || 0, F[1] || 0, F[2] || 0],
    ]);
  }

  applyForce(p, F) {
    const q = F[0];
    const f = F[1];
    const x = p.X[0] - q[0];
    const y = p.X[1] - q[1];
    const z = p.X[2] - q[2];
    const r = Math.sqrt(x * x + y * y + z * z);
    const k = this.falloff(r);
    p.addForce([f[0] * k, f[1] * k, f[2] * k]);
  }

  falloff(r) {
    return Math.pow(Math.max(0, CR - r) / CR, 0.5);
  }

  initMap() {
    this.mshape = [
      Math.ceil((1.0 * this.WW) / BS),
      Math.ceil((1.0 * this.HH) / BS),
      Math.ceil((1.0 * this.DD) / BS),
    ];
    this.map = new Map();
  }

  clearMap() {
    this.map.clear();
  }

  keyFromLoc(ix, iy, iz) {
    return `${ix},${iy},${iz}`;
  }

  fitMap() {
    for (const p of this.ps) {
      const [ix, iy, iz] = this.getMapLoc(p.X);
      const key = this.keyFromLoc(ix, iy, iz);
      if (!this.map.has(key)) this.map.set(key, []);
      this.map.get(key).push(p);
    }
  }

  getNeighbours(p) {
    const CRR = Math.ceil(RR / BS);
    const res = [];
    const X = this.getMapLoc(p.X);
    const rr2 = RR * RR;

    for (
      let i = Math.max(0, X[0] - CRR);
      i <= Math.min(this.mshape[0] - 1, X[0] + CRR);
      i++
    ) {
      for (
        let j = Math.max(0, X[1] - CRR);
        j <= Math.min(this.mshape[1] - 1, X[1] + CRR);
        j++
      ) {
        for (
          let k = Math.max(0, X[2] - CRR);
          k <= Math.min(this.mshape[2] - 1, X[2] + CRR);
          k++
        ) {
          const cell = this.map.get(this.keyFromLoc(i, j, k));
          if (!cell) continue;
          for (const q of cell) {
            if (q !== p && this.distance2(p.X, q.X) <= rr2) res.push(q);
          }
        }
      }
    }
    return res;
  }

  getCrowdness(p) {
    let res = 0;
    const X = this.getMapLoc(p.X);
    for (
      let i = Math.max(0, X[0] - PR);
      i <= Math.min(this.mshape[0] - 1, X[0] + PR);
      i++
    ) {
      for (
        let j = Math.max(0, X[1] - PR);
        j <= Math.min(this.mshape[1] - 1, X[1] + PR);
        j++
      ) {
        for (
          let k = Math.max(0, X[2] - PR);
          k <= Math.min(this.mshape[2] - 1, X[2] + PR);
          k++
        ) {
          const cell = this.map.get(this.keyFromLoc(i, j, k));
          if (cell) res += cell.length;
        }
      }
    }
    return res;
  }

  getMapLoc(X) {
    let x = Math.floor((X[0] - this.XX) / BS);
    let y = Math.floor((X[1] - this.YY) / BS);
    let z = Math.floor((X[2] - this.ZZ) / BS);
    if (x < 0) x = 0;
    if (y < 0) y = 0;
    if (z < 0) z = 0;
    if (x >= this.mshape[0]) x = this.mshape[0] - 1;
    if (y >= this.mshape[1]) y = this.mshape[1] - 1;
    if (z >= this.mshape[2]) z = this.mshape[2] - 1;
    return [x, y, z];
  }

  fitNeighbours() {
    for (const p of this.ps) p.neighbours = this.getNeighbours(p);
  }

  density(p) {
    let res = p.M * this.kernel.kernel(0);
    for (const q of p.neighbours)
      res += q.M * this.kernel.kernel(this.distance(p.X, q.X));
    return res;
  }

  setDensities() {
    for (const p of this.ps) p.d = this.density(p);
  }

  pressure(p) {
    return K * D0 * (Math.pow(p.d / D0, incompressibility) - 1);
  }

  setPressures() {
    for (const p of this.ps) p.p = this.pressure(p);
  }

  getPressureForce(a, b) {
    const x = b.X[0] - a.X[0];
    const y = b.X[1] - a.X[1];
    const z = b.X[2] - a.X[2];
    const r2 = x * x + y * y + z * z;
    const r = Math.sqrt(r2);
    if (r <= EPS) return [0, 0, 0];

    const f = -((b.M * (a.p + b.p)) / (2.0 * Math.max(EPS, b.d))) * this.kernel.Dkernel(r);
    return [(f * x) / r, (f * y) / r, (f * z) / r];
  }

  getViscosityForce(a, b) {
    const r = this.distance(a.X, b.X);
    const Lk = this.kernel.kernel(r);
    const invD = 1 / Math.max(EPS, b.d);
    const scale = U * b.M * invD * Lk;
    return [
      scale * (b.V[0] - a.V[0]),
      scale * (b.V[1] - a.V[1]),
      scale * (b.V[2] - a.V[2]),
    ];
  }
}

export default Physics;
