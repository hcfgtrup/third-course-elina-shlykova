const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const scale = 30;
const offsetX = 300;
const offsetY = 225;

const initialPolygon = [
  { x: -2, y: -1 },
  { x: 2, y: -1 },
  { x: 3, y: 1 },
  { x: 1, y: 3 },
  { x: -2, y: 2 }
];

function translation(tx, ty) {
  return [
    [1, 0, tx],
    [0, 1, ty],
    [0, 0, 1]
  ];
}

function scaling(sx, sy) {
  return [
    [sx, 0, 0],
    [0, sy, 0],
    [0, 0, 1]
  ];
}

function rotation(degrees) {
  const a = degrees * Math.PI / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    [c, -s, 0],
    [s, c, 0],
    [0, 0, 1]
  ];
}

function multiplyMatrices(a, b) {
  const res = [[0,0,0],[0,0,0],[0,0,0]];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 3; k++) {
        res[i][j] += a[i][k] * b[k][j];
      }
    }
  }
  return res;
}

function transformPoint(m, p) {
  return {
    x: m[0][0] * p.x + m[0][1] * p.y + m[0][2],
    y: m[1][0] * p.x + m[1][1] * p.y + m[1][2]
  };
}

function toCanvas(p) {
  return {
    x: offsetX + p.x * scale,
    y: offsetY + p.y * scale
  };
}

function drawPolygon(points, color, lineWidth = 2) {
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  const start = toCanvas(points[0]);
  ctx.moveTo(start.x, start.y);
  for (let i = 1; i < points.length; i++) {
    const p = toCanvas(points[i]);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawCenter(center) {
  const c = toCanvas(center);
  ctx.beginPath();
  ctx.fillStyle = 'blue';
  ctx.arc(c.x, c.y, 5, 0, 2 * Math.PI);
  ctx.fill();
}

function formatMatrix(m) {
  return m.map(row => row.map(v => v.toFixed(2).padStart(7)).join(' ')).join('\n');
}

function render(transformed, center, matrix) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawPolygon(initialPolygon, 'gray', 1.5);
  drawPolygon(transformed, 'red', 2.5);
  drawCenter(center);

  document.getElementById('matrixDisplay').textContent = formatMatrix(matrix);

  const tbody = document.querySelector('#verticesTable tbody');
  tbody.innerHTML = '';
  initialPolygon.forEach((p, i) => {
    const tp = transformed[i];
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>P${i}</td>
      <td>${p.x.toFixed(2)}</td>
      <td>${p.y.toFixed(2)}</td>
      <td>${tp.x.toFixed(2)}</td>
      <td>${tp.y.toFixed(2)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function apply() {
  const tx = parseFloat(document.getElementById('tx').value) || 0;
  const ty = parseFloat(document.getElementById('ty').value) || 0;
  const sx = parseFloat(document.getElementById('sx').value) || 1;
  const sy = parseFloat(document.getElementById('sy').value) || 1;
  const angle = parseFloat(document.getElementById('angle').value) || 0;
  const cx = parseFloat(document.getElementById('cx').value) || 0;
  const cy = parseFloat(document.getElementById('cy').value) || 0;

  const order = document.querySelector('input[name="order"]:checked').value;

  const T_move = translation(tx, ty);
  const T_c = translation(cx, cy);
  const T_neg_c = translation(-cx, -cy);
  const R = rotation(angle);
  const S = scaling(sx, sy);

  const M_center = multiplyMatrices(T_c, multiplyMatrices(R, multiplyMatrices(S, T_neg_c)));

  let finalMatrix;
  if (order === 'TR') {
    finalMatrix = multiplyMatrices(T_move, M_center);
  } else {
    finalMatrix = multiplyMatrices(T_neg_c, multiplyMatrices(R, multiplyMatrices(S, multiplyMatrices(T_c, T_move))));
  }

  const transformed = initialPolygon.map(p => transformPoint(finalMatrix, p));
  render(transformed, { x: cx, y: cy }, finalMatrix);
}

document.getElementById('applyBtn').addEventListener('click', apply);

document.getElementById('resetBtn').addEventListener('click', () => {
  document.getElementById('tx').value = 0;
  document.getElementById('ty').value = 0;
  document.getElementById('sx').value = 1;
  document.getElementById('sy').value = 1;
  document.getElementById('angle').value = 0;
  document.getElementById('cx').value = 0;
  document.getElementById('cy').value = 0;
  apply();
});

apply();