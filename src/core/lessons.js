// The solving guide. Every demo starts from inverse(algorithm) applied to a solved
// puzzle, so playing it really does what the text says. test/lessons.test.js checks
// each claim (what is wrong before, what is fixed after, what never moves).
import { FACE, NEIGHBORS, CORNERS, EDGES, hold } from './geometry.js';
import { PIECES, applyMoves, inverse, parse, solved } from './puzzle.js';
import { ALG } from './solver.js';

const f = (...names) => names.map((n) => FACE[n]);
const top = FACE.U, gray = FACE.D;
const whiteStar = NEIGHBORS[top].map((g) => [top, g]);
const firstLayer = [...whiteStar, ...CORNERS.filter((c) => c.includes(top))];
const firstBand = [...firstLayer, ...EDGES.filter((e) => e.every((x) => NEIGHBORS[top].includes(x)))];
const notGray = [...CORNERS, ...EDGES].filter((p) => !p.includes(gray));
const grayStar = NEIGHBORS[gray].map((g) => [gray, g]);
const grayCorners = CORNERS.filter((c) => c.includes(gray));
const grayUp = hold(gray, FACE.DR);

export const LESSONS = [
  {
    id: 'pieces', title: 'Meet the pieces', short: 'Pieces',
    text: ['A Megaminx has 62 visible parts: 12 centres, 30 edges and 20 corners. They hide only one trick: a centre never leaves its face, so the centre tells you what colour that face will be.',
      'Edges carry two colours and only fit edge slots. Corners carry three and only fit corner slots. You solve pieces, not stickers.'],
    pieces: true,
  },
  {
    id: 'notation', title: 'Read the moves', short: 'Notation',
    text: ['Letters name faces as you hold the puzzle: U is up, F front, L and R left and right, BL and BR behind them. DL and DR are the two lower front faces and D is the bottom.',
      'A plain letter means one click (72°) clockwise as you look straight at that face. A prime mark (R′) means anticlockwise. A 2 means two clicks. Five clicks bring a face full circle.'],
    demos: [{ name: 'R, back, then twice', alg: "R R' R2 R2'", focus: 'all' }],
    tip: 'Each move chip shows the colour of the face it turns, so you can follow along before the letters stick.',
  },
  {
    id: 'star', title: 'Build the white star', short: 'White star', phase: 0,
    text: ['Bring the five white edges around the white centre. Each edge must also match the side face it touches, not only the white.',
      'If white points sideways, turning the front face lifts the edge straight in. If white points at you, turn the empty slot out of the way, kick the edge up from the right, then turn back.'],
    demos: [
      { name: 'White faces sideways', alg: "F'", focus: [f('U', 'F')], keep: whiteStar },
      { name: 'White faces you', alg: "U' R U", focus: [f('U', 'F')], keep: whiteStar },
    ],
    tip: 'White-green belongs between white and green. Check the side colour before you call the star done.',
  },
  {
    id: 'corners', title: 'Drop in the white corners', short: 'White corners', phase: 1,
    text: ['Park a white corner directly below its slot, with white facing right. Then lift, slide, drop: the right face swings down, the face below carries the corner across, and the right face swings back up.',
      'This three-turn trigger returns everything else in the white layer to where it was.'],
    demos: [{ name: 'Lift, slide, drop', alg: "R' DR' R", focus: [f('U', 'F', 'R')], keep: firstLayer }],
    tip: 'If white faces another way, repeat a trigger to knock the corner out and it comes back turned differently.',
  },
  {
    id: 'pairs', title: 'Pair a corner with its edge', short: 'Pairs', phase: 1,
    text: ['Below each white corner sits an edge with two of the same colours. Placing both together is faster than one at a time; speedcubers call it F2L, first two layers.',
      'First four turns: bring the corner and edge together so both colours line up. Last three turns: insert the finished pair with one trigger.'],
    demos: [{ name: 'Pair up, then insert', alg: `R' DR2 R DR' ${ALG.trigger}`, focus: [f('U', 'F', 'R'), f('F', 'R')], keep: firstBand, split: 4 }],
    tip: 'Turn DR freely while pairing. It holds nothing you have solved yet.',
  },
  {
    id: 'bands', title: 'Work down the bands', short: 'Bands', phase: 2,
    text: ['Nothing new here. The same trigger works in every slot: turn one face of the slot, slide a face that has nothing solved on it, turn back.',
      'Fill the middle ring first, then the pairs between the lower faces. This is the last kind of slot, where the gray face is the only one left to slide.'],
    demos: [{ name: 'Same moves, one band lower', alg: "DR' D2 DR D' DR' D DR", focus: [f('F', 'DR', 'DL'), f('DR', 'DL')], keep: notGray, split: 4, view: 'low' }],
    tip: 'Piece in the right slot but flipped? Insert anything there to push it out, then place it properly.',
  },
  {
    id: 'orient', title: 'Make the gray star', short: 'Gray star', phase: 4,
    text: ['Turn the puzzle so gray is up. Each run of this algorithm flips two gray edges. Wrong edges always come in twos or fours, so run it once or twice.',
      'Hold the wrong pair as shown. Neighbours need the second version, with R and U swapped.'],
    demos: [
      { name: 'Wrong pair apart', alg: ALG.flip, held: grayUp, focus: grayStar, bad: ['F', 'BR'] },
      { name: 'Wrong pair touching', alg: ALG.flipAdjacent, held: grayUp, focus: grayStar, bad: ['F', 'R'] },
    ],
    tip: 'The gray corners move around meanwhile. Ignore them until the last two steps.',
  },
  {
    id: 'cycle', title: 'Send gray edges home', short: 'Gray edges', phase: 5,
    text: ['Turn U until two neighbouring edges match their side faces, and hold those at front and left. This algorithm moves the other three in a circle and keeps gray facing up.',
      'One or two runs finish the job. If no two neighbours match, run it once from anywhere and look again.'],
    demos: [{ name: 'Three-edge cycle', alg: ALG.edgeCycle, held: grayUp, focus: grayStar }],
    tip: 'The rhythm is worth learning by hand: R U R′, U, R U2′ R′.',
  },
  {
    id: 'place', title: 'Place the gray corners', short: 'Place corners', phase: 6,
    text: ['Now look only at which three colours each gray corner has, not which way it is twisted. This algorithm moves the three corners along the front and leaves the other two, and all edges, alone.',
      'Repeat from different sides until every corner sits between its own three faces.'],
    demos: [{ name: 'Three-corner cycle', alg: ALG.cornerCycle, held: grayUp, focus: grayCorners }],
    tip: 'Left and right hands take turns: R′ U L U′, then R U L′ U′.',
  },
  {
    id: 'twist', title: 'Twist the last corners', short: 'Twist corners', phase: 7,
    text: ['Hold a wrong corner at front right. Repeat R′ DR′ R DR in pairs until gray faces up. Then turn only U to bring the next wrong corner to the same spot and go again.',
      'The rest of the puzzle looks broken while you work. It comes back once the last corner is right, so never turn the whole puzzle halfway.'],
    demos: [{ name: 'Two corners, one after the other', alg: `${ALG.twist} ${ALG.twist} U ${Array(4).fill(ALG.twist).join(' ')} U'`, held: grayUp, focus: grayCorners }],
    tip: 'Each corner takes two or four rounds of the four turns.',
  },
];

export const lessonForPhase = (phase) => LESSONS.find((l) => l.phase === phase) ?? LESSONS.find((l) => l.id === 'bands');

export function demoState(demo) {
  const moves = parse(demo.alg, demo.held);
  return { moves, start: applyMoves(solved(), inverse(moves)) };
}

/** Piece ids to keep bright; everything else is dimmed so the change stands out. */
export function litPieces(demo) {
  if (demo.focus === 'all') return null;
  const wanted = [...demo.focus, ...(demo.keep ?? [])].map((p) => [...p].sort((a, b) => a - b).join());
  return new Set(PIECES.flatMap((p, i) => (p.type === 'center' || wanted.includes([...p.faces].sort((a, b) => a - b).join()) ? [i] : [])));
}
