import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = s => document.querySelector(s);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = t => t * t * (3 - 2 * t);

/* ---------------- loader ---------------- */
const STEPS = ['Pouring the foundation', 'Raising the columns', 'Glazing the facade', 'Hanging the site pass', 'Switching on the lights'];
const manager = new THREE.LoadingManager();
let loaded = false;
const finish = () => { if (loaded) return; loaded = true; $('#loader-fill').style.width = '100%'; $('#loader-pct').textContent = '100%'; setTimeout(() => $('#loader').classList.add('done'), 350); };
manager.onProgress = (_, n, total) => {
  const p = n / total;
  $('#loader-fill').style.width = (p * 100) + '%';
  $('#loader-pct').textContent = Math.round(p * 100) + '%';
  $('#loader-step').textContent = STEPS[Math.min(STEPS.length - 1, Math.floor(p * STEPS.length))];
};
manager.onLoad = finish;
setTimeout(finish, 6000);

/* ---------------- reveal ---------------- */
const rv = document.querySelectorAll('.stage:not(.stage-hero):not(.stage-build) .card, .pk, .pk-head');
rv.forEach(el => el.classList.add('rv'));
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .2 });
rv.forEach(el => io.observe(el));

/* ---------------- renderer ---------------- */
const canvas = $('#scene');
const mobile = innerWidth < 860;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.4 : 1.6));
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, .5, 900);
scene.fog = new THREE.Fog(0xCFE3F2, 90, 420);

