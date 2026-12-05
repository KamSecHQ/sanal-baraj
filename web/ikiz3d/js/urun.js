// Ürün stüdyosu: Sanal Baraj'ın ürünleri şehirden ayrı, tek başına. Akıllı kit bodrumdaki depoya parça parça takılır,
// sonra 24 saat çalışır, depremde kapanır; pompa ve enerji idarenin pompasından hidrofora; gri su ünitesi duştan tuvalete;
// yapay zekâ ve bulut (optimizasyon, tahmin hatası, sızıntı avı, dil modeli, kenar); iklim ve sürdürülebilirlik (su, enerji,
// karbon, sel, dayanıklılık, göstergeler); dijital ikiz katman katman kurulur.
// Rakamlar: simülasyon özeti (data/<ilçe>/summary.json), parça fiyatları maliyet tablosundan (tahmin, teklif alınmadı),
// güvenlik kuralları saha simülatöründen (27 Ekim, ssd-eski dalı Faz 24, 31, 32). Minyatür şehir ve şebeke temsilîdir.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createVoice, initTalk } from './urun-ses.js';

const $ = (s) => document.querySelector(s);
const nf = (v, d = 0) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (a, h) => { const x = ((h % 24) + 24) % 24, i = Math.floor(x), f = x - i; return a[i] * (1 - f) + a[(i + 1) % 24] * f; };
const hh = (h) => { const x = ((h % 24) + 24) % 24; return `${String(Math.floor(x)).padStart(2, '0')}:${String(Math.floor((x % 1) * 60)).padStart(2, '0')}`; };

const SLUG = new URLSearchParams(location.search).get('bolge') || 'bayrampasa';
const S = await fetch(`../../data/${SLUG}/summary.json`).then((r) => r.json());
// saha doğrulaması (scripts/saha_dogrulama.py): yoksa bölüm yalnız metinle kalır
const DOG = await fetch('../../data/dogrulama.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
// tahmin hatası dayanıklılığı (scripts/tahmin_dayaniklilik.py) ve sızıntı avı (leak.json): yoksa bölüm metinle kalır
const DAY = await fetch(`../../data/${SLUG}/dayaniklilik.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const LEAK = await fetch(`../../data/${SLUG}/leak.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
// iklim ve sürdürülebilirlik göstergeleri (scripts/iklim.py)
const IK = await fetch(`../../data/${SLUG}/iklim.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);

// ---------------------------------------------------------------- sahne
const host = $('#gl');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(innerWidth, innerHeight);   // yavaşsa 1'e iner
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x061017, 14, 34);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.05, 200);
camera.position.set(4, 3, 6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.07; controls.minDistance = 0.8; controls.maxDistance = 22; controls.maxPolarAngle = Math.PI * 0.49;
const key = new THREE.DirectionalLight(0xfff3e2, 2.4); key.position.set(4, 7, 5); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4; Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 20 }); key.shadow.bias = -0.0005;
scene.add(key);
const rim = new THREE.DirectionalLight(0x6fc8ff, 1.6); rim.position.set(-6, 4, -5); scene.add(rim);
scene.add(new THREE.HemisphereLight(0x9fd0ff, 0x0b1820, 0.55));
// stüdyo zemini: koyu disk, ince ızgara, kenara doğru kaybolan halka
const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 96), new THREE.MeshStandardMaterial({ color: 0x0c1a22, roughness: 0.55, metalness: 0.2 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const grid = new THREE.GridHelper(28, 56, 0x1e4a5c, 0x12303c); grid.position.y = 0.002; grid.material.transparent = true; grid.material.opacity = 0.35; scene.add(grid);
const halo = new THREE.Mesh(new THREE.RingGeometry(3.6, 3.66, 128), new THREE.MeshBasicMaterial({ color: 0x42b9dd, transparent: true, opacity: 0.35 }));
halo.rotation.x = -Math.PI / 2; halo.position.y = 0.004; scene.add(halo);

// son işlem hedefi çoklu örneklemeli (MSAA): yoksa parlama geçişi kenar yumuşatmayı kaybettirir, görüntü tırtıklı olur
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { samples: 4, type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.5, 0.5, 0.86); composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- malzeme ve yardımcılar
// Dokular tuvalde üretilir (dış dosya yok): beton, sıva, fırçalanmış metal, devre kartı, etiketler, su yüzeyi
const ANISO = renderer.capabilities.getMaxAnisotropy();
function canvasTex(w, h, draw, rep = [1, 1], color = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = ANISO;
  if (color) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function speckle(g, w, h, n, amp, size = 2) { for (let i = 0; i < n; i++) { const v = Math.random() - 0.5; g.fillStyle = v > 0 ? `rgba(255,255,255,${v * amp})` : `rgba(0,0,0,${-v * amp})`; g.fillRect(Math.random() * w, Math.random() * h, size, size); } }
function blotch(g, w, h, n, col) { for (let i = 0; i < n; i++) { const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 90, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); } }
const TX = {
  concrete: canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#6a6660'; g.fillRect(0, 0, w, h); blotch(g, w, h, 26, 'rgba(40,36,30,.18)'); blotch(g, w, h, 18, 'rgba(255,250,240,.08)'); speckle(g, w, h, 26000, 0.22, 2);
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); }, [4, 1.5]),
  concreteR: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#e0e0e0'; g.fillRect(0, 0, w, h); speckle(g, w, h, 9000, 0.5, 2); }, [4, 1.5], false),
  plaster: canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#4a5352'; g.fillRect(0, 0, w, h); blotch(g, w, h, 30, 'rgba(0,0,0,.12)'); speckle(g, w, h, 30000, 0.12, 1.5);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, h * 0.8, w, h * 0.2); }, [3, 1.2]),
  brushed: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.12})`; g.fillRect(0, Math.random() * h, w, 1); } }, [1, 1], false),
  pcb: canvasTex(512, 600, (g, w, h) => {
    g.fillStyle = '#0f5a35'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(212,175,85,.85)'; g.lineWidth = 3;
    for (let i = 0; i < 70; i++) { let x = 20 + Math.random() * (w - 40), y = 20 + Math.random() * (h - 40); g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 3; k++) { if (Math.random() < 0.5) x = 20 + Math.random() * (w - 40); else y = 20 + Math.random() * (h - 40); g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = '#d4af55'; for (let i = 0; i < 160; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 4, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '600 26px "IBM Plex Mono", monospace'; g.fillText('SANAL BARAJ · KİT v1', 24, h - 26);
    g.font = '500 18px "IBM Plex Mono", monospace'; g.fillText('ESP32-S3', 60, 70); g.fillText('LTE-M', 330, 70); g.fillText('IMU', 120, 360); g.fillText('24V', 420, 400); }),
  water: canvasTex(256, 256, (g, w, h) => { const im = g.createImageData(w, h); // dalga normal haritası
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.sin(x * 0.11 + Math.sin(y * 0.07) * 2) + Math.sin(y * 0.13 + Math.cos(x * 0.05) * 2) * 0.8;
      const b = Math.cos(x * 0.09 - y * 0.06) * 0.7, i = (y * w + x) * 4; im.data[i] = 128 + a * 24; im.data[i + 1] = 128 + b * 24; im.data[i + 2] = 255; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); }, [3, 3], false),
};
// etiket (parçanın üstündeki yazı plakası)
function plate(lines, w = 0.16, h = 0.07, bg = '#e9edf0', fg = '#1b252b') {
  const tex = canvasTex(512, Math.round(512 * h / w), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = '#42b9dd'; g.fillRect(0, 0, 14, H);
    g.fillStyle = fg; lines.forEach((t, i) => { g.font = `${i ? 500 : 700} ${i ? 40 : 52}px "IBM Plex Sans", sans-serif`; g.fillText(t, 36, 64 + i * 56); }); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })); return m;
}
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1, ...o });
const M = {
  brass: mat(0xc9a24c, { metalness: 0.95, roughness: 0.28 }), steel: mat(0xc3ccd2, { metalness: 0.9, roughness: 0.26 }),
  dark: mat(0x262e33, { roughness: 0.55, metalness: 0.3 }), gray: mat(0x6c777d, { roughness: 0.5 }), pvc: mat(0xe7eaec, { roughness: 0.42 }),
  copper: mat(0xbd7650, { metalness: 0.9, roughness: 0.3 }), pcb: mat(0x15603a, { roughness: 0.55 }), chip: mat(0x111417, { roughness: 0.35 }),
  shield: mat(0xd5d9dc, { metalness: 0.9, roughness: 0.22 }), concrete: mat(0x5d5a55, { roughness: 0.95 }), wall: mat(0x37403f, { roughness: 0.95 }),
  blue: mat(0x1d6fb6, { metalness: 0.3, roughness: 0.35 }), red: mat(0xc8402f, { metalness: 0.3, roughness: 0.4 }), orange: mat(0xeb8b2c, { roughness: 0.4, metalness: 0.2 }),
  bat: mat(0x2a7fc8, { roughness: 0.35, metalness: 0.2 }), black: mat(0x0b0d0f, { roughness: 0.6 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xd6eef6, transparent: true, opacity: 0.16, roughness: 0.08, metalness: 0, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1 }),
  glassT: new THREE.MeshPhysicalMaterial({ color: 0xffd9a8, transparent: true, opacity: 0.22, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }),
  water: new THREE.MeshPhysicalMaterial({ color: 0x2aa6de, transparent: true, opacity: 0.72, roughness: 0.05, emissive: 0x0b4f75, emissiveIntensity: 0.5, depthWrite: false }),
  gwater: new THREE.MeshPhysicalMaterial({ color: 0x8fae9a, transparent: true, opacity: 0.75, roughness: 0.1, emissive: 0x213a2a, emissiveIntensity: 0.4, depthWrite: false }),
  green: new THREE.MeshPhysicalMaterial({ color: 0x86e07a, transparent: true, opacity: 0.7, roughness: 0.08, emissive: 0x2f6b28, emissiveIntensity: 0.6, depthWrite: false }),
};
Object.assign(M.concrete, { map: TX.concrete, roughnessMap: TX.concreteR, color: new THREE.Color(0xffffff) });
Object.assign(M.wall, { map: TX.plaster, color: new THREE.Color(0xffffff) });
for (const k of ['brass', 'copper', 'steel', 'shield']) M[k].roughnessMap = TX.brushed;
Object.assign(M.pcb, { map: TX.pcb, color: new THREE.Color(0xffffff), roughness: 0.45 });
M.water.normalMap = TX.water; M.water.normalScale = new THREE.Vector2(0.35, 0.35);
const glow = (c, i = 2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) });
const mesh = (geo, m, p, r) => { const o = new THREE.Mesh(geo, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); o.castShadow = true; o.receiveShadow = true; return o; };
const grp = (...c) => { const g = new THREE.Group(); c.forEach((x) => x && g.add(x)); return g; };
function pipe(a, b, r, m) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const o = mesh(new THREE.CylinderGeometry(r, r, L, 20), m);
  o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o;
}
function tube(points, r, m) { const c = new THREE.CatmullRomCurve3(points); const g = new THREE.TubeGeometry(c, 120, r, 8); const o = mesh(g, m); o.userData.curve = c; return o; }
function ringPulse(color) { const m = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.075, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; }

// ---------------------------------------------------------------- parçalar ve bölümler (ortak motor)
// Her parça bir bölümde sahneye girer (uçarak), istenirse bir bölümde çıkar. "Patlatılmış görünüm" parçaları ayırır.
function makeProduct() {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const parts = [];
  return {
    root, parts,
    add(id, g, o = {}) {
      root.add(g);
      const p = { id, g, home: g.position.clone(), from: V(...(o.from || [0, 1.4, 0])), ex: V(...(o.ex || [0, 0, 0])), step: o.step ?? 0, until: o.until ?? 99,
        delay: o.delay || 0, label: o.label, price: o.price, isNew: o.isNew, grow: o.grow, lo: V(...(o.lo || [0, 0.25, 0])), k: 0, t0: null, shown: false };
      g.visible = false; parts.push(p); return p;
    },
  };
}

