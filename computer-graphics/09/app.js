const canvas = document.getElementById("sceneCanvas");
const ctx = canvas.getContext("2d");
const hud = document.getElementById("hud");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

const imageData = ctx.createImageData(WIDTH, HEIGHT);
const pixels = imageData.data;
const zBuffer = new Float64Array(WIDTH * HEIGHT);

const Z_NEAR = 0.5;
const Z_FAR = 50.0;
const FOV_Y = (60 * Math.PI) / 180;
const ORTHO_HEIGHT = 4.2;

const CUBE_VERTICES = [
  { x: -1, y: -1, z: -1 }, { x: 1, y: -1, z: -1 },
  { x: 1, y: 1, z: -1 }, { x: -1, y: 1, z: -1 },
  { x: -1, y: -1, z: 1 }, { x: 1, y: -1, z: 1 },
  { x: 1, y: 1, z: 1 }, { x: -1, y: 1, z: 1 }
];

const CUBE_EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7]
];

const CUBE_TRIANGLES = [
  { idx: [4, 5, 6], color: [239, 68, 68] }, { idx: [4, 6, 7], color: [239, 68, 68] },
  { idx: [1, 0, 3], color: [59, 130, 246] }, { idx: [1, 3, 2], color: [59, 130, 246] },
  { idx: [5, 1, 2], color: [34, 197, 94] }, { idx: [5, 2, 6], color: [34, 197, 94] },
  { idx: [0, 4, 7], color: [245, 158, 11] }, { idx: [0, 7, 3], color: [245, 158, 11] },
  { idx: [7, 6, 2], color: [168, 85, 247] }, { idx: [7, 2, 3], color: [168, 85, 247] },
  { idx: [0, 1, 5], color: [20, 184, 166] }, { idx: [0, 5, 4], color: [20, 184, 166] }
];

const state = {
  renderMode: "zbuffer",
  projectionMode: "perspective",
  rotXDeg: 25,
  rotYDeg: -35,
  posZ: 5.5,
  autoRotate: true
};

const renderModeEl = document.getElementById("renderMode");
const projectionModeEl = document.getElementById("projectionMode");
const rotXEl = document.getElementById("rotX");
const rotYEl = document.getElementById("rotY");
const posZEl = document.getElementById("posZ");
const rotXValEl = document.getElementById("rotXVal");
const rotYValEl = document.getElementById("rotYVal");
const posZValEl = document.getElementById("posZVal");
const toggleAnimEl = document.getElementById("toggleAnim");
const resetBtnEl = document.getElementById("resetBtn");

function mat4Identity() { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; }

function mat4Multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[row * 4 + k] * b[k * 4 + col];
      out[row * 4 + col] = sum;
    }
  }
  return out;
}

function mat4RotateX(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return [1,0,0,0, 0,c,-s,0, 0,s,c,0, 0,0,0,1];
}

function mat4RotateY(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return [c,0,s,0, 0,1,0,0, -s,0,c,0, 0,0,0,1];
}

function mat4Translate(tx, ty, tz) {
  return [1,0,0,tx, 0,1,0,ty, 0,0,1,tz, 0,0,0,1];
}

function transformPoint(m, p) {
  const x = m[0]*p.x + m[1]*p.y + m[2]*p.z + m[3];
  const y = m[4]*p.x + m[5]*p.y + m[6]*p.z + m[7];
  const z = m[8]*p.x + m[9]*p.y + m[10]*p.z + m[11];
  const w = m[12]*p.x + m[13]*p.y + m[14]*p.z + m[15];
  if (Math.abs(w) > 1e-9 && w !== 1) return { ...p, x: x/w, y: y/w, z: z/w };
  return { ...p, x, y, z };
}

function intersectNearPlane(a, b, zNear) {
  const dz = b.z - a.z;
  const t = Math.abs(dz) < 1e-9 ? 0 : (zNear - a.z) / dz;
  return { x: a.x + t*(b.x - a.x), y: a.y + t*(b.y - a.y), z: zNear };
}

