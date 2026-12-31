// Builds the actual solid cubies. Each piece is a convex block cut from the
// dodecahedron by its face planes, with rounded edges, plus inset stickers.
// Pure arithmetic: no three.js here, so it can be tested in Node.
import { NORMALS, NEIGHBORS, FACES, add, cross, dot, norm, scale } from '../core/geometry.js';

export const CUT = 0.772; // distance of the layer cuts from the centre (faces are at 1)
const GAP = 0.003, BEVEL = 0.02, STEPS = 3;
const MARGIN = 0.026, RADIUS = 0.034, LIFT = 0.011, ROLL = 0.008;

function planesFor(piece) {
  const own = piece.faces;
  const around = new Set(own.flatMap((f) => NEIGHBORS[f]).filter((f) => !own.includes(f)));
  return [
    ...own.map((f) => ({ n: NORMALS[f], d: 1, face: f })),
    ...own.map((f) => ({ n: scale(NORMALS[f], -1), d: -CUT - GAP })),
    ...[...around].map((f) => ({ n: NORMALS[f], d: CUT - GAP })),
  ];
}

function meet(a, b, c) { // intersection point of three planes
  const bc = cross(b.n, c.n), det = dot(a.n, bc);
  if (Math.abs(det) < 1e-9) return null;
  const p = add(add(scale(bc, a.d), cross(c.n, a.n), b.d), cross(a.n, b.n), c.d);
  return scale(p, 1 / det);
}

/** Vertices and ordered face loops of the convex solid { x : n·x <= d }. */
export function polyhedron(planes) {
  const verts = [];
  for (let i = 0; i < planes.length; i++) for (let j = i + 1; j < planes.length; j++) for (let k = j + 1; k < planes.length; k++) {
    const p = meet(planes[i], planes[j], planes[k]);
    if (!p || planes.some((q) => dot(q.n, p) > q.d + 1e-7)) continue;
    if (!verts.some((v) => Math.hypot(...add(v.p, p, -1)) < 1e-6)) verts.push({ p, on: planes.flatMap((q, x) => (Math.abs(dot(q.n, p) - q.d) < 1e-6 ? [x] : [])) });
  }
  const loops = planes.map((plane, i) => {
    const mine = verts.filter((v) => v.on.includes(i));
    if (mine.length < 3) return [];
    const c = scale(mine.reduce((a, v) => add(a, v.p), [0, 0, 0]), 1 / mine.length);
    const u = norm(add(mine[0].p, c, -1)), w = cross(plane.n, u);
    const angle = (v) => Math.atan2(dot(add(v.p, c, -1), w), dot(add(v.p, c, -1), u));
    return mine.sort((a, b) => angle(a) - angle(b)); // anticlockwise from outside
  });
  return { verts, loops };
}

function builder() {
  const out = { position: [], normal: [], color: [], finish: [], index: [] };
  return {
    out,
    vertex(p, n, color, finish) {
      out.position.push(...p); out.normal.push(...n); out.color.push(...color); out.finish.push(finish);
      return out.position.length / 3 - 1;
    },
    tri(a, b, c) { out.index.push(a, b, c); },
  };
}

function roundedBody(b, planes, color, bevel) {
  const shrunk = planes.map((p) => ({ ...p, d: p.d - bevel }));
  const { verts, loops } = polyhedron(shrunk);
  const put = (p, n) => b.vertex(add(p, n, bevel), n, color, 0);
  const between = (n1, n2, t) => norm(add(scale(n1, 1 - t), n2, t));
  loops.forEach((loop, i) => { // flat faces
    if (!loop.length) return;
    const ids = loop.map((v) => put(v.p, planes[i].n));
    for (let k = 1; k + 1 < ids.length; k++) b.tri(ids[0], ids[k], ids[k + 1]);
  });
  loops.forEach((loop, i) => loop.forEach((v, k) => { // rounded edges
    const w = loop[(k + 1) % loop.length];
    const j = v.on.find((x) => x !== i && w.on.includes(x));
    if (j === undefined || j < i) return;
    let last = null;
    for (let s = 0; s <= STEPS; s++) {
      const n = between(planes[i].n, planes[j].n, s / STEPS);
      const now = [put(v.p, n), put(w.p, n)];
      if (last) { b.tri(last[1], last[0], now[0]); b.tri(last[1], now[0], now[1]); }
      last = now;
    }
  }));
  for (const v of verts) { // rounded corners
    let [x, y, z] = v.on.map((i) => planes[i].n);
    if (dot(cross(x, y), z) < 0) [y, z] = [z, y];
    const rows = [];
    for (let i = 0; i <= STEPS; i++) {
      rows.push([]);
      for (let j = 0; j <= i; j++) {
        const n = norm(add(add(scale(x, 1 - i / STEPS), y, (i - j) / STEPS), z, j / STEPS));
        rows[i].push(put(v.p, n));
      }
    }
    for (let i = 1; i <= STEPS; i++) for (let j = 0; j < i; j++) {
      b.tri(rows[i - 1][j], rows[i][j], rows[i][j + 1]);
      if (j < i - 1) b.tri(rows[i - 1][j], rows[i][j + 1], rows[i - 1][j + 1]);
    }
  }
}

