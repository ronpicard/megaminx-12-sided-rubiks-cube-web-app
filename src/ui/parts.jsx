import { useEffect, useRef } from 'react';
import { FACES } from '../core/geometry.js';
import { SPEEDS } from '../game.js';
import Icon from './icons.jsx';

export function Dot({ face }) {
  return <i className="dot" style={{ background: FACES[face].hex }} aria-hidden="true" />;
}
export const clicks = (amount) => `${amount > 0 ? 'clockwise' : 'anticlockwise'}${Math.abs(amount) === 2 ? ', two clicks' : ''}`;

export function IconButton({ icon, label, ...rest }) {
  return <button type="button" className="icon-btn" aria-label={label} title={label} {...rest}><Icon name={icon} /></button>;
}

export const time = (ms) => {
  const s = ms / 1000, m = Math.floor(s / 60);
  return `${m}:${(s - m * 60 < 10 ? '0' : '') + (Math.floor((s - m * 60) * 10) / 10).toFixed(1)}`;
};
/** Writes straight to the DOM ten times a second instead of re-rendering React. */
export function Clock({ game, clock }) {
  const ref = useRef(null);
  useEffect(() => {
    const draw = () => { if (ref.current) ref.current.textContent = time(game.elapsed()); };
    draw();
    if (clock.status !== 'running') return undefined;
    const id = setInterval(draw, 100);
    return () => clearInterval(id);
  }, [game, clock]);
  return <span ref={ref} className="clock" role="timer" aria-live="off" />;
}

/** Move chips. `text` shows notation, otherwise the turn direction. */
export function Moves({ moves, index, offset = 0, onPick, split }) {
  const now = useRef(null);
  useEffect(() => { // keep the current chip in view without scrolling the page
    const el = now.current, box = el?.parentElement;
    if (box && box.scrollHeight > box.clientHeight) box.scrollTop = el.offsetTop - box.clientHeight / 2;
    if (box && box.scrollWidth > box.clientWidth) box.scrollLeft = el.offsetLeft - box.clientWidth / 2;
  }, [index]);
  return (
    <ol className="moves" aria-label="Moves">
      {moves.map((m, i) => {
        const at = i + offset, state = at < index ? 'done' : at === index ? 'now' : '';
        const mark = (Math.abs(m.amount) === 2 ? '2' : '') + (m.amount < 0 ? '′' : '');
        return (
          <li key={at} ref={state === 'now' ? now : null} className={split === i && i ? 'split' : ''}>
            <button type="button" className={`move ${state}`} aria-current={state === 'now' ? 'step' : undefined} onClick={() => onPick(at)} aria-label={`${FACES[m.face].color} ${clicks(m.amount)}`}>
              <Dot face={m.face} />{m.token ? m.token.replace(/[2']/g, '') + mark : <>{FACES[m.face].code}{mark}</>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function Transport({ game, track }) {
  const total = track.moves.length, at = track.goal ?? track.index;
  const speed = SPEEDS[(SPEEDS.indexOf(track.speed) + 1) % SPEEDS.length];
  return (
    <div className="transport">
      <div className="transport-row">
        <IconButton icon="restart" label="Restart" onClick={() => game.seek(0)} disabled={!track.index} />
        <IconButton icon="back" label="Step back" onClick={() => game.seek(at - 1)} disabled={!at} />
        <button type="button" className="play" onClick={() => game.play()} aria-label={track.playing ? 'Pause' : 'Play'} title="Space"><Icon name={track.playing ? 'pause' : 'play'} size={24} /></button>
        <IconButton icon="next" label="Step forward" onClick={() => game.seek(at + 1)} disabled={at >= total} />
        <button type="button" className="icon-btn speed" onClick={() => game.setSpeed(speed)} aria-label={`Speed ${track.speed} times. Change to ${speed}.`}>{track.speed}×</button>
      </div>
      <input type="range" min="0" max={total} value={at} onChange={(e) => game.seek(Number(e.target.value))} aria-label="Position" aria-valuetext={`Turn ${at} of ${total}`} style={{ '--fill': `${(at / total) * 100}%` }} />
      <div className="count num">{at} / {total}</div>
    </div>
  );
}

/** What to turn next, in words, plus feedback. Shared by lessons and the solver. */
export function Coach({ game, track }) {
  const m = track.moves[track.index];
  return (
    <div className={`coach ${track.feedback ? (track.feedback.ok ? 'ok' : 'wrong') : ''}`}>
      <p className="coach-move">
        {m ? <><Dot face={m.face} /><span>Turn <b>{FACES[m.face].color}</b> {clicks(m.amount)}</span></> : 'Sequence finished.'}
      </p>
      <p className="coach-note" role="status">{track.feedback?.text ?? 'Drag a sticker, or use these buttons.'}</p>
      {m && <div className="coach-row">
        {[-1, 1].map((way) => <button key={way} type="button" className="btn small" onClick={() => game.attempt(m.face, way)} aria-label={`Turn ${FACES[m.face].color} ${clicks(way)}`}><Icon name={way > 0 ? 'cw' : 'ccw'} size={18} /></button>)}
        <button type="button" className="btn small grow" onClick={() => game.assist()}>Do it for me</button>
      </div>}
    </div>
  );
}
