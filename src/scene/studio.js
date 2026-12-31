// Light, reflections and floor. The puzzle turns inside a fixed studio, so
// highlights slide over the stickers the way they do on a real one.
import * as THREE from 'three';

function environment(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0.38, 0.38, 0.4); // even fill, so a colour looks alike on every face
  const panel = (w, h, power, position, tint = [1, 1, 1]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...tint.map((t) => t * power)), side: THREE.DoubleSide }));
    m.position.set(...position);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  panel(8, 4, 5.2, [0, 8, 2]); // overhead softbox
  panel(1.7, 8, 4.4, [-8, 2.5, 4]); // tall left strip
  panel(1, 7, 4, [8, 1.5, 3]); // right strip
  panel(9, 3, 1.9, [0, -5, 7]); // low front fill
  panel(5, 2.5, 2.2, [5, 3, -8], [1, 0.72, 0.5]); // slightly warm rim behind
  const gen = new THREE.PMREMGenerator(renderer);
  const target = gen.fromScene(room, 0.03);
  gen.dispose();
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return target;
}

function radial(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d'), grad = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function studio(renderer, scene, floorY) {
  const env = environment(renderer);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.86;

  const key = new THREE.DirectionalLight('#fff8f0', 1.15);
  key.position.set(-2.6, 5.2, 4.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2.1, right: 2.1, top: 2.1, bottom: -2.1, near: 2, far: 12 });
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.012;
  key.shadow.bias = -0.0006;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#ffd0a8', 0.45);
  rim.position.set(4, 1.5, -4);
  scene.add(rim);

  const flat = (size, material, y, order) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), material);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.renderOrder = order;
    scene.add(m);
    return m;
  };
  const pool = radial([[0, 'rgba(92,94,104,0.62)'], [0.3, 'rgba(62,64,72,0.42)'], [0.65, 'rgba(34,35,40,0.16)'], [1, 'rgba(20,20,24,0)']]);
  flat(9.5, new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, toneMapped: false }), floorY - 0.004, -3);
  flat(9.5, new THREE.ShadowMaterial({ opacity: 0.13, depthWrite: false }), floorY - 0.002, -2).receiveShadow = true;
  const contact = radial([[0, 'rgba(0,0,0,0.92)'], [0.35, 'rgba(0,0,0,0.62)'], [0.7, 'rgba(0,0,0,0.16)'], [1, 'rgba(0,0,0,0)']]);
  flat(3.9, new THREE.MeshBasicMaterial({ map: contact, transparent: true, depthWrite: false, toneMapped: false }), floorY, -1);
  return { dispose: () => env.dispose() };
}
