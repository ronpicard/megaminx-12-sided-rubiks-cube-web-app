# Megaminx: the 12-sided Rubik's Cube

A 3D Megaminx you can turn, shuffle and learn to solve in the browser. Live at
https://ronpicard.github.io/megaminx-12-sided-rubiks-cube-web-app/

## Features

- 62 solid pieces (12 centres, 30 edges, 20 corners) cut from a dodecahedron, so turning layers show real depth. Pull them apart to look inside.
- Layers follow your finger and snap to the nearest 72° click.
- Shuffle, undo, redo, timer, turn count and best time. Progress is kept in the browser when storage is allowed.
- Solve in two honest ways. Layer by layer works out a beginner's method for the current state, about 225 turns. Rewind plays the recorded turns backwards.
- Guide me lets you make each turn yourself, with an arrow and feedback.
- Ten lessons with demos you can scrub, step through or try by hand.
- Optional colour letters on every sticker.

## Controls

| Action | Mouse or touch | Keyboard |
| --- | --- | --- |
| Turn a layer | Drag a corner or edge sticker | U F R L, Q E (back left, back right), Z X C V B (lower ring), D. Shift reverses. |
| Turn a chosen face | Tap it, then use the turn buttons | |
| Look around | Drag a centre or the background | Arrow keys |
| Zoom | Pinch or scroll | |
| Play or pause a sequence | Play button | Space |
| Undo, redo | Buttons | Ctrl or Cmd Z, with Shift to redo |
| Controls list | Keyboard icon | ? |

Letter keys follow the way the puzzle is being held.

## Run, test, deploy

Needs Node 22 or later.

```sh
npm install
npm run dev
npm test
npm run deploy   # builds, then publishes dist to the gh-pages branch
```

## Code

- `src/core` is the puzzle: geometry, state, solver and lessons. It has no DOM or three.js, and the tests in `test/` cover it, including every claim the lessons make.
- `src/scene` builds the pieces and handles rendering and gestures with three.js, loaded as a separate chunk.
- `src/game.js` holds the rules, timer and playback. `src/ui` is React.
