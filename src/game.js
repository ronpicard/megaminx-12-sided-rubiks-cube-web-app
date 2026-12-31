// Game rules around the puzzle model: turns, undo, timer, solving and lessons.
// React reads snapshots through subscribe/getSnapshot; the 3D stage is optional
// so everything here also works before three.js has loaded.
import { FACES, FACE, hold } from './core/geometry.js';
import { applyMoves, inverse, isSolved, scramble, simplify, solved, turn, fifths } from './core/puzzle.js';
import { solve } from './core/solver.js';
import { demoState, litPieces } from './core/lessons.js';
import { read, write } from './storage.js';

export const SPEEDS = [0.5, 1, 2, 4];
const VIEWS = { front: [0, 14], low: [-4, -46], std: [-36, 8] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Game {
  constructor() {
    this.stage = null;
    this.listeners = new Set();
    this.state = solved();
    this.history = []; this.redo = []; this.floor = 0; // turns below `floor` belong to the shuffle
    this.selected = null;
    this.clock = { status: 'idle', from: 0, total: 0 }; // idle, ready, running, paused, done, assisted
    this.track = null; this.saved = null;
    this.busy = false; this.queue = [];
    this.celebration = null; this.note = null;
    this.best = read('best', null);
    this.letters = read('letters', false) === true;
    this.fresh = true;
    this.run = 0;
    this.restore();
    this.snapshot = this.view();
  }

  /* ---------- plumbing ---------- */
  subscribe = (fn) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  getSnapshot = () => this.snapshot;
  emit() { this.snapshot = this.view(); this.listeners.forEach((fn) => fn()); }
  view() {
    const t = this.track;
    return {
      selected: this.selected, busy: this.busy, letters: this.letters, best: this.best,
      moves: this.clock.status === 'done' ? this.lastMoves : Math.max(0, this.history.length - this.floor), clock: this.clock,
      canUndo: !t && this.history.length > this.floor, canRedo: !t && this.redo.length > 0,
      solved: isSolved(this.state), shuffled: this.floor > 0, celebration: this.celebration, note: this.note,
      track: t && { ...t, step: t.steps?.[t.moves[Math.min(t.index, t.moves.length - 1)]?.step] ?? null },
    };
  }

  attach(stage) {
    this.stage = stage;
    if (!stage) return;
    stage.setPlacements(this.state);
    stage.setLetters(this.letters);
    if (this.fresh && isSolved(this.state)) {
      stage.idle = true;
      if (!stage.reduced) { stage.setExplode(1.5, true); stage.setExplode(0); }
      this.showreel();
    }
  }
  handlers() {
    return {
      canTurn: () => !this.loading && (!this.busy || !!this.track),
      onGrab: () => { if (this.track) this.guide(true); },
      onTouch: () => this.wake(),
      onTurn: (face, amount) => this.attempt(face, amount, 130),
      onTap: (face) => this.select(face === this.selected ? null : face),
    };
  }
  /** Until someone touches it, layers spin full circles: the puzzle stays solved but alive. */
  async showreel() {
    const id = (this.reel = {});
    await wait(2000);
    for (let i = 0; this.reel === id && this.stage && !this.stage.reduced; i++) {
      const face = [FACE.F, FACE.U, FACE.R, FACE.L, FACE.DR][i % 5];
      if (!document.hidden) {
        await this.stage.turn(face, i % 2 ? -5 : 5, 3200);
        if (this.reel !== id) return;
        this.stage.twist = null; this.stage.pose();
      }
      await wait(900);
    }
  }
  wake() {
    if (this.stage) this.stage.idle = false;
    if (!this.fresh) return;
    this.fresh = false; this.reel = null;
    if (this.stage) { this.stage.finish(); this.stage.twist = null; this.stage.pose(); }
  }
  say(text) {
    this.note = text ? { text, id: Math.random() } : null;
    this.emit();
    clearTimeout(this.noteTimer);
    if (text) this.noteTimer = setTimeout(() => { this.note = null; this.emit(); }, 2600);
  }

  /* ---------- single turns ---------- */
  /** Animate and commit one turn. Everything that changes the puzzle goes through here. */
  async perform(face, amount, ms = 240) {
    this.busy = true;
    const id = this.run;
    await this.stage?.turn(face, amount, ms * (Math.abs(amount) > 1 ? 1.4 : 1));
    if (id !== this.run) return false;
    this.state = turn(this.state, face, amount);
    if (this.stage) { this.stage.twist = null; this.stage.setPlacements(this.state); }
    this.busy = false;
    return true;
  }

  /** A turn made by the person: free play, or their answer in guided mode. */
  async attempt(face, amount, ms = 240) {
    this.wake();
    if (this.track) { this.guide(true); return this.answer(face, amount, ms); }
    if (this.busy) { if (!this.loading && this.queue.length < 6) this.queue.push([face, amount]); return; }
    const raw = amount;
    amount = fifths(raw); // four clicks one way is recorded as one click back
    const wasSolved = isSolved(this.state);
    if (this.clock.status === 'done') this.clock = { status: 'idle', from: 0, total: 0 };
    if (this.clock.status === 'ready' || this.clock.status === 'paused') this.startClock();
    if (!(await this.perform(face, raw, ms))) return;
    if (amount) { this.history.push({ face, amount }); this.redo = []; }
    if (!wasSolved && isSolved(this.state)) this.finished();
    this.commit();
    const next = this.queue.shift();
    if (next) this.attempt(...next, 150);
  }
  commit() { this.save(); this.emit(); }

  async undo() {
    if (this.track || this.busy || this.history.length <= this.floor) return;
    this.wake();
    const m = this.history.pop();
    this.redo.push(m);
    await this.perform(m.face, -m.amount, 180);
    this.commit();
  }
  async redoMove() {
    if (this.track || this.busy || !this.redo.length) return;
    const m = this.redo.pop(), wasSolved = isSolved(this.state);
    await this.perform(m.face, m.amount, 180);
    this.history.push(m);
    if (!wasSolved && isSolved(this.state)) this.finished();
    this.commit();
  }

  select(face, reveal = false) {
    this.selected = face;
    this.stage?.select(face);
    if (reveal && face !== null) { this.wake(); this.stage?.reveal(face); }
    this.emit();
  }

  /* ---------- clock and finish ---------- */
  elapsed() { return this.clock.total + (this.clock.status === 'running' ? performance.now() - this.clock.from : 0); }
  startClock() { this.clock = { status: 'running', from: performance.now(), total: this.clock.total }; }
  stopClock(status) { this.clock = { status, from: 0, total: this.elapsed() }; }

  finished() {
    const timed = this.clock.status === 'running';
    if (timed) this.stopClock('done');
    const ms = this.clock.total, moves = this.history.length - this.floor;
    this.lastMoves = moves;
    const record = timed && (!this.best || ms < this.best.ms);
    if (record) { this.best = { ms, moves }; write('best', this.best); }
    this.celebration = { kind: timed ? 'timed' : 'plain', ms, moves, record };
    this.history = []; this.redo = []; this.floor = 0;
    this.select(null);
    this.stage?.celebrate();
  }
  dismiss() { this.celebration = null; this.emit(); }

  /* ---------- shuffle and reset ---------- */
  async shuffle() {
    this.leave(false); this.wake();
    const id = ++this.run;
    this.busy = this.loading = true; this.celebration = null; this.queue = [];
    this.select(null);
    this.stage?.finish();
    const moves = scramble(50);
    this.history = [...moves]; this.redo = []; this.floor = moves.length;
    this.clock = { status: 'idle', from: 0, total: 0 };
    if (!isSolved(this.state)) { this.state = solved(); await this.stage?.morph(this.state, 450); }
    this.emit();
    if (this.stage && !this.stage.reduced && !document.hidden) for (const m of moves) {
      if (id !== this.run) return;
      await this.stage.turn(m.face, m.amount, 46);
      if (id !== this.run) return;
      this.state = turn(this.state, m.face, m.amount);
      this.stage.twist = null; this.stage.setPlacements(this.state);
    }
    if (id !== this.run) return;
    this.state = applyMoves(solved(), moves);
    this.stage?.setPlacements(this.state);
    this.busy = this.loading = false;
    this.clock.status = 'ready';
    this.commit();
  }
  async reset() {
    this.leave(false); this.wake();
    this.run++; this.queue = [];
    this.stage?.finish();
    this.state = solved(); this.history = []; this.redo = []; this.floor = 0;
    this.clock = { status: 'idle', from: 0, total: 0 };
    this.celebration = null; this.busy = this.loading = false;
    this.select(null);
    this.resetView();
    this.commit();
    await this.stage?.morph(this.state);
  }
  viewFor(held, name = 'std') { return this.stage && this.stage.constructor.viewQuat(held, ...VIEWS[name]); }
  /** Keyboard letters follow the current hold, so R is always the face on the right. */
  keyFace(face) { return this.stage && !this.fresh ? this.stage.currentHold().map[face] : face; }
  nudge(dx, dy) { this.wake(); this.stage?.nudge(dx, dy); }
  resetView() { if (this.stage) { this.stage.look(this.viewFor()); this.stage.setZoom(1); } }

  /* ---------- tracks: demos, layer solve, rewind ---------- */
  open(track) {
    this.wake();
    this.run++; this.queue = []; this.busy = this.loading = this.waiting = false; this.celebration = null;
    this.stage?.finish();
    if (this.stage) this.stage.twist = null;
    this.track = { index: 0, goal: null, playing: false, guided: false, feedback: null, speed: read('speed', 1), ...track };
    this.select(null);
  }
  /** kind: 'layers' (a real method) or 'rewind' (undo everything that was done). */
  solveWith(kind, guided = false) {
    if (this.track?.kind === 'demo') this.leave(false);
    this.track = null;
    if (isSolved(this.state)) { this.say('Already solved. Shuffle first.'); return; }
    if (this.busy) { this.run++; this.busy = false; this.stage?.finish(); if (this.stage) { this.stage.twist = null; this.stage.setPlacements(this.state); } }
    let moves, steps = null;
    if (kind === 'rewind') moves = inverse(simplify(this.history));
    else {
      steps = solve(this.state).map(({ moves: m, ...s }, i) => ({ ...s, index: i, size: m.length, m }));
      moves = steps.flatMap((s) => s.m.map((m) => ({ ...m, step: s.index })));
    }
    if (this.clock.status !== 'idle') this.stopClock('assisted');
    this.open({ kind, moves, steps });
    if (kind === 'layers') this.stage?.look(this.viewFor());
    this.emit();
    if (guided) this.guide(true); else this.play(true);
  }
  demo(lesson, which = 0, autoplay = true) {
    const demo = lesson.demos[which], { moves, start } = demoState(demo);
    if (this.track?.kind !== 'demo') {
      if (this.track) this.leave(false);
      if (this.clock.status === 'running') this.stopClock('paused');
      this.settle();
      this.saved = { state: this.state };
    }
    this.open({ kind: 'demo', lesson: lesson.id, which, moves, split: demo.split ?? null, name: demo.name });
    this.state = start;
    this.stage?.setLit(litPieces(demo));
    this.stage?.look(this.viewFor(demo.held ?? undefined, lesson.id === 'place' ? 'front' : demo.view ?? 'std'));
    const id = this.run;
    this.emit();
    this.busy = this.loading = true;
    Promise.resolve(this.stage?.morph(start)).then(() => wait(350)).then(() => {
      if (id !== this.run) return;
      this.busy = this.loading = false;
      if (autoplay) this.play(true); else this.pump();
    });
  }
  /** Leave the current track. Demos put the person's own puzzle back. */
  leave(animate = true) {
    const t = this.track;
    if (!t) return;
    this.run++; this.busy = this.loading = this.waiting = false;
    this.stage?.finish();
    this.track = null;
    if (this.stage) this.stage.twist = null;
    this.stage?.showArrow(null);
    this.stage?.setLit(null);
    if (t.kind === 'demo' && this.saved) {
      this.state = this.saved.state; this.saved = null;
      if (animate) { this.stage?.look(this.viewFor()); this.stage?.morph(this.state); } else this.stage?.setPlacements(this.state);
    } else this.stage?.setPlacements(this.state);
    if (isSolved(this.state)) { this.history = []; this.redo = []; this.floor = 0; }
    this.commit();
  }
  /** Stop any half-finished turn, dropping it. */
  settle() {
    this.run++; this.busy = this.loading = false; this.queue = [];
    this.stage?.finish();
    if (this.stage) { this.stage.twist = null; this.stage.setPlacements(this.state); }
  }

  patch(p) { this.track = { ...this.track, ...p }; this.emit(); }
  play(on = !this.track?.playing) {
    if (!this.track) return;
    if (on && this.track.index >= this.track.moves.length) return this.replay();
    this.patch({ playing: on, goal: null, guided: on ? false : this.track.guided });
    this.pump();
  }
  async replay() { this.patch({ playing: false }); this.seek(0); this.track.resume = true; }
  seek(index) {
    if (!this.track) return;
    this.patch({ goal: Math.max(0, Math.min(this.track.moves.length, index)), playing: false });
    this.pump();
  }
  setSpeed(speed) { write('speed', speed); if (this.track) this.patch({ speed }); }

  guide(on) {
    const t = this.track;
    if (!t || t.guided === on) return;
    if (this.waiting) { this.run++; this.waiting = this.busy = false; } // cut the pause between turns short
    if (on) { // one click at a time is easier to follow
      const clicks = (n) => t.moves.slice(0, n).reduce((sum, m) => sum + Math.abs(m.amount), 0);
      const moves = t.moves.flatMap((m) => Array.from({ length: Math.abs(m.amount) }, () => ({ ...m, amount: Math.sign(m.amount) })));
      const done = t.index >= t.moves.length;
      this.patch({ guided: true, playing: false, goal: null, feedback: null, moves, index: clicks(t.index), split: t.split && clicks(t.split) });
      if (done) { this.seek(0); return; }
    } else this.patch({ guided: false });
    this.pump();
  }

  /** Move the track toward where it should be, one turn at a time. */
  async pump() {
    const t = this.track;
    if (!t || this.busy) return;
    const dir = t.goal !== null ? Math.sign(t.goal - t.index) : t.playing && t.index < t.moves.length ? 1 : 0;
    if (!dir) {
      const resume = t.resume && t.goal === t.index;
      if (t.goal !== null || t.playing) this.patch({ goal: null, playing: false, resume: false });
      this.cue();
      if (resume && !this.track.guided) { const id = this.run; await wait(500); if (id === this.run && !this.track.guided) this.play(true); }
      return;
    }
    const m = t.moves[dir > 0 ? t.index : t.index - 1];
    const far = t.goal !== null ? Math.abs(t.goal - t.index) : 0;
    const ms = far > 1 ? Math.max(28, 260 / far) : 430 / t.speed;
    this.watch(m, far > 3);
    if (t.playing) {
      if (t.speed <= 1) this.stage?.showArrow(m.face, m.amount); else this.stage?.showArrow(null);
      this.stage?.select(m.face);
      const id = this.run;
      this.busy = this.waiting = true;
      await wait(t.index === 0 ? 500 : t.kind === 'demo' ? 380 / t.speed : 160 / t.speed);
      if (id !== this.run) return;
      this.busy = this.waiting = false;
      if (!this.track.playing) { this.stage?.select(null); this.pump(); return; }
      this.stage?.showArrow(null);
    } else { this.stage?.showArrow(null); this.stage?.select(null); }
    if (!(await this.perform(m.face, m.amount * dir, ms))) return;
    this.advance(dir, m);
    this.pump();
  }
  advance(dir, m) {
    const t = this.track;
    if (t.kind !== 'demo') { this.history.push({ face: m.face, amount: m.amount * dir }); this.redo = []; this.save(); }
    // The list may have been split into single clicks while this double turn was running.
    const n = t.moves[dir > 0 ? t.index : t.index - 1]?.amount === m.amount ? 1 : Math.abs(m.amount);
    this.patch({ index: t.index + dir * n });
    if (this.track.index >= this.track.moves.length && dir > 0) this.arrive();
  }
  arrive() {
    this.stage?.select(null);
    this.stage?.showArrow(null);
    this.patch({ playing: false, goal: null, feedback: this.track.guided ? { ok: true, text: 'Done. That was the whole sequence.' } : null });
    if (this.track.kind === 'demo') return;
    this.celebration = { kind: this.track.kind, moves: this.track.moves.length };
    this.leave(false);
    this.stage?.celebrate();
  }
  /** Keep the turning face in sight; hold gray up for the last layer. */
  watch(m, fast) {
    const t = this.track;
    if (!this.stage || t.kind === 'demo') return;
    if (t.kind === 'layers') {
      const top = t.steps[m.step].phase >= 4;
      if (top !== !!t.flipped) { t.flipped = top; this.stage.look(this.viewFor(top ? hold(FACE.D, FACE.DR) : undefined)); }
    }
    if (!fast) this.stage.reveal(m.face, 0.42);
  }
  /** Guided mode: show the arrow for the next turn and wait. */
  cue() {
    const t = this.track;
    if (!t) return;
    const m = t.guided ? t.moves[t.index] : null;
    this.stage?.showArrow(m ? m.face : null, m?.amount);
    this.stage?.select(m ? m.face : null);
    if (m) this.watch(m);
  }
  async answer(face, amount, ms) {
    const t = this.track;
    if (this.busy) return;
    const want = t.moves[t.index];
    if (!want) { this.stage?.turn(face, 0, 160).then(() => { this.stage.twist = null; this.stage.pose(); }); return; }
    const n = Math.abs(amount), next = t.moves.slice(t.index, t.index + n);
    const right = next.length === n && next.every((m) => m.face === face && m.amount === Math.sign(amount));
    if (!right) {
      const name = FACES[want.face].color, way = want.amount > 0 ? 'clockwise' : 'anticlockwise';
      this.busy = true;
      const id = this.run;
      if (!this.stage?.twist) await this.stage?.turn(face, Math.sign(amount) * 0.3, 110);
      await this.stage?.turn(face, 0, 200);
      if (id !== this.run) return;
      if (this.stage) { this.stage.twist = null; this.stage.pose(); }
      this.busy = false;
      this.patch({ feedback: { ok: false, text: face === want.face ? `Right face, other way: ${name} goes ${way}.` : `Not that one. Turn ${name} ${way}.` } });
      return;
    }
    this.stage?.showArrow(null);
    if (!(await this.perform(face, amount, ms))) return;
    this.patch({ feedback: { ok: true, text: 'Correct.' } });
    for (const m of next) if (this.track) this.advance(1, m);
    if (this.track) this.pump();
  }
  /** Guided mode: do the next turn for me. */
  assist() {
    const m = this.track?.moves[this.track.index];
    if (m) this.answer(m.face, m.amount, 420);
  }

  /* ---------- settings and storage ---------- */
  setLetters(on) { this.letters = on; write('letters', on); this.stage?.setLetters(on); this.emit(); }
  explode(k, type) {
    this.wake();
    this.stage?.setExplode(k);
    this.stage?.setLit(type ? new Set(this.stage.pieces.flatMap((p, i) => (p.faces.length === type ? [i] : []))) : null);
  }
  save() {
    if (this.track?.kind === 'demo') return;
    write('game', this.history.length && this.history.length < 4000 ? { h: this.history.map((m) => [m.face, m.amount]), floor: this.floor, ms: Math.round(this.elapsed()), status: this.clock.status } : null);
  }
  restore() {
    const g = read('game', null);
    if (!g || !Array.isArray(g.h) || !g.h.every((m) => Array.isArray(m) && FACES[m[0]] && [-2, -1, 1, 2].includes(m[1]))) return;
    this.history = g.h.map(([face, amount]) => ({ face, amount }));
    this.floor = Math.max(0, Math.min(Number(g.floor) || 0, this.history.length));
    this.state = applyMoves(solved(), this.history);
    const status = { running: 'paused', paused: 'paused', ready: 'ready', assisted: 'assisted' }[g.status] ?? 'idle';
    this.clock = { status, from: 0, total: Math.max(0, Number(g.ms) || 0) };
    if (isSolved(this.state)) { this.history = []; this.floor = 0; this.clock = { status: 'idle', from: 0, total: 0 }; }
  }
}
