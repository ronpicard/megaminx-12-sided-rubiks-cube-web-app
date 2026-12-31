import test from 'node:test';
import assert from 'node:assert/strict';
import { FACES, NORMALS, NEIGHBORS, CORNERS, EDGES, ROTATIONS, TURN, axisQuat, applyQuat, add, dot, adjacent, FACE, hold } from '../src/core/geometry.js';
import { solved, turn, applyMoves, inverse, isSolved, scramble, simplify, placements, stickerAt, PIECES, parse, fifths, clone } from '../src/core/puzzle.js';

function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
const stickers = (s) => [...CORNERS, ...EDGES].flatMap((slot) => slot.map((f) => stickerAt(s, slot, f)));

test('geometry: 12 faces, 30 edges, 20 corners, 60 rotations', () => {
  assert.equal(EDGES.length, 30);
  assert.equal(CORNERS.length, 20);
  assert.equal(ROTATIONS.length, 60);
  assert.equal(new Set(FACES.map((f) => f.hex)).size, 12);
  assert.equal(new Set(FACES.map((f) => f.code)).size, 12);
});

test('adjacency is symmetric, five per face, and consecutive neighbours touch', () => {
  NEIGHBORS.forEach((list, f) => {
    assert.equal(list.length, 5);
    list.forEach((g, i) => {
      assert.ok(NEIGHBORS[g].includes(f));
      assert.ok(adjacent(g, list[(i + 1) % 5]));
    });
    assert.equal(NORMALS.filter((n) => dot(n, NORMALS[f]) < -0.999).length, 1);
  });
  assert.deepEqual(NEIGHBORS[FACE.U].map((g) => FACES[g].name), ['F', 'L', 'BL', 'BR', 'R']);
});

test('every turn has order five and moves exactly ten pieces', () => {
  for (let f = 0; f < 12; f++) {
    let s = solved();
    for (let k = 1; k <= 5; k++) {
      s = turn(s, f);
      assert.equal(isSolved(s), k === 5);
      if (k < 5) assert.equal(s.cp.filter((p, i) => p !== i).length + s.ep.filter((p, i) => p !== i).length, 10);
    }
    assert.deepEqual(s, solved());
    assert.deepEqual(turn(turn(solved(), f, 2), f, -2), solved());
  }
});

test('state tables agree with an independent geometric simulation', () => {
  // Track each sticker as a point in space, rotate the points that lie in the layer.
  const cut = 0.6;
  const points = PIECES.flatMap((p) => p.faces.map((f) => {
    const centre = p.faces.reduce((a, g) => add(a, NORMALS[g]), [0, 0, 0]);
    return { at: add(NORMALS[f], centre, 0.15), body: centre, faces: p.faces, color: f, side: NORMALS[f] };
  }));
  const random = rng(7);
  const moves = scramble(60, random);
  const s = applyMoves(solved(), moves);
  for (const m of moves) {
    const q = axisQuat(NORMALS[m.face], -TURN * m.amount);
    for (const p of points) {
      const size = p.faces.length, inLayer = dot(p.body, NORMALS[m.face]) > (size === 1 ? 0.99 : 1 + 0.4 * (size - 2) + cut * 0.1);
      if (inLayer) { p.body = applyQuat(q, p.body); p.side = applyQuat(q, p.side); }
    }
  }
  for (const p of points) {
    if (p.faces.length === 1) continue;
    const on = NORMALS.findIndex((n) => dot(n, p.side) > 0.999);
    const slot = NORMALS.flatMap((n, g) => (dot(p.body, n) > 1.3 ? [g] : []));
    assert.equal(slot.length, p.faces.length);
    assert.equal(stickerAt(s, slot, on), p.color);
  }
});

test('placements carry each piece onto its slot', () => {
  const s = applyMoves(solved(), scramble(80, rng(3)));
  placements(s).forEach(({ q, faces }, i) => {
    const seen = PIECES[i].faces.map((f) => NORMALS.findIndex((n) => dot(n, applyQuat(q, NORMALS[f])) > 0.999));
    assert.deepEqual([...seen].sort(), [...faces].sort());
    seen.forEach((g, k) => { if (faces.length > 1) assert.equal(stickerAt(s, faces, g), PIECES[i].faces[k]); });
  });
});

test('scramble then inverse is solved; sticker counts and parity invariants hold', () => {
  const parity = (p) => { let n = 0; for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) n++; return n % 2; };
  for (let seed = 1; seed <= 40; seed++) {
    const moves = scramble(50, rng(seed));
    const s = applyMoves(solved(), moves);
    assert.ok(!isSolved(s));
    const seen = stickers(s);
    for (let f = 0; f < 12; f++) assert.equal(seen.filter((x) => x === f).length, 10);
    assert.equal(s.co.reduce((a, b) => a + b) % 3, 0);
    assert.equal(s.eo.reduce((a, b) => a + b) % 2, 0);
    assert.equal(parity(s.cp), 0);
    assert.equal(parity(s.ep), 0);
    assert.ok(isSolved(applyMoves(s, inverse(moves))));
  }
});

test('turn does not mutate its input and simplify keeps the effect', () => {
  const s = applyMoves(solved(), scramble(10, rng(1))), copy = clone(s);
  turn(s, 0, 0); turn(s, 3, 1);
  assert.deepEqual(s, copy);
  for (let seed = 1; seed <= 30; seed++) {
    const random = rng(seed), moves = Array.from({ length: 80 }, () => ({ face: Math.floor(random() * 4), amount: 1 + Math.floor(random() * 4) }));
    const tidy = simplify(moves), a = applyMoves(solved(), moves), b = applyMoves(solved(), tidy);
    assert.ok(tidy.length < moves.length);
    assert.deepEqual([a.cp, a.co, a.ep, a.eo], [b.cp, b.co, b.ep, b.eo]);
  }
  assert.deepEqual([5, 6, -3, 3, 7].map(fifths), [0, 1, 2, -2, 2]);
});

test('scrambles never waste a turn', () => {
  for (let seed = 1; seed < 20; seed++) assert.equal(simplify(scramble(50, rng(seed))).length, 50);
});

test('notation parses names, primes, doubles and holds', () => {
  assert.deepEqual(parse("R' DBL2 U2'").map((m) => [m.face, m.amount]), [[FACE.R, -1], [FACE.DBL, 2], [FACE.U, -2]]);
  assert.throws(() => parse('Q'));
  const h = hold(FACE.D, FACE.DR);
  assert.equal(parse('U', h)[0].face, FACE.D);
  assert.equal(parse('F', h)[0].face, FACE.DR);
});

test('the guide state count is right: 1.01 × 10^68', () => {
  const fact = (n) => (n < 2n ? 1n : n * fact(n - 1n));
  const total = (fact(20n) / 2n) * 3n ** 19n * (fact(30n) / 2n) * 2n ** 29n;
  assert.equal(total.toString().length, 69);
  assert.equal(total.toString().slice(0, 4), '1006');
});
