import { useState } from 'react';
import { FACES } from '../core/geometry.js';
import Icon from './icons.jsx';
import { Clock, Dot, IconButton, time } from './parts.jsx';

const STATUS = {
  idle: 'Shuffle to start the timer',
  ready: 'Look it over. The clock starts with your first turn.',
  running: 'Running',
  paused: 'Paused. Your next turn starts it again.',
  done: 'Finished',
  assisted: 'Stopped, because the solver helped',
};

export default function Play({ game, s }) {
  const [picker, setPicker] = useState(false);
  const face = s.selected;
  const name = face === null ? null : FACES[face].color;
  return (
    <div className="play-panel">
      <div className="score">
        <Clock game={game} clock={s.clock} />
        <p className="muted">{STATUS[s.clock.status]}</p>
        <dl>
          <div><dt>Turns</dt><dd className="num">{s.moves}</dd></div>
          <div><dt>Best time</dt><dd className="num">{s.best ? time(s.best.ms) : 'none yet'}</dd></div>
          {s.best && <div><dt>In turns</dt><dd className="num">{s.best.moves}</dd></div>}
        </dl>
      </div>

      <div className="main-actions">
        <button type="button" className="btn primary grow" onClick={() => game.shuffle()}><Icon name="shuffle" />Shuffle</button>
        <button type="button" className="btn" onClick={() => game.reset()}>Reset</button>
      </div>

      <div className={`turner${picker ? ' open' : ''}`}>
        <h2>Turn a face</h2>
        <div className="turn-row">
          <IconButton icon="ccw" label={name ? `Turn ${name} anticlockwise` : 'Turn anticlockwise'} disabled={face === null} onClick={() => game.attempt(face, -1)} />
          <button type="button" className="face-name" aria-expanded={picker} aria-controls="faces" onClick={() => setPicker(!picker)}>
            {face === null ? 'Pick a face' : <><Dot face={face} />{name}</>}
          </button>
          <IconButton icon="cw" label={name ? `Turn ${name} clockwise` : 'Turn clockwise'} disabled={face === null} onClick={() => game.attempt(face, 1)} />
          <IconButton icon="undo" label="Undo" disabled={!s.canUndo} onClick={() => game.undo()} />
          <IconButton icon="redo" label="Redo" disabled={!s.canRedo} onClick={() => game.redoMove()} />
        </div>
        <div id="faces" className="faces" role="group" aria-label="Faces">
          {FACES.map((f, i) => (
            <button key={f.name} type="button" aria-pressed={face === i} onClick={() => { game.select(face === i ? null : i, true); }} aria-label={f.color} title={f.color} style={{ '--c': f.hex }}><span>{f.code}</span></button>
          ))}
        </div>
      </div>

      <p className="hint muted">Drag any sticker the way you want it to move. Drag a centre or the background to look around. Letter keys turn faces: press <kbd>?</kbd> for the list.</p>
    </div>
  );
}
