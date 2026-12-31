// A beginner's layer-by-layer solver. It is a method a person can follow, not a
// shortest-path search: white star, bands of corner-and-edge pairs, then the
// gray face with the same algorithms the lessons teach.
import { FACES, FACE, CORNERS, EDGES, NEIGHBORS, hold } from './geometry.js';
import { applyMoves, turn, solved, parse, simplify, stickerAt, isSolved } from './puzzle.js';

export const ALG = {
  trigger: "R' DR R",
  flip: "F R U R' U' F'",
  flipAdjacent: "F U R U' R' F'",
  edgeCycle: "R U R' U R U2' R'",
  cornerCycle: "R' U L U' R U L' U'",
  twist: "R' DR' R DR",
};

const PHASES = ['White star', 'First band', 'Middle band', 'Lower band', 'Gray star', 'Gray edges', 'Gray corners: place', 'Gray corners: twist'];

/* Moves the search may use: single turns and "lift, slide, drop" triggers. */
const AMOUNTS = [1, -1, 2, -2];
let macros = null;
function macroTable() {
  if (macros) return macros;
  const list = [];
  for (let x = 0; x < 12; x++)
    for (const a of AMOUNTS) {
      list.push([{ face: x, amount: a }]);
      for (const y of NEIGHBORS[x]) for (const b of AMOUNTS) list.push([{ face: x, amount: a }, { face: y, amount: b }, { face: x, amount: -a }]);
    }
  macros = list.map((moves) => {
    const s = applyMoves(solved(), moves);
    // where a piece in (slot, twist) ends up
    const corner = new Uint8Array(60), edge = new Uint8Array(60);
    CORNERS.forEach((_, to) => { for (let o = 0; o < 3; o++) corner[s.cp[to] * 3 + o] = to * 3 + ((o + s.co[to]) % 3); });
    EDGES.forEach((_, to) => { for (let o = 0; o < 2; o++) edge[s.ep[to] * 2 + o] = to * 2 + ((o + s.eo[to]) % 2); });
    return { moves, corner, edge, cost: moves.length };
  });
  return macros;
}

const has = (slot, faces) => faces.length === slot.length && faces.every((f) => slot.includes(f));
const cornerOf = (...n) => CORNERS.findIndex((c) => has(c, n.map((x) => FACE[x])));
const edgeOf = (...n) => EDGES.findIndex((e) => has(e, n.map((x) => FACE[x])));

/** Cheapest macro sequence that brings one edge (and corner) home without disturbing locked slots. */
function search(state, locked, corner, edge) {
  const usable = macroTable().filter((m) => locked.corners.every((c) => m.corner[c * 3] === c * 3) && locked.edges.every((e) => m.edge[e * 2] === e * 2));
  const pos = (perm, twist, piece, n) => { const slot = perm.indexOf(piece); return slot * n + twist[slot]; };
  const start = (corner < 0 ? 0 : pos(state.cp, state.co, corner, 3)) * 60 + pos(state.ep, state.eo, edge, 2);
  const goal = (corner < 0 ? 0 : corner * 3) * 60 + edge * 2;
  const cost = new Int16Array(3600).fill(-1), via = new Array(3600), buckets = [[start]];
  cost[start] = 0;
  for (let d = 0; d < buckets.length; d++)
    for (const node of buckets[d] ?? []) {
      if (cost[node] !== d) continue;
      if (node === goal) {
        const parts = [];
        for (let n = goal; n !== start; n = via[n].from) parts.unshift(via[n].macro.moves);
        return parts.flat();
      }
      const c = Math.floor(node / 60), e = node % 60;
      for (const m of usable) {
        const to = (corner < 0 ? 0 : m.corner[c]) * 60 + m.edge[e], total = d + m.cost;
        if (cost[to] >= 0 && cost[to] <= total) continue;
        cost[to] = total; via[to] = { from: node, macro: m };
        (buckets[total] ??= []).push(to);
      }
    }
  return null;
}

const label = (faces) => faces.map((f) => FACES[f].color.toLowerCase()).join('-');
const UPPER = ['F', 'R', 'BR', 'BL', 'L'];
const LOWER = ['DR', 'DBR', 'B', 'DBL', 'DL']; // LOWER[i] sits below UPPER[i] and UPPER[i + 1]

function targets() {
  const list = UPPER.map((f) => ({ phase: 0, corner: -1, edge: edgeOf('U', f) }));
  for (let i = 0; i < 5; i++) {
    const a = UPPER[i], b = UPPER[(i + 1) % 5];
    list.push({ phase: 1, corner: cornerOf('U', a, b), edge: edgeOf(a, b) });
  }
  for (let i = 0; i < 5; i++) {
    const a = UPPER[i], b = UPPER[(i + 1) % 5];
    list.push({ phase: 2, corner: cornerOf(a, b, LOWER[i]), edge: edgeOf(a, LOWER[i]) });
    list.push({ phase: 2, corner: -1, edge: edgeOf(b, LOWER[i]), helper: cornerOf(a, b, LOWER[i]) });
  }
  for (let i = 0; i < 5; i++) list.push({ phase: 3, corner: cornerOf(UPPER[(i + 1) % 5], LOWER[i], LOWER[(i + 1) % 5]), edge: edgeOf(LOWER[i], LOWER[(i + 1) % 5]) });
  return list;
}