// ================================================================= 1) AKILLI KİT
function buildKit() {
  const P = makeProduct();
  const pipeY = 1.42, tankTop = 1.2;
  // bodrum: zemin plakası, arka duvar, şebeke duvarı
  P.add('oda', grp(
    mesh(new THREE.BoxGeometry(7.2, 0.06, 2.6), M.concrete, [-0.9, 0.03, -0.1]),
    mesh(new THREE.BoxGeometry(7.2, 2.9, 0.12), M.wall, [-0.9, 1.45, -1.06]),
    mesh(new THREE.BoxGeometry(0.14, 2.9, 2.6), M.wall, [-4.43, 1.45, -0.1]),
  ), { step: 0, from: [0, -0.3, 0] });
  // depo
  const water = mesh(new THREE.BoxGeometry(1.42, 1, 0.98), M.water); water.castShadow = false;
  const tank = grp(mesh(new RoundedBoxGeometry(1.52, 1.1, 1.08, 4, 0.07), M.glass, [0, 0.61, 0]), water,
    mesh(new THREE.BoxGeometry(1.56, 0.06, 1.12), M.gray, [0, 0.06, 0]), mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 32), M.gray, [0.3, tankTop, 0.1]));
  for (const y of [0.32, 0.62, 0.92]) tank.add(mesh(new RoundedBoxGeometry(1.56, 0.035, 1.12, 2, 0.015), new THREE.MeshPhysicalMaterial({ color: 0xdff0f6, transparent: true, opacity: 0.22, roughness: 0.2, depthWrite: false }), [0, y, 0]));
  const wsurf = mesh(new THREE.PlaneGeometry(1.42, 0.98), new THREE.MeshPhysicalMaterial({ color: 0x5fc4ee, transparent: true, opacity: 0.55, roughness: 0.04, normalMap: TX.water, normalScale: new THREE.Vector2(0.6, 0.6), depthWrite: false }), [0, 0.6, 0], [-Math.PI / 2, 0, 0]);
  wsurf.castShadow = false; tank.add(wsurf);
  const tankP = P.add('depo', tank, { step: 0, from: [0, -0.5, 0], label: 'Bina deposu', lo: [0, 1.45, 0] });
  // şebeke hattı: duvardan girer, depo kapağından iner
  const inlet = grp(pipe(V(-4.4, pipeY, 0), V(-0.45, pipeY, 0), 0.045, M.copper), pipe(V(-0.45, pipeY, 0), V(-0.45, tankTop - 0.02, 0), 0.045, M.copper),
    mesh(new THREE.SphereGeometry(0.06, 16, 12), M.copper, [-0.45, pipeY, 0]));
  for (const x of [-3.7, -1.65, -0.75]) inlet.add(pipe(V(x, 0.06, -0.02), V(x, pipeY - 0.05, -0.02), 0.012, M.steel), mesh(new THREE.TorusGeometry(0.052, 0.01, 8, 24), M.steel, [x, pipeY, 0], [0, Math.PI / 2, 0]),
    mesh(new THREE.BoxGeometry(0.1, 0.012, 0.1), M.steel, [x, 0.066, -0.02]));
  for (const x of [-3.2, -0.6]) inlet.add(mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.05, 20), M.copper, [x, pipeY, 0], [0, 0, Math.PI / 2]));
  P.add('hat', inlet, { step: 0, from: [-1.5, 0, 0], label: 'Şebekeden gelen hat', lo: [-3.7, pipeY + 0.25, 0] });
  // şamandıralı vana (bugün): kol ve top; vana gelince çıkar
  const flt = grp(pipe(V(-0.45, tankTop - 0.08, 0), V(-0.05, 1.0, 0.05), 0.012, M.brass), mesh(new THREE.SphereGeometry(0.1, 20, 14), mat(0xe9d6a0, { roughness: 0.4 }), [-0.02, 0.98, 0.05]));
  P.add('samandira', flt, { step: 0, until: 1, from: [0, 0.6, 0], label: 'Şamandıra (bugün)', lo: [0.05, 0.5, 0] });
  // hidrofor
  const hyd = grp(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.62, 28), M.blue, [1.55, 0.4, 0.25]), mesh(new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.blue, [1.55, 0.71, 0.25]),
    mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 24), M.red, [1.55, 0.18, -0.25], [0, 0, Math.PI / 2]), mesh(new THREE.BoxGeometry(0.22, 0.12, 0.2), M.dark, [1.36, 0.18, -0.25]),
    pipe(V(0.76, 0.2, 0), V(1.2, 0.2, -0.25), 0.035, M.copper), pipe(V(1.72, 0.18, -0.25), V(1.95, 0.18, -0.25), 0.035, M.copper), pipe(V(1.95, 0.18, -0.25), V(1.95, 2.9, -0.25), 0.035, M.copper));
  { const dial = canvasTex(256, 256, (g, w) => { g.fillStyle = '#f4f4f0'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 4, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 6; g.stroke();
      for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.75 + 1.5 * i / 10); g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 92, w / 2 + Math.sin(a) * 92); g.lineTo(w / 2 + Math.cos(a) * 110, w / 2 + Math.sin(a) * 110); g.stroke(); }
      g.strokeStyle = '#c8402f'; g.lineWidth = 7; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2 + Math.cos(Math.PI * 1.7) * 90, w / 2 + Math.sin(Math.PI * 1.7) * 90); g.stroke(); g.fillStyle = '#222'; g.font = '600 26px sans-serif'; g.fillText('bar', 106, 190); });
    const gauge = grp(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 28), M.steel, [0, 0, 0], [Math.PI / 2, 0, 0]), mesh(new THREE.CircleGeometry(0.052, 28), new THREE.MeshBasicMaterial({ map: dial }), [0, 0, 0.014])); gauge.position.set(1.55, 0.86, 0.47); hyd.add(gauge); }
  for (let i = 0; i < 8; i++) hyd.add(mesh(new THREE.TorusGeometry(0.115, 0.008, 6, 24), M.red, [1.47 + i * 0.024, 0.18, -0.25], [0, Math.PI / 2, 0]));
  P.add('hidrofor', hyd, { step: 0, from: [1, 0, 0], label: 'Hidrofor → daireler', lo: [1.6, 1.2, 0.2] });

  // 1. motorlu küresel vana: pirinç gövde, kesitte top, üstte motor ve konum göstergesi
  const ball = mesh(new THREE.SphereGeometry(0.075, 28, 18), M.steel); const bore = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 16), M.black, [0, 0, 0], [0, 0, Math.PI / 2]);
  const ballG = grp(ball, bore);
  const ind = mesh(new THREE.BoxGeometry(0.2, 0.02, 0.04), glow(0x42b9dd, 1.6), [0, 0.43, 0]);
  const prof = [[0.05, -0.13], [0.062, -0.13], [0.062, -0.1], [0.075, -0.095], [0.1, -0.06], [0.108, 0], [0.1, 0.06], [0.075, 0.095], [0.062, 0.1], [0.062, 0.13], [0.05, 0.13]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = mesh(new THREE.LatheGeometry(prof, 40), M.brass, [0, 0, 0], [0, 0, Math.PI / 2]);
  const fins = grp(...[0, 1, 2, 3, 4, 5].map((i) => mesh(new THREE.BoxGeometry(0.008, 0.16, 0.24), mat(0x34424a, { roughness: 0.4, metalness: 0.5 }), [-0.1 + i * 0.04, 0.3, 0])));
  const vlab = plate(['24 V · DN25', '≤10 sn kapanır'], 0.2, 0.08); vlab.position.set(0, 0.3, 0.124);
  const valve = grp(body, ballG, fins, vlab, mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.05, 12), M.black, [0.15, 0.36, 0], [0, 0, Math.PI / 2]),
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 12), M.steel, [0, 0.14, 0]),
    mesh(new RoundedBoxGeometry(0.26, 0.2, 0.2, 3, 0.03), mat(0x3b4a52, { roughness: 0.4 }), [0, 0.3, 0]), ind,
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6), M.brass, [-0.15, 0, 0], [0, 0, Math.PI / 2]), mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6), M.brass, [0.15, 0, 0], [0, 0, Math.PI / 2]));
  valve.position.set(-1.3, pipeY, 0);
  P.add('vana', valve, { step: 1, from: [0, 1.6, 0.6], ex: [0, 0.9, 0.7], label: 'Motorlu küresel vana', price: '60–90 €', lo: [0, 0.62, 0] });
  // 2. basınç transmitteri
  const pt = grp(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 16), M.copper, [0, 0.07, 0]), mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 6), M.steel, [0, 0.14, 0]),
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 24), M.steel, [0, 0.28, 0]), mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 16), M.dark, [0, 0.42, 0]));
  { const l = plate(['0–10 bar', '4–20 mA'], 0.1, 0.05); l.position.set(0, 0.29, 0.052); pt.add(l); }
  pt.position.set(-2.85, pipeY, 0);
  P.add('basinc', pt, { step: 2, from: [0, 1.5, 0.5], ex: [0, 0.9, 0.7], label: 'Basınç transmitteri', price: '40–70 €', lo: [0, 0.68, 0] });
  // 3. seviye sensörü + darbe halkaları
  const lvl = grp(mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.09, 32), mat(0xe8ecee, { roughness: 0.3 }), [0, 0.05, 0]), mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 32), glow(0x42b9dd, 1.2), [0, -0.0, 0]),
    mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 12), M.dark, [0, 0.13, 0]));
  lvl.position.set(0.3, tankTop + 0.03, -0.25);
  const lvlP = P.add('seviye', lvl, { step: 3, from: [0, 1.3, 0], ex: [0, 0.8, 0], label: 'Seviye sensörü', price: '35–80 €', lo: [0, 0.4, 0] });
  const pulses = [0, 1, 2].map(() => { const r = ringPulse(0x7fd8f2); r.position.set(0.3, tankTop, -0.25); P.root.add(r); return r; });
  // 4–5. kit kutusu: taban, kart, ESP32-S3, modem, anten, ivmeölçer, batarya, kapak
  const BX = V(-2.25, 2.15, -0.9);
  const boxBase = mesh(new RoundedBoxGeometry(0.46, 0.56, 0.1, 3, 0.02), mat(0xb8bfc4, { roughness: 0.35 }));
  const glands = [-0.12, 0.0, 0.12, 0.2].map((x) => mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.04, 14), M.dark, [x, -0.29, 0.02]));
  const boxG = grp(boxBase, ...glands); boxG.position.copy(BX);
  P.add('kutu', boxG, { step: 4, from: [0, 0, 1.2], ex: [0, 0, 0.3], label: 'IP65 kit kutusu', price: '20–35 €', lo: [0, 0.48, 0.1] });
  const pcb = mesh(new THREE.BoxGeometry(0.36, 0.42, 0.012), M.pcb); pcb.position.copy(BX).add(V(0, 0, 0.06));
  P.add('kart', pcb, { step: 4, delay: 0.5, from: [0, 0, 1], ex: [0, 0, 0.55] });
  const esp = grp(mesh(new THREE.BoxGeometry(0.1, 0.13, 0.012), M.shield), mesh(new THREE.BoxGeometry(0.1, 0.03, 0.006), M.chip, [0, -0.08, 0]));
  esp.position.copy(BX).add(V(-0.08, 0.1, 0.073));
  P.add('esp', esp, { step: 4, delay: 1.0, from: [0, 0.2, 1], ex: [-0.2, 0.15, 0.8], label: 'ESP32-S3 + LTE-M', price: '25–40 €', lo: [0, 0.12, 0] });
  const modem = grp(mesh(new THREE.BoxGeometry(0.09, 0.07, 0.012), M.shield), mesh(new THREE.BoxGeometry(0.03, 0.02, 0.008), M.chip, [0.02, -0.015, 0.008]));
  modem.position.copy(BX).add(V(0.08, 0.12, 0.073));
  P.add('modem', modem, { step: 4, delay: 1.3, from: [0, 0.2, 1], ex: [0.2, 0.2, 0.8] });
  const ant = grp(mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.26, 10), M.black, [0, 0.13, 0]), mesh(new THREE.SphereGeometry(0.018, 10, 8), glow(0x42b9dd, 2), [0, 0.27, 0]));
  ant.position.copy(BX).add(V(0.16, 0.28, 0));
  P.add('anten', ant, { step: 4, delay: 1.6, from: [0, 0.6, 0], ex: [0.1, 0.35, 0] });
  const acc = mesh(new THREE.BoxGeometry(0.035, 0.035, 0.01), M.chip.clone()); acc.position.copy(BX).add(V(-0.06, -0.06, 0.073));
  P.add('ivme', acc, { step: 5, from: [0, 0, 1], ex: [-0.25, -0.05, 0.8], label: 'MEMS ivmeölçer', price: '10–20 €', lo: [0, 0.03, 0.02] });
  const bat = grp(mesh(new RoundedBoxGeometry(0.2, 0.1, 0.05, 2, 0.01), M.bat), mesh(new THREE.BoxGeometry(0.06, 0.02, 0.052), glow(0x5cd19e, 1.2), [0.05, 0.02, 0]));
  { const l = plate(['LiFePO₄', '12,8 V'], 0.1, 0.045, '#1d5f99', '#ffffff'); l.position.set(-0.03, 0, 0.026); bat.add(l); }
  bat.position.copy(BX).add(V(0.05, -0.15, 0.09));
  P.add('batarya', bat, { step: 5, delay: 0.6, from: [0, -0.4, 1], ex: [0.25, -0.25, 0.8], label: 'LiFePO₄ batarya', price: '25–40 €', lo: [0, 0.07, 0] });
  const lid = mesh(new RoundedBoxGeometry(0.46, 0.56, 0.03, 3, 0.012), new THREE.MeshPhysicalMaterial({ color: 0xcfe4ec, transparent: true, opacity: 0.25, roughness: 0.15, depthWrite: false }));
  { const l = plate(['Sanal Baraj', 'akıllı kit · IP65'], 0.2, 0.08); l.position.set(0, -0.17, 0.017); lid.add(l); }
  lid.position.copy(BX).add(V(0, 0, 0.13));
  P.add('kapak', lid, { step: 5, delay: 1.6, from: [0, 0, 0.8], ex: [0, 0, 1.25] });
  const leds = [0, 1, 2].map((i) => { const l = mesh(new THREE.SphereGeometry(0.01, 8, 6), glow([0x5cd19e, 0x42b9dd, 0xeba43c][i], 2.5)); l.position.copy(BX).add(V(-0.15 + i * 0.03, 0.22, 0.148)); P.root.add(l); l.visible = false; return l; });
  // 6. kablolar ve hidrofor arayüzü
  const cabM = mat(0x111518, { roughness: 0.6 });
  const cables = [
    [BX.clone().add(V(-0.1, -0.28, 0.05)), V(-2.5, 1.9, -0.6), V(-2.85, pipeY + 0.6, -0.1), V(-2.85, pipeY + 0.43, 0)],
    [BX.clone().add(V(0.05, -0.28, 0.05)), V(-1.8, 1.95, -0.5), V(-1.3, pipeY + 0.55, -0.1), V(-1.3, pipeY + 0.4, 0)],
    [BX.clone().add(V(0.2, -0.2, 0.05)), V(-0.8, 2.05, -0.7), V(0.2, 1.7, -0.4), V(0.3, tankTop + 0.2, -0.25)],
    [BX.clone().add(V(0.22, -0.1, 0.05)), V(0.2, 2.25, -0.85), V(1.3, 1.1, -0.5), V(1.36, 0.27, -0.25)],
  ].map((pts) => tube(pts, 0.012, cabM));
  cables.forEach((c, i) => P.add('kablo' + i, c, { step: 6, delay: i * 0.3, from: [0, 0, 0], grow: true }));
  const relay = mesh(new RoundedBoxGeometry(0.12, 0.1, 0.08, 2, 0.01), M.dark); relay.position.set(1.36, 0.32, -0.25);
  P.add('role', relay, { step: 6, delay: 1.2, from: [0, 0.6, 0], ex: [0, 0.4, 0.3], label: 'Hidrofor arayüzü', lo: [0, 0.2, 0] });
  // 7. mikro türbin (yeni fikir): turuncu saydam gövde, dönen kanat
  const rotor = grp(...[0, 1, 2, 3, 4].map((i) => { const b = mesh(new THREE.BoxGeometry(0.012, 0.1, 0.035), M.orange); b.rotation.x = (i / 5) * Math.PI * 2; b.position.set(0, 0.04 * Math.cos((i / 5) * Math.PI * 2), 0.04 * Math.sin((i / 5) * Math.PI * 2)); return b; }));
  const turb = grp(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 28, 1, true), M.glassT, [0, 0, 0], [0, 0, Math.PI / 2]), rotor,
    mesh(new THREE.BoxGeometry(0.1, 0.1, 0.08), M.orange, [0, -0.14, 0.04]), mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.02, 28), M.orange, [-0.11, 0, 0], [0, 0, Math.PI / 2]), mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.02, 28), M.orange, [0.11, 0, 0], [0, 0, Math.PI / 2]));
  turb.position.set(-2.1, pipeY, 0);
  P.add('turbin', turb, { step: 7, from: [0, 1.4, 0.6], ex: [0, -0.7, 0.7], label: 'Mikro türbin', isNew: true, lo: [0, 0.35, 0] });
  // bulut (dijital ikiz) ve veri yayı
  const cloud = grp(mesh(new THREE.IcosahedronGeometry(0.16, 1), new THREE.MeshStandardMaterial({ color: 0x42b9dd, emissive: 0x42b9dd, emissiveIntensity: 1.4, wireframe: true })),
    mesh(new THREE.IcosahedronGeometry(0.1, 1), glow(0x7fd8f2, 1.5)));
  cloud.position.set(-0.35, 2.8, -0.7);
  P.add('bulut', cloud, { step: 8, from: [0, 1.5, 0], label: 'Dijital ikiz (bulut)', lo: [0, 0.32, 0] });
  const arcCurve = new THREE.QuadraticBezierCurve3(BX.clone().add(V(0.16, 0.56, 0)), V(-1.4, 3.15, -0.8), cloud.position.clone());
  const arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(arcCurve.getPoints(60)), new THREE.LineDashedMaterial({ color: 0x42b9dd, dashSize: 0.06, gapSize: 0.05, transparent: true, opacity: 0.8 }));
  arc.computeLineDistances(); P.add('yay', arc, { step: 8, from: [0, 0, 0], grow: true });
  const packets = [0, 1].map((i) => { const m = mesh(new THREE.SphereGeometry(0.035, 12, 8), glow(i ? 0xeba43c : 0x7fd8f2, 2.4)); P.root.add(m); m.visible = false; return m; });
  // akan su parçacıkları (hat boyunca)
  const flowPts = [V(-4.4, pipeY, 0), V(-0.45, pipeY, 0), V(-0.45, tankTop, 0)];
  const flowCurve = new THREE.CatmullRomCurve3(flowPts, false, 'catmullrom', 0);
  const NF = 70, fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NF * 3), 3));
  const flow = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0x9fe4ff, size: 0.045, transparent: true, opacity: 0.95, depthWrite: false })); P.root.add(flow);
  const fu = Array.from({ length: NF }, (_, i) => i / NF);

  // canlı durum: 24 saat (orkestratörlü ilçe ortalaması, summary.json)
  const H = S.scenarios.on.hourly, cap = S.tank_volume_m3;
  const st = { hour: 2, valve: 0, quakeT: -1, seal: 0 };
  P.update = (dt, ch, ct, t) => {
    const live = ch.live || ch.quake;
    if (live) st.hour = (st.hour + dt * (ch.quake ? 0.12 : 1.1)) % 24; else st.hour = ch.hour ?? st.hour;
    const fill = clamp(at(H.stored_m3, st.hour) / cap * 0.92 + 0.05, 0.05, 0.98);
    const dS = at(H.stored_m3, st.hour + 0.5) - at(H.stored_m3, st.hour - 0.5);
    let want = ch.idx === 0 ? (fill < 0.9 ? 1 : 0) : ch.idx === 1 ? 0.5 + 0.5 * Math.sin(t * 1.3) : live ? clamp(0.25 + dS / 900, 0, 1) : 0.6;
    if (ch.quake) { const q = ct - 3; st.seal = q > 0 ? clamp(q / 2.2) : 0; want = q > 0 ? 0 : want; }
    else st.seal = 0;
    st.valve += (want - st.valve) * Math.min(dt * 3, 1);
    // su seviyesi
    water.scale.y = fill; water.position.y = 0.1 + fill * 0.5;
    wsurf.position.y = 0.1 + fill + 0.002; TX.water.offset.set(t * 0.03, t * 0.02);
    // vana: top döner, gösterge açıklığı gösterir
    ballG.rotation.y = (1 - st.valve) * Math.PI / 2; ind.rotation.y = (1 - st.valve) * Math.PI / 2;
    ind.material.color.setHex(st.seal > 0.5 ? 0xf25a43 : 0x42b9dd).multiplyScalar(1.6);
    // akış parçacıkları
    const pos = fg.attributes.position, sp = st.valve * 0.35;
    for (let i = 0; i < NF; i++) { fu[i] = (fu[i] + dt * sp) % 1; const p = flowCurve.getPointAt(fu[i]); pos.setXYZ(i, p.x, p.y + (Math.random() - 0.5) * 0.02, p.z + (Math.random() - 0.5) * 0.02); }
    pos.needsUpdate = true; flow.visible = st.valve > 0.05 && P.parts.find((p) => p.id === 'hat').shown;
    flow.material.opacity = clamp(st.valve * 1.4) * 0.95;
    // türbin döner (akışla)
    rotor.rotation.x += dt * st.valve * 14;
    // seviye sensörü darbeleri
    const lv = lvlP.shown && lvlP.k > 0.9;
    pulses.forEach((r, i) => { const k = ((t * 0.7 + i / 3) % 1); r.visible = lv; r.position.y = tankTop - k * (tankTop - (0.1 + fill)); r.scale.setScalar(1 + k * 3.5); r.material.opacity = (1 - k) * 0.7; });
    // LED'ler ve paketler
    const boxOn = P.parts.find((p) => p.id === 'kapak').shown;
    leds.forEach((l, i) => { l.visible = boxOn; l.scale.setScalar(0.6 + 0.6 * (Math.sin(t * (3 + i) + i) > 0.6 ? 1 : 0.3)); });
    const cl = P.parts.find((p) => p.id === 'bulut');
    packets.forEach((m, i) => { m.visible = cl.shown && cl.k > 0.9; const k = ((t * 0.45 + i * 0.5) % 1); m.position.copy(arcCurve.getPointAt(i ? 1 - k : k)); });
    // deprem: titreşim
    if (ch.quake) { const q = ct - 1.2, a = q > 0 && q < 2.4 ? Math.sin(q * 40) * 0.018 * (1 - q / 2.4) : 0; P.root.position.x = a; P.root.position.z = a * 0.6; acc.material.emissive?.setHex(q > 0 && q < 4 ? 0xff3322 : 0); }
    else { P.root.position.set(0, 0, 0); acc.material.emissive?.setHex(0); }
    return st;
  };
  P.state = st;
  return P;
}

// ================================================================= 2) GRİ SU ÜNİTESİ
function buildGray() {
  const P = makeProduct();
  // kesit: üst katta duş, altta bodrumda ünite, ortada tuvalet
  P.add('kat', grp(mesh(new THREE.BoxGeometry(6.4, 0.08, 2.2), M.concrete, [0, 0.04, 0]), mesh(new THREE.BoxGeometry(6.4, 0.1, 2.2), M.concrete, [0, 2.2, 0]),
    mesh(new THREE.BoxGeometry(6.4, 4.4, 0.1), M.wall, [0, 2.2, -1.1])), { step: 0, from: [0, -0.3, 0] });
  // tuvalet ve rezervuar, şebekeden mavi besleme
  const toilet = grp(mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.38, 28), M.pvc, [0, 0.19, 0]), mesh(new THREE.TorusGeometry(0.2, 0.035, 10, 32), M.pvc, [0, 0.39, 0], [Math.PI / 2, 0, 0]),
    mesh(new RoundedBoxGeometry(0.42, 0.34, 0.16, 3, 0.03), M.pvc, [0, 0.6, -0.22]));
  toilet.position.set(1.9, 2.25, 0);
  P.add('tuvalet', toilet, { step: 0, from: [0, 1, 0], label: 'Klozet rezervuarı', lo: [0, 1.05, 0] });
  const blue = pipe(V(2.9, 2.6, -0.95), V(2.12, 2.85, -0.3), 0.025, M.blue);
  P.add('icme', blue, { step: 0, until: 6, from: [0.8, 0, 0], label: 'İçme suyu (bugün)', lo: [-0.4, 0.3, 0] });
  // duş
  const shower = grp(mesh(new THREE.BoxGeometry(0.8, 0.06, 0.8), M.pvc, [0, 2.3, 0]), pipe(V(0.3, 2.3, -0.35), V(0.3, 3.9, -0.35), 0.02, M.steel),
    pipe(V(0.3, 3.9, -0.35), V(0, 3.9, -0.1), 0.02, M.steel), mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.05, 20), M.steel, [0, 3.87, -0.1]));
  shower.position.set(-1.9, 0, 0);
  P.add('dus', shower, { step: 1, from: [0, 1.2, 0], label: 'Duş ve lavabo', lo: [0, 4.1, 0] });
  const drops = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(120 * 3), 3)), new THREE.PointsMaterial({ color: 0xa9dcff, size: 0.03, transparent: true, opacity: 0.85 }));
  P.root.add(drops);
  const gpipeM = mat(0x8a8f8c, { roughness: 0.5 });
  const drain = grp(pipe(V(-1.9, 2.3, 0), V(-1.9, 1.35, 0), 0.04, gpipeM));
  P.add('toplama', drain, { step: 1, delay: 0.4, from: [0, 0.8, 0] });
  // bodrum ünitesi: toplama deposu → filtre → UV → temiz depo → pompa
  const gwater = mesh(new THREE.BoxGeometry(0.66, 1, 0.56), M.gwater); const cleanW = mesh(new THREE.BoxGeometry(0.66, 1, 0.56), M.green);
  const tankA = grp(mesh(new RoundedBoxGeometry(0.72, 0.9, 0.62, 3, 0.05), M.glass, [0, 0.5, 0]), gwater); tankA.position.set(-1.9, 0.08, 0);
  P.add('depoA', tankA, { step: 1, delay: 0.8, from: [0, -0.6, 0], label: 'Gri su toplama deposu', lo: [0, 1.15, 0] });
  const filt = grp(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.62, 28, 1, true), M.glass, [0, 0.45, 0]),
    ...[0, 1, 2, 3, 4, 5].map((i) => mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 24), mat(0xe9e2c8, { roughness: 0.9 }), [0, 0.2 + i * 0.1, 0])),
    mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 28), M.gray, [0, 0.8, 0]));
  filt.position.set(-0.85, 0.08, 0);
  P.add('filtre', filt, { step: 2, from: [0, 1.2, 0.5], ex: [0, 0.6, 0.6], label: 'Filtre (kaba + ince)', lo: [0, 1.05, 0] });
  const lamp = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 16), glow(0xb07bff, 2.2));
  const uv = grp(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.7, 28, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xc8cfd6, metalness: 0.6, roughness: 0.25, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }), [0, 0.45, 0]), lamp);
  lamp.position.y = 0.45; uv.position.set(-0.15, 0.08, 0);
  P.add('uv', uv, { step: 3, from: [0, 1.2, 0.5], ex: [0, 0.6, 0.6], label: 'UV dezenfeksiyon', lo: [0, 1.05, 0] });
  const tankB = grp(mesh(new RoundedBoxGeometry(0.72, 0.9, 0.62, 3, 0.05), M.glass, [0, 0.5, 0]), cleanW); tankB.position.set(0.75, 0.08, 0);
  P.add('depoB', tankB, { step: 4, from: [0, -0.6, 0], label: 'Arıtılmış gri su deposu', lo: [0, 1.15, 0] });
  const pump = grp(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 20), M.red, [0, 0.12, 0], [0, 0, Math.PI / 2]), mesh(new THREE.BoxGeometry(0.16, 0.12, 0.14), M.dark, [0.17, 0.12, 0]));
  pump.position.set(1.45, 0.08, 0.15);
  P.add('pompa', pump, { step: 4, delay: 0.5, from: [0.6, 0.6, 0], ex: [0.3, 0.3, 0.5], label: 'Pompa', lo: [0, 0.4, 0] });
  const gpipe = grp(pipe(V(-1.55, 0.3, 0), V(-0.98, 0.3, 0), 0.03, gpipeM), pipe(V(-0.72, 0.3, 0), V(-0.26, 0.3, 0), 0.03, gpipeM), pipe(V(-0.04, 0.3, 0), V(0.39, 0.3, 0), 0.03, gpipeM));
  P.add('baglanti', gpipe, { step: 3, delay: 0.6, from: [0, 0, 0] });
  const green = grp(pipe(V(1.11, 0.2, 0.15), V(1.3, 0.2, 0.15), 0.03, mat(0x5cb85c)), pipe(V(1.6, 0.2, 0.15), V(2.6, 0.2, 0.15), 0.03, mat(0x5cb85c)),
    pipe(V(2.6, 0.2, 0.15), V(2.6, 2.86, 0.15), 0.03, mat(0x5cb85c)), pipe(V(2.6, 2.86, 0.15), V(2.12, 2.86, -0.22), 0.03, mat(0x5cb85c)));
  P.add('yesil', green, { step: 6, from: [0, -0.5, 0], label: 'Tuvalete arıtılmış gri su', lo: [2.6, 1.4, 0.15] });
  const over = pipe(V(-2.3, 0.75, 0), V(-2.8, 0.1, 0), 0.03, gpipeM);
  P.add('tasma', over, { step: 4, delay: 1, from: [0, 0, 0], label: 'Taşma → kanalizasyon', lo: [-2.6, 0.6, 0] });
  // 5 kalite güvencesi: bulanıklık sensörü, UV ışık sensörü, üç yollu baypas vanası (kanalizasyona), hava boşluklu şebeke yedeği, kit kutusu
  const turbM = glow(0x5cd19e, 1.6);
  const turb = grp(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 18), M.steel, [0, 0.07, 0]), mesh(new THREE.SphereGeometry(0.03, 14, 10), turbM, [0, 0.16, 0]));
  turb.position.set(-0.02, 0.33, 0);
  P.add('bulaniklik', turb, { step: 5, from: [0, 0.9, 0.4], ex: [0, 0.5, 0.5], label: 'Bulanıklık sensörü', lo: [-0.05, 0.6, 0] });
  const uvs = mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), turbM); uvs.position.set(-0.15, 0.95, 0.12);
  P.add('uvsensor', uvs, { step: 5, delay: 0.3, from: [0, 0.6, 0.4], label: 'UV ışık sensörü', lo: [0, 0.12, 0] });
  const byM = mat(0xc8402f, { roughness: 0.4 });
  const bypass = grp(mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), M.brass, [0, 0, 0]), mesh(new RoundedBoxGeometry(0.12, 0.1, 0.1, 2, 0.01), M.dark, [0, 0.12, 0]),
    pipe(V(0, -0.06, 0), V(0, -0.24, 0), 0.025, byM), pipe(V(0, -0.24, 0), V(0, -0.24, 0.45), 0.025, byM), mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 20), M.dark, [0, -0.25, 0.5]));
  bypass.position.set(0.2, 0.3, 0);
  P.add('baypas', bypass, { step: 5, delay: 0.6, from: [0, 0.8, 0.4], ex: [0, 0.4, 0.6], label: 'Üç yollu vana → kanalizasyon', lo: [0, 0.3, 0] });
  const yedek = grp(pipe(V(1.05, 1.6, -0.95), V(1.05, 1.6, -0.2), 0.022, M.blue), pipe(V(1.05, 1.6, -0.2), V(1.05, 1.18, -0.2), 0.022, M.blue),
    mesh(new THREE.TorusGeometry(0.05, 0.008, 8, 24), glow(0x7fd8f2, 1.4), [1.05, 1.04, -0.2], [Math.PI / 2, 0, 0]));
  P.add('yedek', yedek, { step: 5, delay: 0.9, from: [0, 0.6, 0], label: 'Şebeke yedeği · hava boşluğu', lo: [1.05, 1.25, -0.2] });
  const gkit = grp(mesh(new RoundedBoxGeometry(0.34, 0.42, 0.09, 3, 0.02), mat(0xb8bfc4, { roughness: 0.35 })), ...[0, 1, 2].map((i) => mesh(new THREE.SphereGeometry(0.012, 8, 6), glow([0x5cd19e, 0x42b9dd, 0xeba43c][i], 2.5), [-0.08 + i * 0.04, 0.15, 0.05])));
  gkit.position.set(-0.3, 1.45, -0.98);
  P.add('gkit', gkit, { step: 5, delay: 1.2, from: [0, 0, 0.8], label: 'Kit: aynı kutu, gri suyu da yönetir', lo: [0, 0.35, 0] });
  // kalite bozulunca kanalizasyona giden kırmızı akış
  const NB = 24, bg2 = new THREE.BufferGeometry(); bg2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NB * 3), 3));
  const bflow = new THREE.Points(bg2, new THREE.PointsMaterial({ color: new THREE.Color(0xff7a5c).multiplyScalar(2.2), size: 0.075, transparent: true, depthWrite: false, depthTest: false })); P.root.add(bflow);
  const bpath = new THREE.CatmullRomCurve3([V(0.2, 0.3, 0), V(0.2, 0.06, 0), V(0.2, 0.06, 0.45), V(0.2, 0.05, 0.5)], false, 'catmullrom', 0);
  // 8 kentsel dönüşüm: mahalle mahalle, 2000 öncesi binalar yenilenirken gri su hattını baştan alırsa (İBB 2017 envanteri)
  const DN = S.gray.donusum;
  if (DN) {
    const row = new THREE.Group(); row.position.set(-1.9, 0, 2.5);
    const mxm = Math.max(...DN.mahalleler.map((m) => m.alone_m3_d));
    const barS = mat(0x3f8f3c, { roughness: 0.55, metalness: 0.05 });
    const barG = new THREE.MeshPhysicalMaterial({ color: 0x9be07a, transparent: true, opacity: 0.08, roughness: 0.1, depthWrite: false });
    // mahalle adı ve değeri, çubuğun üstünde kameraya dönük yazı
    const tag = (name, val) => { const c = document.createElement('canvas'); c.width = 320; c.height = 120; const g = c.getContext('2d');
      g.fillStyle = 'rgba(8,20,28,.88)'; g.beginPath(); g.roundRect(4, 4, 312, 112, 22); g.fill();
      g.textAlign = 'center'; g.fillStyle = '#e8f3f6'; g.font = '600 40px "IBM Plex Sans", sans-serif'; g.fillText(name, 160, 52, 290);
      g.fillStyle = '#9be07a'; g.font = '500 34px "IBM Plex Mono", monospace'; g.fillText(val, 160, 98, 290);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, depthTest: false, transparent: true, color: 0xb4b4b4, toneMapped: false }));
      sp.scale.set(0.56, 0.21, 1); sp.renderOrder = 10; return sp; };
    DN.mahalleler.forEach((m, i) => {
      const hA = 1.6 * m.alone_m3_d / mxm, hS = 1.6 * m.saved_m3_d / mxm, x = i * 0.38;
      const sp = tag(m.mahalle, `${nf(m.saved_m3_d)} m³/g`); sp.position.set(x, hA + (i % 2 ? 0.4 : 0.17), 0.14);
      row.add(mesh(new THREE.BoxGeometry(0.24, hA, 0.24), barG, [x, hA / 2, 0]), mesh(new THREE.BoxGeometry(0.24, hS, 0.24), barS, [x, hS / 2, 0]), sp);
    });
    P.add('mahalleler', row, { step: 8, from: [0, -1.8, 0], label: 'Mahalle mahalle: dolu çubuk dönüşümle gelen, soluk çubuk bütün binalar', lo: [2.2, 2.25, 0] });
  }
  // yağmur deposu (çatı) ve aylık denge halkası
  const roof = grp(mesh(new RoundedBoxGeometry(0.9, 0.5, 0.6, 3, 0.05), M.glass, [0, 0.25, 0]), mesh(new THREE.BoxGeometry(0.84, 0.32, 0.54), M.water, [0, 0.18, 0]));
  roof.position.set(2.65, 4.45, -0.3);
  P.add('yagmur', roof, { step: 7, from: [0, 1.2, 0], label: 'Yağmur deposu (çatı)', lo: [0, 0.75, 0] });
  const bars = new THREE.Group(); bars.position.set(0, 0, 2.2);
  const mo = S.gray.monthly, mx = Math.max(...mo.map((m) => m.rain_m3_d + m.gray_m3_d));
  mo.forEach((m, i) => {
    const a = (i / 12) * Math.PI * 2, r = 1.15, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const hr = 1.3 * m.rain_m3_d / mx, hg = 1.3 * m.gray_m3_d / mx;
    bars.add(mesh(new THREE.BoxGeometry(0.16, hr, 0.16), M.water, [x, hr / 2, z]), mesh(new THREE.BoxGeometry(0.16, hg, 0.16), M.green, [x, hr + hg / 2, z]));
  });
  P.add('halka', bars, { step: 7, until: 8, delay: 0.6, from: [0, -1.5, 0], label: '12 ay: yağmur (mavi) + gri su (yeşil)', lo: [0, 1.7, 0] });
  // akış yolu (gri → temiz)
  const path = new THREE.CatmullRomCurve3([V(-1.9, 2.3, 0), V(-1.9, 0.6, 0), V(-1.55, 0.3, 0), V(-0.85, 0.3, 0), V(-0.15, 0.3, 0), V(0.75, 0.4, 0), V(1.45, 0.2, 0.15), V(2.6, 0.2, 0.15), V(2.6, 2.86, 0.15), V(2.12, 2.86, -0.22)], false, 'catmullrom', 0);
  const NF = 90, fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NF * 3), 3)); fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NF * 3), 3));
  const flow = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.05, vertexColors: true, transparent: true, depthWrite: false })); P.root.add(flow);
  const fu = Array.from({ length: NF }, (_, i) => i / NF), cG = new THREE.Color(0xb8b8a8), cC = new THREE.Color(0x9be07a), cc = new THREE.Color();
  P.update = (dt, ch, ct, t) => {
    // duştan damla
    const dp = drops.geometry.attributes.position, dOn = P.parts.find((p) => p.id === 'dus').shown;
    drops.visible = dOn; for (let i = 0; i < 120; i++) { const k = (t * 1.6 + i / 120) % 1; dp.setXYZ(i, -1.9 + Math.sin(i * 7.3) * 0.08, 3.84 - k * 1.5, -0.1 + Math.cos(i * 3.1) * 0.08); } dp.needsUpdate = true;
    // dolan depolar
    gwater.scale.y = 0.45 + 0.15 * Math.sin(t * 0.5); gwater.position.y = 0.06 + gwater.scale.y * 0.5;
    cleanW.scale.y = 0.55 + 0.1 * Math.sin(t * 0.4 + 1); cleanW.position.y = 0.06 + cleanW.scale.y * 0.5;
    lamp.material.color.setHex(0xb07bff).multiplyScalar(1.8 + 0.6 * Math.sin(t * 9));
    // akış: hangi aşamaya kadar kurulduysa oraya kadar
    const reach = [0, 0.18, 0.33, 0.48, 0.62, 0.62, 1, 1, 1, 1][Math.min(ch.idx, 9)];
    const pos = fg.attributes.position, col = fg.attributes.color;
    for (let i = 0; i < NF; i++) { fu[i] = (fu[i] + dt * 0.08) % 1; const u = fu[i] * reach, p = path.getPointAt(u); pos.setXYZ(i, p.x, p.y, p.z); cc.copy(cG).lerp(cC, clamp((u - 0.4) / 0.15)); col.setXYZ(i, cc.r, cc.g, cc.b); }
    pos.needsUpdate = true; col.needsUpdate = true; flow.visible = ch.idx >= 1;
    // kalite güvencesi bölümünde: arada bir bulanıklık yükselir, vana suyu kanalizasyona çevirir
    const bad = ch.idx === 5 && (ct % 8) > 3.5 && (ct % 8) < 6.5;
    turbM.color.setHex(bad ? 0xf25a43 : 0x5cd19e).multiplyScalar(1.8);
    const bp = bg2.attributes.position; for (let i = 0; i < NB; i++) { const p = bpath.getPointAt(((t * 0.5) + i / NB) % 1); bp.setXYZ(i, p.x, p.y, p.z); } bp.needsUpdate = true;
    bflow.visible = bad; if (bad) flow.visible = false; // kalite bozukken tuvalete gri su gitmez
    P.parts.find((p) => p.id === 'halka').g.rotation.y += dt * 0.15;
    return {};
  };
  return P;
}

