import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, PHASES } from '../src/core/solver.js';
import { applyMoves, isPlaced, isSolved, scramble, solved, turn } from '../src/core/puzzle.js';
import { FACE, NEIGHBORS } from '../src/core/geometry.js';

function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

test('layer method solves 60 random scrambles, phases in order, solved parts stay solved', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const start = applyMoves(solved(), scramble(50, rng(seed)));
    const steps = solve(start);
    let s = start, last = 0;
    for (const step of steps) {
      assert.ok(step.phase >= last && PHASES[step.phase] === step.name && step.moves.length);
      if (step.phase > 0) assert.ok(NEIGHBORS[FACE.U].every((g) => isPlaced(s, [FACE.U, g])));
      last = step.phase;
      s = applyMoves(s, step.moves);
    }
    assert.ok(isSolved(s));
    assert.ok(steps.flatMap((x) => x.moves).length < 330);
  }
});

test('trivial states', () => {
  assert.deepEqual(solve(solved()), []);
  for (let f = 0; f < 12; f++) assert.ok(isSolved(applyMoves(turn(solved(), f), solve(turn(solved(), f)).flatMap((x) => x.moves))));
});