/* sky dome with day → sunset → night gradient */
const skyU = { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sun; uniform vec3 sunDir; varying vec3 vP;
    void main(){ float h = clamp(vP.y*1.6+.12, 0., 1.); vec3 c = mix(bottom, top, pow(h,.8));
      float g = pow(max(dot(vP, normalize(sunDir)), 0.), 18.); c += sun * g * .9; gl_FragColor = vec4(c,1.); }`
}));
scene.add(sky);

/* stars */
const starGeo = new THREE.BufferGeometry();
const sp = [];
for (let i = 0; i < 900; i++) {
  const th = Math.random() * Math.PI * 2, ph = Math.random() * Math.PI * .45;
  sp.push(Math.cos(th) * Math.sin(ph) * 520, Math.cos(ph) * 520, Math.sin(th) * Math.sin(ph) * 520);
}
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false });
scene.add(new THREE.Points(starGeo, starMat));

/* lights */
const hemi = new THREE.HemisphereLight(0xEAF4FF, 0x8C7F6A, 1.2);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xFFF1DA, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 60, bottom: -30, near: 1, far: 220 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

/* ---------------- materials ---------------- */
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, ...o });
const M = {
  ground: std(0x8E8C86), sand: std(0xD3C6A8), road: std(0x3A3E45, { roughness: .95 }), line: std(0xEDE6C8),
  slab: std(0xE6E4DE), column: std(0xBDB9B0), concrete: std(0xC9C6BE),
  yellow: std(0xFFC21A, { roughness: .5 }), steel: std(0x2B3542, { roughness: .45, metalness: .4 }),
  white: std(0xF4F5F2), black: std(0x1A1F26), leaf: std(0x5E8F4E), wood: std(0x9C7448), rust: std(0xD9572B)
};
const red = new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false });
const box = (w, h, d, m, x = 0, y = 0, z = 0, p = scene, shadow = true) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z); b.castShadow = b.receiveShadow = shadow; p.add(b); return b;
};

/* window texture for the city */
function windowTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 256);
  for (let y = 6; y < 256; y += 14) for (let x = 6; x < 128; x += 12) {
    if (Math.random() < .55) { g.fillStyle = Math.random() < .2 ? '#9fd3ff' : '#ffcf7a'; g.fillRect(x, y, 7, 8); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/* ---------------- ground & city ---------------- */
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), M.ground);
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const plot = new THREE.Mesh(new THREE.PlaneGeometry(52, 44), M.sand);
plot.rotation.x = -Math.PI / 2; plot.position.y = .02; plot.receiveShadow = true; scene.add(plot);
box(300, .05, 10, M.road, 0, .03, 30, scene, false);
box(10, .05, 300, M.road, -34, .03, 0, scene, false);
for (let x = -140; x < 140; x += 8) box(3, .06, .3, M.line, x, .04, 30, scene, false);

const cityTex = windowTexture();
const cityMats = [0xB9BCC2, 0xA3A9B3, 0xCBC4B8].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .7, map: cityTex, emissiveMap: cityTex, emissive: 0xffffff, emissiveIntensity: 0 }));
cityMats.forEach(m => { m.map = null; });
const rnd = (a, b) => a + Math.random() * (b - a);
const roofMat = std(0x5A5F68);
for (let i = 0; i < 70; i++) {
  const a = rnd(0, Math.PI * 2), r = rnd(60, 230);
  const x = Math.cos(a) * r, z = Math.sin(a) * r - 20;
  if (z > 25 && Math.abs(x) < 70) continue;          // keep the view in front of the tower open
  const h = rnd(10, r > 150 ? 70 : 42), w = rnd(10, 18), d = rnd(10, 18);
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / 12, uv.getY(k) * h / 24);
  const cm = cityMats[i % 3]; const b = new THREE.Mesh(g, [cm, cm, roofMat, roofMat, cm, cm]); b.position.set(x, h / 2, z); b.castShadow = r < 120; b.receiveShadow = true; scene.add(b);
}
for (let i = 0; i < 26; i++) {                         // trees along the road
  const t = new THREE.Group(); t.position.set(-120 + i * 9.5, 0, 37 + (i % 2) * 2); scene.add(t);
  box(.35, 1.6, .35, M.wood, 0, .8, 0, t);
  const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 0), M.leaf); c.position.y = 2.6; c.castShadow = true; t.add(c);
}
for (let i = 0; i < 22; i++) {                         // hoarding around the plot
  const x = -24 + (i % 11) * 4.8, z = i < 11 ? 21 : -21;
  if (i < 11 && Math.abs(x) < 6) continue;
  box(4.6, 2, .15, i % 2 ? M.yellow : M.black, x, 1, z);
}

/* ---------------- the tower: 8 levels, levels 1–7 each show a live site ---------------- */
const FH = 4.6, W = 15, D = 11, LEVELS = 8;
const tower = new THREE.Group(); scene.add(tower);
const SITES = ['bursa', 'al-burhan', 'al-huzaifa', 'darsas', 'glow-power', 'joga-ram', 'sanraks'];
const texLoader = new THREE.TextureLoader(manager);
const levels = [], glassMats = [], screens = [];
const URLS = ['https://bursa-villas.vercel.app', 'https://al-burhan-construction-six.vercel.app', 'https://al-huzaifa-construction.vercel.app', 'https://joga-ram-joinery-nddt.vercel.app', 'https://glow-power-interiors.vercel.app', 'https://joga-ram-joinery.vercel.app', 'https://sanraks-demolition-painting.vercel.app'];
box(W + 4, .6, D + 4, M.concrete, 0, .3, 0, tower);                      // podium
for (let i = 0; i < LEVELS; i++) {
  const L = new THREE.Group(); L.userData.base = .6 + i * FH; L.position.y = L.userData.base;
  box(W, .4, D, M.slab, 0, FH - .2, 0, L);
  [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [-1, 0], [1, 0]].forEach(([sx, sz]) =>
    box(.5, FH - .4, .5, M.column, sx * (W / 2 - .4), (FH - .4) / 2, sz * (D / 2 - .4), L));
  const gm = new THREE.MeshStandardMaterial({ color: 0x7FA9C9, roughness: .08, metalness: .6, transparent: true, opacity: .72, emissive: 0xFFC77A, emissiveIntensity: 0 });
  gm.userData.k = .5 + Math.random() * .6; glassMats.push(gm);
  const glass = box(W - 1.2, FH - .5, D - 1.2, gm, 0, (FH - .4) / 2, 0, L, false);
  glass.receiveShadow = true;
  if (i >= 1) {                                                           // project screen on the front face
    const tex = texLoader.load(`assets/work/${SITES[i - 1]}-desk.webp`);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const sw = 6.6, sh = sw * 10 / 16;
    const frame = box(sw + .3, sh + .3, .2, M.black, 0, (FH - .4) / 2, D / 2 - .45, L);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xdedede }));
    scr.position.set(0, (FH - .4) / 2, D / 2 - .2); L.add(scr);
    L.userData.screen = scr; scr.userData.url = URLS[i - 1]; scr.userData.floor = i; screens.push(scr);
  }
  for (let k = -3; k <= 3; k++) if (Math.abs(k) > 1) box(.08, FH - .5, .08, M.steel, k * (W - 1.2) / 7, (FH - .4) / 2, D / 2 - .58, L);
  tower.add(L); levels.push(L);
}
const roof = new THREE.Group(); roof.position.y = .6 + LEVELS * FH; tower.add(roof);
box(W + .4, .5, D + .4, M.concrete, 0, .25, 0, roof);
box(4, 2, 3, M.white, 3.5, 1.5, -2, roof);
box(1.6, 3, 1.6, M.rust, -4, 2, 1.5, roof);
const roofLight = new THREE.Mesh(new THREE.SphereGeometry(.35, 12, 8), red); roofLight.position.set(-4, 3.8, 1.5); roof.add(roofLight);
// sign on the roof
const signC = document.createElement('canvas'); signC.width = 1024; signC.height = 160;
const sg = signC.getContext('2d'); sg.fillStyle = '#FFC21A'; sg.fillRect(0, 0, 1024, 160);
sg.fillStyle = '#121A26'; sg.font = '800 92px "Bricolage Grotesque", sans-serif'; sg.textBaseline = 'middle'; sg.fillText('HASSAAN KHALID · 3D WEB', 40, 84);
const signTex = new THREE.CanvasTexture(signC); signTex.colorSpace = THREE.SRGBColorSpace;
const sign = new THREE.Mesh(new THREE.PlaneGeometry(W - 1, (W - 1) * 160 / 1024), new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false, color: 0xbbbbbb }));
sign.position.set(0, 1.9, D / 2 + .2); roof.add(sign);
box(W - .6, .2, .2, M.steel, 0, .6, D / 2 + .2, roof);


/* ---------------- tower crane ---------------- */
const crane = new THREE.Group(); crane.position.set(-14, 0, -9); scene.add(crane);
const MAST = 50;
box(3, .8, 3, M.concrete, 0, .4, 0, crane);
const legGeo = new THREE.BoxGeometry(.16, 2, .16), braceGeo = new THREE.BoxGeometry(.1, 2.5, .1);
for (let y = 0; y < MAST; y += 2) {
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { const m = new THREE.Mesh(legGeo, M.yellow); m.position.set(a * .7, y + 1.8, b * .7); m.castShadow = true; crane.add(m); });
  [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(r => { const m = new THREE.Mesh(braceGeo, M.yellow); m.position.set(Math.sin(r) * .7, y + 1.8, Math.cos(r) * .7); m.rotation.set(0, r, .62); crane.add(m); });
}
const slew = new THREE.Group(); slew.position.y = MAST + .8; crane.add(slew);
box(2, 1.4, 2, M.yellow, 0, .7, 0, slew);
box(1.8, 1.6, 1.6, M.white, 1.6, .5, 1.3, slew);
box(.2, 5, .2, M.yellow, 0, 3.6, 0, slew);
const JIB = 34;
box(JIB, .9, .9, M.yellow, JIB / 2, 1.6, 0, slew);
box(10, .9, .9, M.yellow, -5, 1.6, 0, slew);
box(3, 2.4, 1.8, M.concrete, -8.5, .9, 0, slew);
slew.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(JIB * .85, 2, 0), new THREE.Vector3(0, 6, 0), new THREE.Vector3(-8.5, 2, 0)]), new THREE.LineBasicMaterial({ color: 0x2B3542 })));
const craneLight = new THREE.Mesh(new THREE.SphereGeometry(.35, 12, 8), red); craneLight.position.set(0, 6.2, 0); slew.add(craneLight);
const trolley = box(1.4, .6, 1.2, M.steel, 24, 1, 0, slew);
const cableGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
scene.add(new THREE.Line(cableGeo, new THREE.LineBasicMaterial({ color: 0x1A1F26 })));
const hook = box(.7, .9, .7, M.rust, 0, 0, 0);

/* ---------------- post-processing ---------------- */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), .3, .6, .82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---------------- time of day palette ---------------- */
const TOD = [
  { t: 0, top: 0x4F96D8, bottom: 0xD5E8F4, sun: 0xFFF6E0, sunI: 2.7, hemi: 1.25, glow: 0xFFFFFF, exp: 1.0 },
  { t: .55, top: 0x3B4C8A, bottom: 0xF6A867, sun: 0xFFB070, sunI: 2.0, hemi: .8, glow: 0xFF9A50, exp: 1.0 },
  { t: .75, top: 0x141C3E, bottom: 0x7C4A6A, sun: 0xC08AB0, sunI: .7, hemi: .45, glow: 0xFF6A50, exp: 1.05 },
  { t: 1, top: 0x03060F, bottom: 0x141B33, sun: 0x8FA8FF, sunI: .35, hemi: .28, glow: 0x223366, exp: 1.15 }
];
const cA = new THREE.Color(), cB = new THREE.Color();
function setTime(t) {
  let i = 0; while (i < TOD.length - 2 && t > TOD[i + 1].t) i++;
  const a = TOD[i], b = TOD[i + 1], u = clamp01((t - a.t) / (b.t - a.t));
  skyU.top.value.copy(cA.set(a.top)).lerp(cB.set(b.top), u);
  skyU.bottom.value.copy(cA.set(a.bottom)).lerp(cB.set(b.bottom), u);
  skyU.sun.value.copy(cA.set(a.glow)).lerp(cB.set(b.glow), u);
  scene.fog.color.copy(skyU.bottom.value);
  sun.color.copy(cA.set(a.sun)).lerp(cB.set(b.sun), u);
  sun.intensity = lerp(a.sunI, b.sunI, u);
  hemi.intensity = lerp(a.hemi, b.hemi, u);
  renderer.toneMappingExposure = lerp(a.exp, b.exp, u);
  const el = lerp(.95, .12, t), az = lerp(.9, -.4, t);          // sun sinks and swings
  sun.position.set(Math.cos(az) * 120 * Math.cos(el), Math.sin(el) * 120 + 10, Math.sin(az) * 120 * Math.cos(el) + 40);
  skyU.sunDir.value.copy(sun.position).normalize();
  const night = smooth(clamp01((t - .5) / .4));
  starMat.opacity = smooth(clamp01((t - .7) / .3));
  cityMats.forEach(m => m.emissiveIntensity = night * 1.1);
  glassMats.forEach(m => m.emissiveIntensity = night * m.userData.k);
  bloom.strength = .22 + night * .85;
  return night;
}

/* ---------------- scroll-driven camera path ---------------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const floorY = k => .6 + k * FH + (FH - .4) / 2;
const KEYS = [
  { el: '#hero', f: .5, pos: V(40, 20, 56), tgt: V(0, 16, 0), shift: .2, t: 0 },
  { el: '#build', f: .2, pos: V(52, 18, 44), tgt: V(0, 15, 0), shift: .2, t: .05 },
  { el: '#build', f: .8, pos: V(-30, 34, 58), tgt: V(0, 20, 0), shift: .18, t: .14 },
  { el: '#work-intro', f: .5, pos: V(20, 6, 40), tgt: V(0, 10, 0), shift: .2, t: .2 }
];
document.querySelectorAll('.floor').forEach((el, i) => {
  const k = i + 1, side = i % 2 ? -1 : 1;
  KEYS.push({ el, f: .5, pos: V(side * 5, floorY(k) + 1.2, D / 2 + 17.5), tgt: V(0, floorY(k) + .2, D / 2), shift: .23, t: .24 + i * .055, floor: k });
});
KEYS.push(
  { el: '#about', f: .5, pos: V(-40, 44, 52), tgt: V(0, 24, 0), shift: .2, t: .74 },
  { el: '#process', f: .5, pos: V(10, 70, 90), tgt: V(0, 20, 0), shift: 0, t: .84 },
  { el: '#packages', f: .5, pos: V(34, 4, 46), tgt: V(0, 26, 0), shift: 0, t: .95 },
  { el: '#contact', f: .45, pos: V(90, 50, 120), tgt: V(-4, 18, 0), shift: 0, t: 1 }
);
KEYS.forEach(k => { if (typeof k.el === 'string') k.el = $(k.el); });

let anchors = [];
function measure() { anchors = KEYS.map(k => { const r = k.el.getBoundingClientRect(); return r.top + scrollY + r.height * k.f; }); }

const camPos = KEYS[0].pos.clone(), camTgt = KEYS[0].tgt.clone(), goalPos = new THREE.Vector3(), goalTgt = new THREE.Vector3();
let shiftNow = KEYS[0].shift, tNow = 0, goalShift = 0, goalT = 0, activeFloor = 0;
function sample() {
  const c = scrollY + innerHeight / 2;
  let i = 0; while (i < anchors.length - 2 && c > anchors[i + 1]) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const u = smooth(clamp01((c - anchors[i]) / (anchors[i + 1] - anchors[i])));
  goalPos.lerpVectors(a.pos, b.pos, u); goalTgt.lerpVectors(a.tgt, b.tgt, u);
  goalShift = lerp(a.shift, b.shift, u); goalT = lerp(a.t, b.t, u);
  activeFloor = u < .5 ? (a.floor || 0) : (b.floor || 0);
  if (c < anchors[0]) { goalPos.copy(KEYS[0].pos); goalTgt.copy(KEYS[0].tgt); goalT = 0; }
}

/* build progress from the #build section */
const buildEl = $('#build');
function buildProgress() {
  const r = buildEl.getBoundingClientRect();
  return clamp01((innerHeight * .55 - r.top) / (r.height * .8));
}

/* ---------------- HUD ---------------- */
const levelLabel = $('#level-label'), levelBar = $('#level-bar'), floorCount = $('#floor-count');
const badge = $('#badge');
let lastFC = '';

/* ---------------- input ---------------- */
let mx = 0, my = 0;
addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; });
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(innerWidth / 2, innerHeight / 2);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth < 860 ? 52 : 40;
  camera.updateProjectionMatrix();
  measure();
}
addEventListener('resize', resize);
addEventListener('load', measure);
resize();


/* ---------------- traffic: cars with headlights at night ---------------- */
const carBody = new THREE.BoxGeometry(2.4, .9, 1.2), carTop = new THREE.BoxGeometry(1.3, .6, 1.05), lampGeo = new THREE.BoxGeometry(.08, .22, .3);
const headMat = new THREE.MeshBasicMaterial({ color: 0xfff1c8, toneMapped: false }), tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false });
const CAR_COLORS = [0xF4F5F2, 0x1A1F26, 0xB0B6BE, 0x8A1C1C, 0x1F4E8C, 0xD8D2C4];
const cars = [];
for (let i = 0; i < 26; i++) {
  const g = new THREE.Group(), m = std(CAR_COLORS[i % CAR_COLORS.length], { roughness: .35, metalness: .4 });
  const b = new THREE.Mesh(carBody, m); b.position.y = .65; b.castShadow = true; g.add(b);
  const t = new THREE.Mesh(carTop, m); t.position.set(-.15, 1.35, 0); g.add(t);
  [-.35, .35].forEach(z => { const h = new THREE.Mesh(lampGeo, headMat); h.position.set(1.21, .7, z); g.add(h); const r = new THREE.Mesh(lampGeo, tailMat); r.position.set(-1.21, .7, z); g.add(r); });
  const road = i % 3 === 0 ? 'z' : 'x', dir = i % 2 ? 1 : -1;
  g.userData = { road, dir, off: Math.random() * 300, speed: 9 + Math.random() * 7, lane: dir * 2.4 };
  if (road === 'z') g.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2; else if (dir < 0) g.rotation.y = Math.PI;
  scene.add(g); cars.push(g);
}
function updateCars(T, night) {
  for (const c of cars) {
    const u = c.userData, d = ((u.off + T * u.speed) % 300) - 150;
    if (u.road === 'x') c.position.set(d * u.dir, 0, 30 + u.lane);
    else c.position.set(-34 - u.lane, 0, d * u.dir);
  }
  const k = .25 + night * 1.6; headMat.color.setRGB(k, k * .95, k * .8); tailMat.color.setRGB(k * 1.1, k * .1, k * .06);
}

/* ---------------- drifting low-poly clouds ---------------- */
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, transparent: true, opacity: .95, fog: false });
const clouds = [];
for (let i = 0; i < 14; i++) {
  const g = new THREE.Group();
  for (let j = 0; j < 5; j++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(6 + Math.random() * 6, 0), cloudMat); p.position.set(j * 8 - 16, Math.random() * 4, Math.random() * 6); p.scale.y = .6; g.add(p); }
  g.position.set(-300 + Math.random() * 600, 90 + Math.random() * 50, -260 + Math.random() * 200); g.userData.v = 2 + Math.random() * 3;
  scene.add(g); clouds.push(g);
}
function updateClouds(dt, night) {
  for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > 320) c.position.x = -320; }
  cloudMat.opacity = .95 * (1 - night * .85); cloudMat.color.setScalar(1 - night * .6);
}

/* ---------------- sparks + dust when a floor lands ---------------- */
const NP = 700, pPos = new Float32Array(NP * 3).fill(-999), pVel = new Float32Array(NP * 3), pLife = new Float32Array(NP), pCol = new Float32Array(NP * 3), pSpark = new Uint8Array(NP);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const pMat = new THREE.PointsMaterial({ size: .35, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
const pts = new THREE.Points(pGeo, pMat); pts.frustumCulled = false; scene.add(pts);
let pNext = 0;
function burst(y) {
  for (let n = 0; n < 90; n++) {
    const i = pNext = (pNext + 1) % NP, spark = n < 55;
    const side = Math.random() * 4 | 0, e = Math.random() * 2 - 1;
    const x = side < 2 ? e * W / 2 : (side === 2 ? -1 : 1) * W / 2, z = side < 2 ? (side ? -1 : 1) * D / 2 : e * D / 2;
    pPos.set([x, y, z], i * 3);
    const out = spark ? 6 : 2.2;
    pVel.set([x / W * out + (Math.random() - .5) * 3, spark ? 2 + Math.random() * 5 : Math.random() * 1.2, z / D * out + (Math.random() - .5) * 3], i * 3);
    pLife[i] = spark ? .7 + Math.random() * .6 : 1.4 + Math.random(); pSpark[i] = spark ? 1 : 0;
    pCol.set(spark ? [2.4, 1.3, .35] : [.55, .5, .45], i * 3);
  }
}
function updateParticles(dt) {
  for (let i = 0; i < NP; i++) {
    if (pLife[i] <= 0) { pPos[i * 3 + 1] = -999; continue; }
    pLife[i] -= dt; pVel[i * 3 + 1] -= 9.8 * dt * (pSpark[i] ? 1 : .08);
    pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    const f = Math.min(1, pLife[i] * 1.5);
    if (pSpark[i]) pCol.set([2.4 * f, 1.3 * f, .35 * f], i * 3); else pCol.set([.55 * f, .5 * f, .45 * f], i * 3);
  }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
}
const landed = new Array(LEVELS + 1).fill(false);

/* ---------------- clickable screens + custom cursor ---------------- */
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let hoverScreen = null;
const cursor = document.createElement('div'); cursor.className = 'cursor'; cursor.innerHTML = '<span></span>';
if (fine && !reduce) document.body.append(cursor);
let cx = innerWidth / 2, cy = innerHeight / 2, rx = cx, ry = cy;
const overUI = el => el.closest && el.closest('a, button, .card, .pk, .top, .pk-head');
addEventListener('pointermove', e => {
  cx = e.clientX; cy = e.clientY;
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  const ui = overUI(e.target);
  cursor.classList.toggle('link', !!(e.target.closest && e.target.closest('a, button')));
  hoverScreen = null;
  if (!ui) { ray.setFromCamera(ndc, camera); const hit = ray.intersectObjects(screens.filter(s => s.parent.visible), false)[0]; if (hit) hoverScreen = hit.object; }
  cursor.classList.toggle('screen', !!hoverScreen);
  cursor.querySelector('span').textContent = hoverScreen ? 'Open site ↗' : '';
  document.body.style.cursor = hoverScreen ? 'pointer' : '';
});
addEventListener('click', e => { if (hoverScreen && !overUI(e.target)) window.open(hoverScreen.userData.url, '_blank', 'noopener'); });

/* magnetic buttons */
if (fine && !reduce) document.querySelectorAll('.btn').forEach(b => {
  b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.translate = `${(e.clientX - r.left - r.width / 2) * .18}px ${(e.clientY - r.top - r.height / 2) * .28}px`; });
  b.addEventListener('pointerleave', () => { b.style.translate = ''; });
});

/* ---------------- smooth scroll (Lenis) ---------------- */
let lenis = null;
if (!reduce) import('https://cdn.jsdelivr.net/npm/lenis@1.1.13/dist/lenis.mjs').then(({ default: Lenis }) => {
  lenis = new Lenis({ lerp: .085, wheelMultiplier: .9 });
  document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => { const t = document.querySelector(a.getAttribute('href')); if (t) { e.preventDefault(); lenis.scrollTo(t, { offset: 0, duration: 2.2 }); } }));
}).catch(() => {});

/* ---------------- adaptive quality ---------------- */
let fpsAcc = 0, fpsN = 0, quality = 2;
function adapt(dt) {
  fpsAcc += dt; fpsN++;
  if (fpsAcc < 2.5) return;
  const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
  if (fps < 38 && quality > 0) {
    quality--;
    if (quality === 1) { renderer.setPixelRatio(1); composer.setPixelRatio(1); }
    if (quality === 0) { renderer.shadowMap.enabled = false; bloom.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
  }
}


/* ================= 4D layer: time, sound, your name on the tower, free camera ================= */

/* ---- fireworks (own particle system, big points) ---- */
const FN = 900, fPos = new Float32Array(FN * 3).fill(-999), fVel = new Float32Array(FN * 3), fLife = new Float32Array(FN), fCol = new Float32Array(FN * 3), fBase = new Float32Array(FN * 3);
const fGeo = new THREE.BufferGeometry();
fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3)); fGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
const fPts = new THREE.Points(fGeo, new THREE.PointsMaterial({ size: 1.1, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
fPts.frustumCulled = false; scene.add(fPts);
let fNext = 0;
const FW_COLORS = [[2.6, 1.6, .2], [2.4, .5, .25], [.6, 1.4, 2.6], [1.8, 2.4, 1.8], [2.6, 2.4, 2.2]];
function firework(x, y, z) {
  const c = FW_COLORS[Math.random() * FW_COLORS.length | 0];
  for (let n = 0; n < 140; n++) {
    const i = fNext = (fNext + 1) % FN;
    const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 2 - 1), sp = 9 + Math.random() * 5;
    fPos.set([x, y, z], i * 3);
    fVel.set([Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp], i * 3);
    fLife[i] = 1.2 + Math.random() * .8; fBase.set(c, i * 3);
  }
  pop();
}
function updateFireworks(dt) {
  for (let i = 0; i < FN; i++) {
    if (fLife[i] <= 0) { fPos[i * 3 + 1] = -999; continue; }
    fLife[i] -= dt; fVel[i * 3] *= .985; fVel[i * 3 + 1] = fVel[i * 3 + 1] * .985 - 4 * dt; fVel[i * 3 + 2] *= .985;
    fPos[i * 3] += fVel[i * 3] * dt; fPos[i * 3 + 1] += fVel[i * 3 + 1] * dt; fPos[i * 3 + 2] += fVel[i * 3 + 2] * dt;
    const f = Math.min(1, fLife[i]) * (.6 + .4 * Math.sin(fLife[i] * 40));
    fCol[i * 3] = fBase[i * 3] * f; fCol[i * 3 + 1] = fBase[i * 3 + 1] * f; fCol[i * 3 + 2] = fBase[i * 3 + 2] * f;
  }
  fGeo.attributes.position.needsUpdate = true; fGeo.attributes.color.needsUpdate = true;
}
function celebrate(n = 6) {
  const top = .6 + LEVELS * FH + 6;
  for (let k = 0; k < n; k++) setTimeout(() => firework((Math.random() - .5) * 40, top + 14 + Math.random() * 22, (Math.random() - .5) * 20), k * 380);
}

/* ---- procedural sound (off until the visitor turns it on) ---- */
let actx = null, master = null, noiseBuf = null, windGain = null, soundOn = false;
function initAudio() {
  actx = new (window.AudioContext || window.webkitAudioContext)();
  master = actx.createGain(); master.gain.value = .55; master.connect(actx.destination);
  noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = actx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
  windGain = actx.createGain(); windGain.gain.value = .045;
  src.connect(lp).connect(windGain).connect(master); src.start();
}
function noise(dur, type, freq, vol) {
  const s = actx.createBufferSource(); s.buffer = noiseBuf;
  const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = actx.createGain(); const t = actx.currentTime;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur);
}
function tone(f0, f1, dur, vol, type = 'sine') {
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur);
}
function thud() { if (!soundOn) return; tone(95, 38, .45, .7); noise(.35, 'lowpass', 600, .35); noise(.6, 'highpass', 3500, .12); }
function pop() { if (!soundOn) return; noise(.9, 'bandpass', 900, .35); tone(320, 80, .5, .15, 'triangle'); }
function tick() { if (!soundOn) return; tone(1500, 1200, .05, .05); }

/* ---- the sign on the roof can carry any company name ---- */
let signText = 'HASSAAN KHALID · 3D WEB';
function drawSign(text) {
  signText = text;
  sg.clearRect(0, 0, 1024, 160);
  sg.fillStyle = '#FFC21A'; sg.fillRect(0, 0, 1024, 160);
  sg.fillStyle = '#121A26'; sg.textBaseline = 'middle';
  let size = 96; do { sg.font = `800 ${size}px "Bricolage Grotesque", sans-serif`; size -= 4; } while (sg.measureText(text).width > 950 && size > 30);
  sg.textAlign = 'center'; sg.fillText(text, 512, 84); sg.textAlign = 'left';
  signTex.needsUpdate = true;
}
document.fonts?.ready.then(() => drawSign(signText));

let spot = 0;                                                    // seconds the camera stays on the roof sign
const SPOT_POS = V(-6, .6 + LEVELS * FH + 3.5, D / 2 + 24), SPOT_TGT = V(0, .6 + LEVELS * FH + 1.6, D / 2);
const toast = document.getElementById('toast');
function showToast(msg) { toast.textContent = msg; toast.classList.add('on'); clearTimeout(showToast.t); showToast.t = setTimeout(() => toast.classList.remove('on'), 5200); }
function putUp(name, fly = true) {
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, 28);
  if (!clean) return;
  drawSign(clean.toUpperCase());
  const wa = document.querySelector('.contact-card .btn-wa');
  if (wa) wa.href = 'https://wa.me/923197244433?text=' + encodeURIComponent(`Hi Hassaan, I put ${clean} on your tower. I'd like a free homepage concept.`);
  const u = new URL(location.href); u.searchParams.set('for', clean); history.replaceState(null, '', u);
  if (fly) { spot = 6.5; celebrate(8); showToast(`${clean} is on the tower. Imagine your clients seeing this.`); }
}
const forName = new URLSearchParams(location.search).get('for');
if (forName) { putUp(forName, false); setTimeout(() => showToast(`This tower is lit up for ${forName.slice(0, 28)}. Scroll to watch it go up.`), 1200); }
document.getElementById('put-form')?.addEventListener('submit', e => { e.preventDefault(); putUp(document.getElementById('put-name').value); });