// ================================================================= 3) DİJİTAL İKİZ
function buildTwin() {
  const P = makeProduct();
  const Y = [0.15, 0.85, 1.55, 2.25, 2.95, 3.65, 4.35];
  const slab = (y, c) => grp(mesh(new RoundedBoxGeometry(3.6, 0.04, 2.4, 3, 0.02), new THREE.MeshPhysicalMaterial({ color: c, transparent: true, opacity: 0.16, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }), [0, y, 0]),
    new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(3.6, 0.04, 2.4)), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.7 })).translateY(y));
  let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  // 0 veri: minyatür binalar (temsilî)
  const city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat(0x9f9a90, { roughness: 0.8 }), 700);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 700; i++) { const x = (rnd() - 0.5) * 3.2, z = (rnd() - 0.5) * 2.0, h = 0.03 + rnd() * rnd() * 0.22; m4.makeScale(0.05 + rnd() * 0.06, h, 0.05 + rnd() * 0.06); m4.setPosition(x, Y[0] + 0.02, z); city.setMatrixAt(i, m4); }
  P.add('veri', grp(slab(Y[0], 0x9fb8c0), city), { step: 0, from: [0, -0.8, 0], label: 'Gerçek veri', lo: [-1.95, Y[0] + 0.3, 1.1] });
  // 1 şebeke modeli: ızgara + düğümler
  const net = []; const nodes = [];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) nodes.push(V(-1.6 + i * 0.4 + (rnd() - 0.5) * 0.12, Y[1] + 0.03, -1.0 + j * 0.4 + (rnd() - 0.5) * 0.12));
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) { const a = nodes[i * 6 + j]; if (i < 8) net.push(a, nodes[(i + 1) * 6 + j]); if (j < 5) net.push(a, nodes[i * 6 + j + 1]); }
  const netL = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(net), new THREE.LineBasicMaterial({ color: 0x42b9dd }));
  const nodeP = new THREE.Points(new THREE.BufferGeometry().setFromPoints(nodes), new THREE.PointsMaterial({ color: 0x9fe4ff, size: 0.06 }));
  P.add('ag', grp(slab(Y[1], 0x42b9dd), netL, nodeP), { step: 1, from: [0, -0.8, 0], label: 'Hidrolik model', lo: [-1.95, Y[1] + 0.3, 1.1] });
  // 2 depolar: dolan silindirler
  const tanks = new THREE.Group(), fills = [];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) {
    const x = -1.4 + i * 0.4, z = -0.8 + j * 0.4;
    tanks.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 18, 1, true), M.glass, [x, Y[2] + 0.14, z]));
    const f = mesh(new THREE.CylinderGeometry(0.1, 0.1, 1, 18), M.water, [x, Y[2] + 0.03, z]); f.userData.ph = rnd(); tanks.add(f); fills.push(f);
  }
  P.add('depolar', grp(slab(Y[2], 0x7fd8f2), tanks), { step: 2, from: [0, -0.8, 0], label: 'Bina depoları', lo: [-1.95, Y[2] + 0.3, 1.1] });
  // 3 orkestratör: gerçek 24 saatlik giriş eğrileri (bugün kırmızı, Sanal Baraj mavi) şerit olarak
  const off = S.scenarios.off.hourly.inflow_m3h, onA = S.scenarios.on.hourly.inflow_m3h, qm = Math.max(...off, ...onA);
  const ribbon = (arr, z, c) => { const pts = arr.concat(arr[0]).map((q, h) => V(-1.6 + h * 3.2 / 24, Y[3] + 0.04 + 0.55 * q / qm, z));
    const shape = []; pts.forEach((p) => shape.push(p.x, Y[3] + 0.03, z, p.x, p.y, z));
    const g = new THREE.BufferGeometry(); const idx = []; for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3)); g.setIndex(idx); g.computeVertexNormals();
    return grp(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })),
      new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: c }))); };
  const cursor = mesh(new THREE.BoxGeometry(0.01, 0.6, 1.1), new THREE.MeshBasicMaterial({ color: 0x7fd8f2, transparent: true, opacity: 0.35, depthWrite: false }), [0, Y[3] + 0.32, 0]);
  P.add('yz', grp(slab(Y[3], 0xeba43c), ribbon(off, -0.35, 0xf25a43), ribbon(onA, 0.35, 0x42b9dd), cursor), { step: 3, from: [0, -0.8, 0], label: 'Orkestratör (yapay zekâ)', lo: [-1.95, Y[3] + 0.3, 1.1] });
  // 4 kit filosu: küçük kutular, yanıp sönen LED'ler
  const kits = new THREE.Group(), kleds = [];
  for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) { const x = -1.5 + i * 0.33, z = -0.6 + j * 0.4;
    kits.add(mesh(new RoundedBoxGeometry(0.12, 0.1, 0.06, 2, 0.01), mat(0xb8bfc4, { roughness: 0.35 }), [x, Y[4] + 0.07, z]));
    const l = mesh(new THREE.SphereGeometry(0.012, 8, 6), glow(0x5cd19e, 2.5), [x + 0.035, Y[4] + 0.12, z + 0.03]); l.userData.ph = rnd(); kleds.push(l); kits.add(l); }
  P.add('kitler', grp(slab(Y[4], 0x5cd19e), kits), { step: 4, from: [0, -0.8, 0], label: 'Kit filosu', lo: [-1.95, Y[4] + 0.3, 1.1] });
  // 5 Konuşan Su: dalga halkası
  const wave = new THREE.Group(), wv = [];
  for (let i = 0; i < 48; i++) { const b = mesh(new THREE.BoxGeometry(0.04, 1, 0.04), glow(0x42b9dd, 1.6), [-1.2 + i * 0.05, Y[5] + 0.05, 0]); wv.push(b); wave.add(b); }
  P.add('konusan', grp(slab(Y[5], 0x42b9dd), wave), { step: 5, from: [0, -0.8, 0], label: 'Konuşan Su', lo: [-1.95, Y[5] + 0.3, 1.1] });
  // 6 senaryolar: halka
  const ring = new THREE.Group(); const names = ['Kesinti', 'Deprem', 'Sızıntı', 'Güneş', 'Enerji', 'Yağmur', 'Gri su', 'Basınç', 'Katılım'];
  names.forEach((n, i) => { const a = (i / names.length) * Math.PI * 2; ring.add(mesh(new THREE.OctahedronGeometry(0.09), glow([0xf25a43, 0xf25a43, 0xeba43c, 0xe9d25b, 0xeba43c, 0x7fd8f2, 0x9be07a, 0xeba43c, 0x42b9dd][i], 1.5), [Math.cos(a) * 1.3, Y[6] + 0.1, Math.sin(a) * 1.0])); });
  P.add('senaryo', grp(slab(Y[6], 0xeaf3f5), ring), { step: 6, from: [0, -0.8, 0], label: 'Senaryolar', lo: [-1.95, Y[6] + 0.3, 1.1] });
  // 7 gerçekle sınama: 127 mahalle, ikizin basıncı (x) ↔ gerçek arıza ihbarı (y), ilçe içi sıralar; dikey pano
  if (DOG) {
    const pano = new THREE.Group(); pano.position.set(2.75, 0.4, -0.2); pano.rotation.y = -0.5;
    pano.add(mesh(new RoundedBoxGeometry(2.0, 2.0, 0.04, 3, 0.03), new THREE.MeshPhysicalMaterial({ color: 0x5cd19e, transparent: true, opacity: 0.1, roughness: 0.1, depthWrite: false }), [0, 1, 0]));
    pano.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([V(-0.9, 0.1, 0.03), V(0.9, 0.1, 0.03), V(-0.9, 0.1, 0.03), V(-0.9, 1.9, 0.03)]), new THREE.LineBasicMaterial({ color: 0xa8bcc3 })));
    const ptsM = { cur: glow(0x7fd8f2, 1.8), oth: glow(0xeba43c, 1.2) };
    for (const r of DOG.mahalleler) pano.add(mesh(new THREE.SphereGeometry(r.ilce === S.name ? 0.035 : 0.024, 10, 8), r.ilce === S.name ? ptsM.cur : ptsM.oth, [-0.9 + 1.8 * r.basinc_min_sira, 0.1 + 1.8 * r.ariza_1000_sira, 0.05]));
    P.add('dogrulama', pano, { step: 7, from: [1.5, 0, 0], label: 'Gerçekle sınama', lo: [0, 2.25, 0] });
  }
  // katmanlar arası veri akışı (aşağıdan yukarı)
  const NS = 160, sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3));
  const streams = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x7fd8f2, size: 0.04, transparent: true, opacity: 0.9, depthWrite: false })); P.root.add(streams);
  const sx = Array.from({ length: NS }, () => [(rnd() - 0.5) * 3, (rnd() - 0.5) * 1.9, rnd()]);
  const Hs = S.scenarios.on.hourly.stored_m3, smax = Math.max(...Hs);
  let hour = 0;
  P.update = (dt, ch, ct, t) => {
    hour = (hour + dt * 1.2) % 24;
    const top = Y[Math.min(ch.idx, 6)] + 0.1;
    const sp = streams.geometry.attributes.position;
    for (let i = 0; i < NS; i++) { const s = sx[i]; s[2] = (s[2] + dt * 0.25) % 1; sp.setXYZ(i, s[0], Y[0] + s[2] * (top - Y[0]), s[1]); }
    sp.needsUpdate = true; streams.visible = ch.idx >= 1;
    fills.forEach((f) => { const k = clamp(at(Hs, hour + f.userData.ph * 3) / smax * 0.9 + (f.userData.ph - 0.5) * 0.2, 0.08, 1); f.scale.y = 0.22 * k; f.position.y = Y[2] + 0.03 + 0.11 * k; });
    cursor.position.x = -1.6 + hour * 3.2 / 24;
    kleds.forEach((l) => l.scale.setScalar(Math.sin(t * 4 + l.userData.ph * 20) > 0.7 ? 1.6 : 0.6));
    wv.forEach((b, i) => { b.scale.y = 0.04 + 0.32 * Math.abs(Math.sin(t * 3 + i * 0.35) * Math.sin(t * 1.3 + i * 0.12)); b.position.y = Y[5] + 0.03 + b.scale.y / 2; });
    ring.rotation.y += dt * 0.25;
    return { hour };
  };
  P.hour = () => hour;
  return P;
}

