const canvas = document.getElementById("sceneCanvas");
const ctx = canvas.getContext("2d");
const telemetryEl = document.getElementById("telemetry");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

const image = ctx.createImageData(WIDTH, HEIGHT);
const depth = new Float64Array(WIDTH * HEIGHT);

const Z_NEAR = 0.5;
const FOV_Y = (60 * Math.PI) / 180;
const ORTHO_HEIGHT = 4.2;

const BASE_COLOR = [200, 120, 80];

const CUBE_VERTICES = [
  { x: -1, y: -1, z: -1 },
  { x:  1, y: -1, z: -1 },
  { x:  1, y:  1, z: -1 },
  { x: -1, y:  1, z: -1 },
  { x: -1, y: -1, z:  1 },
  { x:  1, y: -1, z:  1 },
  { x:  1, y:  1, z:  1 },
  { x: -1, y:  1, z:  1 },
];

const CUBE_EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

const CUBE_TRIANGLES = [
  [4, 5, 6], [4, 6, 7],
  [1, 0, 3], [1, 3, 2],
  [5, 1, 2], [5, 2, 6],
  [0, 4, 7], [0, 7, 3],
  [7, 6, 2], [7, 2, 3],
  [0, 1, 5], [0, 5, 4],
];

const state = {
  shadingMode: "flat",
  normalMode: "hard",
  projectionMode: "perspective",
  lightType: "directional",
  ambient: 0.15,
  strength: 0.85,
  lightX: -0.4,
  lightY: 0.6,
  lightZ: -0.7,
  rotXDeg: 25,
  rotYDeg: -35,
  posZ: 5.5,
  autoRotate: false,
};

function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize(v) {
  if (!v) return null;
  const d = Math.hypot(v.x, v.y, v.z);
  return d < 1e-12 ? null : { x: v.x / d, y: v.y / d, z: v.z / d };
}

function faceNormal(a, b, c) {
  return normalize(cross(sub(b, a), sub(c, a)));
}

function lambert(n, l, ambient = 0.15, strength = 0.85) {
  const nn = normalize(n);
  const ll = normalize(l);
  if (!nn || !ll) return Math.max(0, Math.min(1, ambient));
  const diffuse = Math.max(0, dot(nn, ll));
  return Math.max(0, Math.min(1, ambient + strength * diffuse));
}

function shadeColor(rgb, intensity) {
  return rgb.map((v) => Math.round(Math.max(0, Math.min(255, v * intensity))));
}

function putPixel(data, width, x, y, rgb) {
  const idx = (y * width + x) * 4;
  data[idx] = rgb[0];
  data[idx + 1] = rgb[1];
  data[idx + 2] = rgb[2];
  data[idx + 3] = 255;
}

function averagedNormals(vertices, triangles) {
  const sums = vertices.map(() => ({ x: 0, y: 0, z: 0 }));
  for (const [ia, ib, ic] of triangles) {
    const n = cross(sub(vertices[ib], vertices[ia]), sub(vertices[ic], vertices[ia]));
    for (const id of [ia, ib, ic]) {
      sums[id].x += n.x;
      sums[id].y += n.y;
      sums[id].z += n.z;
    }
  }
  return sums.map((v) => normalize(v) || { x: 0, y: 0, z: 1 });
}

function mat4Multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      let s = 0;
      for (let k = 0; k < 4; k++) {
        s += a[row * 4 + k] * b[k * 4 + col];
      }
      out[row * 4 + col] = s;
    }
  }
  return out;
}

function mat4RotateX(rad) {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [
    1, 0, 0, 0,
    0, c, -s, 0,
    0, s, c, 0,
    0, 0, 0, 1,
  ];
}

function mat4RotateY(rad) {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [
    c, 0, s, 0,
    0, 1, 0, 0,
    -s, 0, c, 0,
    0, 0, 0, 1,
  ];
}

function mat4Translate(tx, ty, tz) {
  return [
    1, 0, 0, tx,
    0, 1, 0, ty,
    0, 0, 1, tz,
    0, 0, 0, 1,
  ];
}

function transformPoint(m, p) {
  const x = m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3];
  const y = m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7];
  const z = m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11];
  const w = m[12] * p.x + m[13] * p.y + m[14] * p.z + m[15];
  if (Math.abs(w) > 1e-9 && w !== 1) {
    return { ...p, x: x / w, y: y / w, z: z / w };
  }
  return { ...p, x, y, z };
}

