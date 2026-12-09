const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const width = canvas.width;
const height = canvas.height;

const useCube = true;

const cubeVertices = [
    { x: -1, y: -1, z: -1 }, { x:  1, y: -1, z: -1 },
    { x:  1, y:  1, z: -1 }, { x: -1, y:  1, z: -1 },
    { x: -1, y: -1, z:  1 }, { x:  1, y: -1, z:  1 },
    { x:  1, y:  1, z:  1 }, { x: -1, y:  1, z:  1 }
];

const cubeEdges = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7]
];

const pyramidVertices = [
    { x:  0, y:  1, z:  0 },
    { x: -1, y: -1, z: -1 },
    { x:  1, y: -1, z: -1 },
    { x:  1, y: -1, z:  1 },
    { x: -1, y: -1, z:  1 }
];

const pyramidEdges = [
    [0, 1], [0, 2], [0, 3], [0, 4],
    [1, 2], [2, 3], [3, 4], [4, 1]
];

const vertices = useCube ? cubeVertices : pyramidVertices;
const edges = useCube ? cubeEdges : pyramidEdges;

const focalLength = 400;
const nearPlane = 0.1;
const cameraDistance = 5;

function degToRad(degrees) {
    return degrees * Math.PI / 180;
}

function multiplyMatrixVector(matrix, vector) {
    const x = vector[0], y = vector[1], z = vector[2], w = vector[3];
    return [
        matrix[0][0]*x + matrix[0][1]*y + matrix[0][2]*z + matrix[0][3]*w,
        matrix[1][0]*x + matrix[1][1]*y + matrix[1][2]*z + matrix[1][3]*w,
        matrix[2][0]*x + matrix[2][1]*y + matrix[2][2]*z + matrix[2][3]*w,
        matrix[3][0]*x + matrix[3][1]*y + matrix[3][2]*z + matrix[3][3]*w
    ];
}

function multiplyMatrices(a, b) {
    const result = [[0,0,0,0], [0,0,0,0], [0,0,0,0], [0,0,0,0]];
    for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
            for (let k = 0; k < 4; k++) {
                result[i][j] += a[i][k] * b[k][j];
            }
        }
    }
    return result;
}

function getTranslationMatrix(tx, ty, tz) {
    return [
        [1, 0, 0, tx],
        [0, 1, 0, ty],
        [0, 0, 1, tz],
        [0, 0, 0, 1]
    ];
}

function getRotationXMatrix(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [
        [1, 0,  0, 0],
        [0, c, -s, 0],
        [0, s,  c, 0],
        [0, 0,  0, 1]
    ];
}

function getRotationYMatrix(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [
        [ c, 0, s, 0],
        [ 0, 1, 0, 0],
        [-s, 0, c, 0],
        [ 0, 0, 0, 1]
    ];
}

function clipEdge(v1, v2) {
    if (v1[2] < nearPlane && v2[2] < nearPlane) return null;
    if (v1[2] >= nearPlane && v2[2] >= nearPlane) return [v1, v2];

    let inside = v1[2] >= nearPlane ? v1 : v2;
    let outside = v1[2] < nearPlane ? v1 : v2;

    let t = (nearPlane - outside[2]) / (inside[2] - outside[2]);

    let intersection = [
        outside[0] + t * (inside[0] - outside[0]),
        outside[1] + t * (inside[1] - outside[1]),
        nearPlane,
        1
    ];

    return v1[2] >= nearPlane ? [v1, intersection] : [intersection, v2];
}

function render() {
    ctx.clearRect(0, 0, width, height);

    const angleX = degToRad(parseFloat(document.getElementById('rotX').value));
    const angleY = degToRad(parseFloat(document.getElementById('rotY').value));
    
    document.getElementById('valX').textContent = Math.round(angleX * 180 / Math.PI);
    document.getElementById('valY').textContent = Math.round(angleY * 180 / Math.PI);

    const translationMatrix = getTranslationMatrix(0, 0, cameraDistance);
    const rotXMatrix = getRotationXMatrix(angleX);
    const rotYMatrix = getRotationYMatrix(angleY);

    let transformMatrix = multiplyMatrices(rotYMatrix, rotXMatrix);
    transformMatrix = multiplyMatrices(translationMatrix, transformMatrix);

    const transformedVertices = vertices.map(v => {
        let vec = [v.x, v.y, v.z, 1];
        return multiplyMatrixVector(transformMatrix, vec);
    });

    ctx.lineWidth = 2;
    ctx.strokeStyle = '#00ffcc';

    edges.forEach(edge => {
        let v1 = transformedVertices[edge[0]];
        let v2 = transformedVertices[edge[1]];

        const clipped = clipEdge(v1, v2);
        
        if (clipped) {
            const [p1, p2] = clipped;

            const x1 = width / 2 + focalLength * p1[0] / p1[2];
            const y1 = height / 2 - focalLength * p1[1] / p1[2];
            const x2 = width / 2 + focalLength * p2[0] / p2[2];
            const y2 = height / 2 - focalLength * p2[1] / p2[2];

            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
        }
    });
}

document.getElementById('rotX').addEventListener('input', render);
document.getElementById('rotY').addEventListener('input', render);

render();