/* ---- time dial: the 4th dimension, under the visitor's control ---- */
let manualT = null;
const tRange = document.getElementById('t-range'), tAuto = document.getElementById('t-auto');
tRange.addEventListener('input', () => { manualT = tRange.value / 100; tAuto.classList.remove('on'); tAuto.setAttribute('aria-pressed', 'false'); });
tAuto.addEventListener('click', () => { manualT = null; tAuto.classList.add('on'); tAuto.setAttribute('aria-pressed', 'true'); });

/* ---- sound toggle ---- */
const sBtn = document.getElementById('sound');
sBtn.addEventListener('click', () => {
  if (!actx) initAudio();
  soundOn = !soundOn; actx.resume();
  master.gain.setTargetAtTime(soundOn ? .55 : 0, actx.currentTime, .1);
  sBtn.setAttribute('aria-pressed', String(soundOn)); sBtn.querySelector('span').textContent = soundOn ? 'Sound on' : 'Sound off';
  if (soundOn) thud();
});

/* ---- free camera: explore the city yourself ---- */
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enabled: false, enableDamping: true, dampingFactor: .06, minDistance: 14, maxDistance: 54, maxPolarAngle: 1.48, autoRotate: true, autoRotateSpeed: .5 });
let exploring = false;
const xBtn = document.getElementById('explore'), xExit = document.getElementById('explore-exit');
function setExplore(on) {
  exploring = on; controls.enabled = on; document.body.classList.toggle('exploring', on);
  xBtn.setAttribute('aria-pressed', String(on));
  if (on) { lenis?.stop(); camera.clearViewOffset(); camera.position.set(28, 36, 38); controls.target.set(0, 18, 0); controls.autoRotate = true; controls.update(); }
  else { lenis?.start(); }
}
xBtn.addEventListener('click', () => setExplore(!exploring));
xExit.addEventListener('click', () => setExplore(false));
addEventListener('keydown', e => { if (e.key === 'Escape' && exploring) setExplore(false); });
controls.addEventListener('start', () => { controls.autoRotate = false; });

