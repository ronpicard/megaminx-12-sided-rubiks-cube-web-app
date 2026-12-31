import { simplify } from '../core/puzzle.js';
import { PHASES } from '../core/solver.js';
import { LESSONS, lessonForPhase } from '../core/lessons.js';
import Icon from './icons.jsx';
import { Coach, Moves, Transport } from './parts.jsx';

export default function Solve({ game, s, openLesson }) {
  const t = s.track && s.track.kind !== 'demo' ? s.track : null;
  if (t) return <Active game={game} t={t} openLesson={openLesson} />;
  if (s.solved) return (
    <div className="solve">
      <h2>Nothing to solve yet</h2>
      <p>Shuffle the puzzle and this page will take it apart stage by stage, using moves a person can learn.</p>
      <button type="button" className="btn primary" onClick={() => game.shuffle()}><Icon name="shuffle" />Shuffle</button>
    </div>
  );
  const back = simplify(game.history).length;
  return (
    <div className="solve">
      <div className="choice">
        <h2>Layer by layer</h2>
        <p>A beginner’s method worked out for your puzzle: white star, three bands, then the gray face. Usually around 225 turns. That is far from the shortest route, but you can follow every step.</p>
        <div className="main-actions">
          <button type="button" className="btn primary" disabled={s.busy} onClick={() => game.solveWith('layers')}><Icon name="play" />Watch</button>
          <button type="button" className="btn" disabled={s.busy} onClick={() => game.solveWith('layers', true)}><Icon name="hand" />Guide me</button>
        </div>
      </div>
      <div className="choice">
        <h2>Rewind</h2>
        <p>Plays every turn made so far backwards, {back} in all. It works because the app remembers the shuffle, so it is not a way to solve a real one.</p>
        <div className="main-actions">
          <button type="button" className="btn" disabled={s.busy} onClick={() => game.solveWith('rewind')}><Icon name="play" />Watch</button>
          <button type="button" className="btn" disabled={s.busy} onClick={() => game.solveWith('rewind', true)}><Icon name="hand" />Guide me</button>
        </div>
      </div>
    </div>
  );
}

function Active({ game, t, openLesson }) {
  const step = t.step, layers = t.kind === 'layers';
  const first = layers ? t.moves.findIndex((m) => m.step === step.index) : 0;
  const mine = layers ? t.moves.filter((m) => m.step === step.index) : t.moves;
  const lesson = layers ? lessonForPhase(step.phase) : null;
  return (
    <div className={`solve active${t.guided ? ' guided' : ''}`}>
      <div className="panel-head">
        <h2>{layers ? step.name : 'Rewind'}</h2>
        <button type="button" className="link" onClick={() => game.leave()}>Stop here</button>
      </div>
      {layers && <ol className="phases" aria-label="Stages">
        {PHASES.map((name, i) => {
          const from = t.moves.findIndex((m) => t.steps[m.step].phase === i), size = t.moves.filter((m) => t.steps[m.step].phase === i).length;
          const fill = !size ? (i < step.phase ? 1 : 0) : Math.max(0, Math.min(1, (t.index - from) / size));
          return <li key={name} title={name} aria-current={i === step.phase ? 'step' : undefined}><span style={{ transform: `scaleX(${fill})` }} /></li>;
        })}
      </ol>}
      <p className="step-text">{layers ? step.text : 'Undoing the recorded turns, newest first.'}</p>
      <Moves key={layers ? step.index : 'all'} moves={mine} offset={first} index={t.index} onPick={(i) => game.seek(i)} />
      {t.guided ? <Coach game={game} track={t} /> : <Transport game={game} track={t} />}
      <div className="main-actions">
        <button type="button" className="btn small" onClick={() => (t.guided ? game.play(true) : game.guide(true))}><Icon name={t.guided ? 'play' : 'hand'} size={18} />{t.guided ? 'Watch instead' : 'Let me do it'}</button>
        {lesson && <button type="button" className="link" onClick={() => openLesson(LESSONS.indexOf(lesson))}>Lesson: {lesson.short}</button>}
      </div>
    </div>
  );
}