// ================================================================= 4) POMPA VE ENERJİ
// İdarenin pompa istasyonu (temsilî, üç pompa) → ana hat → bina (depo, giriş türbini, hidrofor, kolon) ve sağda 24 saat kadranı:
// istasyona giren debi saat saat (soluk: bugün, dolu: bölümün senaryosu). Debi, pompa sayısı ve hız simülasyondan.
function buildPump() {
  const P = makeProduct();
  const HS = S.scenarios, mxQ = Math.max(...['off', 'on', 'solar'].flatMap((k) => HS[k].hourly.inflow_m3h));
  const teal = mat(0x0f9e96, { roughness: 0.32, metalness: 0.4 }), tealD = mat(0x0b6f69, { roughness: 0.4, metalness: 0.4 });
  P.add('zemin', mesh(new THREE.BoxGeometry(5.0, 0.06, 2.6), M.concrete, [-0.95, 0.03, 0]), { step: 0, from: [0, -0.3, 0] });
  // --- istasyon: emme ve basma kolektörü, üç pompa (salyangoz, kaplin, motor)
  const st = new THREE.Group(), rotors = [], leds = [], pipeG = mat(0x7d8a91, { metalness: 0.55, roughness: 0.42 });
  st.add(mesh(new THREE.BoxGeometry(1.55, 0.08, 1.9), M.gray, [-2.6, 0.1, 0]));
  st.add(pipe(V(-3.32, 0.38, -0.85), V(-3.32, 0.38, 0.85), 0.075, M.blue), pipe(V(-1.95, 0.78, -0.72), V(-1.95, 0.78, 0.72), 0.07, pipeG));
  [-0.55, 0, 0.55].forEach((z) => {
    st.add(mesh(new THREE.BoxGeometry(1.0, 0.06, 0.34), M.dark, [-2.7, 0.17, z]));
    st.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.13, 32), teal, [-3.08, 0.38, z], [0, 0, Math.PI / 2]));      // salyangoz
    st.add(pipe(V(-3.32, 0.38, z), V(-3.14, 0.38, z), 0.06, M.blue));                                              // emme
    st.add(pipe(V(-3.08, 0.56, z), V(-3.08, 0.78, z), 0.05, pipeG), pipe(V(-3.08, 0.78, z), V(-1.95, 0.78, z), 0.05, pipeG));   // basma
    st.add(mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.46, 32), teal, [-2.66, 0.38, z], [0, 0, Math.PI / 2]));  // motor
    for (let i = 0; i < 8; i++) st.add(mesh(new THREE.TorusGeometry(0.157, 0.007, 6, 28), tealD, [-2.84 + i * 0.05, 0.38, z], [0, Math.PI / 2, 0]));
    st.add(mesh(new THREE.BoxGeometry(0.12, 0.1, 0.14), M.dark, [-2.6, 0.58, z]));                                  // klemens kutusu
    const rot = grp(mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.1, 16), M.steel, [0, 0, 0], [0, 0, Math.PI / 2]), mesh(new THREE.BoxGeometry(0.11, 0.03, 0.15), M.orange));
    rot.position.set(-2.95, 0.38, z); st.add(rot); rotors.push(rot);                                               // kaplin (döner)
    const led = mesh(new THREE.SphereGeometry(0.02, 10, 8), glow(0x5cd19e, 2.4), [-2.6, 0.64, z]); st.add(led); leds.push(led);
  });
  P.add('istasyon', st, { step: 0, from: [-1.2, 0, 0], label: 'İdarenin pompa istasyonu (temsilî)', lo: [-2.6, 1.15, 0] });
  // --- ana hat: istasyondan binanın deposuna
  const yM = 0.78, main = grp(pipe(V(-1.95, yM, 0), V(0.05, yM, 0), 0.06, M.blue), pipe(V(0.05, yM, 0), V(0.05, 0.52, 0), 0.04, M.copper));
  P.add('hat', main, { step: 0, from: [-1, 0, 0], label: 'Şebeke · giriş basıncı', lo: [-0.9, 1.05, 0] });
  // --- bina: bodrum, altı kat, depo, hidrofor, kolon
  const bx = 0.55, F0 = 0.62, FH = 0.42, NFL = 6;
  const bld = new THREE.Group();
  bld.add(mesh(new THREE.BoxGeometry(1.8, 0.6, 0.06), M.wall, [bx, 0.33, -0.66]), mesh(new THREE.BoxGeometry(0.06, 0.6, 1.3), M.wall, [bx - 0.9, 0.33, 0]));
  const slabM = new THREE.MeshPhysicalMaterial({ color: 0xbfe4f0, transparent: true, opacity: 0.14, roughness: 0.15, depthWrite: false, side: THREE.DoubleSide });
  const edgeM = new THREE.LineBasicMaterial({ color: 0x7fd8f2, transparent: true, opacity: 0.55 });
  for (let f = 0; f <= NFL; f++) {
    const y = F0 + f * FH;
    bld.add(mesh(new RoundedBoxGeometry(1.8, 0.035, 1.34, 2, 0.012), slabM, [bx, y, 0]));
    bld.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.8, 0.035, 1.34)), edgeM).translateX(bx).translateY(y));
  }
  for (const [x, z] of [[-0.9, -0.67], [0.9, -0.67], [-0.9, 0.67], [0.9, 0.67]]) bld.add(mesh(new THREE.BoxGeometry(0.05, NFL * FH, 0.05), M.gray, [bx + x, F0 + NFL * FH / 2, z]));
  P.add('bina', bld, { step: 0, from: [0, -0.6, 0], label: 'Apartman (altı kat)', lo: [bx, F0 + NFL * FH + 0.25, 0] });
  const tw = mesh(new THREE.BoxGeometry(0.66, 1, 0.56), M.water); tw.castShadow = false;
  const tank = grp(mesh(new RoundedBoxGeometry(0.72, 0.42, 0.62, 3, 0.04), M.glass, [0, 0.27, 0]), tw, mesh(new THREE.BoxGeometry(0.76, 0.04, 0.66), M.gray, [0, 0.06, 0]));
  tank.position.set(0.05, 0, 0); P.add('depo', tank, { step: 0, from: [0, -0.5, 0], label: 'Bodrum deposu', lo: [-0.1, 0.62, 0.2] });
  const hx = 0.82, hyd = new THREE.Group(), imp = [];
  hyd.add(mesh(new THREE.BoxGeometry(0.42, 0.04, 0.3), M.dark, [hx, 0.08, 0.12]));
  for (const dx of [-0.09, 0.09]) {
    hyd.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 20), teal, [hx + dx, 0.22, 0.12]), mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 20), M.dark, [hx + dx, 0.4, 0.12]));
    for (let i = 0; i < 5; i++) hyd.add(mesh(new THREE.TorusGeometry(0.057, 0.006, 6, 20), tealD, [hx + dx, 0.13 + i * 0.045, 0.12], [Math.PI / 2, 0, 0]));
    const fan = mesh(new THREE.BoxGeometry(0.1, 0.012, 0.022), M.orange, [hx + dx, 0.47, 0.12]); hyd.add(fan); imp.push(fan);
  }
  hyd.add(mesh(new THREE.CapsuleGeometry(0.08, 0.16, 6, 16), M.blue, [hx + 0.02, 0.24, -0.3]));                       // basınç tankı
  hyd.add(pipe(V(0.4, 0.12, 0), V(hx - 0.09, 0.12, 0.12), 0.025, M.copper), pipe(V(hx + 0.09, 0.32, 0.12), V(1.2, 0.32, 0.12), 0.025, M.copper),
    pipe(V(1.2, 0.32, 0.12), V(1.2, 0.32, -0.45), 0.025, M.copper));
  P.add('hidrofor', hyd, { step: 0, from: [0.8, 0, 0], label: 'Hidrofor', lo: [hx, 0.7, 0.12] });
  const riser = grp(pipe(V(1.2, 0.32, -0.45), V(1.2, F0 + (NFL - 0.5) * FH + 0.12, -0.45), 0.028, M.copper));
  const taps = [];
  for (let f = 0; f < NFL; f++) { const y = F0 + f * FH + 0.12; riser.add(pipe(V(1.2, y, -0.45), V(0.55, y, -0.45), 0.014, M.copper));
    const tp = mesh(new THREE.SphereGeometry(0.035, 12, 10), glow(0x42b9dd, 1.2), [0.55, y, -0.45]); riser.add(tp); taps.push(tp); }
  P.add('kolon', riser, { step: 0, from: [0, 0.8, 0], label: 'Kolon → daireler', lo: [1.2, 2.4, -0.45] });
  // --- 24 saat kadranı
  const cx = -0.55, cz = 2.3, R = 0.82, dial = new THREE.Group(), bars = [], ghosts = [];
  dial.add(mesh(new THREE.RingGeometry(R - 0.12, R + 0.12, 96), new THREE.MeshBasicMaterial({ color: 0x0e2a36, transparent: true, opacity: 0.85, side: THREE.DoubleSide }), [cx, 0.006, cz], [-Math.PI / 2, 0, 0]));
  const ghL = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });   // soluk çerçeve: bugün
  for (let h = 0; h < 24; h++) {
    const a = (h + 0.5) / 24 * Math.PI * 2, x = cx + Math.sin(a) * R, z = cz - Math.cos(a) * R;
    const b = mesh(new THREE.BoxGeometry(0.11, 1, 0.11), mat(0x42b9dd, { roughness: 0.6, metalness: 0.0 }), [x, 0.01, z], [0, -a, 0]);
    b.scale.y = 0.02; dial.add(b); bars.push(b);
    const gq = HS.off.hourly.inflow_m3h[h] / mxQ * 1.3, g = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.12, gq, 0.12)), ghL);
    g.position.set(x, gq / 2, z); g.rotation.y = -a; dial.add(g); ghosts.push(g);
  }
  for (const h of [0, 6, 12, 18]) { const a = h / 24 * Math.PI * 2, sp = textSprite(hh(h), '', 0.34); sp.position.set(cx + Math.sin(a) * (R + 0.3), 0.08, cz - Math.cos(a) * (R + 0.3)); dial.add(sp); }
  const hand = grp(mesh(new THREE.BoxGeometry(0.018, 0.018, R - 0.15), glow(0xffffff, 1.6), [0, 0.03, -(R - 0.15) / 2]), mesh(new THREE.SphereGeometry(0.04, 12, 10), glow(0xffffff, 1.6), [0, 0.03, 0]));
  hand.position.set(cx, 0, cz); dial.add(hand);
  P.add('kadran', dial, { step: 1, until: 5, from: [0, -1.2, 0], label: '24 saat: istasyona giren debi', lo: [cx, 1.75, cz] });
  // --- güneş (piyasa fiyatı öğlen düşer)
  const sunM = glow(0xffc94a, 1.5), sun = grp(mesh(new THREE.SphereGeometry(0.2, 32, 20), sunM), mesh(new THREE.RingGeometry(0.27, 0.3, 64), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.5, side: THREE.DoubleSide })));
  sun.position.set(cx - 1.3, 2.2, cz - 1.0);
  P.add('gunes', sun, { step: 4, until: 5, from: [0, 1.5, 0], label: 'Güneş saatleri · ucuz elektrik', lo: [0, 0.4, 0] });
  // --- kit (hidrofor ve depo ile)
  const kit = grp(mesh(new RoundedBoxGeometry(0.22, 0.28, 0.07, 3, 0.015), mat(0xb8bfc4, { roughness: 0.35 })),
    ...[0, 1, 2].map((i) => mesh(new THREE.SphereGeometry(0.01, 8, 6), glow([0x5cd19e, 0x42b9dd, 0xeba43c][i], 2.5), [-0.05 + i * 0.05, 0.1, 0.04])));
  kit.position.set(0.55, 0.42, -0.6);
  kit.add(tube([V(0.11, -0.05, 0.03), V(0.25, -0.2, 0.3), V(0.27, -0.0, 0.6)], 0.006, M.black), tube([V(-0.11, -0.05, 0.03), V(-0.3, -0.05, 0.3), V(-0.45, 0.07, 0.5)], 0.006, M.black));
  P.add('kit', kit, { step: 6, from: [0, 0, 0.8], label: 'Kit: depo seviyesi + hidrofor durumu', lo: [-0.3, 0.45, 0] });
  // --- mikro türbin (depo girişinde)
  const turbR = mesh(new THREE.BoxGeometry(0.02, 0.1, 0.02), M.orange);
  const turb = grp(mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 24), M.copper, [0, 0, 0], [0, 0, Math.PI / 2]), mesh(new THREE.TorusGeometry(0.09, 0.012, 8, 32), glow(0xeba43c, 1.8), [0, 0, 0], [0, Math.PI / 2, 0]), turbR);
  turb.position.set(-0.3, yM, 0); P.add('turbin', turb, { step: 7, from: [0, 0.8, 0], label: 'Mikro türbin', lo: [0, 0.3, 0] });
  // --- hidroforsuz besleme (ödünleşim): ana hattan doğrudan kolona
  const byp = tube([V(0.05, yM, 0), V(0.5, yM + 0.15, -0.2), V(1.0, yM + 0.05, -0.45), V(1.2, yM + 0.1, -0.45)], 0.022, glow(0xf2a33a, 1.4));
  P.add('dogrudan', byp, { step: 8, until: 9, grow: true, from: [0, 0, 0], label: 'Hidroforsuz besleme (seçmedik)', lo: [0.6, 1.25, -0.2] });
  // --- pompa ↔ ikiz: üstte ikiz plakası, istasyon ve hidrofordan veri yayları
  const twinM = new THREE.MeshPhysicalMaterial({ color: 0x42b9dd, transparent: true, opacity: 0.22, roughness: 0.1, emissive: 0x0d3d4f, emissiveIntensity: 0.8, depthWrite: false });
  const tw2 = grp(mesh(new RoundedBoxGeometry(1.3, 0.04, 0.9, 3, 0.02), twinM), new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.3, 0.04, 0.9)), edgeM));
  tw2.position.set(-1.0, 3.6, -0.2);
  const arcA = new THREE.CatmullRomCurve3([V(-2.6, 0.7, 0), V(-2.3, 2.6, -0.1), V(-1.2, 3.55, -0.2)]), arcB = new THREE.CatmullRomCurve3([V(hx, 0.5, 0.12), V(0.6, 3.0, -0.1), V(-0.8, 3.55, -0.2)]);
  const arcM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7fd8f2).multiplyScalar(1.2), transparent: true, opacity: 0.55 });
  const link = grp(tw2, mesh(new THREE.TubeGeometry(arcA, 60, 0.008, 6), arcM), mesh(new THREE.TubeGeometry(arcB, 60, 0.008, 6), arcM));
  P.add('baglanti', link, { step: 9, from: [0, 1.0, 0], label: 'Dijital ikiz: plan ↔ pompa verisi', lo: [-1.0, 3.9, -0.2] });
  // akışlar: ana hat (istasyondan depoya), kolon (yukarı), veri (yaylarda iki yönlü)
  const mkPts = (n, color, size) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), size, transparent: true, depthWrite: false })); P.root.add(p); return p; };
  const mainC = new THREE.CatmullRomCurve3([V(-3.08, 0.6, 0), V(-3.08, yM, 0), V(-1.95, yM, 0), V(0.05, yM, 0), V(0.05, 0.5, 0)], false, 'catmullrom', 0);
  const riseC = new THREE.CatmullRomCurve3([V(hx + 0.09, 0.32, 0.12), V(1.2, 0.32, 0.12), V(1.2, 0.32, -0.45), V(1.2, F0 + (NFL - 0.5) * FH + 0.12, -0.45)], false, 'catmullrom', 0);
  const bypC = new THREE.CatmullRomCurve3([V(0.05, yM, 0), V(0.5, yM + 0.15, -0.2), V(1.0, yM + 0.05, -0.45), V(1.2, yM + 0.1, -0.45), V(1.2, F0 + (NFL - 0.5) * FH + 0.12, -0.45)]);
  const NM = 70, NR = 40, ND = 16, pm = mkPts(NM, 0x42b9dd, 0.06), pr = mkPts(NR, 0x7fd8f2, 0.045), pd = mkPts(ND * 2, 0xffffff, 0.05);
  const um = Array.from({ length: NM }, (_, i) => i / NM), ur = Array.from({ length: NR }, (_, i) => i / NR);
  let hour = 8;
  P.update = (dt, ch, ct, t) => {
    const i = ch.idx, live = i >= 1 && i <= 4;
    hour = live ? (hour + dt * 1.25) % 24 : 8.5;
    const key = i <= 1 ? 'off' : i === 4 ? 'solar' : 'on', H = HS[key].hourly;
    const q = at(H.inflow_m3h, hour) / mxQ, pumps = q > 0.75 ? 3 : q > 0.42 ? 2 : 1;
    // istasyon: çalışan pompalar döner, ışığı yanar
    rotors.forEach((r, k) => { const on = k < pumps; r.rotation.x += dt * (on ? 26 : 0); leds[k].material.color.setHex(on ? 0x5cd19e : 0x33403f).multiplyScalar(on ? 2.4 : 1); });
    // kadran: çubuklar senaryonun saatlik debisine, renk bölüme göre
    for (let h = 0; h < 24; h++) {
      const b = bars[h], want = H.inflow_m3h[h] / mxQ * 1.3;
      b.scale.y += (want - b.scale.y) * Math.min(dt * 3, 1); b.position.y = b.scale.y / 2;
      const c = i === 3 ? TCOL[S.tariff.period[h]] : i === 4 ? PCOL(S.solar.price_tl_mwh[h]) : i <= 1 ? 0x7d8a91 : 0x1f87b0;
      b.material.color.lerp(_c.setHex(c), Math.min(dt * 4, 1));
      ghosts[h].visible = i >= 2 && i <= 4;
    }
    hand.rotation.y = -hour / 24 * Math.PI * 2;
    sunM.color.setHex(0xffc94a).multiplyScalar(hour >= S.solar.hours[0] && hour < S.solar.hours[1] ? 1.8 : 0.35);
    // ana hat akışı: hız istasyon debisiyle
    const pos = pm.geometry.attributes.position;
    for (let k = 0; k < NM; k++) { um[k] = (um[k] + dt * (0.04 + 0.22 * q)) % 1; const p = mainC.getPointAt(um[k]); pos.setXYZ(k, p.x, p.y, p.z); } pos.needsUpdate = true;
    // kolon: hidrofor (ya da ödünleşim bölümünde doğrudan hat) dairelere basar
    const bq = at(HS.on.hourly.booster_kw, hour) / Math.max(...HS.on.hourly.booster_kw), cur = i === 8 ? bypC : riseC, pr2 = pr.geometry.attributes.position;
    for (let k = 0; k < NR; k++) { ur[k] = (ur[k] + dt * (0.12 + 0.25 * bq)) % 1; const p = cur.getPointAt(ur[k]); pr2.setXYZ(k, p.x, p.y, p.z); } pr2.needsUpdate = true;
    pr.material.color.setHex(i === 8 ? 0xf2a33a : 0x7fd8f2).multiplyScalar(1.6);
    imp.forEach((f) => (f.rotation.y += dt * (i === 8 ? 0 : 20)));
    taps.forEach((tp, k) => tp.material.color.setHex(0x42b9dd).multiplyScalar(1 + 1.2 * Math.max(0, Math.sin(t * 3 - k * 0.7))));
    turbR.rotation.x += dt * 18;
    // veri yayları
    pd.visible = i === 9; if (pd.visible) { const p3 = pd.geometry.attributes.position;
      for (let k = 0; k < ND; k++) { const a = arcA.getPointAt((t * 0.3 + k / ND) % 1), b = arcB.getPointAt(1 - ((t * 0.3 + k / ND) % 1)); p3.setXYZ(k, a.x, a.y, a.z); p3.setXYZ(ND + k, b.x, b.y, b.z); } p3.needsUpdate = true; }
    return { hour, key, pumps };
  };
  return P;
}
const _c = new THREE.Color();
const TCOL = { gece: 0x4a6fe0, gunduz: 0x3fb8a0, puant: 0xeb8b2c };
const PMAX = Math.max(...S.solar.price_tl_mwh);
const PCOL = (p) => new THREE.Color(0xc99a1e).lerp(new THREE.Color(0x3d4950), p / PMAX).getHex();
// kameraya dönük yazı (koyu zeminli)
function textSprite(top, bottom = '', w = 0.56) {
  const c = document.createElement('canvas'); c.width = 320; c.height = bottom ? 120 : 72; const g = c.getContext('2d');
  g.fillStyle = 'rgba(8,20,28,.85)'; g.beginPath(); g.roundRect(4, 4, 312, c.height - 8, 20); g.fill(); g.textAlign = 'center';
  g.fillStyle = '#e8f3f6'; g.font = '600 40px "IBM Plex Sans", sans-serif'; g.fillText(top, 160, bottom ? 52 : 50, 290);
  if (bottom) { g.fillStyle = '#9be07a'; g.font = '500 34px "IBM Plex Mono", monospace'; g.fillText(bottom, 160, 98, 290); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, depthTest: false, transparent: true, color: 0xb4b4b4, toneMapped: false }));
  sp.scale.set(w, w * c.height / 320, 1); sp.renderOrder = 10; return sp;
}

// ================================================================= 5) YAPAY ZEKÂ VE BULUT
// Altta ilçe (kenar: binalar ve kitler), üstte bulut platformu (dört modül). Bölüme göre: orkestratörün 24 saat eğrileri,
// tahmin hatası denemeleri (data/<ilçe>/dayaniklilik.json), sızıntı avının olasılık haritası (leak.json, gerçek düğüm
// konumları), Konuşan Su'nun araçları, kit ↔ bulut veri akışı. Şehir ve modüller temsilî; rakamlar dosyalardan.
function buildZeka() {
  const P = makeProduct();
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const PY = 2.7;   // bulut platformunun yüksekliği
  // --- ilçe: zemin, binalar, kit noktaları (23 ölçüm bölgesine yakınlıkla ayrılır: temsilî)
  const city = new THREE.Group(), kits = [];
  city.add(mesh(new RoundedBoxGeometry(4.6, 0.06, 2.7, 3, 0.02), mat(0x13242c, { roughness: 0.8 }), [0, 0.03, 0]));
  const nD = C.dmas, seeds = Array.from({ length: nD }, () => [-2.1 + 4.2 * rnd(), -1.15 + 2.3 * rnd()]);
  const bM = mat(0x2a363c, { roughness: 0.75, metalness: 0.1 }), kitM = [];
  for (let i = 0; i < 150; i++) {
    const x = -2.1 + 4.2 * rnd(), z = -1.15 + 2.3 * rnd(), h = 0.06 + 0.32 * rnd() * rnd() + 0.05;
    city.add(mesh(new THREE.BoxGeometry(0.11, h, 0.11), bM, [x, 0.06 + h / 2, z]));
    let d = 0, best = 1e9; seeds.forEach(([sx, sz], k) => { const dd = (sx - x) ** 2 + (sz - z) ** 2; if (dd < best) { best = dd; d = k; } });
    const m = glow(0x42b9dd, 1.3); kitM.push(m);
    const k = mesh(new THREE.SphereGeometry(0.022, 10, 8), m, [x, 0.06 + h + 0.03, z]); city.add(k); kits.push({ p: k.position, d, m });
  }
  P.add('ilce', city, { step: 0, from: [0, -0.4, 0], label: `Kenar: ${nf(C.smart_tanks)} kit (temsilî)`, lo: [-1.9, 0.6, 1.2] });
  // --- bulut platformu ve dört modül
  const edgeM = new THREE.LineBasicMaterial({ color: 0x7fd8f2, transparent: true, opacity: 0.6 });
  const plat = grp(mesh(new RoundedBoxGeometry(4.6, 0.05, 1.9, 3, 0.02), new THREE.MeshPhysicalMaterial({ color: 0x9fdcf0, transparent: true, opacity: 0.14, roughness: 0.1, depthWrite: false })),
    new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(4.6, 0.05, 1.9)), edgeM));
  plat.position.set(0, PY, -0.2);
  P.add('bulut', plat, { step: 0, from: [0, 1.2, 0], label: 'Bulut', lo: [-2.25, -0.15, 0.9] });
  const MODS = [['ork', 'Orkestratör · optimizasyon', 0x42b9dd, -1.65], ['sizinti', 'Sızıntı avı · Bayes', 0xeba43c, -0.55], ['konusan', 'Konuşan Su · dil modeli', 0x9b7bff, 0.55], ['ikizm', 'Dijital ikiz · hidrolik', 0x5cd19e, 1.65]];
  const modM = {};
  MODS.forEach(([id, label, col, x], i) => {
    const m = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.25, metalness: 0.1, emissive: col, emissiveIntensity: 0.12, clearcoat: 1 }); modM[id] = m;
    const g = grp(mesh(new RoundedBoxGeometry(0.8, 0.32, 0.62, 4, 0.06), m), mesh(new THREE.BoxGeometry(0.62, 0.015, 0.44), glow(col, 1.0), [0, 0.168, 0]));
    g.position.set(x, PY + 0.19, -0.2);
    P.add(id, g, { step: 0, delay: 0.25 * i, from: [0, 0.8, 0], label, lo: [0, 0.42, 0] });
  });
  // --- veri akışı: kitten buluta durum (mavi), buluttan kite plan (beyaz)
  const NS = 60, mk = (col, size) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(col).multiplyScalar(1.6), size, transparent: true, depthWrite: false })); P.root.add(p); return p; };
  const up = mk(0x42b9dd, 0.045), down = mk(0xffffff, 0.05);
  const lanes = Array.from({ length: NS }, (_, i) => ({ k: kits[Math.floor(rnd() * kits.length)], m: MODS[i % 4][3], u: rnd() }));
  // --- 1 orkestratör: bugün ve planlı ilçe girişi, 24 saat (modülün üstünde)
  const Hof = S.scenarios.off.hourly.inflow_m3h, Hon = S.scenarios.on.hourly.inflow_m3h, mxI = Math.max(...Hof, ...Hon);
  const curve = (H, col, z) => { const pts = H.map((v, h) => V(-2.45 + 1.6 * h / 23, PY + 0.55 + 0.9 * v / mxI, z)); return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.014, 6), glow(col, 1.5)); };
  const ork = grp(curve(Hof, 0x9aa7ad, -0.25), curve(Hon, 0x42b9dd, -0.15));
  P.add('egri', ork, { step: 1, until: 2, grow: false, from: [0, 0.5, 0], label: '24 saat: gri bugün, mavi plan', lo: [-1.65, PY + 1.65, -0.2] });
  // --- 2 tahmin hatası: üç σ için iki çubuk (açık döngü / geri besleme): deprem yedeğinin altına inen depo hacmi
  if (DAY) {
    const rob = new THREE.Group(), mxB = Math.max(...DAY.levels.map((l) => l.open.below_reserve_share), 0.01);
    DAY.levels.forEach((l, i) => {
      const x = -1.75 + i * 1.2, h1 = 1.4 * l.open.below_reserve_share / mxB + 0.02, h2 = 1.4 * l.feedback.below_reserve_share / mxB + 0.02;
      rob.add(mesh(new THREE.BoxGeometry(0.3, h1, 0.3), mat(0x4c575c, { roughness: 0.7 }), [x - 0.2, h1 / 2, 0]), mesh(new THREE.BoxGeometry(0.3, h2, 0.3), mat(0x2fa0cf, { roughness: 0.5 }), [x + 0.2, h2 / 2, 0]));
      const sp = textSprite(`talep ±%${nf(100 * l.sigma)}`, `tepe ${sg(l.feedback.peak_pct_mean)}`, 0.62); sp.position.set(x, Math.max(h1, h2) + 0.28, 0); rob.add(sp);
      const a = textSprite(`%${nf(100 * l.open.below_reserve_share, 1)}`, '', 0.34), b = textSprite(`%${nf(100 * l.feedback.below_reserve_share, 1)}`, '', 0.34);
      a.position.set(x - 0.2, h1 + 0.08, 0.2); b.position.set(x + 0.2, h2 + 0.08, 0.2); rob.add(a, b);
    });
    rob.position.set(0, 0, 2.05);
    P.add('dayanik', rob, { step: 2, until: 3, from: [0, -1.6, 0], label: 'Yedeğin altına inen depo: gri plan körü körüne, mavi kit düzeltirse', lo: [0, 2.0, 0] });
  }
  // --- 3 sızıntı avı: gerçek DMA düğümleri, olasılık çubukları (önce 5 sensör, sonra 235 sensör)
  let leakBars = null, leakPost = null;
  if (LEAK) {
    const ev = LEAK.events[0], lon = LEAK.nodes.map((n) => n[0]), lat = LEAK.nodes.map((n) => n[1]);
    const x0 = Math.min(...lon), x1 = Math.max(...lon), y0 = Math.min(...lat), y1 = Math.max(...lat), sc = Math.min(4.0 / (x1 - x0), 1.75 / ((y1 - y0) * 1.32));
    const pos = LEAK.nodes.map(([a, b]) => V((a - (x0 + x1) / 2) * sc, 0, -(b - (y0 + y1) / 2) * sc * 1.32));
    const lk = new THREE.Group(), barM = new THREE.MeshStandardMaterial({ color: 0xeba43c, emissive: 0x2a1802, roughness: 0.45 });
    lk.add(mesh(new RoundedBoxGeometry(4.4, 0.04, 2.1, 3, 0.02), mat(0x13242c, { roughness: 0.8 }), [0, 0.02, 0]));
    const dotM = glow(0x6b7f88, 0.8), senM = glow(0x42b9dd, 1.2), sens = new Set(LEAK.sensor_idx.dense);
    leakBars = pos.map((p, i) => { lk.add(mesh(new THREE.SphereGeometry(sens.has(i) ? 0.022 : 0.015, 8, 6), sens.has(i) ? senM : dotM, [p.x, 0.05, p.z]));
      const b = mesh(new THREE.BoxGeometry(0.028, 1, 0.028), barM, [p.x, 0.05, p.z]); b.scale.y = 0.001; lk.add(b); return b; });
    const tp = pos[ev.true], ring = mesh(new THREE.TorusGeometry(0.07, 0.01, 8, 32), glow(0xf25a43, 2.2), [tp.x, 0.06, tp.z], [Math.PI / 2, 0, 0]); lk.add(ring);
    leakPost = { sparse: ev.post.sparse, dense: ev.post.dense, mx: Math.max(...ev.post.dense) };
    lk.position.set(0, 0.0, 2.4);
    P.add('sizintiharita', lk, { step: 3, until: 4, from: [0, -1.6, 0], label: `${LEAK.dma}: ${LEAK.nodes.length} olası yer, kırmızı halka gerçek sızıntı`, lo: [0, 1.0, 0] });
  }
  // --- 4 Konuşan Su: modülün çevresinde dönen araçlar
  const TOOLS = ['kip_sec', 'saat_ayarla', 'oynat', 'rontgen', 'yaklas', 'karsilastir', 'yakin_plan', 'katilim', 'film', 'tur'];
  const tools = new THREE.Group(), tsp = [];
  TOOLS.forEach((t, i) => { const g = grp(mesh(new RoundedBoxGeometry(0.12, 0.12, 0.12, 2, 0.02), modM.konusan)); const s = textSprite(t, '', 0.42); s.position.y = 0.16; g.add(s); tools.add(g); tsp.push(g); });
  tools.position.set(0.55, PY + 0.75, -0.2);
  P.add('araclar', tools, { step: 4, until: 5, from: [0, 0.6, 0], label: 'İkizin araçları: ajan kendisi çağırır', lo: [0, 0.62, 0] });
  // --- 5–7 kenar: yerel karar halkaları (deprem, %20 alt sınır, son plan)
  const rings = Array.from({ length: 6 }, (_, i) => { const r = ringPulse(0xf2a33a); r.scale.setScalar(2.5); const k = kits[(i * 23) % kits.length]; r.position.set(k.p.x, k.p.y, k.p.z); P.root.add(r); return r; });
  // --- 8 öğrenen ikiz: ölçümden ikize, ikizden plana dönen halka
  const loopC = new THREE.CatmullRomCurve3([V(1.65, PY + 0.05, -0.2), V(2.6, 1.6, 0.4), V(1.5, 0.35, 0.9), V(0.4, 1.4, 0.6), V(1.65, PY + 0.05, -0.2)], true);
  const loop = mesh(new THREE.TubeGeometry(loopC, 160, 0.02, 8, true), glow(0x5cd19e, 1.6));
  P.add('ogrenen', loop, { step: 8, grow: true, from: [0, 0, 0], label: 'Ölçüm → ikiz kalibrasyonu → yeni plan', lo: [2.4, 1.9, 0.4] });

  P.update = (dt, ch, ct, t) => {
    const i = ch.idx;
    // akışlar: 6. bölümde yoğun
    const sp = i === 6 ? 0.55 : 0.28, pu = up.geometry.attributes.position, pd = down.geometry.attributes.position;
    lanes.forEach((L, k) => { L.u = (L.u + dt * sp) % 1; const a = L.k.p, toX = i === 1 ? -1.65 : L.m;
      const u = L.u, x = a.x + (toX - a.x) * u, y = a.y + (PY + 0.05 - a.y) * u, z = a.z + (-0.2 - a.z) * u;
      pu.setXYZ(k, x, y + Math.sin(u * Math.PI) * 0.2, z); const v = (u + 0.5) % 1; pd.setXYZ(k, toX + (a.x - toX) * v, PY + 0.05 + (a.y - PY - 0.05) * v, -0.2 + (a.z + 0.2) * v); });
    pu.needsUpdate = pd.needsUpdate = true; down.visible = i !== 3 && i !== 2;
    // modüller: bölüme göre parlar
    const on = { 1: 'ork', 2: 'ork', 3: 'sizinti', 4: 'konusan', 8: 'ikizm' }[i];
    for (const [id, m] of Object.entries(modM)) m.emissiveIntensity += ((on === id ? 0.6 : on ? 0.04 : 0.12) + (on === id ? 0.15 * Math.sin(t * 4) : 0) - m.emissiveIntensity) * Math.min(dt * 4, 1);
    // kitler: orkestratör bölümünde bölge renkleri
    kits.forEach((k) => k.m.color.setHSL(i === 1 ? (k.d / C.dmas) : 0.54, i === 1 ? 0.65 : 0.7, 0.55).multiplyScalar(1.3));
    // sızıntı: önce seyrek sensörle olasılık yayılır, sonra yoğun sensörle bir yerde toplanır
    if (leakBars && i === 3) { const dense = ct > 6, post = dense ? leakPost.dense : leakPost.sparse;
      leakBars.forEach((b, k) => { const want = 1.1 * post[k] / leakPost.mx + 0.001; b.scale.y += (want - b.scale.y) * Math.min(dt * 3, 1); b.position.y = 0.05 + b.scale.y / 2; }); }
    // araçlar dönüyor; biri sırayla çağrılır
    tsp.forEach((g, k) => { const a = t * 0.35 + k / tsp.length * Math.PI * 2; g.position.set(Math.cos(a) * 0.95, 0.12 * Math.sin(a * 2), Math.sin(a) * 0.55);
      g.scale.setScalar(Math.floor(t * 0.8) % tsp.length === k ? 1.5 : 1); });
    // yerel karar halkaları (kenar bölümleri)
    rings.forEach((r, k) => { const q = ((t * 0.6 + k / rings.length) % 1); r.material.opacity = i >= 5 && i <= 7 ? (1 - q) * 0.9 : 0; r.scale.setScalar(1 + q * 4); });
    return {};
  };
  return P;
}

