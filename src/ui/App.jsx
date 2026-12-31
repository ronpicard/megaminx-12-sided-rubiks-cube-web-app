import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { FACES, FACE } from '../core/geometry.js';
import { Game } from '../game.js';
import Icon, { Logo } from './icons.jsx';
import { Clock, Dot, IconButton, time } from './parts.jsx';
import Play from './Play.jsx';
import Solve from './Solve.jsx';
import Learn from './Learn.jsx';

const TABS = [['play', 'Play'], ['solve', 'Solve'], ['learn', 'Learn']];
export const KEYS = { u: 'U', f: 'F', r: 'R', l: 'L', q: 'BL', e: 'BR', z: 'DL', x: 'DR', c: 'DBR', v: 'B', b: 'DBL', d: 'D' };

let embedded = true;
try { embedded = window.self !== window.top; } catch { /* cross-origin parent */ }

export default function App() {
  const [game] = useState(() => new Game());
  const s = useSyncExternalStore(game.subscribe, game.getSnapshot);
  const [tab, setTab] = useState('play');
  const [lesson, setLesson] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [apart, setApart] = useState(false);
  const [help, setHelp] = useState(false);
  const host = useRef(null);

  useEffect(() => {
    let stage = null, live = true;
    Promise.all([import('../scene/Stage.js'), document.fonts?.load('600 20px Outfit').catch(() => {})]).then(([{ Stage }]) => {
      if (!live || !host.current) return;
      stage = new Stage(host.current, game.handlers());
      game.attach(stage);
      if (import.meta.env.DEV || location.hash === '#debug') window.megaminx = { game, stage };
      setReady(true);
    }).catch((error) => { console.warn('3D view could not start', error); if (live) setFailed(true); });
    const save = () => game.save();
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', save);
    return () => { live = false; game.attach(null); stage?.dispose(); window.removeEventListener('pagehide', save); document.removeEventListener('visibilitychange', save); };
  }, [game]);

  const pullApart = useCallback((on, type) => { setApart(on); game.explode(on ? 0.62 : 0, type); }, [game]);
  const go = useCallback((next, at) => {
    if (next !== tab || at !== undefined) {
      pullApart(false);
      if (next !== 'learn' || s.track?.kind !== 'demo') game.leave();
    }
    if (at !== undefined) setLesson(at);
    setTab(next);
  }, [tab, game, pullApart, s.track]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey || help) return;
      const el = e.target instanceof Element ? e.target : document.body;
      if (el.closest('input:not([type=range]), textarea, select')) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') { e.preventDefault(); if (e.shiftKey) game.redoMove(); else game.undo(); return; }
      if (e.ctrlKey || e.metaKey) return;
      if (KEYS[key] && !e.repeat) { game.attempt(game.keyFace(FACE[KEYS[key]]), e.shiftKey ? -1 : 1); e.preventDefault(); return; }
      if (e.key === '?') { setHelp(true); return; }
      if (e.key === 'Escape') { game.select(null); game.dismiss(); return; }
      if (el.closest('button, a, input')) return;
      if (key === ' ' && s.track) { e.preventDefault(); game.play(); return; }
      const way = { arrowleft: [-0.35, 0], arrowright: [0.35, 0], arrowup: [0, -0.35], arrowdown: [0, 0.35] }[key];
      if (way) { e.preventDefault(); game.nudge(...way); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, s.track, help]);

  return (
    <div className={`app tab-${tab}${embedded ? ' embedded' : ''}`}>
      <header>
        <Logo />
        <h1>Megaminx</h1>
        <p>The 12-sided Rubik’s Cube</p>
      </header>

      <main className="stage" aria-label="3D puzzle">
        <div ref={host} className="canvas" role="img" aria-label="Interactive 3D Megaminx. Use the Play panel or keyboard to turn faces." />
        {!ready && !failed && <div className="loading" aria-hidden="true"><Logo /></div>}
        {failed && <p className="failed">This browser could not start WebGL, so the 3D puzzle cannot be drawn.</p>}
        {tab === 'play' && <dl className="hud">
          <div><dt>Time</dt><dd><Clock game={game} clock={s.clock} /></dd></div>
          <div><dt>Turns</dt><dd className="num">{s.moves}</dd></div>
          <div><dt>Best</dt><dd className="num">{s.best ? time(s.best.ms) : 'none'}</dd></div>
        </dl>}
        <div className="tools">
          <IconButton icon="view" label="Reset view" onClick={() => { game.wake(); game.resetView(); }} />
          <IconButton icon="burst" label="Pull the pieces apart" aria-pressed={apart} onClick={() => pullApart(!apart)} />
          <IconButton icon="letters" label="Colour letters" aria-pressed={s.letters} onClick={() => game.setLetters(!s.letters)} />
          <IconButton icon="keys" label="Controls" onClick={() => setHelp(true)} />
        </div>
        <Celebration game={game} s={s} />
        <p className="note" role="status">{s.note?.text}</p>
      </main>

      <nav role="tablist" aria-label="Mode" onKeyDown={(e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const next = TABS[(TABS.findIndex(([id]) => id === tab) + step + 3) % 3][0];
        go(next);
        document.getElementById(`tab-${next}`)?.focus();
      }}>
        {TABS.map(([id, name]) => (
          <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="panel" tabIndex={tab === id ? 0 : -1} onClick={() => go(id)}>{name}</button>
        ))}
      </nav>
      <section id="panel" className="panel" role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab}>
        {tab === 'play' && <Play game={game} s={s} />}
        {tab === 'solve' && <Solve game={game} s={s} openLesson={(i) => go('learn', i)} />}
        {tab === 'learn' && <Learn game={game} s={s} at={lesson} setAt={setLesson} pullApart={pullApart} apart={apart} ready={ready} />}
      </section>
      {help && <Help game={game} close={() => setHelp(false)} />}
    </div>
  );
}

