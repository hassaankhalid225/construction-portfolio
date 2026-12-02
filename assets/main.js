import * as THREE from 'three';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- reveal on scroll ---------- */
const rvTargets = document.querySelectorAll('.head, .proj, .about-photo, .about-copy, .stages li, .pk, .contact-card');
rvTargets.forEach(el => el.classList.add('rv'));
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .15 });
rvTargets.forEach(el => io.observe(el));

/* ---------- 3D tilt on cards ---------- */
if (!reduce && matchMedia('(hover:hover)').matches) {
  document.querySelectorAll('[data-tilt]').forEach(card => {
    const t = card.querySelector('.frame') || card;
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      t.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 8}deg) translateZ(0)`;
    });
    card.addEventListener('pointerleave', () => { t.style.transform = ''; });
  });
}

/* ---------- hero: a construction site that builds itself ---------- */
const canvas = document.getElementById('site3d');
const badge = document.getElementById('badge');
const hero = document.querySelector('.hero');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xDDEBF4, 40, 95);
const camera = new THREE.PerspectiveCamera(34, 1, .1, 200);

scene.add(new THREE.HemisphereLight(0xEAF4FF, 0xB8A98C, 1.25));
const sun = new THREE.DirectionalLight(0xFFF1DA, 2.4);
sun.position.set(14, 24, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(1536, 1536);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
sun.shadow.bias = -0.0004;
scene.add(sun);

const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, metalness: 0, ...o });
const M = {
  sand: mat(0xD8CFBC), slab: mat(0xE4E2DC), concrete: mat(0xC9C6BE), column: mat(0xB9B5AC),
  yellow: mat(0xFFC21A, { roughness: .55 }), steel: mat(0x2B3542, { roughness: .5, metalness: .3 }),
  rust: mat(0xD9572B), black: mat(0x1A1F26), wood: mat(0xB98A55), leaf: mat(0x6E9C5A), white: mat(0xF4F5F2)
};
const glassMat = () => new THREE.MeshStandardMaterial({ color: 0x86B6DA, roughness: .12, metalness: .4, transparent: true, opacity: .82, emissive: 0xFFC36B, emissiveIntensity: 0 });
const box = (w, h, d, m, x = 0, y = 0, z = 0, parent) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z); b.castShadow = b.receiveShadow = true;
  parent && parent.add(b); return b;
};

const world = new THREE.Group();
scene.add(world);

// ground and site
const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64), M.sand);
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; world.add(ground);
box(11, .3, 9, M.concrete, 0, .15, 0, world);                       // podium slab

// site fence: hi-vis panels
for (let i = 0; i < 18; i++) {
  const a = (i / 18) * Math.PI * 2, r = 10.5;
  const p = box(3.4, .9, .08, i % 2 ? M.yellow : M.black, Math.cos(a) * r, .45, Math.sin(a) * r, world);
  p.rotation.y = -a + Math.PI / 2;
  if (Math.abs(Math.sin(a) - 1) < .25) p.visible = false;              // gate opening facing camera
}
// trees
[[13, 7], [15, -4], [9, 13], [-12, -9], [4, -13]].forEach(([x, z], i) => {
  const t = new THREE.Group(); t.position.set(x, 0, z); world.add(t);
  box(.25, 1.2, .25, M.wood, 0, .6, 0, t);
  const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 + (i % 3) * .2, 0), M.leaf);
  c.position.y = 1.9; c.castShadow = true; t.add(c);
});
// pallets of blocks
[[6.5, 4.5], [7, -3.5]].forEach(([x, z]) => {
  box(1.4, .15, 1.4, M.wood, x, .08, z, world);
  box(1.2, .7, 1.2, M.white, x, .5, z, world);
});

// building: 7 floors, one per live site in the portfolio
const FLOORS = 7, FH = 1.35, W = 7, D = 5.4;
const building = new THREE.Group(); building.position.y = .3; world.add(building);
const floors = [], glasses = [];
for (let i = 0; i < FLOORS; i++) {
  const f = new THREE.Group();
  box(W, .22, D, M.slab, 0, FH - .11, 0, f);
  [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]].forEach(([sx, sz]) =>
    box(.26, FH - .22, .26, M.column, sx * (W / 2 - .2), (FH - .22) / 2, sz * (D / 2 - .2), f));
  const g = glassMat(); glasses.push(g);
  const gl = box(W - .5, FH - .42, D - .5, g, 0, (FH - .22) / 2, 0, f); gl.castShadow = false;
  // window mullions on the front face
  for (let k = -3; k <= 3; k++) box(.05, FH - .42, .05, M.steel, k * (W - .5) / 7, (FH - .22) / 2, D / 2 - .24, f);
  f.userData = { y: i * FH, t: 0, start: .4 + i * .55 };
  f.position.y = i * FH + 14; f.visible = false;
  building.add(f); floors.push(f);
}
const roof = new THREE.Group();
box(W + .2, .3, D + .2, M.concrete, 0, .15, 0, roof);
box(2, .9, 1.6, M.white, 1.6, .75, -.8, roof);                         // plant room
box(.8, 1.6, .8, M.rust, -2, 1.1, .6, roof);                           // water tank
roof.position.y = FLOORS * FH + 14; roof.visible = false; building.add(roof);

// tower crane
const crane = new THREE.Group(); crane.position.set(-6.2, 0, -3.4); world.add(crane);
const MAST = 15;
box(1.6, .5, 1.6, M.concrete, 0, .25, 0, crane);
for (let y = 0; y < MAST; y += 1) {                                      // lattice mast
  const s = new THREE.Group(); s.position.y = y + .5; crane.add(s);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(.08, 1, .08, M.yellow, a * .38, .5, b * .38, s));
  [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(r => {
    const d = box(.05, 1.22, .05, M.yellow, Math.sin(r) * .38, .5, Math.cos(r) * .38, s);
    d.rotation.set(0, r, Math.PI / 4.6);
  });
}
const slew = new THREE.Group(); slew.position.y = MAST; crane.add(slew);
box(1.1, .9, 1.1, M.yellow, 0, .45, 0, slew);                            // turntable
box(.9, .8, .9, M.white, .9, .4, .55, slew);                             // cab
box(.06, 2.4, .06, M.yellow, 0, 1.6, 0, slew);                            // tower top
const JIB = 13.5;
box(JIB, .45, .45, M.yellow, JIB / 2, 1, 0, slew);                       // jib
box(4.2, .45, .45, M.yellow, -2.1, 1, 0, slew);                          // counter-jib
box(1.4, 1.1, .9, M.concrete, -3.6, .45, 0, slew);                       // counterweight
const tieGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(JIB * .8, 1.2, 0), new THREE.Vector3(0, 2.8, 0), new THREE.Vector3(-3.6, 1.2, 0)]);
slew.add(new THREE.Line(tieGeo, new THREE.LineBasicMaterial({ color: 0x2B3542 })));
const trolley = box(.7, .3, .6, M.steel, 9, .65, 0, slew);
const cableGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const cable = new THREE.Line(cableGeo, new THREE.LineBasicMaterial({ color: 0x1A1F26 }));
scene.add(cable);
const hookBlock = box(.35, .45, .35, M.rust, 0, 0, 0); scene.add(hookBlock);

/* ---------- layout ---------- */
let wide = true;
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  wide = w > 860;
  camera.fov = wide ? 34 : 44;
  world.position.x = wide ? Math.min(13, w / 105) : 2;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

/* ---------- interaction ---------- */
let yaw = -.35, yawTarget = -.35, drag = null, mx = 0, my = 0;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: yawTarget }; canvas.classList.add('drag'); });
addEventListener('pointerup', () => { drag = null; canvas.classList.remove('drag'); });
addEventListener('pointermove', e => {
  mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5;
  if (drag) yawTarget = drag.y + (e.clientX - drag.x) * .006;
});

/* ---------- animation ---------- */
const easeOutBack = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const v = new THREE.Vector3(), hookPos = new THREE.Vector3(), trolleyPos = new THREE.Vector3();
let sway = 0, swayV = 0, lastX = null, visible = true, clock = new THREE.Clock(), T = reduce ? 30 : 0;
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(hero);

function step(dt) {
  T += dt;
  // floors drop in, one per beat
  floors.forEach(f => {
    const u = THREE.MathUtils.clamp((T - f.userData.start) / .75, 0, 1);
    if (u > 0) f.visible = true;
    f.position.y = f.userData.y + (1 - easeOutBack(u)) * 14;
  });
  const roofU = THREE.MathUtils.clamp((T - (.4 + FLOORS * .55)) / .75, 0, 1);
  roof.visible = roofU > 0; roof.position.y = FLOORS * FH + (1 - easeOutBack(roofU)) * 14;
  // windows light up after topping out
  glasses.forEach((g, i) => { g.emissiveIntensity = THREE.MathUtils.clamp((T - 5.2 - i * .18) * 1.5, 0, 1) * .55; });

  // crane slews back and forth, trolley runs in and out, hook rises and falls
  slew.rotation.y = -.55 + Math.sin(T * .22) * .45;
  trolley.position.x = 8.5 + Math.sin(T * .31) * 2.2;
  trolley.getWorldPosition(trolleyPos);
  const drop = 6.2 + Math.sin(T * .4) * 1.1;
  hookPos.set(trolleyPos.x, trolleyPos.y - drop, trolleyPos.z);
  hookBlock.position.copy(hookPos);
  cableGeo.setFromPoints([trolleyPos, hookPos.clone().add(new THREE.Vector3(0, .2, 0))]);

  // camera
  yaw += (yawTarget - yaw) * .08;
  world.rotation.y = yaw + (reduce ? 0 : mx * .12);
  const r = wide ? 58 : 60;
  camera.position.set(world.position.x * .3 + r * .32, (wide ? 19 : 17) + (reduce ? 0 : -my * 3), r * .86);
  camera.lookAt(world.position.x * .62, wide ? 7.5 : 8.5, 0);
}

function placeBadge(dt) {
  v.copy(hookPos).add(new THREE.Vector3(0, -.25, 0)).project(camera);
  const x = (v.x * .5 + .5) * canvas.clientWidth, y = (-v.y * .5 + .5) * canvas.clientHeight + canvas.offsetTop;
  if (lastX !== null && dt > 0) {
    const ax = (x - lastX) / dt;                                        // pendulum driven by hook motion
    swayV += (-sway * 18 - swayV * 2.2 - ax * .0016) * dt;
    sway += swayV * dt;
  }
  lastX = x;
  const s = Math.max(-.6, Math.min(.6, sway + (reduce ? 0 : Math.sin(T * 1.7) * .03)));
  badge.style.transform = `translate(${x - badge.offsetWidth / 2}px, ${y}px) rotate(${s}rad)`;
  badge.classList.add('on');
}

function loop() {
  const dt = Math.min(clock.getDelta(), .05);
  if (visible) {
    if (!reduce) step(dt); else if (T === 30) { step(0); T = 30.0001; }
    renderer.render(scene, camera);
    placeBadge(dt);
  }
  requestAnimationFrame(loop);
}
if (reduce) step(0);
loop();