/** Where the sticker of a piece sits on one of its faces: outline corners and centre. */
export function stickerFrame(piece, face) {
  const planes = planesFor(piece);
  const { loops } = polyhedron(planes);
  const loop = loops[planes.findIndex((p) => p.face === face)].map((v) => v.p);
  const centre = scale(loop.reduce((a, p) => add(a, p), [0, 0, 0]), 1 / loop.length);
  return { loop, centre };
}

function sticker(b, piece, face, color) {
  const n = NORMALS[face];
  const { loop, centre } = stickerFrame(piece, face);
  const count = loop.length;
  // Inset the outline, then round it: arcs of RADIUS around the inset corners.
  const inward = loop.map((p, i) => norm(cross(n, add(loop[(i + 1) % count], p, -1))));
  const radius = count === 5 ? RADIUS * 1.5 : RADIUS;
  const inset = MARGIN + radius;
  const arcs = loop.flatMap((p, i) => {
    const a = inward[(i + count - 1) % count], c = inward[i];
    const k = inset / (1 + dot(a, c));
    const at = add(p, add(a, c), k);
    return Array.from({ length: 6 }, (_, s) => ({ at, out: norm(add(scale(a, -(1 - s / 5)), c, -s / 5)) }));
  });
  // Normals lean outward in proportion to the distance from the middle: smooth, no facets.
  const lean = (q) => { const d = add(add(q.at, q.out, radius - ROLL), centre, -1); return scale(add(d, n, -dot(d, n)), 0.2); };
  const rings = [];
  const ring = (offset, height, normal) => rings.push(arcs.map((q) => b.vertex(add(add(q.at, q.out, radius + offset), n, height), normal(q), color, 1)));
  ring(0, -0.004, (q) => q.out);
  for (let s = 0; s <= 3; s++) {
    const t = (s / 3) * (Math.PI / 2);
    ring(-ROLL * (1 - Math.cos(t)), LIFT - ROLL + ROLL * Math.sin(t), (q) => norm(add(add(scale(q.out, Math.cos(t)), n, Math.sin(t)), lean(q), Math.sin(t))));
  }
  // A very slight pillow makes highlights glide across the sticker.
  for (const k of [0.6, 0.25]) {
    rings.push(arcs.map((q) => {
      const flat = add(add(q.at, q.out, radius - ROLL), centre, -1), h = dot(flat, n);
      const p = add(add(centre, add(flat, n, -h), k), n, LIFT + 0.004 * (1 - k * k));
      return b.vertex(p, norm(add(n, lean(q), k)), color, 1);
    }));
  }
  for (let r = 1; r < rings.length; r++) for (let i = 0; i < arcs.length; i++) {
    const j = (i + 1) % arcs.length;
    b.tri(rings[r - 1][i], rings[r - 1][j], rings[r][j]);
    b.tri(rings[r - 1][i], rings[r][j], rings[r][i]);
  }
  const mid = b.vertex(add(centre, n, LIFT + 0.004), n, color, 1), last = rings.at(-1);
  last.forEach((v, i) => b.tri(v, last[(i + 1) % last.length], mid));
}

/** palette: linear RGB per face; plastic: linear RGB. Returns plain attribute arrays. */
export function pieceMesh(piece, palette, plastic) {
  const b = builder();
  roundedBody(b, planesFor(piece), plastic, BEVEL);
  for (const f of piece.faces) sticker(b, piece, f, palette[f]);
  return b.out;
}

export function coreMesh(plastic) {
  const b = builder();
  roundedBody(b, FACES.map((f) => ({ n: f.normal, d: CUT - 0.012 })), plastic, 0.03);
  return b.out;
}

/** A small quad per sticker for the optional colour letters (4 x 3 atlas). */
export function letterMesh(piece) {
  const b = { position: [], normal: [], uv: [], index: [] };
  for (const f of piece.faces) {
    const n = NORMALS[f], { centre } = stickerFrame(piece, f);
    let up = add(centre, n, -1);
    if (Math.hypot(...up) < 0.05) { const ref = Math.abs(n[1]) > 0.9 ? [0, 0, -n[1]] : [0, 1, 0]; up = add(ref, n, -dot(ref, n)); }
    up = norm(up);
    const right = cross(up, n), size = piece.type === 'center' ? 0.13 : 0.068, at = add(centre, n, LIFT + 0.0055);
    const base = b.position.length / 3, col = f % 4, row = Math.floor(f / 4);
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      b.position.push(...add(add(at, right, x * size), up, y * size));
      b.normal.push(...n);
      b.uv.push((col + (x + 1) / 2) / 4, 1 - (row + (1 - y) / 2) / 3);
    }
    b.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return b;
}

export const pieceCentre = (piece) => {
  const { verts } = polyhedron(planesFor(piece));
  return scale(verts.reduce((a, v) => add(a, v.p), [0, 0, 0]), 1 / verts.length);
};