/** Returns steps [{ phase, name, text, moves }] that solve the state. */
export function solve(input) {
  let s = input;
  const steps = [];
  const push = (phase, text, moves) => {
    const tidy = simplify(moves);
    s = applyMoves(s, tidy);
    if (tidy.length) steps.push({ phase, name: PHASES[phase], text, moves: tidy });
  };

  const locked = { corners: [], edges: [] };
  for (const t of targets()) {
    let moves = search(s, locked, t.corner, t.edge);
    if (!moves && t.helper >= 0) { // take the finished corner out and bring both back
      locked.corners = locked.corners.filter((c) => c !== t.helper);
      moves = search(s, locked, t.helper, t.edge);
      locked.corners.push(t.helper);
    }
    if (!moves) throw new Error(`No insertion for ${label(EDGES[t.edge])}`);
    push(t.phase, t.corner < 0 ? `Bring the ${label(EDGES[t.edge])} edge home.` : `Pair the ${label(CORNERS[t.corner])} corner with the ${label(EDGES[t.edge])} edge and insert them.`, moves);
    if (t.corner >= 0) locked.corners.push(t.corner);
    locked.edges.push(t.edge);
  }

  // Gray face: hold it up and pick the front face that makes the algorithm fit.
  const top = FACE.D, sides = NEIGHBORS[top];
  const grayCorners = CORNERS.filter((c) => c.includes(top));
  const from = (front) => hold(top, front);
  const g = (h, n) => h.map[FACE[n]];

  const badEdges = () => sides.filter((f) => stickerAt(s, [top, f], top) !== top);
  while (badEdges().length) {
    const bad = badEdges();
    const plan = sides.map(from).flatMap((h) => [[h, ALG.flip, 'F', 'BR'], [h, ALG.flipAdjacent, 'F', 'R']]).find(([h, , a, b]) => bad.includes(g(h, a)) && bad.includes(g(h, b)));
    push(4, 'Flip two gray edges so gray faces out.', parse(plan[1], plan[0]));
  }

  shortest(5, 'Cycle three gray edges.', (x) => sides.every((f) => stickerAt(x, [top, f], f) === f), ALG.edgeCycle);
  shortest(6, 'Cycle three gray corners to their places.', (x) => grayCorners.every((c) => c.every((f) => c.includes(stickerAt(x, c, f)))), ALG.cornerCycle);

  // Breadth-first over "algorithm from some side, then turn the gray face".
  function shortest(phase, text, done, alg) {
    const spins = phase === 5 ? [0, 1, -1, 2, -2] : [0]; // corners must not disturb the edges
    const seen = new Set();
    let level = spins.map((amount) => ({ parts: amount ? [[{ face: top, amount }]] : [], state: turn(s, top, amount) }));
    for (;;) {
      const hit = level.find((n) => done(n.state));
      if (hit) { hit.parts.forEach((p) => push(phase, p.length > 1 ? text : 'Turn the gray face to line things up.', p)); return; }
      const next = [];
      for (const n of level) for (const f of sides) {
        const moves = parse(alg, from(f)), state = applyMoves(n.state, moves);
        const k = sides.map((x) => stickerAt(state, [top, x], x)).join() + grayCorners.map((c) => c.map((x) => stickerAt(state, c, x)).sort((a, b) => a - b).join('.')).join();
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ parts: [...n.parts, moves], state });
      }
      level = next;
      if (!level.length) throw new Error(`Unreachable gray case in ${PHASES[phase]}`);
    }
  }

  // Twist corners one at a time in the front-right spot; the gray face carries them there.
  const h = from(sides[0]);
  const spot = [top, g(h, 'F'), g(h, 'R')];
  let turned = 0;
  for (let i = 0; i < 5; i++) {
    let moves = [], x = s;
    while (stickerAt(x, spot, top) !== top) { const t = parse(`${ALG.twist} ${ALG.twist}`, h); moves.push(...t); x = applyMoves(x, t); }
    if (moves.length) push(7, 'Repeat the four-turn twist until this corner shows gray.', moves);
    if (isSolved(s)) return steps;
    // carry the next wrong corner to the working spot in one turn
    const wrong = [1, 2, 3, 4].find((k) => stickerAt(turn(s, top, k), spot, top) !== top);
    if (!wrong) break;
    push(7, 'Turn only the gray face to bring the next corner in.', [{ face: top, amount: wrong }]);
    turned += wrong;
  }
  if (turned % 5) push(7, 'Turn the gray face back into line.', [{ face: top, amount: -turned }]);
  if (!isSolved(s)) throw new Error('Solver finished without solving');
  return steps;
}
export { PHASES };
