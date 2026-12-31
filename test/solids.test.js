import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECES } from '../src/core/puzzle.js';
import { FACES, NORMALS, cross, dot, add } from '../src/core/geometry.js';
import { pieceMesh, coreMesh, letterMesh, CUT } from '../src/scene/solids.js';

const palette = FACES.map((_, i) => [i / 12, 0, 0]);
const at = (m, i) => m.position.slice(i * 3, i * 3 + 3);

function volumeAndWinding(m) {
  let volume = 0;
  for (let t = 0; t < m.index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(m, m.index[t + k]));
    const face = cross(add(b, a, -1), add(c, a, -1));
    if (m.finish[m.index[t]] === 0) volume += dot(a, cross(b, c)) / 6; // stickers are open shells
    if (Math.hypot(...face) < 1e-9) continue;
    const n = m.normal.slice(m.index[t] * 3, m.index[t] * 3 + 3);
    assert.ok(dot(face, n) > 0, 'triangle faces outward');
  }
  return volume;
}

test('every cubie is a real outward-facing solid inside its own layers', () => {
  for (const p of PIECES) {
    const m = pieceMesh(p, palette, [0, 0, 0]);
    assert.ok(m.position.every(Number.isFinite) && m.normal.every(Number.isFinite));
    assert.ok(volumeAndWinding(m) > 0.004, p.type);
    for (let i = 0; i < m.position.length / 3; i++) for (const f of p.faces) {
      const h = dot(at(m, i), NORMALS[f]);
      assert.ok(h > CUT && h < 1.02);
    }
  }
});

test('blocks plus core fill the dodecahedron without overlapping', () => {
  const total = PIECES.reduce((v, p) => v + volumeAndWinding(pieceMesh({ ...p }, palette, [0, 0, 0])), 0) + volumeAndWinding(coreMesh([0, 0, 0]));
  const edge = 1 / 1.113516364;
  const full = ((15 + 7 * Math.sqrt(5)) / 4) * edge ** 3;
  assert.ok(total < full * 1.01 && total > full * 0.9, `${total} of ${full}`);
});

test('letters: one quad per sticker', () => {
  for (const p of PIECES) assert.equal(letterMesh(p).index.length, 6 * p.faces.length);
});