function transformNormal(rotMatrix, n) {
  const norm = normalize(n);
  if (!norm) return null;
  return normalize({
    x: rotMatrix[0] * norm.x + rotMatrix[1] * norm.y + rotMatrix[2] * norm.z,
    y: rotMatrix[4] * norm.x + rotMatrix[5] * norm.y + rotMatrix[6] * norm.z,
    z: rotMatrix[8] * norm.x + rotMatrix[9] * norm.y + rotMatrix[10] * norm.z,
  });
}

function cutNearWithIntensity(a, b, near) {
  const denom = b.z - a.z;
  const t = Math.abs(denom) < 1e-12 ? 0 : (near - a.z) / denom;
  const out = {
    x: a.x + t * (b.x - a.x),
    y: a.y + t * (b.y - a.y),
    z: near,
  };
  if (typeof a.intensity === "number" && typeof b.intensity === "number") {
    out.intensity = a.intensity + t * (b.intensity - a.intensity);
  }
  if (a.normal && b.normal) {
    out.normal = normalize({
      x: a.normal.x + t * (b.normal.x - a.normal.x),
      y: a.normal.y + t * (b.normal.y - a.normal.y),
      z: a.normal.z + t * (b.normal.z - a.normal.z),
    });
  }
  return out;
}

function clipTriangleNear(triVerts, near) {
  const poly = [];
  const count = triVerts.length;

  for (let i = 0; i < count; i++) {
    const curr = triVerts[i];
    const prev = triVerts[(i + count - 1) % count];
    const currIn = curr.z >= near;
    const prevIn = prev.z >= near;

    if (currIn) {
      if (!prevIn) {
        poly.push(cutNearWithIntensity(prev, curr, near));
      }
      poly.push(curr);
    } else if (prevIn) {
      poly.push(cutNearWithIntensity(prev, curr, near));
    }
  }

  const tris = [];
  for (let i = 1; i + 1 < poly.length; i++) {
    tris.push([poly[0], poly[i], poly[i + 1]]);
  }
  return tris;
}

function projectVertex(vCam, perspective) {
  const aspect = WIDTH / HEIGHT;
  let ndcX;
  let ndcY;

  if (!perspective) {
    const halfH = ORTHO_HEIGHT * 0.5;
    const halfW = halfH * aspect;
    ndcX = vCam.x / halfW;
    ndcY = vCam.y / halfH;
  } else {
    const tanHalf = Math.tan(FOV_Y * 0.5);
    const scaleY = 1 / tanHalf;
    const scaleX = scaleY / aspect;
    ndcX = (vCam.x * scaleX) / vCam.z;
    ndcY = (vCam.y * scaleY) / vCam.z;
  }

  return {
    x: (ndcX * 0.5 + 0.5) * WIDTH,
    y: (-ndcY * 0.5 + 0.5) * HEIGHT,
    z: vCam.z,
    intensity: vCam.intensity,
  };
}

function edgeFn(a, b, p) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function barycentric(a, b, c, p) {
  const area = edgeFn(a, b, c);
  if (Math.abs(area) < 1e-12) return null;
  return {
    wa: edgeFn(b, c, p) / area,
    wb: edgeFn(c, a, p) / area,
    wc: edgeFn(a, b, p) / area,
  };
}

function depthAt(w, a, b, c, perspective) {
  if (!perspective) {
    return w.wa * a.z + w.wb * b.z + w.wc * c.z;
  }
  const den = w.wa / a.z + w.wb / b.z + w.wc / c.z;
  if (den <= 1e-12 || !Number.isFinite(den)) return NaN;
  return 1 / den;
}

function intensityAt(w, a, b, c, perspective) {
  if (!perspective) {
    return w.wa * a.intensity + w.wb * b.intensity + w.wc * c.intensity;
  }
  const den = w.wa / a.z + w.wb / b.z + w.wc / c.z;
  if (den <= 1e-12 || !Number.isFinite(den)) return null;
  return (w.wa * a.intensity / a.z + w.wb * b.intensity / b.z + w.wc * c.intensity / c.z) / den;
}

function rasterTriangle(a, b, c, options) {
  const { perspective, flatColor, baseColor } = options;

  const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
  const maxX = Math.min(WIDTH - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
  const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
  const maxY = Math.min(HEIGHT - 1, Math.ceil(Math.max(a.y, b.y, c.y)));

  if (minX > maxX || minY > maxY) return;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const weights = barycentric(a, b, c, { x: x + 0.5, y: y + 0.5 });
      if (!weights) continue;

      if (weights.wa < -1e-9 || weights.wb < -1e-9 || weights.wc < -1e-9) {
        continue;
      }

      const z = depthAt(weights, a, b, c, perspective);
      const i = y * WIDTH + x;

      if (Number.isFinite(z) && z > 0 && z < depth[i]) {
        let colorToWrite;
        if (flatColor) {
          colorToWrite = flatColor;
        } else {
          const brightness = intensityAt(weights, a, b, c, perspective);
          if (brightness === null || !Number.isFinite(brightness)) continue;
          colorToWrite = shadeColor(baseColor, brightness);
        }

        depth[i] = z;
        putPixel(image.data, WIDTH, x, y, colorToWrite);
      }
    }
  }
}