function clipTriangleNear(triVerts, zNear) {
  const output = [];
  const count = triVerts.length;
  for (let i = 0; i < count; i++) {
    const curr = triVerts[i];
    const prev = triVerts[(i + count - 1) % count];
    const currInside = curr.z >= zNear;
    const prevInside = prev.z >= zNear;
    if (currInside) {
      if (!prevInside) output.push(intersectNearPlane(prev, curr, zNear));
      output.push(curr);
    } else if (prevInside) {
      output.push(intersectNearPlane(prev, curr, zNear));
    }
  }
  const resultTris = [];
  for (let i = 1; i + 1 < output.length; i++) {
    resultTris.push([output[0], output[i], output[i+1]]);
  }
  return resultTris;
}

function projectToScreen(pCam, mode) {
  const aspect = WIDTH / HEIGHT;
  let ndcX, ndcY;
  if (mode === "orthographic") {
    const halfH = ORTHO_HEIGHT * 0.5;
    const halfW = halfH * aspect;
    ndcX = pCam.x / halfW;
    ndcY = pCam.y / halfH;
  } else {
    const tanHalfFov = Math.tan(FOV_Y * 0.5);
    const scaleY = 1 / tanHalfFov;
    const scaleX = scaleY / aspect;
    ndcX = (pCam.x * scaleX) / pCam.z;
    ndcY = (pCam.y * scaleY) / pCam.z;
  }
  const screenX = (ndcX * 0.5 + 0.5) * WIDTH;
  const screenY = (-ndcY * 0.5 + 0.5) * HEIGHT;
  return { x: screenX, y: screenY, zCam: pCam.z, invZ: 1 / pCam.z };
}

function edge(a, b, p) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function barycentric(a, b, c, p) {
  const area = edge(a, b, c);
  if (Math.abs(area) < 1e-12) return null;
  return { wa: edge(b, c, p) / area, wb: edge(c, a, p) / area, wc: edge(a, b, p) / area };
}

function setPixel(x, y, r, g, b, a = 255) {
  const idx = (y * WIDTH + x) * 4;
  pixels[idx] = r; pixels[idx+1] = g; pixels[idx+2] = b; pixels[idx+3] = a;
}

function rasterizeTriangle(a, b, c, color, options) {
  const { useZBuffer, depthMapMode } = options;
  const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
  const maxX = Math.min(WIDTH - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
  const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
  const maxY = Math.min(HEIGHT - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
  if (minX > maxX || minY > maxY) return;
  const eps = -1e-5;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const p = { x: x + 0.5, y: y + 0.5 };
      const bc = barycentric(a, b, c, p);
      if (!bc) continue;
      const { wa, wb, wc } = bc;
      if (wa >= eps && wb >= eps && wc >= eps) {
        const invZ = wa * a.invZ + wb * b.invZ + wc * c.invZ;
        const z = 1 / invZ;
        const bufIdx = y * WIDTH + x;
        if (useZBuffer) {
          if (z >= zBuffer[bufIdx]) continue;
          zBuffer[bufIdx] = z;
        }
        if (depthMapMode) {
          const norm = Math.max(0, Math.min(1, (z - Z_NEAR) / (Z_FAR * 0.35)));
          const shade = Math.round((1 - norm) * 235 + 20);
          setPixel(x, y, shade, shade, shade);
        } else {
          setPixel(x, y, color[0], color[1], color[2]);
        }
      }
    }
  }
}

function drawWireframe(modelMatrix) {
  ctx.save();
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 1.6;
  const camVerts = CUBE_VERTICES.map((v) => transformPoint(modelMatrix, v));
  for (const [i0, i1] of CUBE_EDGES) {
    let p0 = camVerts[i0], p1 = camVerts[i1];
    if (p0.z < Z_NEAR && p1.z < Z_NEAR) continue;
    if (p0.z < Z_NEAR) p0 = intersectNearPlane(p1, p0, Z_NEAR);
    if (p1.z < Z_NEAR) p1 = intersectNearPlane(p0, p1, Z_NEAR);
    const s0 = projectToScreen(p0, state.projectionMode);
    const s1 = projectToScreen(p1, state.projectionMode);
    ctx.beginPath();
    ctx.moveTo(s0.x, s0.y);
    ctx.lineTo(s1.x, s1.y);
    ctx.stroke();
  }
  ctx.restore();
}

