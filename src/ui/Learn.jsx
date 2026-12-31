import { useEffect, useRef, useState } from 'react';
import { LESSONS } from '../core/lessons.js';
import { FACES, FACE } from '../core/geometry.js';
import Icon from './icons.jsx';
import { Coach, Dot, Moves, Transport } from './parts.jsx';

const KINDS = [[1, '12 centres', 'One colour each. They spin in place and never leave.'], [2, '30 edges', 'Two colours each. They sit between two faces.'], [3, '20 corners', 'Three colours each. They sit where three faces meet.']];

export default function Learn({ game, s, at, setAt, pullApart, apart, ready }) {
  const lesson = LESSONS[at];
  const [which, setWhich] = useState(0);
  const [kind, setKind] = useState(0);
  const strip = useRef(null), body = useRef(null);
  const t = s.track?.kind === 'demo' ? s.track : null;

  useEffect(() => { // start each lesson in motion
    setWhich(0); setKind(0);
    if (!ready) return;
    if (lesson.demos) { pullApart(false); game.demo(lesson, 0); } else { game.leave(); pullApart(true); }
    const el = strip.current?.children[at];
    if (el) strip.current.scrollTo({ left: el.offsetLeft - strip.current.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
    body.current?.parentElement.scrollTo({ top: 0 });
  }, [at, ready, lesson, game, pullApart]);

  const pick = (i) => { setWhich(i); game.demo(lesson, i); };
  const show = (n) => { const next = kind === n ? 0 : n; setKind(next); pullApart(true, next); };

  return (
    <div className="learn" ref={body}>
      <div className="lesson-strip" ref={strip} role="group" aria-label="Lessons">
        {LESSONS.map((l, i) => <button key={l.id} type="button" aria-current={i === at ? 'true' : undefined} onClick={() => setAt(i)}><span className="num">{i + 1}</span>{l.short}</button>)}
      </div>
      <h2>{lesson.title}</h2>

      {lesson.pieces && <>
        <div className="kinds">
          {KINDS.map(([n, name]) => <button key={n} type="button" className="btn small" aria-pressed={kind === n} onClick={() => show(n)}>{name}</button>)}
        </div>
        <p className="kind-text" role="status">{kind ? KINDS.find((k) => k[0] === kind)[2] : 'Pick a kind to light it up.'}</p>
      </>}

      {t && <div className="demo">
        {lesson.demos.length > 1 && <div className="variants" role="group" aria-label="Case">
          {lesson.demos.map((d, i) => <button key={d.name} type="button" aria-pressed={which === i} onClick={() => pick(i)}>{d.name}</button>)}
        </div>}
        <Moves key={`${lesson.id}${which}`} moves={t.moves} index={t.index} split={t.split} onPick={(i) => game.seek(i)} />
        {t.guided ? <Coach game={game} track={t} /> : <Transport game={game} track={t} />}
        <button type="button" className="btn small try" onClick={() => (t.guided ? game.play(true) : game.guide(true))}><Icon name={t.guided ? 'play' : 'hand'} size={18} />{t.guided ? 'Watch the demo' : 'Try it yourself'}</button>
      </div>}

      <div className="prose">
        {lesson.text.map((p) => <p key={p.slice(0, 20)}>{p}</p>)}
        {lesson.tip && <p className="tip"><b>Tip.</b> {lesson.tip}</p>}
        {lesson.id === 'notation' && <ul className="legend">{FACES.map((f) => <li key={f.name}><Dot face={FACE[f.name]} /><b>{f.name}</b> {f.color}</li>)}</ul>}
        {lesson.pieces && <p className="muted">They can be arranged in about 1.01 × 10⁶⁸ ways, yet one method solves every one of them. The next nine lessons are that method.</p>}
        {at === LESSONS.length - 1 && <p>That is the whole method. Shuffle, open Solve, and choose “Guide me” to use it on a real scramble.</p>}
      </div>
      <div className="pager">
        <button type="button" className="btn small" disabled={!at} onClick={() => setAt(at - 1)}><Icon name="left" size={18} />Back</button>
        <span className="muted num">{at + 1} of {LESSONS.length}</span>
        <button type="button" className="btn small" disabled={at === LESSONS.length - 1} onClick={() => setAt(at + 1)}>Next<Icon name="right" size={18} /></button>
      </div>
      {apart && lesson.pieces && <p className="muted small-print">Drag to look around. Layers turn again once the pieces are back together.</p>}
    </div>
  );
}