function drawWireframe(modelMatrix, perspective) {
  ctx.save();
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 1.5;

  const camVerts = CUBE_VERTICES.map((v) => transformPoint(modelMatrix, v));

  for (const [i0, i1] of CUBE_EDGES) {
    let p0 = camVerts[i0];
    let p1 = camVerts[i1];
    if (p0.z < Z_NEAR && p1.z < Z_NEAR) continue;
    if (p0.z < Z_NEAR) p0 = cutNearWithIntensity(p1, p0, Z_NEAR);
    if (p1.z < Z_NEAR) p1 = cutNearWithIntensity(p0, p1, Z_NEAR);

    const s0 = projectVertex(p0, perspective);
    const s1 = projectVertex(p1, perspective);

    ctx.beginPath();
    ctx.moveTo(s0.x, s0.y);
    ctx.lineTo(s1.x, s1.y);
    ctx.stroke();
  }

  ctx.restore();
}

function getLightDirectionForPoint(pointCam) {
  if (state.lightType === "point") {
    const lightPos = { x: state.lightX, y: state.lightY, z: state.lightZ };
    return normalize(sub(lightPos, pointCam));
  }
  return normalize({ x: state.lightX, y: state.lightY, z: state.lightZ });
}

function renderFrame() {
  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    depth[i] = Infinity;
    const idx = i * 4;
    image.data[idx] = 12;
    image.data[idx + 1] = 16;
    image.data[idx + 2] = 24;
    image.data[idx + 3] = 255;
  }

  const rx = (state.rotXDeg * Math.PI) / 180;
  const ry = (state.rotYDeg * Math.PI) / 180;
  const rotMatrix = mat4Multiply(mat4RotateY(ry), mat4RotateX(rx));
  const modelMatrix = mat4Multiply(mat4Translate(0, 0, state.posZ), rotMatrix);
  const perspective = state.projectionMode === "perspective";

  let sampleNormal = { x: 0, y: 0, z: -1 };
  let sampleDot = 0;
  let sampleIntensity = state.ambient;
  let sampleRgb = shadeColor(BASE_COLOR, sampleIntensity);

  if (state.shadingMode === "wireframe") {
    ctx.putImageData(image, 0, 0);
    drawWireframe(modelMatrix, perspective);
  } else {
    const smoothLocalNormals = averagedNormals(CUBE_VERTICES, CUBE_TRIANGLES);

    for (const [ia, ib, ic] of CUBE_TRIANGLES) {
      const aCamBase = transformPoint(modelMatrix, CUBE_VERTICES[ia]);
      const bCamBase = transformPoint(modelMatrix, CUBE_VERTICES[ib]);
      const cCamBase = transformPoint(modelMatrix, CUBE_VERTICES[ic]);

      const nFace = faceNormal(aCamBase, bCamBase, cCamBase);
      if (!nFace) continue;

      if (state.shadingMode === "flat") {
        const centroid = {
          x: (aCamBase.x + bCamBase.x + cCamBase.x) / 3,
          y: (aCamBase.y + bCamBase.y + cCamBase.y) / 3,
          z: (aCamBase.z + bCamBase.z + cCamBase.z) / 3,
        };
        const lDir = getLightDirectionForPoint(centroid);
        const brightness = lambert(nFace, lDir, state.ambient, state.strength);
        const flatColor = shadeColor(BASE_COLOR, brightness);

        sampleNormal = nFace;
        sampleDot = lDir ? dot(nFace, lDir) : 0;
        sampleIntensity = brightness;
        sampleRgb = flatColor;

        const clipped = clipTriangleNear([aCamBase, bCamBase, cCamBase], Z_NEAR);
        for (const subTri of clipped) {
          const a2 = projectVertex(subTri[0], perspective);
          const b2 = projectVertex(subTri[1], perspective);
          const c2 = projectVertex(subTri[2], perspective);
          rasterTriangle(a2, b2, c2, { perspective, flatColor, baseColor: BASE_COLOR });
        }
      } else {
        const indices = [ia, ib, ic];
        const camTriWithI = [aCamBase, bCamBase, cCamBase].map((pt, idxLocal) => {
          const vIndex = indices[idxLocal];
          const nVertex =
            state.normalMode === "smooth"
              ? transformNormal(rotMatrix, smoothLocalNormals[vIndex]) || nFace
              : nFace;
          const lDir = getLightDirectionForPoint(pt);
          const iVert = lambert(nVertex, lDir, state.ambient, state.strength);

          if (idxLocal === 0) {
            sampleNormal = nVertex;
            sampleDot = lDir ? dot(nVertex, lDir) : 0;
            sampleIntensity = iVert;
            sampleRgb = shadeColor(BASE_COLOR, iVert);
          }

          return { ...pt, intensity: iVert };
        });

        const clipped = clipTriangleNear(camTriWithI, Z_NEAR);
        for (const subTri of clipped) {
          const a2 = projectVertex(subTri[0], perspective);
          const b2 = projectVertex(subTri[1], perspective);
          const c2 = projectVertex(subTri[2], perspective);
          rasterTriangle(a2, b2, c2, { perspective, flatColor: null, baseColor: BASE_COLOR });
        }
      }
    }

    ctx.putImageData(image, 0, 0);
  }

  telemetryEl.innerHTML =
    `Режим: <strong>${state.shadingMode}</strong> (${state.normalMode}) | ` +
    `N = (${sampleNormal.x.toFixed(2)}, ${sampleNormal.y.toFixed(2)}, ${sampleNormal.z.toFixed(2)}) | ` +
    `N·L = <strong>${sampleDot.toFixed(3)}</strong> | ` +
    `I = <strong>${sampleIntensity.toFixed(3)}</strong> | ` +
    `RGB = <strong>[${sampleRgb.join(", ")}]</strong>`;
}