/* ---- phone tilt parallax (Android) ---- */
if (!fine) addEventListener('deviceorientation', e => {
  if (e.gamma == null) return;
  mx = Math.max(-.5, Math.min(.5, e.gamma / 50)); my = Math.max(-.5, Math.min(.5, (e.beta - 50) / 60));
});
let roofLanded = false, lastHover = null;

/* ---------------- loop ---------------- */
const clock = new THREE.Clock();
const easeBack = t => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
const tp = new THREE.Vector3(), hp = new THREE.Vector3(), proj = new THREE.Vector3();
let sway = 0, swayV = 0, lastBX = null, T = 0;

function frame() {
  const dt = Math.min(clock.getDelta(), .05); T += dt;
  sample();
  document.body.classList.toggle('spotlight', spot > 0);
  if (spot > 0) { spot -= dt; goalPos.copy(SPOT_POS); goalTgt.copy(SPOT_TGT); goalShift = 0; goalT = Math.max(goalT, .92); activeFloor = 0; }
  if (manualT !== null) goalT = manualT;
  const isMobile = innerWidth < 860;
  const k = reduce ? 1 : 1 - Math.exp(-dt * 3.2);
  camPos.lerp(goalPos, k); camTgt.lerp(goalTgt, k);
  shiftNow = lerp(shiftNow, isMobile ? 0 : goalShift, k);
  tNow = lerp(tNow, goalT, k);

  if (exploring) { controls.update(); }
  else {
  // camera, with mobile pull-back and a touch of mouse parallax
  const pos = camPos.clone();
  if (isMobile) pos.sub(camTgt).multiplyScalar(1.25).add(camTgt).add(new THREE.Vector3(0, 0, 0));
  if (!reduce) pos.add(new THREE.Vector3(mx * 2.2, -my * 1.4, 0));
  camera.position.copy(pos);
  const tgt = camTgt.clone(); if (isMobile) tgt.y -= activeFloor ? 1.6 : 4;
  camera.lookAt(tgt);
  camera.setViewOffset(innerWidth, innerHeight, -shiftNow * innerWidth, 0, innerWidth, innerHeight);
  }

  const night = setTime(tNow);

  // the tower goes up with the #build section
  const bp = buildProgress();
  levels.forEach((L, i) => {
    const u = i < 2 ? 1 : clamp01(bp * 7.2 - (i - 2));
    L.visible = u > 0;
    L.position.y = L.userData.base + (1 - easeBack(u)) * 9;
  });
  const ru = clamp01(bp * 7.2 - 6.2);
  roof.visible = ru > 0; roof.position.y = .6 + LEVELS * FH + (1 - easeBack(ru)) * 9;
  const built = Math.min(8, 2 + Math.floor(clamp01(bp) * 6.99));
  const fc = String(built).padStart(2, '0'); if (fc !== lastFC) { floorCount.textContent = fc; lastFC = fc; }

  // active project screen glows brighter
  levels.forEach((L, i) => { const s = L.userData.screen; if (s) s.material.color.setScalar(i === activeFloor ? 1 : .72 + night * .15); });

  // crane slews, hook carries the site pass in the hero
  slew.rotation.y = reduce ? -.6 : -.6 + Math.sin(T * .18) * .28;
  trolley.position.x = 22 + Math.sin(T * .27) * 3;
  trolley.getWorldPosition(tp);
  hp.set(tp.x, tp.y - 18 - Math.sin(T * .35) * 2, tp.z);
  hook.position.copy(hp);
  cableGeo.setFromPoints([tp, hp.clone().setY(hp.y + .45)]);
  const blink = (Math.sin(T * 4) > .2 ? 1 : .15) * (.3 + night);
  red.color.setRGB(blink * 1.4, blink * .15, blink * .1);

  // site pass follows the hook, fades out after the hero
  proj.copy(hp).setY(hp.y - .5).project(camera);
  const bx = (proj.x * .5 + .5) * innerWidth, by = (-proj.y * .5 + .5) * innerHeight;
  if (lastBX !== null) { swayV += (-sway * 16 - swayV * 2.4 - (bx - lastBX) / Math.max(dt, .001) * .0012) * dt; sway += swayV * dt; }
  lastBX = bx;
  const fade = clamp01(1 - scrollY / (innerHeight * .55));
  badge.style.opacity = proj.z < 1 ? fade : 0;
  badge.style.transform = `translate(${bx - badge.offsetWidth / 2}px, ${by}px) rotate(${Math.max(-.5, Math.min(.5, sway + Math.sin(T * 1.6) * .03))}rad)`;

  // HUD: which level are we on
  const label = activeFloor ? `Level 0${activeFloor}` : (scrollY < innerHeight * .5 ? 'Ground' : bp < 1 ? 'Building' : tNow > .7 ? 'Rooftop' : 'Lobby');
  if (levelLabel.textContent !== label) levelLabel.textContent = label;
  levelBar.style.width = (clamp01(scrollY / (document.documentElement.scrollHeight - innerHeight)) * 100) + '%';

  if (lenis) lenis.raf(performance.now());
  if (ru > .92 && !roofLanded) { roofLanded = true; burst(roof.position.y); thud(); celebrate(5); }
  if (ru < .3) roofLanded = false;
  updateFireworks(dt);
  if (hoverScreen !== lastHover) { if (hoverScreen) tick(); lastHover = hoverScreen; }
  if (manualT === null) tRange.value = Math.round(tNow * 100);
  if (windGain) windGain.gain.value = .03 + clamp01(camera.position.y / 80) * .05;
  updateCars(T, night); updateClouds(dt, night); updateParticles(dt); adapt(dt);
  levels.forEach((L, i) => {
    if (i < 2) return;
    const u = clamp01(bp * 7.2 - (i - 2));
    if (u > .92 && !landed[i]) { landed[i] = true; burst(L.userData.base); thud(); }
    if (u < .3) landed[i] = false;
  });
  screens.forEach(sc => { sc.scale.setScalar(lerp(sc.scale.x, sc === hoverScreen ? 1.035 : 1, .12)); });
  rx = lerp(rx, cx, .2); ry = lerp(ry, cy, .2); cursor.style.transform = `translate(${rx}px, ${ry}px)`;
  composer.render();
  requestAnimationFrame(frame);
}
frame();
