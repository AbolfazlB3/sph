import Viewport from "./viewport.js";
import Physics from "./physics/physics.js";

const canvas = document.getElementById("main_canvas");

console.log(Math.floor(Math.random() * 7 + 1));

const n = 2000;

const iterations = 2;

const tank = {
  width: 24,
  height: 12,
  depth: 12,
};

const physics = new Physics(n, iterations, 1.5, tank);

const canvasScale = 1;

const vp = new Viewport("main_canvas", canvasScale, physics);
const debugPanel = createDebugPanel();

console.log(n, iterations);

const mousePlaneZ = physics.ZZ + physics.DD * 0.5;

var mouse = [null, null, null],
  lmouse = mouse,
  moused = false,
  dragMode = null,
  lastDrag = [0, 0];

canvas.addEventListener("mousedown", mousedown);
canvas.addEventListener("mouseup", mouseup);
canvas.addEventListener("mousemove", mousemove);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("mouseleave", mouseleave);
window.addEventListener("mouseup", mouseup);
window.addEventListener("keydown", keydown);

function main_loop() {
  const mf = getMouseForce(0.5);
  physics.addForce(...mf);
  physics.tick();
  vp.setObjects(physics.ps);
  vp.setCursor(mf[0]);
  vp.draw();
  updateDebugPanel();
  window.requestAnimationFrame(() => main_loop());
}

window.requestAnimationFrame(() => main_loop());

function mousedown(e) {
  lastDrag = [e.offsetX, e.offsetY];

  if (e.button === 0) {
    if (e.ctrlKey && e.altKey) dragMode = "pan";
    else if (e.ctrlKey) dragMode = "zoom";
    else if (e.altKey) dragMode = "dolly";
    else dragMode = "orbit";
    e.preventDefault();
    return;
  }

  if (e.button === 2) {
    dragMode = "water";
    lmouse = [null, null, null];
    setMouse(e);
    moused = true;
    e.preventDefault();
    return;
  }
}

function mouseup(e) {
  if (e.button === 2 || dragMode === "water") {
    moused = false;
  }
  if (e.button === 0 || e.button === 2 || e.buttons === 0) {
    dragMode = null;
  }
}

function mousemove(e) {
  const dx = e.offsetX - lastDrag[0];
  const dy = e.offsetY - lastDrag[1];
  lastDrag = [e.offsetX, e.offsetY];

  if (dragMode === "orbit") {
    vp.orbit(dx, dy);
    e.preventDefault();
    return;
  }

  if (dragMode === "pan") {
    vp.pan(dx, dy);
    e.preventDefault();
    return;
  }

  if (dragMode === "zoom") {
    vp.zoom(dy * 8);
    e.preventDefault();
    return;
  }

  if (dragMode === "dolly") {
    const step = Math.max(0.05, vp.distance * 0.003);
    vp.moveForward(-dy * step);
    e.preventDefault();
    return;
  }

  if (dragMode === "water") {
    lmouse = mouse;
    setMouse(e);
    e.preventDefault();
  }
}

function setMouse(e) {
  mouse = vp.pointerToWorld(e.offsetX, e.offsetY, mousePlaneZ);
}

function mouseleave() {
  if (dragMode === "water") moused = false;
  dragMode = null;
}

function keydown(e) {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === "KeyF" && !e.repeat) {
    vp.toggleDebug();
    updateDebugPanel();
    e.preventDefault();
    return;
  }
  const step = Math.max(0.2, vp.distance * 0.04);
  if (e.code === "KeyW") vp.moveForward(step);
  else if (e.code === "KeyS") vp.moveForward(-step);
  else if (e.code === "KeyA") vp.moveSide(-step);
  else if (e.code === "KeyD") vp.moveSide(step);
  else if (e.code === "KeyQ") vp.moveUp(step);
  else if (e.code === "KeyE") vp.moveUp(-step);
  else if (e.code === "KeyR") vp.resetCamera();
  else return;
  e.preventDefault();
}

function createDebugPanel() {
  const panel = document.createElement("div");
  panel.id = "debug_panel";
  panel.style.position = "fixed";
  panel.style.top = "10px";
  panel.style.right = "10px";
  panel.style.width = "260px";
  panel.style.padding = "10px 12px";
  panel.style.border = "1px solid rgba(255,255,255,0.25)";
  panel.style.background = "rgba(0,0,0,0.55)";
  panel.style.backdropFilter = "blur(2px)";
  panel.style.color = "#f6f6f6";
  panel.style.font = "12px/1.45 monospace";
  panel.style.whiteSpace = "pre";
  panel.style.zIndex = "1000";
  panel.style.display = "none";
  document.body.appendChild(panel);
  return panel;
}

function f3(v) {
  return Number.isFinite(v) ? v.toFixed(3) : "nan";
}

function updateDebugPanel() {
  const info = vp.getDebugInfo();
  if (!info.enabled) {
    debugPanel.style.display = "none";
    return;
  }
  debugPanel.style.display = "block";
  debugPanel.textContent =
    "DEBUG CAMERA\n" +
    `cam:   (${f3(info.camera[0])}, ${f3(info.camera[1])}, ${f3(info.camera[2])})\n` +
    `target:(${f3(info.target[0])}, ${f3(info.target[1])}, ${f3(info.target[2])})\n` +
    `dist:  ${f3(info.distance)}\n` +
    `zoom:  ${f3(info.zoom)}\n` +
    `yaw:   ${f3(info.yawDeg)} deg\n` +
    `pitch: ${f3(info.pitchDeg)} deg\n` +
    `fov:   ${f3(info.fovDeg)} deg`;
}

function getMouseForce(k = 1) {
  const [x1, y1, z1] = lmouse;
  const [x2, y2, z2] = mouse;
  if (!moused || x1 == null || x2 == null || z1 == null || z2 == null)
    return [
      [null, null, null],
      [0, 0, 0],
    ];
  const f = [(x2 - x1) * k, (y2 - y1) * k, (z2 - z1) * k];
  return [[x1, y1, z1], f];
}