// ================================================================= 6) İKLİM VE SÜRDÜRÜLEBİLİRLİK
// Ortada temsilî ilçe (çatı depolarıyla), solda "sanal baraj" havuzu (kutu ilçenin bir yıllık suyu, su kazandırılan pay),
// önde bölüme göre çubuklar (enerji, zamanlama, sel, deprem), üstte karbon küreleri ve sürdürülebilirlik göstergeleri.
// Rakamlar data/<ilçe>/iklim.json (scripts/iklim.py, summary.json'dan) dosyasından.
function buildIklim() {
  const P = makeProduct();
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  // --- ilçe ve çatı depoları
  const city = new THREE.Group(), roofs = [];
  city.add(mesh(new RoundedBoxGeometry(3.8, 0.06, 2.3, 3, 0.02), mat(0x18282f, { roughness: 0.85 }), [0.4, 0.03, -0.35]));
  const bM = mat(0x3a4a51, { roughness: 0.75 }), fillM = new THREE.MeshPhysicalMaterial({ color: 0x2aa6de, transparent: true, opacity: 0.85, roughness: 0.1, emissive: 0x0b4f75, emissiveIntensity: 0.4 });
  for (let i = 0; i < 110; i++) {
    const x = -1.35 + 3.5 * rnd(), z = -1.35 + 2.0 * rnd(), h = 0.12 + 0.45 * rnd() * rnd();
    city.add(mesh(new THREE.BoxGeometry(0.16, h, 0.16), bM, [x, 0.06 + h / 2, z]));
    const tank = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 12), M.glass, [x, 0.06 + h + 0.04, z]);
    const f = mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 12), fillM, [x, 0.06 + h, z]); f.scale.y = 0.02;
    city.add(tank, f); roofs.push({ f, y0: 0.06 + h });
  }
  P.add('ilce', city, { step: 0, from: [0, -0.4, 0], label: 'İlçe: konut çatıları ve yağmur depoları (temsilî)', lo: [0.4, 1.0, -1.3] });
  // --- sanal baraj havuzu: kutu = ilçenin bir yıllık suyu, su = yılda kazandırılan pay
  const share = IK && IK.water_days_y ? Math.min(IK.water_days_y / 365, 1) : 0.25;
  const bw = mesh(new THREE.BoxGeometry(1.06, 1, 1.06), M.water); bw.castShadow = false; bw.scale.y = 0.001;
  const basin = grp(mesh(new RoundedBoxGeometry(1.14, 1.6, 1.14, 3, 0.03), M.glass, [0, 0.8, 0]), new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.14, 1.6, 1.14)),
    new THREE.LineBasicMaterial({ color: 0x7fd8f2, transparent: true, opacity: 0.6 })).translateY(0.8), bw);
  basin.position.set(-2.1, 0, 0.85);
  P.add('baraj', basin, { step: 0, delay: 0.4, from: [0, -1.2, 0], label: 'Kutu: ilçenin bir yıllık suyu · su: Sanal Baraj\'ın payı', lo: [0, 1.85, 0] });
  // --- önde çubuk grupları (bölüme göre biri görünür)
  const bars = (rows, unit, z = 2.15) => {   // rows: [etiket, değer, renk]
    const g = new THREE.Group(), mx = Math.max(...rows.map((r) => Math.abs(r[1])), 1e-9);
    rows.forEach(([lab, v, col], i) => { const x = (i - (rows.length - 1) / 2) * 0.95, h = 1.4 * Math.abs(v) / mx + 0.02;
      g.add(mesh(new THREE.BoxGeometry(0.42, h, 0.42), mat(col, { roughness: 0.55 }), [x, h / 2, 0]));
      const s = textSprite(lab, `${nf(v)} ${unit}`, 0.72); s.position.set(x, h + 0.25, 0.1); g.add(s); });
    g.position.set(0.3, 0, z); return g; };
  if (IK) {
    P.add('enerji', bars([['Pompa: kazanılan', IK.pump_kwh_d, 0x2fa0cf], ['Kitlerin tüketimi (düşülür)', IK.kit_kwh_d, 0x7d8a91], ['Net', IK.net_kwh_d, 0x5cd19e]], 'kWh/gün'),
      { step: 1, until: 3, from: [0, -1.6, 0], label: 'Elektrik: su tasarrufundan kazanılan, kitlerin harcadığı', lo: [0, 2.05, 0] });
    P.add('zaman', bars([['Pompa enerjisi', IK.timing_pump_kwh_pct, 0x7d8a91], ['Pompa faturası', IK.timing_pump_tl_pct, 0xeba43c]], '%'),
      { step: 3, until: 4, from: [0, -1.6, 0], label: 'Depo zamanlaması: enerji aynı, fatura düşük', lo: [0, 2.05, 0] });
    const fl = new THREE.Group();
    IK.flood.forEach((e, i) => { const x = (i - 1) * 1.15, hp = 1.5 * e.passive_share + 0.02, hs = 1.5 * e.smart_share + 0.02;
      fl.add(mesh(new THREE.BoxGeometry(0.34, hp, 0.34), mat(0x7d8a91, { roughness: 0.6 }), [x - 0.21, hp / 2, 0]), mesh(new THREE.BoxGeometry(0.34, hs, 0.34), mat(0x2fa0cf, { roughness: 0.5 }), [x + 0.21, hs / 2, 0]));
      const s = textSprite(`${nf(e.mm, e.mm % 1 ? 1 : 0)} mm sağanak`, `%${nf(100 * e.passive_share, 1)} → %${nf(100 * e.smart_share, 1)}`, 0.78); s.position.set(x, hs + 0.3, 0.1); fl.add(s); });
    fl.position.set(0.3, 0, 2.15);
    P.add('sel', fl, { step: 4, until: 5, from: [0, -1.6, 0], label: 'Çatı akışının tutulan payı: gri bugün, mavi akıllı depo', lo: [0, 2.05, 0] });
    if (IK.quake_clean_m3) P.add('deprem', bars([['Temiz su, bugün', IK.quake_clean_m3.off, 0x7d8a91], ['Temiz su, kitle', IK.quake_clean_m3.on, 0x5cd19e]], 'm³'),
      { step: 5, until: 6, from: [0, -1.6, 0], label: 'Deprem günü: gün sonunda depolarda kalan temiz su', lo: [0, 2.05, 0] });
  }
  // --- karbon: her küre 10 ton CO2e (temsilî sayım)
  const nC = IK ? Math.round(IK.co2_t_y / 10) : 0, co2 = new THREE.Group(), cM = new THREE.MeshStandardMaterial({ color: 0x59646a, roughness: 0.9, transparent: true, opacity: 0.85 }), cs = [];
  for (let i = 0; i < nC; i++) { const m = mesh(new THREE.SphereGeometry(0.07 + 0.03 * rnd(), 14, 10), cM, [-0.9 + 2.6 * rnd(), 2.0 + 0.9 * rnd(), -1.2 + 1.6 * rnd()]); m.userData.ph = rnd() * 6; co2.add(m); cs.push(m); }
  P.add('karbon', co2, { step: 2, until: 3, from: [0, 0, 0], label: IK ? `${nC} küre: her biri 10 ton CO2e, yılda önlenen` : '', lo: [0.4, 3.2, -0.4] });
  // --- sürdürülebilirlik göstergeleri (renkler: BM SKA renk kodları)
  const tiles = new THREE.Group();
  [['SKA 6.4', 'su verimliliği', 0x26bde2], ['SKA 11.5', 'afet kaybı', 0xfd9d24], ['SKA 13.1', 'iklime uyum', 0x3f7e44], ['GRI 303-5', 'su tüketimi', 0x4a5a63]].forEach(([a, b, c], i) => {
    const t = grp(mesh(new RoundedBoxGeometry(0.8, 0.5, 0.06, 3, 0.03), mat(c, { roughness: 0.4 })));
    const s = textSprite(a, b, 0.7); s.position.set(0, 0, 0.06); t.add(s); t.position.set(-1.5 + i * 1.0, 2.7, -0.6); tiles.add(t); });
  P.add('gosterge', tiles, { step: 6, until: 7, from: [0, 1.2, 0], label: 'Ölçülebilir göstergeler: kit her binada ölçer', lo: [0, 3.25, -0.6] });
  // --- yağmur damlaları (sel bölümünde)
  const ND = 500, dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ND * 3), 3));
  const drops = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x9fdcf0, size: 0.025, transparent: true, opacity: 0.8, depthWrite: false })); P.root.add(drops);
  const dd = Array.from({ length: ND }, () => [-1.4 + 3.6 * rnd(), rnd() * 3, -1.4 + 2.1 * rnd()]);

  P.update = (dt, ch, ct, t) => {
    const i = ch.idx;
    bw.scale.y += ((i >= 0 ? 1.6 * share : 0.001) - bw.scale.y) * Math.min(dt * 1.2, 1); bw.position.y = bw.scale.y / 2 + 0.01;
    // sel: akıllı depolar yağmurdan önce boşalır (ct < 3), yağmurla dolar
    const rain = i === 4, fillTo = rain ? (ct < 3 ? 0.1 : Math.min(0.95, 0.1 + (ct - 3) * 0.12)) : 0.55;
    roofs.forEach((r) => { r.f.scale.y += (0.075 * fillTo - r.f.scale.y) * Math.min(dt * 2, 1); r.f.position.y = r.y0 + r.f.scale.y / 2; });
    drops.visible = rain && ct > 2.5; if (drops.visible) { const p = dg.attributes.position; dd.forEach((d, k) => { d[1] -= dt * 2.4; if (d[1] < 0.1) d[1] = 3; p.setXYZ(k, d[0], d[1], d[2]); }); p.needsUpdate = true; }
    // karbon küreleri yavaşça yükselip söner
    cs.forEach((m) => { m.position.y += Math.sin(t * 0.8 + m.userData.ph) * 0.0015; });
    cM.opacity = i === 2 ? 0.45 + 0.4 * Math.max(0, 1 - ct / 10) : 0.85;
    return {};
  };
  return P;
}

// ---------------------------------------------------------------- bölüm metinleri (rakamlar özetten)
const E = S.energy, Q = S.quake, G = S.gray, C = S.counts;
const turbW = (E.turbine_kwh_d * 1000) / 24 / E.tank_buildings;
const sg = (v) => `${v < 0 ? '−' : '+'}%${nf(Math.abs(v), 1)}`;   // işaretli yüzde
const CMP = S.comparison, yTL = (CMP.pump_tl.off - CMP.pump_tl.on) * 365 / 1e6, yOff = CMP.pump_tl.off * 365 / 1e6, yOn = CMP.pump_tl.on * 365 / 1e6, solarPct = 100 * (S.solar.ptf_tl.solar / S.solar.ptf_tl.off - 1);
const spec = (rows) => rows.map(([k, v]) => `<div class="spec"><span>${k}</span><b>${v}</b></div>`).join('');
const COST = [['Motorlu küresel vana', 60, 90], ['Basınç transmitteri', 40, 70], ['Seviye sensörü', 35, 80], ['ESP32-S3 + LTE-M modem', 25, 40],
  ['MEMS ivmeölçer', 10, 20], ['LiFePO₄ batarya, 24 V besleme', 25, 40], ['IP65 kutu ve bağlantılar', 20, 35], ['Montaj (~2 saat tesisatçı)', 30, 50]];
const cmin = COST.reduce((a, c) => a + c[1], 0), cmax = COST.reduce((a, c) => a + c[2], 0);
const costHtml = () => `<div class="big"><b>${cmin}–${cmax} €</b><small>bina başına, montaj dahil (tahmin)</small></div>
  <div class="cost">${COST.map(([n, a, b]) => `<div class="row"><span>${n}</span><span class="tr"><i style="left:${(100 * a / 100).toFixed(0)}%;width:${(100 * (b - a) / 100).toFixed(0)}%"></i></span><b>${a}–${b} €</b></div>`).join('')}</div>
  ${spec([['İlçedeki depolu bina', nf(C.smart_tanks)], ['Bina başına ~300 € ile toplam', `~${nf(C.smart_tanks * 300 / 1e6, 1)} milyon € (tahmin)`]])}`;

