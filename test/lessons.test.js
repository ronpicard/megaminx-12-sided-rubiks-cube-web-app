import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, demoState, litPieces } from '../src/core/lessons.js';
import { FACE, CORNERS, EDGES, NEIGHBORS, hold } from '../src/core/geometry.js';
import { applyMoves, isPlaced, isSolved, parse, solved, stickerAt, turn } from '../src/core/puzzle.js';

const L = Object.fromEntries(LESSONS.map((l) => [l.id, l]));
const f = (...n) => n.map((x) => FACE[x]);
const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
const wrong = (s) => [...CORNERS, ...EDGES].filter((p) => !isPlaced(s, p));
const { U, D, F, R, DR } = FACE;

test('every demo ends solved and starts unsolved (except the notation demo)', () => {
  for (const l of LESSONS) for (const d of l.demos ?? []) {
    const { moves, start } = demoState(d);
    assert.equal(isSolved(start), l.id === 'notation', l.id);
    assert.ok(isSolved(applyMoves(start, moves)), l.id);
    if (d.focus !== 'all') for (const p of d.focus) assert.ok([...CORNERS, ...EDGES].some((x) => same(x, p)));
    assert.ok(litPieces(d) === null || litPieces(d).size > 12);
  }
});

test('white star: only the white-green edge of the star is missing, white where the text says', () => {
  const [side, front] = L.star.demos.map((d) => demoState(d).start);
  for (const s of [side, front]) assert.deepEqual(NEIGHBORS[U].filter((g) => !isPlaced(s, [U, g])), [F]);
  assert.equal(stickerAt(side, f('F', 'R'), R), U);
  assert.equal(stickerAt(front, f('F', 'R'), F), U);
});

test('white corner: waits directly below with white facing right; the rest of the layer is intact', () => {
  const { start } = demoState(L.corners.demos[0]);
  assert.deepEqual(wrong(start).filter((p) => p.includes(U)).length, 1);
  assert.equal(stickerAt(start, f('F', 'R', 'DR'), R), U);
  assert.ok(same(f('F', 'R', 'DR').map((x) => stickerAt(start, f('F', 'R', 'DR'), x)), f('U', 'F', 'R')));
});

test('triggers touch only their slot and the sliding face', () => {
  for (const t of ["R' DR' R", "R' DR R", "R' DR2 R"]) {
    const outside = wrong(applyMoves(solved(), parse(t))).filter((p) => !p.includes(DR));
    assert.equal(outside.length, 2);
    assert.ok(outside.some((p) => same(p, f('U', 'F', 'R'))) && outside.some((p) => same(p, f('F', 'R'))));
  }
});

function pairCheck(demo, corner, edge, slide) {
  const { moves, start } = demoState(demo);
  const find = (s, piece, slots) => slots.find((slot) => same(slot.map((x) => stickerAt(s, slot, x)), piece));
  const joined = (s) => {
    const c = find(s, corner, CORNERS), e = find(s, edge, EDGES);
    return e.every((x) => c.includes(x) && stickerAt(s, c, x) === stickerAt(s, e, x));
  };
  assert.ok(!joined(start));
  assert.ok(joined(applyMoves(start, moves.slice(0, demo.split))));
  const bad = wrong(start).filter((p) => !p.includes(slide));
  assert.ok(bad.length === 2 && bad.some((p) => same(p, corner)) && bad.some((p) => same(p, edge)));
}
test('pairs: apart at first, joined after four turns, nothing else disturbed', () => {
  pairCheck(L.pairs.demos[0], f('U', 'F', 'R'), f('F', 'R'), DR);
});
test('bands: the pair algorithm rotated one band down, everything but the gray layer is solved', () => {
  pairCheck(L.bands.demos[0], f('F', 'DR', 'DL'), f('DR', 'DL'), D);
  const moved = parse(L.pairs.demos[0].alg, hold(F, FACE.DL)).map(({ face, amount }) => [face, amount]);
  assert.deepEqual(parse(L.bands.demos[0].alg).map(({ face, amount }) => [face, amount]), moved);
});

test('gray star: exactly the two shown edges are wrong, flipping comes in pairs, rest stays solved', () => {
  for (const d of L.orient.demos) {
    const { start } = demoState(d);
    const flipped = NEIGHBORS[D].filter((g) => stickerAt(start, [D, g], D) !== D);
    assert.ok(same(flipped, d.bad.map((n) => d.held.map[FACE[n]])));
    assert.ok(wrong(start).every((p) => p.includes(D)));
  }
});

test('gray edges: a three-cycle that keeps gray up, front and left already home, order three', () => {
  const d = L.cycle.demos[0], { start, moves } = demoState(d);
  const off = NEIGHBORS[D].filter((g) => !isPlaced(start, [D, g]));
  assert.ok(same(off, ['R', 'BR', 'BL'].map((n) => d.held.map[FACE[n]])));
  assert.ok(NEIGHBORS[D].every((g) => stickerAt(start, [D, g], D) === D));
  assert.ok(wrong(start).every((p) => p.includes(D)));
  const thrice = applyMoves(solved(), [...moves, ...moves, ...moves]);
  assert.ok(NEIGHBORS[D].every((g) => isPlaced(thrice, [D, g])));
});

test('gray edges: with two matching neighbours at front and left, at most two runs are needed', () => {
  const d = L.cycle.demos[0], { moves } = demoState(d);
  for (const n of [1, 2]) {
    let s = applyMoves(solved(), Array(n).fill(moves).flat());
    let runs = 0;
    while (!NEIGHBORS[D].every((g) => isPlaced(s, [D, g]))) { s = applyMoves(s, moves); runs++; }
    assert.ok(runs <= 2);
  }
});

test('gray corners: only the three front corners move, no edge does', () => {
  const d = L.place.demos[0], { start } = demoState(d);
  const h = (n) => d.held.map[FACE[n]];
  const moved = wrong(start);
  assert.equal(moved.length, 3);
  for (const want of [['U', 'F', 'L'], ['U', 'F', 'R'], ['U', 'R', 'BR']]) assert.ok(moved.some((p) => same(p, want.map(h))));
});

test('twist: two corners in place but twisted; two or four rounds fix one corner', () => {
  const d = L.twist.demos[0], { start, moves } = demoState(d);
  const off = wrong(start);
  assert.equal(off.length, 2);
  for (const c of off) assert.ok(same(c.map((x) => stickerAt(start, c, x)), c));
  const spot = ['U', 'F', 'R'].map((n) => d.held.map[FACE[n]]);
  assert.notEqual(stickerAt(start, spot, D), D);
  assert.equal(stickerAt(applyMoves(start, moves.slice(0, 8)), spot, D), D);
  const four = applyMoves(solved(), moves.slice(0, 4));
  assert.ok(isSolved([1, 2, 3, 4, 5].reduce((s) => applyMoves(s, moves.slice(0, 4)), four)));
  assert.ok(!isSolved(turn(four, D)));
});
