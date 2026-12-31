// The three.js side: draws the puzzle, animates turns and reads gestures.
// It knows nothing about game rules; Game.js drives it.
import * as THREE from 'three';
import { FACES, NORMALS, NEIGHBORS, ROTATIONS, TURN } from '../core/geometry.js';
import { PIECES, placements, solved } from '../core/puzzle.js';
import { CUT, pieceMesh, coreMesh, letterMesh, pieceCentre } from './solids.js';
import { studio } from './studio.js';

const V = (a) => new THREE.Vector3(...a);
const NORMAL_V = NORMALS.map(V);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const FLOOR = -1.58;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

/** Orientation that shows a hold with the given yaw and pitch (degrees). */
export function viewQuat(held = ROTATIONS[0], yaw = -30, pitch = 8) {
  const look = new THREE.Quaternion().setFromAxisAngle(X, (pitch * Math.PI) / 180)
    .multiply(new THREE.Quaternion().setFromAxisAngle(Y, (yaw * Math.PI) / 180));
  return look.multiply(new THREE.Quaternion(...held.q).invert());
}

function toGeometry(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(m.normal, 3));
  if (m.color) g.setAttribute('color', new THREE.Float32BufferAttribute(m.color, 3));
  if (m.finish) g.setAttribute('finish', new THREE.Float32BufferAttribute(m.finish, 1));
  if (m.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
  g.setIndex(m.index);
  return g;
}

function cubieMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.65, clearcoatRoughness: 0.14 });
  m.uniforms2 = { uDim: { value: 0 }, uGlow: { value: 0 } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, m.uniforms2);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float finish;\nvarying float vFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFinish;\nuniform float uDim;\nuniform float uGlow;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grey = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018 + grey * 0.05), uDim);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.5, 0.36, vFinish) + uDim * 0.2;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= mix(0.35, 1.0, vFinish) * (1.0 - uDim * 0.7);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (diffuseColor.rgb * 0.42 + 0.02) * uGlow;');
  };
  m.customProgramCacheKey = () => 'cubie';
  return m;
}

function letterTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 768;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  FACES.forEach((f, i) => {
    const col = new THREE.Color(f.hex), light = 0.3 * col.r + 0.6 * col.g + 0.1 * col.b > 0.22;
    g.fillStyle = light ? '#0a0a0a' : '#ffffff';
    g.font = `600 ${f.code.length > 1 ? 150 : 180}px Outfit, system-ui, sans-serif`;
    g.fillText(f.code, (i % 4) * 256 + 128, Math.floor(i / 4) * 256 + 134);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export { easeOut };

export class Stage {
  static viewQuat = viewQuat;
  constructor(host, handlers) {
    this.host = host;
    this.on = handlers; // { canTurn, onGrab, onTurn(face, amount), onTap(face|null), onTouch() }
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.NeutralToneMapping; // keeps sticker colours true
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    this.canvas = r.domElement;
    host.appendChild(this.canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(27, 1, 0.5, 40);
    this.studio = studio(r, this.scene, FLOOR);
    this.puzzle = new THREE.Group();
    this.puzzle.quaternion.copy(viewQuat());
    this.scene.add(this.puzzle);
    this.buildPieces();
    this.buildMarkers();

    this.goalQuat = null; this.spin = new THREE.Vector2();
    this.zoom = this.zoomGoal = 1;
    this.explode = 0; this.explodeGoal = 0;
    this.anims = new Set();
    this.twist = null; this.drag = null; this.pointers = new Map();
    this.idle = false; this.last = 0; this.frame = 0;

    this.setPlacements(solved());
    this.bind();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
  }

  /* ---------- scene ---------- */
  buildPieces() {
    const palette = FACES.map((f) => new THREE.Color(f.hex).toArray());
    const plastic = new THREE.Color('#0a0b0d').toArray();
    this.pieces = PIECES.map((p) => {
      const mesh = new THREE.Mesh(toGeometry(pieceMesh(p, palette, plastic)), cubieMaterial());
      mesh.castShadow = mesh.receiveShadow = true;
      this.puzzle.add(mesh);
      return { mesh, home: V(pieceCentre(p)), base: new THREE.Quaternion(), faces: p.faces, dim: 0, dimGoal: 0, glow: 0, glowGoal: 0, letters: null };
    });
    const core = new THREE.MeshStandardMaterial({ color: '#1b1c20', roughness: 0.55 });
    this.core = new THREE.Mesh(toGeometry(coreMesh(plastic)), core);
    this.core.receiveShadow = true;
    this.puzzle.add(this.core);
  }

  buildMarkers() {
    // Selected face outline
    const shape = new THREE.Shape(), hole = new THREE.Path();
    for (let i = 0; i <= 5; i++) {
      const a = (i * 72 + 90) * (Math.PI / 180), c = Math.cos(a), s = Math.sin(a);
      shape[i ? 'lineTo' : 'moveTo'](c * 0.462, s * 0.462);
      hole[i ? 'lineTo' : 'moveTo'](c * 0.436, s * 0.436);
    }
    shape.holes.push(hole);
    this.ring = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, opacity: 0.95 }));
    this.ring.visible = false;
    this.puzzle.add(this.ring);
    // Turn arrow: a flat band with a dark edge so it reads on every colour
    this.arrow = new THREE.Group();
    this.arrow.visible = false;
    this.arrowSpin = new THREE.Group();
    this.arrow.add(this.arrowSpin);
    this.puzzle.add(this.arrow);
    this.bodies = [['#08090b', 0.014, 0], ['#ffffff', 0, 0.004]].map(([color, grow, lift]) => {
      const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false });
      return { mat, grow, lift };
    });
  }

  placeOnFace(object, face, lift) {
    const n = NORMAL_V[face];
    const toward = NORMAL_V[NEIGHBORS[face][0]].clone().addScaledVector(n, -n.dot(NORMAL_V[NEIGHBORS[face][0]])).normalize().negate();
    const right = new THREE.Vector3().crossVectors(toward, n);
    object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, toward, n));
    object.position.copy(n).multiplyScalar(1 + lift);
  }

  showArrow(face, amount = 1) {
    this.arrowSpin.children.forEach((c) => c.geometry.dispose());
    this.arrowSpin.clear();
    this.arrow.visible = face !== null;
    this.arrowTurn = amount;
    if (face !== null) {
      const heads = Math.abs(amount), dir = -Math.sign(amount), R = 0.32, W = 0.028, sweep = 3.9;
      for (const { mat, grow, lift } of this.bodies) {
        const shape = new THREE.Shape(), w = W + grow, a0 = -grow / R, N = 40;
        const pt = (rad, a) => [Math.cos(a * dir + 0.4) * rad, Math.sin(a * dir + 0.4) * rad];
        for (let i = 0; i <= N; i++) shape[i ? 'lineTo' : 'moveTo'](...pt(R + w, a0 + (sweep - a0) * (i / N)));
        for (let i = N; i >= 0; i--) shape.lineTo(...pt(R - w, a0 + (sweep - a0) * (i / N)));
        const band = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
        band.position.z = lift;
        this.arrowSpin.add(band);
        for (let h = 0; h < heads; h++) {
          const head = new THREE.Shape(), at = sweep - h * 0.62;
          head.moveTo(...pt(R + 0.095 + grow * 1.7, at - grow / R * 1.1));
          head.lineTo(...pt(R, at + (0.17 + grow * 1.9) / R));
          head.lineTo(...pt(R - 0.095 - grow * 1.7, at - grow / R * 1.1));
          const m = new THREE.Mesh(new THREE.ShapeGeometry(head), mat);
          m.position.z = lift;
          this.arrowSpin.add(m);
        }
      }
      this.placeOnFace(this.arrow, face, 0.05);
    }
    this.wake();
  }

  select(face) {
    this.ring.visible = face !== null;
    if (face !== null) this.placeOnFace(this.ring, face, 0.0155);
    this.selected = face;
    this.updateGlow();
  }
  updateGlow() {
    for (const p of this.pieces) p.glowGoal = this.selected !== null && this.selected !== undefined && p.at.includes(this.selected) ? 1 : 0;
    this.wake();
  }

  setLetters(on) {
    this.lettersOn = on;
    if (on && !this.letterMat) {
      this.letterMat = new THREE.MeshBasicMaterial({ map: letterTexture(), transparent: true, depthWrite: false, toneMapped: false });
      this.pieces.forEach((p, i) => { p.letters = new THREE.Mesh(toGeometry(letterMesh(PIECES[i])), this.letterMat); p.mesh.add(p.letters); });
    }
    this.pieces.forEach((p) => { if (p.letters) p.letters.visible = on; });
    this.wake();
  }

  /** Dim every piece outside the set; null lights everything. */
  setLit(set) {
    this.pieces.forEach((p, i) => { p.dimGoal = set && !set.has(i) ? 1 : 0; });
    this.wake();
  }

  /* ---------- pose ---------- */
  setPlacements(state) {
    placements(state).forEach((pl, i) => { this.pieces[i].base.set(...pl.q); this.pieces[i].at = pl.faces; });
    this.updateGlow();
    this.pose();
  }

  pose(morph = null) {
    const tq = this.twist ? new THREE.Quaternion().setFromAxisAngle(NORMAL_V[this.twist.face], -this.twist.angle) : null;
    for (const p of this.pieces) {
      const q = p.mesh.quaternion;
      let out = this.explode;
      if (morph && p.from) {
        q.slerpQuaternions(p.from, p.base, morph.t);
        if (p.moved) out += Math.sin(Math.PI * morph.t) * 0.55;
      } else q.copy(p.base);
      if (tq && p.at.includes(this.twist.face)) q.premultiply(tq);
      p.mesh.position.copy(p.home).applyQuaternion(q).multiplyScalar(out);
    }
    this.wake();
  }

  /** Fly every piece from where it is to a new state. */
  morph(state, ms = 650) {
    for (const p of this.pieces) p.from = p.mesh.quaternion.clone();
    this.twist = null;
    this.setPlacements(state);
    for (const p of this.pieces) p.moved = p.from.angleTo(p.base) > 0.01;
    if (this.reduced) return Promise.resolve();
    return this.animate(ms, (t) => this.pose({ t: ease(t) }));
  }

  /** Turn a layer from its current angle to `amount` clicks. The caller commits the state. */
  turn(face, amount, ms, curve = ease) {
    const from = this.twist?.face === face ? this.twist.angle : 0, to = amount * TURN;
    this.twist = { face, angle: from };
    if (this.reduced) ms = 0;
    return this.animate(ms, (t) => { this.twist.angle = from + (to - from) * curve(t); this.pose(); });
  }

  animate(ms, step) {
    return new Promise((resolve) => {
      if (ms <= 0) { step(1); resolve(); return; }
      this.anims.add({ start: null, ms, step, resolve });
      this.wake();
    });
  }
  /** Jump running animations to their end, so a new gesture never has to wait. */
  finish() {
    for (const a of [...this.anims]) { this.anims.delete(a); a.step(1); a.resolve(); }
  }

  look(quat, now = false) {
    this.spin.set(0, 0);
    if (now || this.reduced) { this.puzzle.quaternion.copy(quat); this.goalQuat = null; } else this.goalQuat = quat.clone();
    this.wake();
  }
  /** Tip the puzzle just far enough that a face can be seen. */
  reveal(face, limit = 0.55) {
    const from = this.goalQuat ?? this.puzzle.quaternion;
    const n = NORMAL_V[face].clone().applyQuaternion(from), eye = this.camera.position.clone().normalize();
    const c = n.dot(eye);
    if (c >= limit) return;
    let axis = new THREE.Vector3().crossVectors(n, eye);
    if (axis.lengthSq() < 1e-4) axis = Y.clone();
    const angle = Math.acos(THREE.MathUtils.clamp(c, -1, 1)) - Math.acos(Math.min(0.99, limit + 0.12));
    this.look(new THREE.Quaternion().setFromAxisAngle(axis.normalize(), angle).multiply(from));
  }
  /** The way the puzzle is being held right now, as one of the 60 rotations. */
  currentHold() {
    let best = ROTATIONS[0], score = -1;
    for (const r of ROTATIONS) {
      const s = Math.abs(viewQuat(r, -12).dot(this.goalQuat ?? this.puzzle.quaternion));
      if (s > score) { score = s; best = r; }
    }
    return best;
  }
  orbit(dx, dy) {
    this.goalQuat = null;
    this.puzzle.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(Y, dx)).premultiply(new THREE.Quaternion().setFromAxisAngle(X, dy)).normalize();
    this.wake();
  }
  nudge(dx, dy) {
    const q = (this.goalQuat ?? this.puzzle.quaternion).clone();
    this.look(new THREE.Quaternion().setFromAxisAngle(Y, dx).multiply(q).premultiply(new THREE.Quaternion().setFromAxisAngle(X, dy)));
  }
  setZoom(z) { this.zoomGoal = THREE.MathUtils.clamp(z, 0.65, 1.7); this.wake(); }
  setExplode(k, now = false) { this.explodeGoal = k; if (now || this.reduced) { this.explode = k; this.pose(); this.frameCamera(); } this.wake(); }

  celebrate() {
    if (this.reduced) return;
    const from = this.puzzle.quaternion.clone();
    this.goalQuat = null;
    this.animate(1500, (t) => {
      this.puzzle.quaternion.setFromAxisAngle(Y, easeOut(t) * Math.PI * 2).multiply(from);
      this.explode = Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 2 * 0.5 * (t < 0.8 ? 1 : 0);
      this.pose(); this.frameCamera();
    });
    const N = 140, shape = new THREE.CircleGeometry(0.05, 5);
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.4 });
    const bits = new THREE.InstancedMesh(shape, mat, N);
    const data = Array.from({ length: N }, (_, i) => {
      bits.setColorAt(i, new THREE.Color(FACES[i % 12].hex));
      const a = Math.random() * 6.28, up = 2.2 + Math.random() * 2.6, out = 0.8 + Math.random() * 1.7;
      return { v: new THREE.Vector3(Math.cos(a) * out, up, Math.sin(a) * out), axis: new THREE.Vector3().randomDirection(), w: 4 + Math.random() * 9 };
    });
    this.scene.add(bits);
    const o = new THREE.Object3D();
    this.animate(2600, (t) => {
      const s = t * 2.6;
      data.forEach((d, i) => {
        o.position.copy(d.v).multiplyScalar(s).setY(0.3 + d.v.y * s - 2.6 * s * s);
        o.quaternion.setFromAxisAngle(d.axis, d.w * s);
        o.scale.setScalar(o.position.y < FLOOR ? 0 : 1 - t ** 6);
        o.updateMatrix(); bits.setMatrixAt(i, o.matrix);
      });
      bits.instanceMatrix.needsUpdate = true;
    }).then(() => { this.scene.remove(bits); shape.dispose(); mat.dispose(); bits.dispose(); });
  }

  /* ---------- loop: only runs while something is changing ---------- */
  wake() { if (!this.frame && !this.gone) this.frame = requestAnimationFrame((t) => this.tick(t)); }

  tick(now) {
    this.frame = 0;
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000 || 1 / 60);
    let busy = this.anims.size > 0;
    for (const a of [...this.anims]) {
      a.start ??= now;
      const t = Math.min(1, (now - a.start) / a.ms);
      a.step(t);
      if (t >= 1) { this.anims.delete(a); a.resolve(); }
    }
    const k = 1 - Math.exp(-dt * 7);
    if (this.goalQuat) {
      this.puzzle.quaternion.slerp(this.goalQuat, k);
      if (this.puzzle.quaternion.angleTo(this.goalQuat) < 0.002) { this.puzzle.quaternion.copy(this.goalQuat); this.goalQuat = null; } else busy = true;
    }
    if (!this.drag && this.spin.lengthSq() > 1e-4) {
      this.orbit(this.spin.x * dt, this.spin.y * dt);
      this.spin.multiplyScalar(Math.exp(-dt * 4));
      busy = true;
    }
    if (this.idle && !this.reduced) { this.orbit(dt * 0.16, 0); busy = true; }
    const near = (o, key, goal, rate = k) => {
      if (o[key] === goal) return false;
      o[key] += (goal - o[key]) * rate;
      if (Math.abs(goal - o[key]) < 0.002) o[key] = goal;
      busy = true;
      return true;
    };
    if (near(this, 'zoom', this.zoomGoal)) this.frameCamera();
    if (!this.anims.size && near(this, 'explode', this.explodeGoal, k * 0.8)) { this.pose(); this.frameCamera(); }
    for (const p of this.pieces) {
      near(p, 'dim', p.dimGoal); near(p, 'glow', p.glowGoal, Math.min(1, k * 1.8));
      p.mesh.material.uniforms2.uDim.value = p.dim * 0.93;
      p.mesh.material.uniforms2.uGlow.value = p.glow;
      if (p.letters) p.letters.visible = this.lettersOn && p.dim < 0.5;
    }
    if (this.arrow.visible) {
      const c = this.reduced ? 0.5 : (now / 1300) % 1;
      this.arrowSpin.rotation.z = -Math.sign(this.arrowTurn) * (ease(Math.min(1, c * 1.4)) - 0.5) * 0.9;
      if (!this.reduced) busy = true;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    this.last = now;
    if (busy && !document.hidden) this.wake(); else this.last = 0;
  }

  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.frameCamera();
    this.tick(performance.now());
  }
  frameCamera() {
    const half = Math.tan((this.camera.fov * Math.PI) / 360), fit = Math.min(1, this.camera.aspect * 1.12);
    const d = 1.46 / (half * fit * this.zoom) * (1 + this.explode * 0.72);
    this.camera.position.set(0, Math.sin(0.27) * d, Math.cos(0.27) * d);
    this.camera.lookAt(0, -0.1, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /* ---------- gestures ---------- */
  bind() {
    const c = this.canvas, opt = { signal: (this.abort = new AbortController()).signal };
    c.addEventListener('pointerdown', (e) => this.down(e), opt);
    c.addEventListener('pointermove', (e) => this.move(e), opt);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(t, (e) => this.up(e, t !== 'pointerup'), opt);
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.on.onTouch(); this.setZoom(this.zoomGoal * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0012))); }, { ...opt, passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault(), opt);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); }, opt);
    c.addEventListener('webglcontextrestored', () => this.wake(), opt);
  }

  /** Which sticker is under a screen point (settled puzzle only, so plain plane maths is enough). */
  pick(e) {
    const box = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    ray.ray.applyMatrix4(this.puzzle.matrixWorld.clone().invert());
    let near = -Infinity, far = Infinity, face = -1;
    const o = ray.ray.origin, d = ray.ray.direction;
    for (let f = 0; f < 12; f++) {
      const den = NORMAL_V[f].dot(d), t = (1.012 - NORMAL_V[f].dot(o)) / den;
      if (den < 0) { if (t > near) { near = t; face = f; } } else if (t < far) far = t;
    }
    if (face < 0 || near > far) return null;
    const point = o.clone().addScaledVector(d, near);
    return { face, point, layers: NEIGHBORS[face].filter((f) => NORMAL_V[f].dot(point) > CUT) };
  }
  toScreen(v) {
    const p = v.clone().applyQuaternion(this.puzzle.quaternion).project(this.camera);
    return new THREE.Vector2((p.x * this.host.clientWidth) / 2, (-p.y * this.host.clientHeight) / 2);
  }

  down(e) {
    if (e.button > 0) return;
    this.on.onTouch();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    this.spin.set(0, 0);
    if (this.pointers.size === 2) {
      this.release(true);
      const [a, b] = [...this.pointers.values()];
      this.drag = { kind: 'pinch', gap: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoomGoal, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return;
    }
    if (this.pointers.size > 2) return;
    this.finish();
    this.puzzle.updateMatrixWorld();
    const hit = this.pick(e);
    this.drag = { kind: 'press', hit, x: e.clientX, y: e.clientY, at: performance.now(), px: e.clientX, py: e.clientY, touch: e.pointerType === 'touch' };
  }

  move(e) {
    const p = this.pointers.get(e.pointerId), d = this.drag;
    if (!p) {
      if (e.pointerType === 'mouse' && !d) { const h = this.explodeGoal ? null : this.pick(e); this.canvas.style.cursor = h?.layers.length && this.on.canTurn() ? 'pointer' : 'grab'; }
      return;
    }
    p.x = e.clientX; p.y = e.clientY;
    if (!d) return;
    if (d.kind === 'pinch') {
      if (this.pointers.size < 2) return;
      const [a, b] = [...this.pointers.values()], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      this.setZoom((d.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(20, d.gap));
      const k = 3.4 / Math.min(this.host.clientWidth, this.host.clientHeight);
      this.orbit((x - d.x) * k, (y - d.y) * k);
      d.x = x; d.y = y;
      return;
    }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.kind === 'press') {
      const far = Math.hypot(dx, dy);
      if (far < (d.touch ? 9 : 5)) return;
      const canTurn = d.hit?.layers.length && !this.explodeGoal && this.explode < 0.02 && this.on.canTurn();
      if (canTurn && this.anims.size) { this.on.onGrab(); this.finish(); return; } // let the running turn settle first
      if (!canTurn) { d.kind = 'orbit'; this.canvas.style.cursor = 'grabbing'; } else {
        // Every layer that holds this sticker would carry it in some direction; follow the finger.
        // On edges, the face itself and its neighbour agree, so the neighbour wins.
        const options = d.hit.layers.length > 1 ? [...d.hit.layers, d.hit.face] : d.hit.layers;
        const at = this.toScreen(d.hit.point);
        let best = null;
        for (const face of options) {
          const v = this.toScreen(d.hit.point.clone().applyAxisAngle(NORMAL_V[face], -0.05)).sub(at).divideScalar(0.05);
          const score = Math.abs(v.x * dx + v.y * dy) / (v.length() * far || 1);
          if (!best || score > best.score) best = { face, v, score };
        }
        if (best.score < 0.4 && far < 36) return;
        Object.assign(d, { kind: 'turn', face: best.face, dir: best.v.clone().divideScalar(best.v.lengthSq()), x0: dx, y0: dy, last: 0, speed: null, time: performance.now() });
        this.on.onGrab();
        this.twist = { face: best.face, angle: 0 };
        this.canvas.style.cursor = 'grabbing';
      }
    }
    if (d.kind === 'orbit') {
      const k = 3.4 / Math.min(this.host.clientWidth, this.host.clientHeight), now = performance.now(), dt = Math.max(1, now - d.at) / 1000;
      const mx = (e.clientX - d.px) * k, my = (e.clientY - d.py) * k;
      this.orbit(mx, my);
      this.spin.set(THREE.MathUtils.clamp(mx / dt, -6, 6), THREE.MathUtils.clamp(my / dt, -6, 6));
      d.at = now;
    } else if (d.kind === 'turn') {
      const angle = (dx - d.x0) * d.dir.x + (dy - d.y0) * d.dir.y, now = performance.now();
      const v = (angle - d.last) / Math.max(1, now - d.time);
      if (angle || d.speed !== null) d.speed = d.speed === null ? v : d.speed * 0.6 + v * 0.4; d.last = angle; d.time = now;
      this.twist.angle = angle;
      this.pose();
    }
    d.px = e.clientX; d.py = e.clientY;
  }

  up(e, cancelled) {
    if (!this.pointers.delete(e.pointerId)) return;
    const d = this.drag;
    if (d?.kind === 'pinch') { if (this.pointers.size === 0) this.drag = null; return; }
    if (this.pointers.size) return;
    if (d?.kind === 'press' && !cancelled && performance.now() - d.at < 500) this.on.onTap(d.hit ? d.hit.face : null);
    this.release(cancelled);
  }

  release(cancelled) {
    const d = this.drag;
    this.drag = null;
    this.canvas.style.cursor = 'grab';
    if (!d) return;
    if (d.kind === 'orbit' && performance.now() - d.at > 60) this.spin.set(0, 0);
    if (d.kind === 'turn') {
      let amount = Math.round(d.last / TURN);
      const still = performance.now() - d.time > 80;
      if (!amount && !still && Math.abs(d.speed) > 0.0016) amount = Math.sign(d.speed); // a flick counts
      if (cancelled) amount = 0;
      amount = THREE.MathUtils.clamp(amount, -4, 4);
      if (amount) this.on.onTurn(d.face, amount);
      else this.turn(d.face, 0, 160, easeOut).then(() => { if (!this.drag) this.twist = null; });
    }
    this.wake();
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.abort.abort();
    this.observer.disconnect();
    this.scene.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => { m.map?.dispose(); m.dispose(); }); });
    this.studio.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }
}