const PRODUCTS = [
  { id: 'kit', name: 'Akıllı kit', icon: '◧', build: buildKit, chapters: [
    { grp: 'Başlangıç', title: 'Bugünkü bodrum', kicker: 'Sorun', cam: [[2.6, 2.3, 4.6], [-1.2, 1.1, 0]], dur: 10, hour: 7,
      text: 'Binanın deposu şamandıralı vanayla dolar: su eksildiği an vana açılır. Sabah herkes aynı anda su çekince binlerce depo aynı anda dolar, şebeke basıncı düşer.',
      specs: () => spec([['İlçede depolu bina', nf(C.smart_tanks)], ['Toplam depo hacmi', `${nf(S.tank_volume_m3)} m³`], ['Bugünkü kontrol', 'yok: şamandıra']]), src: ['simülasyon'] },
    { grp: 'Kit, parça parça', title: 'Motorlu küresel vana', kicker: 'Parça 1 · şamandıranın yerine', cam: [[-0.2, 1.9, 1.5], [-1.3, 1.45, 0]], dur: 11, labels: ['vana'],
      text: 'Şamandıra sökülür, hatta motorlu küresel vana takılır. İçindeki top döner, suyu açar ya da keser. Kararı artık depo değil, plan verir.',
      specs: () => spec([['Çap', 'DN25–32'], ['Besleme', '24 V'], ['Gövde', 'pirinç'], ['Kapanma süresi', '≤10 sn'], ['Fiyat', '60–90 € (tahmin)']]), src: ['maliyet tablosu', 'tahmin'] },
    { title: 'Basınç transmitteri', kicker: 'Parça 2 · şebekenin nabzı', cam: [[-2.0, 2.0, 1.6], [-2.85, 1.55, 0]], dur: 10, labels: ['basinc'], hud: 'basinc',
      text: 'Şebeke hattındaki basıncı 15 dakikada bir ölçer. Dijital ikiz bu ölçümlerle şebekeyi izler; gece sessiz şebekede ani basınç düşüşü yeni bir sızıntının izidir.',
      specs: () => spec([['Aralık', '0–10 bar'], ['Çıkış', '4–20 mA'], ['Gövde', 'paslanmaz çelik'], ['Fiyat', '40–70 € (tahmin)']]), src: ['maliyet tablosu', 'tahmin'] },
    { title: 'Seviye sensörü', kicker: 'Parça 3 · deponun gözü', cam: [[1.6, 2.3, 1.8], [0.25, 0.9, -0.2]], dur: 10, labels: ['seviye'], hud: 'seviye',
      text: 'Depo kapağına oturur, ses dalgasıyla su yüzeyine kadar mesafeyi ölçer. Plan her deponun doluluğunu bilerek yapılır.',
      specs: () => spec([['Tür', 'ultrasonik ya da radar'], ['Koruma', 'IP67'], ['Fiyat', '35–80 € (tahmin)']]), src: ['maliyet tablosu', 'tahmin'] },
    { title: 'Kit kutusu: denetleyici ve modem', kicker: 'Parça 4 · beyin', cam: [[-1.7, 2.35, 0.55], [-2.25, 2.15, -0.85]], dur: 11, labels: ['kutu', 'esp'],
      text: 'Duvardaki IP65 kutuda ESP32-S3 denetleyici ve LTE-M / NB-IoT modem. Kit planı buluttan alır, kendi kurallarıyla uygular.',
      specs: () => spec([['Denetleyici', 'ESP32-S3'], ['Haberleşme', 'LTE-M / NB-IoT, eSIM'], ['Kutu', 'IP65 polikarbonat'], ['Fiyat', '25–40 € + 20–35 € (tahmin)']]), src: ['maliyet tablosu', 'tahmin'] },
    { title: 'İvmeölçer ve batarya', kicker: 'Parça 5 · deprem ve kesinti için', cam: [[-1.75, 2.25, 0.5], [-2.25, 2.1, -0.85]], dur: 10, labels: ['ivme', 'batarya'],
      text: 'Düşük gürültülü MEMS ivmeölçer sarsıntıyı hisseder; vana buluta sormadan kapanır. LiFePO₄ batarya elektrik kesilince kiti çalışır tutar.',
      specs: () => spec([['İvmeölçer', 'MEMS, düşük gürültü · 10–20 €'], ['Batarya', 'LiFePO₄ + 24 V besleme · 25–40 €'], ['Kitin ortalama gücü', `${nf(E.kit_w, 1)} W (tahmin)`]]), src: ['maliyet tablosu', 'tahmin'] },
    { title: 'Kablolama ve hidrofor arayüzü', kicker: 'Parça 6 · binada hiçbir şey değişmez', cam: [[0.8, 3.0, 4.6], [-0.9, 1.3, -0.3]], dur: 10, labels: ['role'],
      text: 'Kutudan vanaya, iki sensöre ve hidrofora kablo. Hidrofor arayüzü pompayı plana bağlar. Tesisatçı kiti yaklaşık iki saatte takar.',
      specs: () => spec([['Montaj', '~2 saat (tahmin)'], ['Parça', 'hepsi sanayide hazır'], ['Değişen tesisat', 'yalnız şamandıra → vana']]), src: ['tahmin'] },
    { title: 'Mikro türbin', kicker: 'Yeni fikir · basınçtan elektrik', cam: [[-1.5, 1.85, 1.3], [-2.1, 1.42, 0]], dur: 11, labels: ['turbin'], hud: 'turbin',
      text: 'Depo girişinde şebeke basıncı vanada boşa harcanır. Girişe konan küçük türbin bunun bir kısmını elektriğe çevirir ve kiti besler.',
      specs: () => spec([['Bina başına ortalama türbin gücü', `${nf(turbW, 1)} W`], ['Kitin ihtiyacı', `${nf(E.kit_w, 1)} W (tahmin)`], ['Kendi elektriğini karşılayan kit', `%${nf(100 * E.self_powered_share, 1)}`], ['Türbin verimi', `%${nf(100 * E.turbine_efficiency)} (tahmin)`]]), src: ['simülasyon', 'tahmin'] },
    { grp: 'Kit iş başında', title: '24 saat çalışırken', kicker: 'Canlı · plana göre dolum', cam: [[3.2, 3.4, 5.4], [-0.9, 1.4, -0.2]], dur: 22, live: true, hud: 'canli', labels: ['bulut', 'vana', 'seviye'],
      text: 'Dijital ikiz her depo için 24 saatlik plan yapar; kit 15 dakikada bir durumunu gönderir. Depolar gece ve sakin saatlerde dolar, sabah tepesinde şebekeye yük olmaz.',
      specs: () => spec([['Telemetri', 'her 15 dakikada'], ['Tepe yükü, bugün', `${nf(S.scenarios.off.daily.peak_inflow_m3h)} m³/sa`], ['Tepe yükü, Sanal Baraj', `${nf(S.scenarios.on.daily.peak_inflow_m3h)} m³/sa`]]), src: ['simülasyon'] },
    { title: 'Deprem anı', kicker: 'Canlı · saniyeler içinde mühür', cam: [[2.0, 2.6, 3.6], [-1.3, 1.4, -0.3]], dur: 13, quake: true, hud: 'deprem', labels: ['ivme', 'vana'],
      text: 'İvmeölçer sarsıntıyı algılar, vana on saniyeden kısa sürede kapanır. Kırık şebekeden gelen şüpheli su depoya girmez; depodaki temiz su binada kalır.',
      specs: () => spec([['Kirlenme riskindeki depo, bugün', nf(Q.off.daily.risk_tanks)], ['Kirlenme riskindeki depo, kitle', nf(Q.on.daily.risk_tanks)],
        ['Temiz içme suyu, bugün', `${nf(1000 * Q.off.daily.clean_m3_end / (Q.drink_lpcd * Q.population), 1)} gün`], ['Temiz içme suyu, kitle', `${nf(1000 * Q.on.daily.clean_m3_end / (Q.drink_lpcd * Q.population), 1)} gün`]]), src: ['simülasyon', 'İBB 2019 deprem senaryosu'] },
    { title: 'Bağlantı koparsa, biri saldırırsa', kicker: 'Güvenlik · kitin kendi kuralları', cam: [[-0.5, 3.3, 2.6], [-1.6, 2.3, -0.6]], dur: 13, live: true, labels: ['bulut', 'kutu'],
      text: 'Kit buluta körü körüne uymaz. Kurallar saha simülatöründe (kit–bulut protokolü) denendi.',
      specs: () => `<ul class="rules"><li>Bulut susarsa kit son 24 saatlik planı sürdürür; şamandıraya dönmek her saatte bugünden kötü çıktı.</li>
        <li>Komut çift imzalı: planlayıcı ve planı dijital ikizin güvenli zarfına göre denetleyen bağımsız doğrulayıcı.</li>
        <li>Kit başına ayrı anahtar (HMAC-SHA256), artan sıra numarası: eski komut yeniden oynatılamaz.</li>
        <li>Yerel sınırlar her zaman geçerli: %20 alt doluluk, şamandıra üst sınırı, hattın fiziksel kapasitesi.</li></ul>
        ${spec([['Komut (24 saatlik plan, çift imza)', '373 bayt'], ['Telemetri', '119 bayt / 15 dk'], ['Kit başına veri', '~20 KB/gün']])}`, src: ['saha simülatörü, 27 Ekim'] },
    { grp: 'Özet', title: 'Maliyet', kicker: 'Hazır parçalar · özel donanım yok', cam: [[1.4, 3.0, 5.6], [-1.1, 1.6, -0.3]], dur: 12, explode: true, prices: true,
      text: 'Bütün parçalar sanayide hazır bulunan standart parçalar. Fiyatlar 2026 piyasa tahmini; tedarikçi teklifiyle doğrulanacak.',
      specs: costHtml, src: ['maliyet tablosu', 'tahmin'] },
  ] },
  { id: 'pompa', name: 'Pompa ve enerji', icon: '⚙', build: buildPump, camK: 1.5, chapters: [
    { grp: 'Başlangıç', title: 'Su iki kez basılıyor', kicker: 'Sorun', cam: [[0.4, 3.0, 6.8], [-0.7, 1.1, 0]], dur: 13,
      text: `İdarenin pompaları suyu basınçla binaya getirir; bodrumdaki şamandıra bu basıncı depo girişinde yok eder. Sonra hidrofor aynı suyu elektrikle yeniden dairelere basar. İlçede girişte boşa giden basınç günde ${nf(E.inlet_kwh_d)} kWh, hidroforların harcadığı ${nf(E.booster_kwh_d)} kWh.`,
      specs: () => spec([['Giriş basıncı, ortalama', `${nf(E.inlet_p_mean, 1)} m`], ['Girişte boşa giden', `${nf(E.inlet_kwh_d)} kWh/gün`], ['Hidroforların harcadığı', `${nf(E.booster_kwh_d)} kWh/gün`],
        ['İdarenin pompaları', `${nf(CMP.pump_kwh.off)} kWh/gün`], ['Depolu bina', nf(E.tank_buildings)]]), src: ['simülasyon'] },
    { grp: 'İdarenin pompaları', title: 'Tepe saat', kicker: 'Bugün · herkes aynı anda doldurur', cam: [[-0.4, 3.0, 6.6], [-0.7, 0.7, 1.4]], dur: 15, hud: 'debi', labels: ['istasyon', 'kadran'],
      text: `Sabah herkes aynı anda su çekince binlerce depo aynı anda dolar; istasyonun gördüğü en yüksek debi ${nf(CMP.peak_inflow_m3h.off)} m³/sa olur. Pompa istasyonu ve borular bu tepeye göre boyutlanır; gecenin büyük kısmında pompalar az yükte döner.`,
      specs: () => spec([['Tepe debi', `${nf(CMP.peak_inflow_m3h.off)} m³/sa`], ['Tepe / günlük ortalama', nf(S.scenarios.off.daily.peak_to_mean, 2)], ['Kadran', 'istasyona giren debi, saat saat'], ['Pompa sayısı', 'temsilî: debiye göre 1–3']]), src: ['simülasyon'] },
    { title: 'Düzleşen debi', kicker: 'Sanal Baraj · dolum gece ve öğlene yayılır', cam: [[-0.4, 3.0, 6.6], [-0.7, 0.7, 1.4]], dur: 15, hud: 'debi', labels: ['istasyon', 'kadran'],
      text: `Dijital ikiz her deponun dolumunu planlar. İstasyonun gördüğü tepe debi ${nf(CMP.peak_inflow_m3h.on)} m³/sa seviyesine iner, yüzde ${nf(Math.abs(CMP.peak_inflow_m3h.pct), 1)} daha düşük. Günlük su aynı kalır; pompalar gün boyu daha düz bir yükte çalışır.`,
      specs: () => spec([['Tepe debi', `${nf(CMP.peak_inflow_m3h.off)} → ${nf(CMP.peak_inflow_m3h.on)} m³/sa`], ['Değişim', `−%${nf(Math.abs(CMP.peak_inflow_m3h.pct), 1)}`],
        ['Günlük su', `${nf(CMP.inflow_m3.off)} → ${nf(CMP.inflow_m3.on)} m³`], ['Pompa enerjisi', `${nf(CMP.pump_kwh.off)} → ${nf(CMP.pump_kwh.on)} kWh/gün`], ['Beyaz çerçeve', 'bugün']]), src: ['simülasyon'] },
    { title: 'Ucuz saatte basmak', kicker: 'Üç zamanlı tarife', cam: [[-0.3, 2.6, 5.4], [-0.6, 0.5, 2.1]], dur: 15, hud: 'tarife', labels: ['kadran'],
      text: `Elektrik puant saatte en pahalı. Dolum puanttan kayınca puant saatte basılan suyun payı yüzde ${nf(100 * CMP.puant_share.off, 1)} seviyesinden yüzde ${nf(100 * CMP.puant_share.on, 1)} seviyesine iner. İdarenin pompa faturası yüzde ${nf(Math.abs(CMP.pump_tl.pct), 1)} azalır, yılda yaklaşık ${nf(yTL, 1)} milyon lira.`,
      specs: () => spec([['Puant saatteki pay', `%${nf(100 * CMP.puant_share.off, 1)} → %${nf(100 * CMP.puant_share.on, 1)}`], ['Pompa faturası', `${nf(CMP.pump_tl.off)} → ${nf(CMP.pump_tl.on)} TL/gün`],
        ['Yılda', `~${nf(yTL, 1)} milyon TL`], ['Tarife (gece · gündüz · puant)', `${['gece', 'gunduz', 'puant'].map((k) => nf(S.tariff.tl_per_kwh[k], 2)).join(' · ')} TL/kWh`], ['Renk', 'mavi gece, yeşil gündüz, turuncu puant']]),
      src: ['simülasyon', 'tarife yaklaşık', 'tahmin'] },
    { title: 'Güneş saatinde basmak', kicker: `Gün öncesi piyasa · ${S.solar.date}`, cam: [[-0.1, 2.9, 5.8], [-0.3, 1.0, 1.8]], dur: 15, hud: 'gunes', labels: ['kadran', 'gunes'],
      text: `Gün öncesi piyasada elektrik öğlen güneşle ucuzlar. Plan fiyatı da gözetirse dolumun güneş saatlerindeki payı yüzde ${nf(100 * S.solar.solar_share.off, 1)} seviyesinden yüzde ${nf(100 * S.solar.solar_share.solar, 1)} seviyesine çıkar; örnek günde piyasa maliyeti yüzde ${nf(Math.abs(solarPct), 1)} düşer. Bedeli: bu kipte tepe debi düşmez.`,
      specs: () => spec([['Güneş saatleri', `${S.solar.hours[0]}:00–${S.solar.hours[1]}:00`], ['Güneş saatindeki dolum', `%${nf(100 * S.solar.solar_share.off, 1)} → %${nf(100 * S.solar.solar_share.solar, 1)}`],
        ['Piyasa maliyeti (örnek gün)', `${nf(S.solar.ptf_tl.off)} → ${nf(S.solar.ptf_tl.solar)} TL`], ['Tepe debi', `${CMP.peak_inflow_m3h.pct_solar > 0 ? '+' : '−'}%${nf(Math.abs(CMP.peak_inflow_m3h.pct_solar), 1)}`], ['Renk', 'sarı ucuz, gri pahalı saat']]),
      src: ['EPİAŞ', 'simülasyon'] },
    { grp: 'Binada', title: 'Hidrofor', kicker: 'Bodrumdan dairelere', cam: [[2.0, 1.5, 2.8], [0.8, 0.6, -0.1]], dur: 12, labels: ['hidrofor', 'kolon', 'depo'],
      text: `Bodrumdaki depodan dairelere suyu hidrofor basar; en üst kata çıkacak basıncı her gün yeniden üretir. İlçedeki ${nf(E.tank_buildings)} depolu binanın hidroforları günde ${nf(E.booster_kwh_d)} kWh harcar; bu yük sabah ve akşam tepesini izler.`,
      specs: () => spec([['Hidrofor elektriği', `${nf(E.booster_kwh_d)} kWh/gün`], ['En yüksek saat', `${nf(Math.max(...S.scenarios.on.hourly.booster_kw))} kW`], ['En düşük saat', `${nf(Math.min(...S.scenarios.on.hourly.booster_kw))} kW`],
        ['Depolu bina', nf(E.tank_buildings)]]), src: ['simülasyon', 'tahmin'] },
    { title: 'Kit hidroforu izler', kicker: 'Tasarım · aynı akıllı kit', cam: [[1.7, 1.4, 2.4], [0.6, 0.45, -0.3]], dur: 12, labels: ['kit', 'hidrofor'],
      text: 'Kit depo seviyesini bildiği için depo boşalırken hidrofor kuru çalışmaz. Hidrofor arayüzünden pompanın çalışma süresini ve çıkış basıncını okur; alışılmadık uzun çalışma ya da basınç düşüşü bir kaçağı veya arızayı erkenden haber verir ve dijital ikize düşer.',
      specs: () => spec([['Kuru çalışma koruması', 'depo seviyesiyle'], ['İzlenen', 'çalışma süresi, çıkış basıncı'], ['Uyarı', 'uzun çalışma, basınç düşüşü → dijital ikiz'], ['Bağlantı', 'röle ve kuru kontak']]), src: ['tasarım'] },
    { title: 'Basınçtan elektrik', kicker: 'Boşa giden basıncın bir kısmı geri', cam: [[-0.1, 1.35, 1.7], [-0.25, 0.75, 0]], dur: 12, labels: ['turbin', 'depo'],
      text: `Depo girişine konan mikro türbin boşa giden basıncın bir kısmını elektriğe çevirir: ilçede günde ${nf(E.turbine_kwh_d)} kWh. Binaların yüzde ${nf(100 * E.self_powered_share, 1)} kadarında kit kendi elektriğini üretir.`,
      specs: () => spec([['Girişte boşa giden', `${nf(E.inlet_kwh_d)} kWh/gün`], ['Türbinle geri', `${nf(E.turbine_kwh_d)} kWh/gün`], ['Türbin verimi', `%${nf(100 * E.turbine_efficiency)} (tahmin)`],
        ['Kit ihtiyacı', `${nf(E.kit_w, 1)} W`], ['Kendi elektriğini üreten kit', `%${nf(100 * E.self_powered_share, 1)}`]]), src: ['simülasyon', 'tahmin'] },
    { grp: 'Dürüst ödünleşim', title: 'Hidroforsuz besleme mi?', kicker: 'Bilerek seçmediğimiz yol', cam: [[2.2, 2.0, 4.6], [0.6, 1.2, -0.2]], dur: 14, labels: ['dogrudan', 'kolon'],
      text: `Şebeke basıncı talebin yüzde ${nf(100 * E.direct_demand_share, 1)} kadarını hidroforsuz besleyebilir; hidrofor elektriği günde ${nf(E.direct_saving_kwh_d)} kWh azalır. Ama o su depodan geçmezse sanal baraj küçülür ve yük yeniden tepe saate biner. Bu yüzden önermiyoruz.`,
      specs: () => spec([['Hidroforsuz beslenebilen talep', `%${nf(100 * E.direct_demand_share, 1)}`], ['Hidrofor tasarrufu', `${nf(E.direct_saving_kwh_d)} kWh/gün (%${nf(100 * E.direct_saving_kwh_d / E.booster_kwh_d)})`],
        ['Bedeli', 'sanal baraj küçülür, tepe geri gelir'], ['Karar', 'önerilmiyor; ikizde ölçülebilir']]), src: ['simülasyon'] },
    { grp: 'Birlikte', title: 'Pompa ile ikiz konuşursa', kicker: 'Öneri · pompa üreticisiyle ortak çalışma', cam: [[0.8, 3.4, 7.4], [-0.6, 1.6, 0]], dur: 14, labels: ['baglanti', 'istasyon', 'hidrofor'],
      text: 'Akıllı pompalar debiyi, basıncı ve enerjiyi zaten ölçüyor. Bu veri dijital ikize akarsa plan tahminle değil ölçümle kurulur; ikiz de pompaya 24 saatlik dolum planını ve hedef basıncı verir. İstasyondan bodruma tek bir plan.',
      specs: () => spec([['Pompadan ikize', 'debi, basınç, güç, çalışma süresi, arıza'], ['İkizden pompaya', '24 saatlik plan, hedef basınç'], ['Bağlantı', 'Modbus ya da BACnet (yaygın bina protokolleri)'],
        ['Durum', 'öneri; bir pompa üreticisiyle henüz denenmedi']]), src: ['tasarım'] },
    { title: 'Elektrik pahalanırsa', kicker: 'Bugün ↔ Sanal Baraj · fiyat senaryosu', cam: [[0.8, 3.4, 7.4], [-0.6, 1.6, 0]], dur: 16, hud: 'tarife',
      text: `Kazanç elektrik fiyatıyla birlikte büyür. Bugünkü tarifeyle idarenin pompa faturası yılda ${nf(yOff, 1)} milyon lira, Sanal Baraj ile ${nf(yOn, 1)} milyon lira. Elektrik bir buçuk katına çıkarsa fark ${nf(1.5 * yTL, 1)} milyon, iki katına çıkarsa ${nf(2 * yTL, 1)} milyon lira olur. Saatler arasındaki fiyat farkı açıldıkça ucuz saatte depolamak daha da değerli: örnek günde elektrik öğlen ${nf(Math.min(...S.solar.price_tl_mwh))}, akşam ${nf(Math.max(...S.solar.price_tl_mwh))} TL/MWh.`,
      specs: () => spec([['Elektrik fiyatı', 'bugün → Sanal Baraj (milyon TL/yıl)'],
        ...[1, 1.5, 2].map((k) => [`× ${nf(k, k % 1 ? 1 : 0)}`, `${nf(k * yOff, 1)} → ${nf(k * yOn, 1)} · fark ${nf(k * yTL, 1)}`]),
        ...(IK ? [['Daha az basılan sudan net enerji', `${nf(IK.net_kwh_d * 365 / 1e6, 2)} milyon kWh/yıl`]] : []),
        ['Örnek gün (EPİAŞ)', `öğlen ${nf(Math.min(...S.solar.price_tl_mwh))} · akşam ${nf(Math.max(...S.solar.price_tl_mwh))} TL/MWh`]]),
      src: ['simülasyon', 'tarife yaklaşık', 'fiyat çarpanı senaryo', 'EPİAŞ'] },
  ] },
  { id: 'gri', name: 'Gri su ünitesi', icon: '♻', build: buildGray, camK: 1.45, chapters: [
    { grp: 'Başlangıç', title: 'İçme suyu tuvalete gidiyor', kicker: 'Sorun', cam: [[2.4, 3.2, 4.4], [1.6, 2.5, 0]], dur: 10,
      text: 'Klozet rezervuarı bugün içme suyuyla dolar. Oysa tuvaletin içme suyu kalitesine ihtiyacı yok.',
      specs: () => spec([['Tuvaletin konut tüketimindeki payı', `%${nf(100 * G.toilet_share)}`], [`${S.name}: tuvalete giden içme suyu`, `${nf(G.toilet_m3_d)} m³/gün`]]), src: ['Karahan 2011', 'simülasyon'] },
    { grp: 'Ünite, adım adım', title: 'Toplama', kicker: 'Adım 1 · duştan ve lavabodan', cam: [[0.6, 3.0, 5.2], [-1.6, 1.8, 0]], dur: 10,
      text: 'Duş ve lavabodan gelen az kirli su ayrı hatla bodrumdaki toplama deposuna iner. Mutfak ve tuvalet suyu bu hatta girmez.',
      specs: () => spec([['Gri su kaynağı (duş, banyo)', `tüketimin %${nf(100 * G.source_share)} kadarı`], [`${S.name}: günlük gri su arzı`, `${nf(G.gray_supply_m3_d)} m³/gün`]]), src: ['Karahan 2011', 'simülasyon'] },
    { title: 'Filtre', kicker: 'Adım 2 · saç, tortu, köpük', cam: [[0.1, 1.4, 2.0], [-0.85, 0.5, 0]], dur: 9,
      text: 'Kaba ve ince filtre saçı, tortuyu ve askıdaki maddeyi tutar.', specs: () => spec([['Arıtma verimi', `%${nf(100 * G.treat_yield)} (tahmin)`]]), src: ['tahmin'] },
    { title: 'UV dezenfeksiyon', kicker: 'Adım 3 · mikroplar', cam: [[0.6, 1.4, 1.9], [-0.15, 0.5, 0]], dur: 9,
      text: 'Ultraviyole ışık suyun içinden geçerken bakterileri etkisizleştirir. Kimyasal kullanılmaz.', specs: () => spec([['Kimyasal', 'yok']]), src: ['tasarım'] },
    { title: 'Depo ve pompa', kicker: 'Adım 4', cam: [[2.0, 1.6, 2.4], [1.0, 0.5, 0]], dur: 9,
      text: 'Arıtılmış su ayrı depoda bekler; pompa onu rezervuarlara basar. Depo taşarsa fazlası kanalizasyona gider.', specs: () => spec([['Taşma', 'kanalizasyona']]), src: ['tasarım'] },
    { title: 'Kalite güvencesi', kicker: 'Adım 5 · arıtma bozulursa ne olur', cam: [[1.1, 1.75, 3.0], [0.75, 0.75, -0.3]], dur: 14, labels: ['bulaniklik', 'uvsensor', 'baypas', 'yedek', 'gkit'],
      text: 'Gri su ünitesini aynı akıllı kit yönetir. Bulanıklığı ve UV lambasının ışık şiddetini sürekli ölçer; kalite bozulursa üç yollu vana suyu kanalizasyona çevirir, tuvalet şebekeden beslenir. Şebeke yedeği hava boşluğuyla bağlıdır, içme suyuna geri akış olmaz.',
      specs: () => spec([['İzlenen', 'bulanıklık, UV ışık şiddeti, depo seviyesi'], ['Kalite bozulursa', 'su kanalizasyona, tuvalet şebekeden'], ['Şebeke yedeği', 'hava boşluğu (EN 1717), geri akış yok'], ['Kalite hedefi', 'TS EN 16941-2 ve ulusal mevzuat'], ['Arıza bildirimi', 'dijital ikize, bakım ekibine (tasarım)']]), src: ['TS EN 16941-2', 'tasarım'] },
    { title: 'Tuvalete', kicker: 'Adım 6 · içme suyu tasarrufu', cam: [[3.6, 2.8, 3.6], [1.6, 1.6, 0]], dur: 11,
      text: 'Rezervuar artık gri suyla dolar; içme suyu hattı yalnız yedek kalır.',
      specs: () => `<div class="big"><b>${nf(G.alone_m3_d)}</b><small>m³/gün içme suyu tuvalete gitmiyor</small></div>${spec([['Konut tüketiminin', `%${nf(100 * G.alone_share, 1)} kadarı`], ['Ünite kurulan konut', `${nf(G.buildings)} bina`]])}`, src: ['simülasyon'] },
    { grp: 'Birlikte', title: 'Yağmurla birlikte', kicker: '12 ay · su dengesi', cam: [[0.2, 3.2, 6.4], [0.5, 1.4, 1.2]], dur: 12,
      text: 'Kışın çatıdaki yağmur deposu tuvaleti besler, yazın gri su. İkisi birlikte yıl boyunca aynı ihtiyacı karşılar.',
      specs: () => spec([['Yılda gri su', `${nf(G.with_rain_gray_m3_y / 1e6, 2)} milyon m³`], ['Yılda yağmur suyu', `${nf(G.with_rain_rain_m3_y / 1e6, 2)} milyon m³`]]), src: ['simülasyon', 'MGM yağış 1950–2025'] },
    { grp: 'Yaygınlaşma', title: 'Kentsel dönüşümle yayılma', kicker: 'Mevcut binaya hat çekmeden', cam: [[0.45, 4.7, 8.6], [0.25, 0.5, 2.6]], dur: 13, labels: ['mahalleler'],
      text: 'Mevcut binaya ayrı gri su hattı çekmek pahalı. Ama bu binaların çoğu zaten yenilenecek: kentsel dönüşümde yapılan her yeni bina gri su hattını baştan alırsa, potansiyelin büyük kısmı bina sökmeden gelir.',
      specs: () => { const d = G.donusum; if (!d) return spec([['Bina yaşı verisi', 'yok']]);
        return `<div class="big"><b>${nf(d.saved_m3_d)}</b><small>m³/gün · ${d.before_year} öncesi binalar yenilenirken</small></div>` +
          spec([[`İBB envanterinde ${d.before_year} öncesi bina`, `${nf(d.ibb_old_buildings)} / ${nf(d.ibb_buildings)} (%${nf(100 * d.ibb_old_buildings / d.ibb_buildings)})`], ['Bütün konutlara kurulumun', `%${nf(100 * d.saved_m3_d / d.alone_m3_d)} kadarı`],
            ['Her 1.000 yeni binada', `${nf(d.per_1000_buildings_m3_d)} m³/gün`], ['En büyük potansiyel', d.mahalleler.slice(0, 3).map((m) => m.mahalle).join(', ')], ['Dönüşüm hızı', 'modelde yok (tahmin)']]); },
      src: ['İBB 2017 bina envanteri', 'simülasyon', 'tahmin'] },
    { title: 'Yönetmelik ve standart', kicker: 'Planlı Alanlar İmar Yönetmeliği · TS EN 16941-2', cam: [[3.0, 3.6, 5.6], [0.2, 2.0, 0]], dur: 11,
      text: 'Yönetmelik yalnız hafif gri suyu, yani duş, küvet ve lavabo suyunu toplatıyor ve yalnız tuvalette kullandırıyor; tasarımımız da tam olarak bu. Zorunluluk bugün büyük otel, AVM ve kamu binalarında. Sanal Baraj bunu konutlara ve kentsel dönüşüme taşımayı öneriyor.',
      specs: () => spec([['Kaynak', 'Resmî Gazete 11.03.2025, sayı 32838'], ['Standart', 'TS EN 16941-2'], ['Toplanan su', 'hafif gri su: duş, küvet, lavabo'], ['Kullanım', 'yalnız tuvalet rezervuarı'],
        ['Bugün zorunlu', '200+ yataklı otel, 10.000 m²+ AVM, 30.000 m²+ kamu binası (1 Ocak 2026 sonrası yapılar)']]), src: ['Resmî Gazete', 'TS EN 16941-2'] },
  ] },
  { id: 'zeka', name: 'Yapay zekâ ve bulut', icon: '✦', build: buildZeka, camK: 1.35, chapters: [
    { grp: 'Başlangıç', title: 'Dört ayrı zekâ', kicker: 'Her işe doğru araç', cam: [[0.9, 3.4, 7.2], [0.35, 1.4, 0.2]], dur: 13,
      text: 'Sanal Baraj\'da yapay zekâ tek bir kara kutu değil. Planı matematiksel optimizasyon kurar, sızıntının yerini olasılık hesabı bulur, insanla dil modeli konuşur; hepsi hidrolik dijital ikizin üstünde çalışır ve gerçek kayıtlarla sınanır.',
      specs: () => spec([['Planlama', 'karesel optimizasyon (cvxpy)'], ['Sızıntı', 'Bayes çıkarımı, olasılık sırası'], ['Konuşma', 'dil modeli ajanı (Claude), araç kullanımı'], ['Temel', 'hidrolik ikiz (WNTR / EPANET)'], ['Sınama', 'İBB mahalle kayıtları']]), src: ['tasarım'] },
    { grp: 'Planlama', title: 'Orkestratör', kicker: 'Karesel program · her ölçüm bölgesi ayrı', cam: [[-1.2, 3.6, 5.4], [-1.4, 2.6, -0.2]], dur: 14, labels: ['ork', 'egri'],
      text: `İlçe ${nf(C.dmas)} ölçüm bölgesine ayrılır; her bölgede depoların 24 saatlik dolumu tek bir optimizasyonla çözülür. Amaç girişi düzleştirmek ve pahalı saatten kaçmak; kısıtlar depo hacmi, deprem yedeği ve bina bağlantısının kapasitesi. Sonuç: tepe debi yüzde ${nf(Math.abs(CMP.peak_inflow_m3h.pct), 1)} düşük.`,
      specs: () => spec([['Ölçüm bölgesi', nf(C.dmas)], ['Akıllı depo', nf(C.smart_tanks)], ['Karar değişkeni', 'her depo düğümü × 24 saat'], ['Kısıtlar', `hacim, %${nf(100 * (DAY?.reserve_fraction ?? 0.4))} deprem yedeği, giriş kapasitesi, gün sonu aynı doluluk`],
        ['Ölçekleme', 'bölgeler birbirinden bağımsız çözülür']]), src: ['simülasyon'] },
    { title: 'Plan yanlış çıkarsa', kicker: `Tahmin hatası · ${DAY ? nf(DAY.runs) : '—'} deneme`, cam: [[0.1, 2.4, 6.8], [-0.35, 0.8, 2.0]], dur: 16, labels: ['dayanik'],
      text: DAY ? `Plan ortalama talebe göre yapılır; gerçek talep her bina ve saatte sapar. Talep yüzde ${nf(100 * DAY.levels[1].sigma)} saparsa bile tepe debi ortalama yüzde ${nf(Math.abs(DAY.levels[1].feedback.peak_pct_mean), 1)} düşük kalır. Kit seviyeyi ölçüp planı düzelttiği için deprem yedeğinin altına inen depo hacmi yüzde ${nf(100 * DAY.levels[1].open.below_reserve_share, 1)} yerine yüzde ${nf(100 * DAY.levels[1].feedback.below_reserve_share, 1)}.`
        : 'Plan ortalama talebe göre yapılır; bu ilçe için tahmin hatası denemesi henüz çalıştırılmadı.',
      specs: () => (DAY ? spec(DAY.levels.map((l) => [`Talep sapması ±%${nf(100 * l.sigma)}`, `tepe ${sg(l.feedback.peak_pct_mean)} · yedek altı %${nf(100 * l.feedback.below_reserve_share, 1)}`]).concat([
        ['Kör uygulama (±%20)', `yedek altı %${nf(100 * DAY.levels[1].open.below_reserve_share, 1)}`], [`En kötü %5 gün (±%${nf(100 * DAY.levels[2].sigma)})`, `tepe ${sg(DAY.levels[2].feedback.peak_pct_p95)}`],
        ['Bina susuz kalır mı', 'hayır: kit depoyu %' + nf(100 * DAY.floor_fraction) + ' altına indirmez']])) : ''), src: ['simülasyon', 'tahmin'] },
    { grp: 'Çıkarım', title: 'Sızıntı avı: olasılıkla arama', kicker: 'Bayes çıkarımı · gece ölçümü', cam: [[0.3, 2.9, 5.9], [0.3, 0.3, 2.3]], dur: 16, labels: ['sizintiharita', 'sizinti'],
      text: LEAK ? `Gece kit depoları durdurur, sonra bilinen debiyle doldurur; binalardaki basınç sensörleri bu yükün izini ölçer. Model her olası sızıntı yeri için beklenen izi hesaplar ve ölçümle karşılaştırır. Beş sensörle olasılık bölgeye yayılır, her binada sensör olunca bir noktada toplanır: arama ${nf(LEAK.metrics.meter.search_m / 1000, 1)} km boru yerine ${nf(LEAK.metrics.dense.search_m / 1000, 1)} km.` : 'Sızıntı avı bu ilçe için çalıştırılmadı.',
      specs: () => (LEAK ? spec([['Arama alanı (boru)', `${nf(LEAK.metrics.meter.search_m / 1000, 1)} → ${nf(LEAK.metrics.dense.search_m / 1000, 1)} km`], ['Gerçek yerin sırası (ortanca)', `${nf(LEAK.metrics.meter.median_rank)} → ${nf(LEAK.metrics.dense.median_rank, 1)}`],
        ['Konum hatası (ortanca)', `${nf(LEAK.metrics.meter.error_m)} → ${nf(LEAK.metrics.dense.error_m)} m`], ['Gerçek yer arama alanında', `${LEAK.events.filter((e) => e.hit.dense).length} / ${LEAK.events.length} olay`],
        ['Sensör', `${nf(LEAK.sensors.sparse)} → ${nf(LEAK.sensors.dense)}`], ['Sızıntı', `${nf(LEAK.leak_lps, 1)} L/s, gece`]]) : ''), src: ['simülasyon'] },
    { grp: 'Dil modeli', title: 'Konuşan Su: araç kullanan ajan', kicker: 'Dil modeli · ikizi kendisi yönetir', cam: [[1.4, 3.7, 3.6], [0.55, 3.0, -0.2]], dur: 14, labels: ['konusan', 'araclar'],
      text: 'Konuşan Su bir dil modeli ajanı: soruyu anlar, ikizin araçlarını kendisi çağırır, kipi açar, saati değiştirir, iki senaryoyu karşılaştırır. Rakamları yalnız simülasyon verisinden alır; veri ona araç sonucu olarak verilir. Sunucu yoksa soru en uygun bölüme eşlenir, kayıtlı sesle anlatılır.',
      specs: () => spec([['Model', 'Claude (Anthropic API)'], ['İkizdeki araçlar', '10: kip, saat, oynat, röntgen, yaklaş, karşılaştır, yakın plan, katılım, film, tur'], ['Kural', 'rakam yalnız veriden; bilmediğini söyler'],
        ['İnternetsiz', 'yerel eşleme ve kayıtlı ses'], ['Ses', 'kayıtlı → sunucuda anında → tarayıcı']]), src: ['tasarım'] },
    { grp: 'Kenar ve bulut', title: 'Hangi karar nerede', kicker: 'Hayati karar kenarda', cam: [[0.6, 2.6, 6.8], [0, 1.2, 0.2]], dur: 13, labels: ['ilce', 'bulut'],
      text: 'Hayati kararlar kitte verilir: deprem anında vanayı kapatmak, depoyu yüzde 20 altına indirmemek, bağlantı koparsa son planı sürdürmek. Bulutta ise bütün ilçeyi gören işler çalışır: ikiz, plan, sızıntı avı, Konuşan Su. İnternet koparsa bina susuz kalmaz.',
      specs: () => spec([['Kitte', 'deprem kararı, %20 alt sınır, son planı sürdürme'], ['Bulutta', 'ikiz, plan, sızıntı avı, Konuşan Su'], ['Haberleşme', 'LTE-M / NB-IoT, 15 dakikada bir'], ['Bağlantı koparsa', 'son 24 saatlik plan sürer']]), src: ['saha simülatörü, 27 Ekim', 'tasarım'] },
    { title: 'Veri trafiği ve ölçek', kicker: 'Az veri, çok bina', cam: [[-0.4, 2.2, 6.0], [0, 1.4, 0]], dur: 13, labels: ['ilce', 'ork', 'ikizm'],
      text: `Kit on beş dakikada bir küçük bir durum mesajı gönderir, günde bir imzalı plan alır; kit başına günde yaklaşık 20 KB. İlçedeki ${nf(C.smart_tanks)} kit günde yaklaşık ${nf(C.smart_tanks * 20 / 1000)} MB veri üretir. Her ölçüm bölgesinin planı ayrı çözüldüğü için iş bölgelere paylaştırılır ve şehir ölçeğinde yatay büyür.`,
      specs: () => spec([['Durum mesajı', '119 bayt / 15 dk'], ['Plan (24 saat, çift imza)', '373 bayt / gün'], ['Kit başına', '~20 KB/gün'], ['İlçe toplamı', `~${nf(C.smart_tanks * 20 / 1000)} MB/gün (tahmin)`], ['Ölçekleme', `${nf(C.dmas)} bağımsız optimizasyon`]]),
      src: ['saha simülatörü, 27 Ekim', 'tahmin'] },
    { title: 'Güvenli komut', kicker: 'Planlayıcı ele geçirilse bile', cam: [[0.6, 2.6, 6.8], [0, 1.2, 0.2]], dur: 12, labels: ['ilce', 'bulut'],
      text: 'Kit yalnız çift imzalı komutu kabul eder: planlayıcı ve planı ikizin güvenli sınırlarına göre denetleyen bağımsız bir doğrulayıcı. Her kitin kendi anahtarı ve sıra numarası var, eski komut tekrar gönderilemez. Komut ne derse desin kitin fiziksel sınırları geçerli kalır.',
      specs: () => spec([['İmza', 'HMAC-SHA256, iki ayrı anahtar'], ['Tekrar saldırısı', 'artan sıra numarası'], ['Fiziksel sınır', 'depo %20 altına inmez, giriş kapasitesi aşılmaz'], ['Test', 'saha simülatöründe denendi']]), src: ['saha simülatörü, 27 Ekim'] },
    { grp: 'Sırada', title: 'Öğrenen ikiz', kicker: 'Pilotla gelecek: talep tahmini', cam: [[1.6, 2.8, 6.4], [0.8, 1.4, 0.2]], dur: 14, labels: ['ogrenen', 'ikizm'],
      text: DAY ? `Bugün plan ortalama örüntüyle kuruluyor; ayrı bir talep tahmin modeli yok. Pilotta kitlerden gelen gerçek ölçümle bina bazında talep tahmini ve ikizin kendini düzeltmesi geliyor. Neden gerekli: talep yüzde ${nf(100 * DAY.levels[2].sigma)} saparsa en kötü yüzde 5 günde tepe bugünün yüzde ${nf(DAY.levels[2].feedback.peak_pct_p95, 1)} üstüne çıkabiliyor.`
        : 'Bugün plan ortalama örüntüyle kuruluyor; ayrı bir talep tahmin modeli yok. Pilotta kitlerden gelen gerçek ölçümle bina bazında talep tahmini ve ikizin kendini düzeltmesi geliyor.',
      specs: () => spec([['Bugün', 'İBB ortalama günlük örüntüsü'], ['Pilotta', '20–30 bina, 4 hafta ölçüm'], ['Sonra', 'bina bazında talep tahmini, ikiz kalibrasyonu'], ['Durum', 'planlandı, yapılmadı']]), src: ['tasarım'] },
  ] },
  { id: 'iklim', name: 'İklim ve sürdürülebilirlik', icon: '❋', build: buildIklim, camK: 1.35, chapters: [
    { grp: 'Su', title: 'Sanal bir baraj', kicker: 'Kuraklığa karşı · üst sınır', cam: [[0.0, 2.8, 6.6], [-0.55, 0.9, 0.3]], dur: 13, labels: ['baraj', 'ilce'],
      text: IK ? `Gri su, yağmur ve basınç pilotu birlikte ilçede günde ${nf(IK.water_m3_d)} m³ içme suyunu şebekeden almaz; yılda ${nf(IK.water_m3_y / 1e6, 2)} milyon m³. Bu, ilçenin ${nf(IK.water_days_y)} günlük suyu, her gün ${nf(IK.persons_equiv)} kişinin tüketimi kadar. Bütün konutlara kurulum varsayımıyla bir üst sınır.`
        : 'Bu ilçe için iklim göstergeleri henüz üretilmedi.',
      specs: () => (IK ? spec([['Gri su', `${nf(IK.gray_m3_d)} m³/gün`], ['Yağmur', `${nf(IK.rain_m3_d)} m³/gün`], ['Kaçak (basınç pilotu)', `${nf(IK.leak_m3_d)} m³/gün`], ['Toplam', `${nf(IK.water_m3_d)} m³/gün · yılda ${nf(IK.water_m3_y / 1e6, 2)} milyon m³`],
        ['İlçe tüketiminin', `%${nf(100 * IK.water_m3_d / IK.consumption_m3_d, 1)} kadarı`]]) : ''), src: ['simülasyon', 'İBB 2023 tüketim', 'tahmin'] },
    { grp: 'Enerji ve karbon', title: 'Su ve enerji', kicker: 'Şebekeye girmeyen su pompalanmaz', cam: [[0.6, 2.4, 7.0], [0.3, 0.8, 1.7]], dur: 13, labels: ['enerji'],
      text: IK ? `İdarenin pompaları her metreküp için yaklaşık ${nf(IK.kwh_per_m3, 2)} kWh harcıyor. Kazanılan su günde ${nf(IK.pump_kwh_d)} kWh pompa enerjisi demek. Kitlerin kendi tüketimi ${nf(IK.kit_kwh_d)} kWh düşülünce net ${nf(IK.net_kwh_d)} kWh. Arıtma enerjisi modelde yok; gerçek kazanç daha büyük.` : '',
      specs: () => (IK ? spec([['Pompa enerjisi / su', `${nf(IK.kwh_per_m3, 2)} kWh/m³`], ['Kazanılan pompa enerjisi', `${nf(IK.pump_kwh_d)} kWh/gün`], ['Kitlerin tüketimi', `${nf(IK.kit_kwh_d)} kWh/gün`], ['Net', `${nf(IK.net_kwh_d)} kWh/gün`],
        ['Türbin üretimi (sayılmadı)', `${nf(IK.turbine_kwh_d)} kWh/gün`]]) : ''), src: ['simülasyon', 'tahmin'] },
    { title: 'Karbon', kicker: 'Önlenen sera gazı', cam: [[0.8, 3.6, 7.8], [0.2, 1.5, 0.5]], dur: 13, labels: ['karbon', 'enerji'],
      text: IK ? `Net elektrik kazancı, Enerji Bakanlığı'nın tüketim noktası emisyon faktörüyle yılda yaklaşık ${nf(IK.co2_t_y)} ton karbondioksit eşdeğeri demek. Kitlerin tüketimini düşmeden ${nf(IK.co2_gross_t_y)} ton. Temkinli bir hesap: arıtma ve türbin sayılmadı.` : '',
      specs: () => (IK ? spec([['Önlenen (net)', `~${nf(IK.co2_t_y)} t CO2e/yıl`], ['Brüt', `~${nf(IK.co2_gross_t_y)} t CO2e/yıl`], ['Emisyon faktörü', `${nf(IK.ef_t_mwh, 3)} t CO2e/MWh`], ['Kaynak', IK.ef_source], ['Sayılmayan', 'arıtma enerjisi, türbin']]) : ''),
      src: ['ETKB 2022', 'simülasyon', 'tahmin'] },
    { title: 'Zamanlama enerji kazandırmaz', kicker: 'Dürüst bir ayrım', cam: [[0.6, 2.4, 6.0], [0.3, 0.6, 1.8]], dur: 12, labels: ['zaman'],
      text: IK ? `Depoların dolum saatini kaydırmak pompa enerjisini neredeyse değiştirmiyor, fark yüzde ${nf(Math.abs(IK.timing_pump_kwh_pct), 1)}. Değişen fatura ve tepe yükü: fatura yüzde ${nf(Math.abs(IK.timing_pump_tl_pct), 1)} düşüyor. Güneş saatine kaydırmanın emisyona etkisini ölçmedik; bunun için saatlik emisyon faktörü gerekir.` : '',
      specs: () => (IK ? spec([['Pompa enerjisi', `${sg(IK.timing_pump_kwh_pct)}`], ['Pompa faturası', `${sg(IK.timing_pump_tl_pct)}`], ['Güneş kipinde güneş saatindeki dolum', `%${nf(100 * IK.solar_share.off, 1)} → %${nf(100 * IK.solar_share.solar, 1)}`], ['Emisyon etkisi', 'ölçülmedi (saatlik faktör yok)']]) : ''),
      src: ['simülasyon'] },
    { grp: 'İklim riskleri', title: 'Sel tamponu', kicker: 'Sağanaktan önce boşalan depo', cam: [[0.8, 2.8, 6.4], [0.3, 0.9, 1.2]], dur: 15, labels: ['sel', 'ilce'],
      text: IK ? `Klasik yağmur deposu yağışlı haftada zaten doludur, sağanağı tutamaz. Akıllı kit sağanak uyarısında depoyu önceden boşaltır. 50 mm sağanakta çatı akışının yüzde ${nf(100 * IK.flood[0].passive_share, 1)} yerine yüzde ${nf(100 * IK.flood[0].smart_share, 1)} kadarı depoda kalır. Eyüpsultan'a 13–14 Ekim 2026 tarihinde düşen ${nf(IK.flood[2].mm, 1)} mm gibi bir sağanakta yüzde ${nf(100 * IK.flood[2].smart_share, 1)}.` : '',
      specs: () => (IK ? spec(IK.flood.map((e) => [`${nf(e.mm, e.mm % 1 ? 1 : 0)} mm sağanak`, `%${nf(100 * e.passive_share, 1)} → %${nf(100 * e.smart_share, 1)} tutulur`]).concat([['Toplam depo', `${nf(IK.rain_tank_m3)} m³`], [`${nf(IK.flood[2].mm, 1)} mm`, 'Eyüpsultan, 13–14 Ekim 2026 (İBB AKOM)']])) : ''),
      src: ['simülasyon', 'İBB AKOM', 'tahmin'] },
    { title: 'Deprem ve kesintiye dayanıklılık', kicker: 'Uyum: suyun binada kalması', cam: [[0.6, 2.4, 6.0], [0.3, 0.6, 1.8]], dur: 13, labels: ['deprem'],
      text: IK && IK.quake_risk_persons ? `İklim uyumu yalnız yağmur değil; şokta suyun binada kalması. Deprem gününde kit kırık şebekeden gelen şüpheli suyu depoya sokmaz: kirli su riski olan kişi ${nf(IK.quake_risk_persons.off)} yerine ${nf(IK.quake_risk_persons.on)}, gün sonunda depolardaki temiz su ${nf(IK.quake_clean_m3.off)} yerine ${nf(IK.quake_clean_m3.on)} m³.` : 'Deprem günü bu ilçe için çalıştırılmadı.',
      specs: () => (IK && IK.quake_risk_persons ? spec([['Kirli su riski olan kişi', `${nf(IK.quake_risk_persons.off)} → ${nf(IK.quake_risk_persons.on)}`], ['Gün sonu temiz su', `${nf(IK.quake_clean_m3.off)} → ${nf(IK.quake_clean_m3.on)} m³`], ['Senaryo', 'İBB 2019 deprem senaryosu']]) : ''),
      src: ['simülasyon', 'İBB 2019'] },
    { grp: 'Raporlama', title: 'Ölçülebilir göstergeler', kicker: 'Sürdürülebilirlik raporuna hazır', cam: [[0.4, 3.6, 6.4], [0.0, 2.2, -0.4]], dur: 13, labels: ['gosterge'],
      text: 'Kit her binada depo seviyesini, girişi ve basıncı ölçtüğü için kazanımlar tahmin değil ölçüm olarak raporlanabilir. Göstergeler BM Sürdürülebilir Kalkınma Amaçları ve GRI 303 su standardıyla eşleşir: su kullanım verimliliği, afet kayıpları, iklime uyum ve su tüketimi.',
      specs: () => spec([['SKA 6.4', 'su kullanım verimliliği'], ['SKA 11.5', 'su kaynaklı afet kayıpları'], ['SKA 13.1', 'iklim risklerine uyum'], ['GRI 303-5', 'su tüketimi'], ['Ölçüm', 'kit: seviye, basınç, giriş; ikiz: bilanço']]), src: ['BM SKA', 'GRI 303', 'tasarım'] },
    { title: 'Dürüst sınırlar', kicker: 'Neyi saymadık', cam: [[0.2, 3.0, 7.2], [-0.4, 1.2, 0.2]], dur: 13, labels: ['baraj'],
      text: 'Su tasarrufu bütün konutlara kurulum varsayımıyla bir üst sınır. Enerji hesabında arıtma yok, türbin sayılmadı. Gri su pompası hidroforun yerine basar; ek enerjisini ayrıca hesaplamadık. Emisyon faktörü yıllık ortalama. Rakamlar pilotta ölçümle doğrulanacak.',
      specs: () => spec([['Su tasarrufu', 'üst sınır (%100 katılım)'], ['Enerji', 'yalnız dağıtım pompası'], ['Gri su pompası', 'hesaplanmadı'], ['Emisyon faktörü', 'yıllık ortalama, marjinal değil'], ['Doğrulama', 'pilotta ölçüm']]), src: ['tahmin'] },
  ] },
  { id: 'ikiz', name: 'Dijital ikiz', icon: '◈', build: buildTwin, camK: 1.15, chapters: [
    { grp: 'Katman katman', title: 'Gerçek veri', kicker: 'Katman 1', cam: [[3.4, 2.2, 4.8], [0, 0.4, 0]], dur: 9,
      text: 'Her şey gerçek veriyle başlar: OpenStreetMap bina ve yolları, Copernicus uydu kotu, İBB tüketim ve nüfus verisi. (Buradaki minyatür şehir temsilîdir.)',
      specs: () => spec([['Bina', nf(C.buildings)], ['İlçe tüketimi', `${nf(S.calibration.official_daily_m3)} m³/gün (İBB)`], ['Nüfus', nf(S.population)]]), src: ['OpenStreetMap', 'Copernicus', 'İBB'] },
    { title: 'Hidrolik model', kicker: 'Katman 2 · EPANET', cam: [[3.4, 2.8, 4.6], [0, 1.0, 0]], dur: 9,
      text: 'Yol ağından boru şebekesi, binalardan talep. Model her saat her düğümün basıncını ve her borunun debisini hesaplar.',
      specs: () => spec([['Boru', `${nf(C.pipes)} · ${nf(C.pipe_km, 1)} km`], ['Düğüm', nf(C.junctions)], ['Ölçüm bölgesi (DMA)', nf(C.dmas)]]), src: ['simülasyon (WNTR)'] },
    { title: 'Bina depoları', kicker: 'Katman 3 · sanal baraj', cam: [[3.4, 3.4, 4.6], [0, 1.7, 0]], dur: 9,
      text: 'Bodrumlardaki depolar tek bir rezervuar gibi görünür. Doluluklar saat saat değişir.',
      specs: () => spec([['Depolu bina', nf(C.smart_tanks)], ['Toplam hacim', `${nf(S.tank_volume_m3)} m³`]]), src: ['simülasyon'] },
    { title: 'Orkestratör', kicker: 'Katman 4 · yapay zekâ', cam: [[3.2, 3.8, 4.4], [0, 2.4, 0]], dur: 11,
      text: 'Optimizasyon (cvxpy) her deponun ne zaman dolacağını planlar: tepe yükünü ve pompa faturasını en aza indirir. Kırmızı bugünkü giriş, mavi planlı giriş.',
      specs: () => spec([['Tepe yükü, bugün', `${nf(S.scenarios.off.daily.peak_inflow_m3h)} m³/sa`], ['Tepe yükü, plan', `${nf(S.scenarios.on.daily.peak_inflow_m3h)} m³/sa`],
        ['Pompa faturası', `${nf(S.scenarios.off.daily.pump_tl)} → ${nf(S.scenarios.on.daily.pump_tl)} TL/gün`]]), src: ['simülasyon'] },
    { title: 'Kit filosu', kicker: 'Katman 5 · sahaya', cam: [[3.2, 4.4, 4.4], [0, 3.0, 0]], dur: 9,
      text: 'Plan, binalardaki kitlere imzalı komut olarak iner; kitler 15 dakikada bir durumlarını gönderir.',
      specs: () => spec([['Kit', nf(C.smart_tanks)], ['Telemetri', 'her 15 dakikada']]), src: ['simülasyon', 'saha simülatörü'] },
    { title: 'Konuşan Su', kicker: 'Katman 6 · sesli ve yazılı', cam: [[3.0, 5.0, 4.4], [0, 3.7, 0]], dur: 9,
      text: 'İşletmeci ikize sorar: "Gece depolar nasıl doluyor?" Konuşan Su yanıtı simülasyondan okur, ikizi kendisi yönetir (kip, saat, film).',
      specs: () => spec([['Dil modeli', 'Claude (çevrimiçi) · hazır yanıtlar (çevrimdışı)'], ['Rakamlar', 'yalnız simülasyondan']]), src: ['tasarım'] },
    { title: 'Senaryolar', kicker: 'Katman 7 · her gün ve kriz günü', cam: [[3.4, 5.6, 4.8], [0, 4.1, 0]], dur: 9,
      text: 'Aynı ikiz normal günü, kesintiyi, depremi, sızıntıyı, güneşle dolumu, yağmuru ve gri suyu dener; her karar önce burada sınanır.',
      specs: () => spec([['Senaryo', '9'], ['İlçe', 'Bayrampaşa + 5 doğrulama ilçesi']]), src: ['simülasyon'] },
    { grp: 'Sınama', title: 'Gerçekle sınama', kicker: 'Saha doğrulaması · İBB 2023', cam: [[6.2, 2.6, 3.4], [2.2, 1.3, -0.4]], dur: 13,
      text: 'İkizin basınç alanını İBB\'nin mahalle kayıtlarıyla karşılaştırdık. Basıncın yüksek bulunduğu mahallelerde boru arızası gerçekten daha çok. Susuzluk şikâyetini ise açıklamıyor; o, modelde olmayan arz tarafından geliyor.',
      specs: () => { if (!DOG) return spec([['Doğrulama verisi', 'yok (scripts/saha_dogrulama.py)']]);
        const h = (i, g) => DOG.havuz.find((t) => t.ikiz === i && t.gozlem === g), a = h('basinc_min', 'ariza_1000'), k = h('kot', 'ariza_1000'), u = h('basinc_min', 'susuzluk_1000');
        return `<div class="big"><b>${nf(a.rho, 2)}</b><small>rho · ikizin basıncı ↔ gerçek arıza · p = ${nf(a.p, 3)}</small></div>` +
          spec([['Mahalle (6 ilçe)', nf(a.n)], ['Kot ↔ arıza', `rho ${nf(k.rho, 2)} · p = ${nf(k.p, 3)}`], ['Basınç ↔ susuzluk şikâyeti', `rho ${nf(u.rho, 2)} · tutmuyor`], ['Yöntem', 'Spearman, ilçe içi sıralar, permütasyon']]); },
      src: ['İBB 2023', 'simülasyon'] },
    { grp: 'Bütün', title: 'Hepsi birlikte', kicker: 'Veri aşağıdan yukarı akar', cam: [[5.6, 4.0, 6.2], [0, 2.2, 0]], dur: 12, explode: true,
      text: 'Veriden modele, modelden plana, plandan kite. Kitten gelen ölçüm yeniden modele döner: ikiz şehirle birlikte yaşar.',
      specs: () => spec([['Döngü', 'veri → model → plan → kit → ölçüm'], ['Kaynak kod', 'github.com/KamSecHQ/sanal-baraj']]), src: ['tasarım'] },
  ] },
];