function renderFrame() {
  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    zBuffer[i] = Infinity;
    const pIdx = i * 4;
    pixels[pIdx] = 13; pixels[pIdx+1] = 17; pixels[pIdx+2] = 24; pixels[pIdx+3] = 255;
  }

  const rx = (state.rotXDeg * Math.PI) / 180;
  const ry = (state.rotYDeg * Math.PI) / 180;
  const modelMatrix = mat4Multiply(
    mat4Translate(0, 0, state.posZ),
    mat4Multiply(mat4RotateY(ry), mat4RotateX(rx))
  );

  if (state.renderMode === "wireframe") {
    ctx.putImageData(imageData, 0, 0);
    drawWireframe(modelMatrix);
  } else {
    const useZBuffer = state.renderMode === "zbuffer" || state.renderMode === "depth_map";
    const depthMapMode = state.renderMode === "depth_map";
    for (const tri of CUBE_TRIANGLES) {
      const camTri = tri.idx.map((i) => transformPoint(modelMatrix, CUBE_VERTICES[i]));
      const clippedTris = clipTriangleNear(camTri, Z_NEAR);
      for (const subTri of clippedTris) {
        const a = projectToScreen(subTri[0], state.projectionMode);
        const b = projectToScreen(subTri[1], state.projectionMode);
        const c = projectToScreen(subTri[2], state.projectionMode);
        rasterizeTriangle(a, b, c, tri.color, { useZBuffer, depthMapMode });
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  hud.textContent = `Режим: ${renderModeEl.options[renderModeEl.selectedIndex].text} | Проекция: ${state.projectionMode} | RotX: ${Math.round(state.rotXDeg)}°, RotY: ${Math.round(state.rotYDeg)}°, Z: ${state.posZ.toFixed(1)}`;
}

function syncInputsFromState() {
  renderModeEl.value = state.renderMode;
  projectionModeEl.value = state.projectionMode;
  rotXEl.value = Math.round(state.rotXDeg);
  rotYEl.value = Math.round(state.rotYDeg);
  posZEl.value = state.posZ.toFixed(1);
  rotXValEl.textContent = Math.round(state.rotXDeg);
  rotYValEl.textContent = Math.round(state.rotYDeg);
  posZValEl.textContent = state.posZ.toFixed(1);
  toggleAnimEl.textContent = `Автоповорот: ${state.autoRotate ? "ВКЛ" : "ВЫКЛ"}`;
}

renderModeEl.addEventListener("change", (e) => { state.renderMode = e.target.value; renderFrame(); });
projectionModeEl.addEventListener("change", (e) => { state.projectionMode = e.target.value; renderFrame(); });
rotXEl.addEventListener("input", (e) => {
  state.autoRotate = false;
  toggleAnimEl.textContent = "Автоповорот: ВЫКЛ";
  state.rotXDeg = Number(e.target.value);
  rotXValEl.textContent = state.rotXDeg;
  renderFrame();
});
rotYEl.addEventListener("input", (e) => {
  state.autoRotate = false;
  toggleAnimEl.textContent = "Автоповорот: ВЫКЛ";
  state.rotYDeg = Number(e.target.value);
  rotYValEl.textContent = state.rotYDeg;
  renderFrame();
});
posZEl.addEventListener("input", (e) => {
  state.posZ = Number(e.target.value);
  posZValEl.textContent = state.posZ.toFixed(1);
  renderFrame();
});
toggleAnimEl.addEventListener("click", () => {
  state.autoRotate = !state.autoRotate;
  toggleAnimEl.textContent = `Автоповорот: ${state.autoRotate ? "ВКЛ" : "ВЫКЛ"}`;
});
resetBtnEl.addEventListener("click", () => {
  state.rotXDeg = 25; state.rotYDeg = -35; state.posZ = 5.5;
  state.projectionMode = "perspective"; state.renderMode = "zbuffer";
  syncInputsFromState();
  renderFrame();
});

let lastTime = performance.now();
function loop(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;
  if (state.autoRotate) {
    state.rotYDeg = ((state.rotYDeg + 28 * dt + 180) % 360) - 180;
    rotYEl.value = Math.round(state.rotYDeg);
    rotYValEl.textContent = Math.round(state.rotYDeg);
  }
  renderFrame();
  requestAnimationFrame(loop);
}

syncInputsFromState();
requestAnimationFrame(loop);