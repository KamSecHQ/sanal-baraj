// Zemin: gerçek arazi kotu (Copernicus GLO-30) üstüne OSM yolları, parkları ve raylarıyla çizilmiş doku;
// gece sokak lambaları; kenarlarda toprak kesiti (yeraltındaki şebeke bu katmanın içinde).
import * as THREE from 'three';
import { terrain, Z0 } from './veri.js';
import { HIGH } from './sahne.js';

const ROAD_W = { motorway: 24, trunk: 20, primary: 15, secondary: 12, tertiary: 10, residential: 7, unclassified: 6, living_street: 5, service: 4.5 };
const roadW = (hw) => ROAD_W[(hw || '').replace('_link', '')] || 5;
const BIG = new Set(['motorway', 'trunk', 'primary', 'secondary']);

export function createGround(scene, zemin) {
  const T = terrain();
  const W = T.w, H = T.hgt;
  const CW = HIGH ? 4096 : 3072, CH = Math.round(CW * H / W), s = CW / W;
  const px = ([x, y]) => [(x - T.x0) * s, (T.y0 + H - y) * s];

  // --- gündüz dokusu
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const g = c.getContext('2d');
  g.fillStyle = '#8b8778'; g.fillRect(0, 0, CW, CH);
  // kentsel doku için hafif gürültü
  // küçük bir gürültü karosu, desen olarak döşenir (büyük piksel döngüsü yok)
  const nt = document.createElement('canvas'); nt.width = nt.height = 128;
  const ntg = nt.getContext('2d'), nimg = ntg.createImageData(128, 128);
  for (let i = 0; i < nimg.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * 30; nimg.data[i] = nimg.data[i + 1] = nimg.data[i + 2] = v; nimg.data[i + 3] = 26; }
  ntg.putImageData(nimg, 0, 0);
  g.fillStyle = g.createPattern(nt, 'repeat'); g.fillRect(0, 0, CW, CH);
  const path = (pts) => { g.beginPath(); pts.forEach((p, i) => { const [a, b] = px(p); i ? g.lineTo(a, b) : g.moveTo(a, b); }); };

  const GREEN = { park: '#4d6a35', garden: '#557a3b', pitch: '#4f8a3f', playground: '#6a7f45', grass: '#5d7a3e', cemetery: '#4f6440',
    grave_yard: '#4f6440', forest: '#35532a', wood: '#35532a', scrub: '#5a6b3c', recreation_ground: '#58773c', water: '#3d6f8a' };
  for (const [kind, pts] of zemin.green) { path(pts); g.closePath(); g.fillStyle = GREEN[kind] || '#557a3b'; g.fill(); }
  // ağaç tepeleri: parklarda rastgele koyu lekeler
  g.save();
  for (const [kind, pts] of zemin.green) {
    if (!['park', 'garden', 'cemetery', 'grave_yard', 'forest', 'wood', 'recreation_ground'].includes(kind)) continue;
    path(pts); g.closePath(); g.save(); g.clip();
    const xs = pts.map((p) => px(p)), minx = Math.min(...xs.map((q) => q[0])), maxx = Math.max(...xs.map((q) => q[0]));
    const miny = Math.min(...xs.map((q) => q[1])), maxy = Math.max(...xs.map((q) => q[1]));
    const n = Math.min(400, ((maxx - minx) * (maxy - miny)) / 60);
    for (let i = 0; i < n; i++) {
      const x = minx + Math.random() * (maxx - minx), y = miny + Math.random() * (maxy - miny), r = 2 + Math.random() * 4;
      g.fillStyle = `rgba(${28 + Math.random() * 20},${55 + Math.random() * 25},${22 + Math.random() * 10},0.75)`;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.restore();
  }
  g.restore();

  // yollar: kaldırım, asfalt, şerit çizgisi
  g.lineCap = 'round'; g.lineJoin = 'round';
  const roads = zemin.roads.slice().sort((a, b) => roadW(a[0]) - roadW(b[0]));
  for (const [hw, pts] of roads) { path(pts); g.strokeStyle = '#b8b2a3'; g.lineWidth = (roadW(hw) + 4) * s; g.stroke(); }
  for (const [hw, pts] of roads) { path(pts); g.strokeStyle = BIG.has((hw || '').replace('_link', '')) ? '#33363a' : '#45474a'; g.lineWidth = roadW(hw) * s; g.stroke(); }
  g.setLineDash([3 * s, 4 * s]);
  for (const [hw, pts] of roads) {
    if (!BIG.has((hw || '').replace('_link', ''))) continue;
    path(pts); g.strokeStyle = 'rgba(235,235,225,0.55)'; g.lineWidth = Math.max(0.35 * s, 0.6); g.stroke();
  }
  g.setLineDash([]);
  // raylar
  for (const [, tunnel, pts] of zemin.rails) {
    if (tunnel) continue;
    path(pts); g.strokeStyle = '#6d6358'; g.lineWidth = 7 * s; g.stroke();
    path(pts); g.strokeStyle = '#2b2b2b'; g.lineWidth = 1.6 * s; g.setLineDash([1.2 * s, 1.2 * s]); g.stroke(); g.setLineDash([]);
  }
  // ilçe dışı: soluk
  g.save();
  g.fillStyle = 'rgba(14,22,28,0.55)';
  g.beginPath(); g.rect(0, 0, CW, CH);
  for (const ringPts of zemin.boundary) { ringPts.forEach((p, i) => { const [a, b] = px(p); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); }
  g.fill('evenodd');
  g.restore();
  // ilçe sınırı çizgisi
  for (const ringPts of zemin.boundary) { path(ringPts); g.closePath(); g.strokeStyle = 'rgba(126,216,242,0.9)'; g.lineWidth = 3 * s; g.stroke(); }

  // --- gece dokusu: sokak lambaları
  const nc = document.createElement('canvas'); nc.width = HIGH ? 2048 : 1536; nc.height = Math.round(nc.width * H / W);
  const ng = nc.getContext('2d'), ns = nc.width / W;
  const npx = ([x, y]) => [(x - T.x0) * ns, (T.y0 + H - y) * ns];
  ng.fillStyle = '#000'; ng.fillRect(0, 0, nc.width, nc.height);
  ng.lineCap = 'round'; ng.lineJoin = 'round';
  for (const [hw, pts] of zemin.roads) {
    ng.beginPath(); pts.forEach((p, i) => { const [a, b] = npx(p); i ? ng.lineTo(a, b) : ng.moveTo(a, b); });
    const big = BIG.has((hw || '').replace('_link', ''));
    ng.strokeStyle = big ? 'rgba(255,176,92,0.95)' : 'rgba(255,190,120,0.55)'; ng.lineWidth = (big ? 9 : 5) * ns + 1; ng.stroke();
  }
  // bulanıklaştırma tek seferde: önce keskin çiz, sonra kopyayı bir kez bulanık bas (her yola ayrı filtre ekran kartını kilitler)
  const nb = document.createElement('canvas'); nb.width = nc.width; nb.height = nc.height;
  const nbg = nb.getContext('2d'); nbg.filter = 'blur(2px)'; nbg.drawImage(nc, 0, 0); nbg.filter = 'none';
  ng.globalCompositeOperation = 'lighter'; ng.drawImage(nb, 0, 0); ng.globalCompositeOperation = 'source-over';
  ng.fillStyle = 'rgba(0,0,0,0.85)'; ng.beginPath(); ng.rect(0, 0, nc.width, nc.height);
  for (const ringPts of zemin.boundary) { ringPts.forEach((p, i) => { const [a, b] = npx(p); i ? ng.lineTo(a, b) : ng.moveTo(a, b); }); ng.closePath(); }
  ng.fill('evenodd');

  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
  const ntex = new THREE.CanvasTexture(nc); ntex.colorSpace = THREE.SRGBColorSpace;

  // --- arazi ağı
  const nx = T.nx, ny = T.ny, pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    pos[k * 3] = T.x0 + i * T.d; pos[k * 3 + 1] = T.hArr[k] - Z0; pos[k * 3 + 2] = -(T.y0 + j * T.d);
    uv[k * 2] = i / (nx - 1); uv[k * 2 + 1] = j / (ny - 1);
  }
  const idx = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c2 = a + nx, d2 = c2 + 1;
    idx.push(a, c2, b, b, c2, d2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: ntex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.95, metalness: 0, transparent: true, opacity: 1 });
  // yakın plan için kazı çukuru: merkez ve yarıçap içinde zemin çizilmez
  const hole = { uHole: { value: new THREE.Vector2() }, uHoleR: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, hole);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldH = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldH; uniform vec2 uHole; uniform float uHoleR;')
      .replace('void main() {', 'void main() {\n  if (uHoleR > 0.0 && distance(vWorldH.xz, uHole) < uHoleR) discard;');
  };
  const pitMat = new THREE.MeshStandardMaterial({ color: 0x6e5641, roughness: 1, side: THREE.BackSide });
  const pit = new THREE.Group(); pit.visible = false; scene.add(pit);
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.renderOrder = 1;
  scene.add(mesh);

  // --- kenarlarda toprak kesiti
  const DEPTH = 70, skirt = new THREE.Group();
  const layers = [[0, 2.5, 0x3b3b3e], [2.5, 14, 0x6b5440], [14, 40, 0x58432f], [40, DEPTH, 0x3d2f24]];
  const edge = (list) => {
    for (const [t0, t1, col] of layers) {
      const p = [];
      for (let k = 0; k < list.length - 1; k++) {
        const [x1, y1, h1] = list[k], [x2, y2, h2] = list[k + 1];
        p.push(x1, h1 - Z0 - t0, -y1, x2, h2 - Z0 - t0, -y2, x1, h1 - Z0 - t1, -y1,
          x2, h2 - Z0 - t0, -y2, x2, h2 - Z0 - t1, -y2, x1, h1 - Z0 - t1, -y1);
      }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); gg.computeVertexNormals();
      skirt.add(new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: col, roughness: 1, side: THREE.DoubleSide })));
    }
  };
  const pt = (i, j) => [T.x0 + i * T.d, T.y0 + j * T.d, T.hArr[j * nx + i]];
  edge([...Array(nx).keys()].map((i) => pt(i, 0)));
  edge([...Array(nx).keys()].map((i) => pt(i, ny - 1)));
  edge([...Array(ny).keys()].map((j) => pt(0, j)));
  edge([...Array(ny).keys()].map((j) => pt(nx - 1, j)));
  scene.add(skirt);
  // taban
  const baseG = new THREE.PlaneGeometry(W, H); baseG.rotateX(-Math.PI / 2);
  let minH = Infinity; for (const v of T.hArr) if (v < minH) minH = v;   // büyük ilçede yayma (...) yığını taşırıyor
  const base = new THREE.Mesh(baseG, new THREE.MeshStandardMaterial({ color: 0x2a211b, roughness: 1 }));
  base.position.set(T.x0 + W / 2, minH - Z0 - DEPTH, -(T.y0 + H / 2)); scene.add(base);

  function setHole(x, z, r, top) {
    hole.uHoleR.value = r || 0; pit.visible = !!r;
    while (pit.children.length) pit.children.pop().geometry.dispose();
    if (!r) return;
    hole.uHole.value.set(x, z);
    const D2 = 8;
    // katmanlı çukur duvarı: asfalt, dolgu, kil
    const lay = [[0, 0.4, 0x3a3b3d], [0.4, 2.6, 0x7a6048], [2.6, D2, 0x5c4532]];
    for (const [a, b, c] of lay) { const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, b - a, 64, 1, true), new THREE.MeshStandardMaterial({ color: c, roughness: 1, side: THREE.BackSide }));
      w.position.set(x, top - (a + b) / 2, z); pit.add(w); }
    const fl = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshStandardMaterial({ color: 0x4a382a, roughness: 1 })); fl.rotation.x = -Math.PI / 2; fl.position.set(x, top - D2, z); pit.add(fl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.25, 8, 96), new THREE.MeshStandardMaterial({ color: 0xf2c21b, emissive: 0x7a5a00, emissiveIntensity: 0.4 })); rim.rotation.x = Math.PI / 2; rim.position.set(x, top + 0.1, z); pit.add(rim);
  }
  return {
    setHole,
    mesh, center: [T.x0 + W / 2, -(T.y0 + H / 2)],
    update(env, xray, ghost = false) {
      mat.emissiveIntensity = 1.4 * env.night * (xray ? 0.3 : 1);
      const o = xray ? 0.22 : 1;
      mat.opacity += (o - mat.opacity) * 0.15;
      mat.depthWrite = mat.opacity > 0.9;
    },
  };
}