// ---------------------------------------------------------------- oynatıcı
const built = {};
let prod = null, P = null, ci = 0, ct = 0, playing = true, explodeK = 0, explodeOn = false, camFly = null, T = 0;
// Konuşan Su: bölüm anlatımı (ilk dokunuştan sonra; tarayıcı sesi kullanıcı etkileşimi olmadan çalmaz)
const VO = await createVoice();
let voiceOn = true, armed = false, spoken = true;
const narr = (c) => `${c.title}${/[.?!]$/.test(c.title) ? '' : '.'} ${c.text}`;   // başlık soru işaretiyle bitebilir
const labelsEl = $('#labels');
function setProduct(id) {
  prod = PRODUCTS.find((p) => p.id === id) || PRODUCTS[0];
  Object.values(built).forEach((b) => (b.root.visible = false));
  P = built[prod.id] ||= prod.build(); P.root.visible = true;
  prod.chapters.forEach((c, i) => (c.idx = i));
  P.parts.forEach((p) => { p.shown = false; p.k = 0; p.g.visible = false; });
  $('#u-prod').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === prod.id));
  const st = $('#u-steps'); st.innerHTML = ''; let g = '';
  prod.chapters.forEach((c, i) => {
    if (c.grp && c.grp !== g) { g = c.grp; st.insertAdjacentHTML('beforeend', `<div class="grp">${g}</div>`); }
    const b = document.createElement('button'); b.innerHTML = `<span>${i + 1}</span>${c.title}`; b.onclick = () => go(i); st.appendChild(b);
  });
  const q = new URLSearchParams(location.search); q.set('urun', prod.id); history.replaceState(null, '', '?' + q);
  go(0);
}
function go(i) {
  ci = clamp(i, 0, prod.chapters.length - 1); ct = 0;
  const c = prod.chapters[ci];
  $('#u-steps').querySelectorAll('button').forEach((b, k) => { b.classList.toggle('on', k === ci); b.classList.toggle('done', k < ci); });
  $('#u-kicker').textContent = c.kicker || ''; $('#u-title').textContent = c.title; $('#u-text').textContent = c.text;
  $('#u-specs').innerHTML = c.specs ? c.specs() : '';
  $('#u-src').innerHTML = (c.src || []).map((s) => `<span class="${s === 'tahmin' ? 'est' : ''}">${s}</span>`).join('');
  const card = $('#u-card'); card.classList.remove('anim'); void card.offsetWidth; card.classList.add('anim');
  $('#u-n').textContent = `${ci + 1} / ${prod.chapters.length}`;
  explodeOn = !!c.explode; $('#u-explode').classList.toggle('on', explodeOn);
  spoken = !voiceOn; VO?.stop();
  if (voiceOn && armed && VO) VO.say(narr(c), () => (spoken = true)); else spoken = true;
  if (c.cam) { const q1 = V(...c.cam[1]), p1 = V(...c.cam[0]).sub(q1).multiplyScalar((prod.camK || 1) * (camera.aspect < 1 ? 1.9 : 1)).add(q1);   // dikey ekranda geri çekil
    camFly = { t: 0, p0: camera.position.clone(), q0: controls.target.clone(), p1, q1 }; }
  setLabels();
}
// etiketler
let labs = [];
function setLabels() {
  labelsEl.innerHTML = '';
  const c = prod.chapters[ci], want = c.prices || c.explode ? P.parts.filter((p) => p.label) : P.parts.filter((p) => p.label && (c.labels ? c.labels.includes(p.id) : p.step <= ci));
  labs = want.map((p) => { const el = document.createElement('div'); el.className = 'lab part' + (p.isNew ? ' new' : '');
    el.innerHTML = `<b>${p.label}</b>${c.prices && p.price ? `<em>${p.price}</em>` : p.isNew ? '<em>yeni fikir</em>' : ''}`; labelsEl.appendChild(el); return { p, el }; });
}
const pv = new THREE.Vector3();
function placeLabels() {
  for (const { p, el } of labs) {
    const vis = p.g.visible && p.k > 0.6; el.style.display = vis ? '' : 'none'; if (!vis) continue;
    p.g.getWorldPosition(pv); pv.add(p.lo); pv.project(camera);
    if (pv.z > 1) { el.style.display = 'none'; continue; }
    el.style.left = ((pv.x + 1) / 2 * innerWidth) + 'px'; el.style.top = ((1 - pv.y) / 2 * innerHeight) + 'px';
  }
}
// canlı göstergeler
const TAR = { gece: 'gece', gunduz: 'gündüz', puant: 'puant' };
function hud(st) {
  const c = prod.chapters[ci], el = $('#u-hud');
  if (!c.hud || (prod.id !== 'kit' && prod.id !== 'pompa')) { if (el._h) { el.innerHTML = ''; el._h = ''; } return; }
  if (prod.id === 'pompa') {
    const card = (l, v, u, cls = '') => `<div class="hud ${cls}"><small>${l}</small><b>${v}<i>${u}</i></b></div>`;
    const Hp = S.scenarios[st.key].hourly, h = st.hour, hi = Math.floor(((h % 24) + 24) % 24);
    let html = card('Saat', hh(h), '') + card('İstasyon debisi', nf(at(Hp.inflow_m3h, h)), 'm³/sa');
    if (c.hud === 'debi') html += card('Çalışan pompa', st.pumps, '/ 3');
    if (c.hud === 'tarife') html += card('Tarife', TAR[S.tariff.period[hi]], '', S.tariff.period[hi] === 'puant' ? 'alarm' : '') + card('Pompa gücü', nf(at(Hp.pump_kw, h)), 'kW');
    if (c.hud === 'gunes') html += card('Piyasa fiyatı', nf(S.solar.price_tl_mwh[hi]), 'TL/MWh', hi >= S.solar.hours[0] && hi < S.solar.hours[1] ? 'ok' : '');
    if (el._h !== html) { el.innerHTML = html; el._h = html; }
    return;
  }
  const H = S.scenarios.on.hourly, h = st.hour, fill = clamp(at(H.stored_m3, h) / S.tank_volume_m3 * 0.92 + 0.05, 0.05, 0.98);
  const card = (l, v, u, cls = '') => `<div class="hud ${cls}"><small>${l}</small><b>${v}<i>${u}</i></b></div>`;
  const bar = nf(at(H.p_mean, h) / 10.2, 2);
  let html = '';
  if (c.hud === 'basinc') html = card('Hat basıncı', bar, 'bar') + card('Ölçüm', 'her 15', 'dk');
  if (c.hud === 'seviye') html = card('Depo doluluğu', '%' + nf(100 * fill), '');
  if (c.hud === 'turbin') html = card('Türbin', nf(turbW * (0.6 + 0.8 * st.valve), 1), 'W') + card('Kit ihtiyacı', nf(E.kit_w, 1), 'W');
  if (c.hud === 'canli') html = card('Saat', hh(h), '') + card('Depo', '%' + nf(100 * fill), '') + card('Vana', '%' + nf(100 * st.valve), 'açık') + card('Hat basıncı', bar, 'bar') + card('Tarife', TAR[S.tariff.period[Math.floor(((h % 24) + 24) % 24)]], '');
  if (c.hud === 'deprem') { const q = ct - 1.2; html = card('İvme', q > 0 && q < 2.4 ? 'SARSINTI' : q >= 2.4 ? 'sakin' : 'sakin', '', q > 0 && q < 2.4 ? 'alarm' : '') + card('Vana', st.seal > 0.98 ? 'MÜHÜRLÜ' : st.seal > 0 ? 'kapanıyor' : 'açık', '', st.seal > 0.98 ? 'ok' : st.seal > 0 ? 'alarm' : '') + card('Süre', st.seal > 0 ? nf(Math.min((ct - 3) * 4.5, 10)) : '0', 'sn'); }
  if (el._h !== html) { el.innerHTML = html; el._h = html; }   // değişmediyse dokunma
}