function Celebration({ game, s }) {
  const c = s.celebration;
  if (!c) return null;
  const text = {
    timed: <>You solved it in <b className="num">{time(c.ms ?? 0)}</b> with <b className="num">{c.moves}</b> turns.{c.record && ' That is your best time.'}</>,
    plain: <>All 62 pieces are home, after <b className="num">{c.moves}</b> turns.</>,
    layers: <>Layer by layer, in <b className="num">{c.moves}</b> turns. Every algorithm it used is in Learn.</>,
    rewind: <>Every turn was played back in reverse. Try the layer method next.</>,
  }[c.kind];
  return (
    <div className="celebrate" role="status">
      <div><h2>Solved</h2><p>{text}</p></div>
      <button type="button" className="btn primary" onClick={() => game.shuffle()}><Icon name="shuffle" />Shuffle again</button>
      <IconButton icon="close" label="Close" onClick={() => game.dismiss()} />
    </div>
  );
}

function Help({ game, close }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={close} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }} aria-labelledby="help-title">
      <div className="dialog-head"><h2 id="help-title">Controls</h2><IconButton icon="close" label="Close" onClick={() => ref.current.close()} /></div>
      <ul className="help">
        <li><b>Drag a sticker</b> along the way you want it to go. The layer follows your finger and snaps to the nearest click.</li>
        <li><b>Drag a centre or the background</b> to look around. Pinch or scroll to zoom.</li>
        <li><b>Tap a face</b> to pick it, then use the two turn buttons.</li>
      </ul>
      <h3>Keyboard</h3>
      <p>Letters follow the way you are holding the puzzle right now. Hold <kbd>Shift</kbd> for anticlockwise.</p>
      <div className="keys">
        {Object.entries(KEYS).map(([k, n]) => { const f = game.keyFace(FACE[n]); return <span key={k}><kbd>{k.toUpperCase()}</kbd><Dot face={f} />{FACES[f].color}</span>; })}
      </div>
      <p><kbd>Arrows</kbd> look around, <kbd>Space</kbd> play or pause, <kbd>Ctrl Z</kbd> undo, <kbd>Shift Ctrl Z</kbd> redo.</p>
    </dialog>
  );
}
