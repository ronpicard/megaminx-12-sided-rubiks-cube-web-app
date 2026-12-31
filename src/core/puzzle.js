// Megaminx state: which piece sits in each slot, and how it is twisted.
// cp/ep hold the piece in each corner/edge slot. co/eo hold the twist: sticker j
// of the piece shows on slot face (j + twist). Turn tables come from geometry.
import { FACES, NORMALS, CORNERS, EDGES, TURN, FACE, axisQuat, applyQuat, dot, rotationFor, adjacent } from './geometry.js';

const TURN_TABLE = NORMALS.map((n, f) => {
  const q = axisQuat(n, -TURN); // clockwise seen from outside
  const map = NORMALS.map((m) => { const r = applyQuat(q, m); return NORMALS.findIndex((x) => dot(x, r) > 0.999); });
  const table = (slots) => slots.flatMap((slot, from) => {
    if (!slot.includes(f)) return [];
    const image = slot.map((g) => map[g]);
    const to = slots.findIndex((s) => image.every((g) => s.includes(g)));
    return [{ from, to, twist: slots[to].indexOf(image[0]) }];
  });
  return { map, corners: table(CORNERS), edges: table(EDGES) };
});

export const solved = () => ({
  cp: CORNERS.map((_, i) => i), co: CORNERS.map(() => 0),
  ep: EDGES.map((_, i) => i), eo: EDGES.map(() => 0),
  spin: FACES.map(() => 0),
});
export const clone = (s) => ({ cp: [...s.cp], co: [...s.co], ep: [...s.ep], eo: [...s.eo], spin: [...s.spin] });

/** Turn amounts are kept in -2..2 clockwise fifths; 0 means a full circle. */
export const fifths = (n) => { const m = ((n % 5) + 5) % 5; return m > 2 ? m - 5 : m; };

export function turn(state, face, amount = 1) {
  let s = state;
  const times = ((amount % 5) + 5) % 5;
  const t = TURN_TABLE[face];
  for (let k = 0; k < times; k++) {
    const next = clone(s);
    for (const m of t.corners) { next.cp[m.to] = s.cp[m.from]; next.co[m.to] = (s.co[m.from] + m.twist) % 3; }
    for (const m of t.edges) { next.ep[m.to] = s.ep[m.from]; next.eo[m.to] = (s.eo[m.from] + m.twist) % 2; }
    next.spin[face] = (s.spin[face] + 1) % 5;
    s = next;
  }
  return times ? s : clone(s);
}
export const applyMoves = (state, moves) => moves.reduce((s, m) => turn(s, m.face, m.amount), state);
export const inverse = (moves) => moves.map((m) => ({ face: m.face, amount: -m.amount })).reverse();

/** Centre spin is invisible on a plain-coloured Megaminx, so it does not count. */
export const isSolved = (s) => ['cp', 'ep'].every((k) => s[k].every((v, i) => v === i)) && ['co', 'eo'].every((k) => s[k].every((v) => v === 0));

/** Merge repeated turns, looking past turns of faces that do not touch. */
export function simplify(moves) {
  const out = [];
  for (const m of moves) {
    let i = out.length - 1;
    while (i >= 0 && out[i].face !== m.face && !adjacent(out[i].face, m.face)) i--;
    if (i >= 0 && out[i].face === m.face) {
      const amount = fifths(out[i].amount + m.amount);
      if (amount) out[i] = { face: m.face, amount }; else out.splice(i, 1);
    } else if (fifths(m.amount)) out.push({ face: m.face, amount: fifths(m.amount) });
  }
  return out;
}

export function scramble(length = 50, random = Math.random) {
  const moves = [];
  while (moves.length < length) {
    const face = Math.floor(random() * 12);
    if (simplify([...moves, { face, amount: 1 }]).length <= moves.length) continue; // would merge with an earlier turn
    moves.push({ face, amount: [-2, -1, 1, 2][Math.floor(random() * 4)] });
  }
  return moves;
}

/* pieces: 0-11 centres, 12-31 corners, 32-61 edges, numbered by home slot */
export const PIECES = [
  ...FACES.map((_, i) => ({ type: 'center', slot: i, faces: [i] })),
  ...CORNERS.map((faces, i) => ({ type: 'corner', slot: i, faces })),
  ...EDGES.map((faces, i) => ({ type: 'edge', slot: i, faces })),
];
export const cornerId = (i) => 12 + i;
export const edgeId = (i) => 32 + i;

/** For every piece: the rotation taking it from home to where it is, and its slot faces. */
export function placements(s) {
  const out = new Array(62);
  for (let f = 0; f < 12; f++) out[f] = { q: axisQuat(NORMALS[f], -TURN * s.spin[f]), faces: [f] };
  CORNERS.forEach((slot, i) => {
    const home = CORNERS[s.cp[i]], o = s.co[i];
    out[cornerId(s.cp[i])] = { q: rotationFor(home[0], home[1], slot[o], slot[(o + 1) % 3]).q, faces: slot };
  });
  EDGES.forEach((slot, i) => {
    const home = EDGES[s.ep[i]], o = s.eo[i];
    out[edgeId(s.ep[i])] = { q: rotationFor(home[0], home[1], slot[o], slot[1 - o]).q, faces: slot };
  });
  return out;
}

/** Colour (home face) showing on slot faces: used by lessons and tests. */
export function stickerAt(s, faces, on) {
  const isEdge = faces.length === 2;
  const slots = isEdge ? EDGES : CORNERS;
  const i = slots.findIndex((x) => faces.every((f) => x.includes(f)));
  const n = faces.length, at = slots[i].indexOf(on);
  const [p, o] = isEdge ? [s.ep[i], s.eo[i]] : [s.cp[i], s.co[i]];
  return slots[p][(at - o + n) % n];
}
/** Is the piece whose home is this set of faces exactly where it belongs? */
export const isPlaced = (s, faces) => faces.every((f) => stickerAt(s, faces, f) === f);

/* notation: "R' DR2 U2'" with ' for anticlockwise and 2 for two fifths */
export function parse(text, held = null) {
  return text.trim().split(/\s+/).filter(Boolean).map((token) => {
    const m = /^(DBR|DBL|DR|DL|BR|BL|[UFRLBD])(2?)('?)$/.exec(token);
    if (!m) throw new Error(`Bad move: ${token}`);
    const f = FACE[m[1]];
    return { face: held ? held.map[f] : f, amount: (m[2] ? 2 : 1) * (m[3] ? -1 : 1), token };
  });
}
export const suffix = (amount) => (Math.abs(amount) === 2 ? '2' : '') + (amount < 0 ? "'" : '');