// ---------------------------------------------------------------- arayüz
const pn = $('#u-prod');
PRODUCTS.forEach((p) => { const b = document.createElement('button'); b.dataset.id = p.id; b.innerHTML = `<i>${p.icon}</i>${p.name}`; b.onclick = () => setProduct(p.id); pn.appendChild(b); });
$('#u-play').onclick = () => { playing = !playing; $('#u-play').textContent = playing ? '❚❚' : '▶'; };
$('#u-prev').onclick = () => go(ci - 1);
$('#u-next').onclick = () => go(ci + 1);
$('#u-explode').onclick = () => { explodeOn = !explodeOn; $('#u-explode').classList.toggle('on', explodeOn); };
$('#u-voice').onclick = () => { voiceOn = !voiceOn; $('#u-voice').classList.toggle('on', voiceOn); $('#u-voice').textContent = voiceOn ? '🔊 Anlatım' : '🔇 Anlatım'; if (!voiceOn) { VO.stop(); spoken = true; } else if (armed) { spoken = false; VO.say(narr(prod.chapters[ci]), () => (spoken = true)); } };
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, (e) => {
  if (armed || e.target.closest?.('#u-voice, #u-talk')) { armed = true; return; }
  armed = true; if (voiceOn) { spoken = false; VO.say(narr(prod.chapters[ci]), () => (spoken = true)); }
}, { capture: true });
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'ArrowRight') go(ci + 1); else if (e.key === 'ArrowLeft') go(ci - 1);
  else if (e.key === ' ') { e.preventDefault(); $('#u-play').click(); } else if (e.key === 'e' || e.key === 'E') $('#u-explode').click();
  else if (e.key === 's' || e.key === 'S') $('#u-voice').click();
});
controls.addEventListener('start', () => (camFly = null));
// dikey ekranda bilgi kartı altta: sahneyi üst yarıya kaydır
function fit() { camera.aspect = innerWidth / innerHeight;
  if (camera.aspect < 1) camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.2, innerWidth, innerHeight); else camera.clearViewOffset();
  camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); }
addEventListener('resize', fit); fit();

window.urun = { texts: () => PRODUCTS.flatMap((p) => p.chapters.map(narr)), camera, controls, go, renderer, composer, scene, bloom, get P() { return P; }, get ci() { return ci; }, get ct() { return ct; }, set ct(v) { ct = v; } };   // hata ayıklama
setProduct(new URLSearchParams(location.search).get('urun') || 'kit');
initTalk({
  products: () => PRODUCTS, current: () => ({ urun: prod.id, bolum: ci, baslik: prod.chapters[ci].title }),
  go: (u, i) => { if (prod.id !== u) setProduct(u); go(i); },
  explode: (v) => { explodeOn = v; $('#u-explode').classList.toggle('on', v); },
  play: (v) => { playing = v; $('#u-play').textContent = v ? '❚❚' : '▶'; },
}, VO);
$('#u-load').classList.add('done');

// ?ses=0 anlatımı, ?yazi=0 kartın açıklama metnini kapatır; bilgi kartındaki veriler kalır.
const UQ = new URLSearchParams(location.search);
if (UQ.get('yazi') === '0') document.body.classList.add('no-yazi');
if (UQ.get('ses') === '0' && voiceOn) $('#u-voice').click();
// ?gom=1: 3B ikizin sunum filminin içinde gömülü stüdyo. Sesi ve alt yazıyı film yönetir; stüdyo yalnız sahneyi ve bilgi
// kartını gösterir, kendi kendine ilerlemez, görünmezken çizmez. Film window.urunGom ile sürer.
const GOM = UQ.get('gom') === '1';
let gomOn = !GOM, gomPaused = false;
if (GOM) {
  document.body.classList.add('gom');
  voiceOn = false; playing = false; armed = false; VO?.stop();
  // bütün ürünleri önceden kur ve gölgelendiricileri derle: sahne geçişinde takılma olmasın
  for (const p of PRODUCTS) built[p.id] ||= p.build();
  Object.values(built).forEach((x) => (x.root.visible = true));
  try { renderer.compile(scene, camera); } catch { /* yok */ }
  Object.values(built).forEach((x) => (x.root.visible = x === P));
  window.urunGom = {
    list: () => PRODUCTS.flatMap((p) => p.chapters.map((c) => ({ pid: p.id, name: p.name, title: c.title, text: narr(c) }))),
    show(pid, title, off = 0) {
      if (prod.id !== pid) setProduct(pid);
      go(Math.max(0, prod.chapters.findIndex((c) => c.title === title)));
      ct = off; if (camFly) camFly.t = Math.min(off / 1.8, 1);
      gomOn = true;
    },
    active(v) { gomOn = v; },
    pause(v) { gomPaused = v; },
  };
  parent.postMessage({ sb: 'urun-hazir' }, location.origin);
}

let last = performance.now(), perf = { n: 0 };
renderer.setAnimationLoop(() => {
  const now = performance.now();
  if (GOM && !gomOn) { last = now; return; }   // gömülüyken görünmüyorsa çizme
  const dt = GOM && gomPaused ? 0 : clamp((now - last) / 1000, 0, 0.25); last = now; T += dt; ct += dt;   // ilk karede now < last olabilir
  const c = prod.chapters[ci];
  if (playing && ct > (c.dur || 10) && spoken) { if (ci < prod.chapters.length - 1) go(ci + 1); else { ct = 0; } }
  $('#u-prog i').style.width = `${100 * ((ci + clamp(ct / (c.dur || 10))) / prod.chapters.length)}%`;
  // kamera
  if (camFly) { camFly.t = Math.min(camFly.t + dt / 1.8, 1); const e = ease(camFly.t); camera.position.lerpVectors(camFly.p0, camFly.p1, e); controls.target.lerpVectors(camFly.q0, camFly.q1, e); if (camFly.t >= 1) camFly = null; }
  else if (!c.quake) { // hafif süzülme
    const a = dt * 0.04, x = camera.position.x - controls.target.x, z = camera.position.z - controls.target.z;
    camera.position.x = controls.target.x + x * Math.cos(a) - z * Math.sin(a); camera.position.z = controls.target.z + x * Math.sin(a) + z * Math.cos(a);
  }
  controls.update();
  // parçalar
  explodeK += ((explodeOn ? 1 : 0) - explodeK) * Math.min(dt * 2.5, 1);
  for (const p of P.parts) {
    const want = p.step <= ci && ci < p.until;
    if (want && !p.shown) { p.shown = true; p.t0 = ct; p.k = 0; p.g.visible = true; }
    if (!want && p.shown) { p.shown = false; }
    if (p.shown) { const tt = p.step === ci ? clamp((ct - p.delay - 0.2) / 1.3) : 1; p.k = Math.max(p.k, tt); }
    else p.k = Math.max(0, p.k - dt * 2.5);
    p.g.visible = p.k > 0.001;
    const e = ease(p.k);
    p.g.position.copy(p.home).addScaledVector(p.from, 1 - e).addScaledVector(p.ex, explodeK);
    if (p.grow) { const g = p.g.geometry, n = g.index ? g.index.count : g.attributes.position.count; g.setDrawRange(0, Math.floor(n * e)); }
    else if (p.home.lengthSq() > 0) p.g.scale.setScalar(0.7 + 0.3 * e);   // dünya koordinatlı gruplar ölçeklenmez (kayar)
  }
  const st = P.update(dt, c, ct, T);
  hud(st);
  halo.material.opacity = 0.25 + 0.1 * Math.sin(T * 1.5);
  // kalite: ilk 3 sn ölç; yavaşsa parlama ve gölge kapanır (zaman yine gerçek hızında akar)
  if (GOM && perf) { perf = null; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); composer.setPixelRatio?.(Math.min(devicePixelRatio || 1, 2)); fit(); }   // gömülü (sunum): kalite düşmez
  if (perf && T > 0.5) { perf.n++; if (T > 3.5) { const fps = perf.n / 3; perf = null; if (fps < 28) { renderer.setPixelRatio(1); composer.setPixelRatio(1); fit(); bloom.enabled = false; renderer.shadowMap.enabled = false; key.castShadow = false; scene.traverse((o) => o.material && (o.material.needsUpdate = true)); console.log('[stüdyo] hafif kip', fps.toFixed(1)); } } }
  composer.render();
  placeLabels();
});