const bindings = [
  ["shadingMode", "shadingMode", (v) => v],
  ["normalMode", "normalMode", (v) => v],
  ["projectionMode", "projectionMode", (v) => v],
  ["lightType", "lightType", (v) => v],
  ["ambient", "ambient", Number, "ambientVal", (v) => v.toFixed(2)],
  ["strength", "strength", Number, "strengthVal", (v) => v.toFixed(2)],
  ["lightX", "lightX", Number, "lightXVal", (v) => v.toFixed(2)],
  ["lightY", "lightY", Number, "lightYVal", (v) => v.toFixed(2)],
  ["lightZ", "lightZ", Number, "lightZVal", (v) => v.toFixed(2)],
  ["rotX", "rotXDeg", Number, "rotXVal", (v) => String(Math.round(v))],
  ["rotY", "rotYDeg", Number, "rotYVal", (v) => String(Math.round(v))],
  ["posZ", "posZ", Number, "posZVal", (v) => v.toFixed(1)],
];

function syncUI() {
  for (const [elId, key, , labelId, fmt] of bindings) {
    const el = document.getElementById(elId);
    el.value = String(state[key]);
    if (labelId && fmt) {
      document.getElementById(labelId).textContent = fmt(state[key]);
    }
  }
  document.getElementById("toggleAnim").textContent = `Автоповорот: ${state.autoRotate ? "ВКЛ" : "ВЫКЛ"}`;
}

for (const [elId, key, parser, labelId, fmt] of bindings) {
  const el = document.getElementById(elId);
  const eventName = el.tagName === "SELECT" ? "change" : "input";
  el.addEventListener(eventName, (e) => {
    if (key === "rotXDeg" || key === "rotYDeg") {
      state.autoRotate = false;
    }
    state[key] = parser(e.target.value);
    if (labelId && fmt) {
      document.getElementById(labelId).textContent = fmt(state[key]);
    }
    document.getElementById("toggleAnim").textContent = `Автоповорот: ${state.autoRotate ? "ВКЛ" : "ВЫКЛ"}`;
    renderFrame();
  });
}

document.getElementById("toggleAnim").addEventListener("click", () => {
  state.autoRotate = !state.autoRotate;
  document.getElementById("toggleAnim").textContent = `Автоповорот: ${state.autoRotate ? "ВКЛ" : "ВЫКЛ"}`;
});

document.getElementById("resetBtn").addEventListener("click", () => {
  Object.assign(state, {
    shadingMode: "flat",
    normalMode: "hard",
    projectionMode: "perspective",
    lightType: "directional",
    ambient: 0.15,
    strength: 0.85,
    lightX: -0.4,
    lightY: 0.6,
    lightZ: -0.7,
    rotXDeg: 25,
    rotYDeg: -35,
    posZ: 5.5,
    autoRotate: false,
  });
  syncUI();
  renderFrame();
});

let last = performance.now();
function tick(now) {
  const dt = (now - last) / 1000;
  last = now;
  if (state.autoRotate) {
    state.rotYDeg = ((state.rotYDeg + 30 * dt + 180) % 360) - 180;
    syncUI();
  }
  renderFrame();
  requestAnimationFrame(tick);
}

syncUI();
requestAnimationFrame(tick);