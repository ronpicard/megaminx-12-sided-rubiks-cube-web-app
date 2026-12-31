// Dodecahedron geometry shared by the puzzle model and the renderer.
// The solid has inradius 1, white faces up (+y) and green faces the viewer (+z).
// Everything about how pieces move is derived from these twelve normals.

const deg = Math.PI / 180;
export const TURN = 72 * deg;
const CT = 1 / Math.sqrt(5); // cosine of the angle between adjacent face normals
const ST = 2 / Math.sqrt(5);
const ring = (y, phi) => [ST * Math.sin(phi * deg), y, ST * Math.cos(phi * deg)];

// Layout follows the usual WCA colour scheme: opposite faces are
// white/gray, green/lime, red/orange, blue/sky, yellow/cream, purple/pink.
export const FACES = [
  { name: 'U', color: 'White', code: 'W', hex: '#f3f3ef', normal: [0, 1, 0] },
  { name: 'F', color: 'Green', code: 'G', hex: '#007a35', normal: ring(CT, 0) },
  { name: 'R', color: 'Red', code: 'R', hex: '#cf0f22', normal: ring(CT, 72) },
  { name: 'BR', color: 'Blue', code: 'B', hex: '#1238c4', normal: ring(CT, 144) },
  { name: 'BL', color: 'Yellow', code: 'Y', hex: '#ffcf00', normal: ring(CT, 216) },
  { name: 'L', color: 'Purple', code: 'P', hex: '#6a1fb4', normal: ring(CT, 288) },
  { name: 'DR', color: 'Cream', code: 'Cr', hex: '#f0d79a', normal: ring(-CT, 36) },
  { name: 'DBR', color: 'Pink', code: 'Pk', hex: '#ff79bd', normal: ring(-CT, 108) },
  { name: 'B', color: 'Lime', code: 'Lm', hex: '#8bdc12', normal: ring(-CT, 180) },
  { name: 'DBL', color: 'Orange', code: 'Or', hex: '#ff6d00', normal: ring(-CT, 252) },
  { name: 'DL', color: 'Sky', code: 'Sk', hex: '#4fbdf2', normal: ring(-CT, 324) },
  { name: 'D', color: 'Gray', code: 'Gy', hex: '#83888f', normal: [0, -1, 0] },
];
export const NAMES = FACES.map((f) => f.name);
export const NORMALS = FACES.map((f) => f.normal);
export const FACE = Object.fromEntries(NAMES.map((n, i) => [n, i]));

/* small vector and quaternion helpers (plain arrays) */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const norm = (a) => scale(a, 1 / Math.hypot(...a));
export const axisQuat = (n, angle) => [...scale(n, Math.sin(angle / 2)), Math.cos(angle / 2)];
export const mulQuat = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
  aw * bw - ax * bx - ay * by - az * bz,
];
export const applyQuat = (q, v) => {
  const t = scale(cross(q, v), 2);
  return add(add(v, t, q[3]), cross(q, t));
};

/* adjacency, corner and edge slots */
export const adjacent = (a, b) => a !== b && Math.abs(dot(NORMALS[a], NORMALS[b]) - CT) < 1e-6;
export const NEIGHBORS = NORMALS.map((n, f) => {
  // Clockwise when looking at face f from outside.
  const list = NORMALS.map((_, g) => g).filter((g) => adjacent(f, g));
  const ref = norm(add(NORMALS[list[0]], n, -CT));
  const side = cross(n, ref);
  const angle = (g) => (Math.atan2(dot(NORMALS[g], side), dot(NORMALS[g], ref)) + 2 * Math.PI + 1e-9) % (2 * Math.PI);
  return list.sort((a, b) => (a === list[0] ? -1 : b === list[0] ? 1 : angle(b) - angle(a)));
});

export const EDGES = [];
export const CORNERS = [];
for (let a = 0; a < 12; a++)
  for (let b = a + 1; b < 12; b++) {
    if (!adjacent(a, b)) continue;
    EDGES.push([a, b]);
    for (let c = b + 1; c < 12; c++) {
      if (!adjacent(a, c) || !adjacent(b, c)) continue;
      const clockwise = dot(cross(NORMALS[a], NORMALS[b]), NORMALS[c]) < 0;
      CORNERS.push(clockwise ? [a, b, c] : [a, c, b]);
    }
  }

/* the 60 rotations of the dodecahedron: a quaternion plus its action on faces */
const faceMap = (q) => NORMALS.map((n) => {
  const r = applyQuat(q, n);
  return NORMALS.findIndex((m) => dot(m, r) > 0.999);
});
export const ROTATIONS = [{ q: [0, 0, 0, 1], map: NORMALS.map((_, i) => i) }];
const rotationIndex = new Map([[key(0, 1), 0]]);
function key(a, b) { return a * 12 + b; }
for (let i = 0; i < ROTATIONS.length; i++)
  for (const n of NORMALS) {
    const q = mulQuat(axisQuat(n, -TURN), ROTATIONS[i].q);
    const map = faceMap(q);
    const k = key(map[0], map[1]);
    if (!rotationIndex.has(k)) { rotationIndex.set(k, ROTATIONS.length); ROTATIONS.push({ q, map }); }
  }

/** The unique rotation that sends face a to a2 and its neighbour b to b2. */
const pairCache = new Map();
export function rotationFor(a, b, a2, b2) {
  const k = ((a * 12 + b) * 12 + a2) * 12 + b2;
  if (!pairCache.has(k)) pairCache.set(k, ROTATIONS.find((r) => r.map[a] === a2 && r.map[b] === b2));
  return pairCache.get(k);
}
/** A way of holding the puzzle: maps notation faces (U, F, R…) to real faces. */
export const hold = (up, front) => rotationFor(FACE.U, FACE.F, up, front);
