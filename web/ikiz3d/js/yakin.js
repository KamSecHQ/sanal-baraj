// Yakın plan: bir fikri tek bir gerçek örnek üzerinde canlı gösterir. Kamera ilçeden seçilen binaya (ya da vanaya)
// iner; binanın önü kesilir: katlar, bodrumdaki depo (doluluk o binanın saatlik simülasyon verisinden), akıllı kit
// (vana, sensör, mini türbin), hidrofor, sokaktaki şebeke hattı ve borularda akan su. Bütün rakamlar o binanın ya da
// vananın kendi çıktısından gelir; seçim de veriye göre yapılır (en belirgin örnek).
import * as THREE from 'three';
import { at, ll2xy, heightAt, Z0 } from './veri.js';

const FLOOR = 3;
const nf = (v, d = 0) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });

function stripeTex(c1, c2) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 8;
  const g = c.getContext('2d'); g.fillStyle = c1; g.fillRect(0, 0, 64, 8); g.fillStyle = c2; g.fillRect(0, 0, 22, 8);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function waterNormal() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), im = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const a = Math.sin(x / 128 * Math.PI * 6 + Math.sin(y / 128 * 12)) * 0.5, b = Math.cos(y / 128 * Math.PI * 8 + Math.sin(x / 128 * 9)) * 0.5, i = (y * 128 + x) * 4;
    im.data[i] = 128 + a * 60; im.data[i + 1] = 128 + b * 60; im.data[i + 2] = 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function windowTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = '#d8d2c4'; g.fillRect(0, 0, 128, 96);
  g.fillStyle = '#3d4b57'; for (const x of [14, 74]) g.fillRect(x, 26, 40, 50);
  g.fillStyle = '#efece4'; g.fillRect(0, 0, 128, 10);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createCloseup(scene, ctx) {
  const { D, B } = ctx, S = D.summary;
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.1, ...o });
  const M = {
    concrete: mat(0xc9c2b4, { roughness: 0.9 }), concreteIn: mat(0xe9e4d8, { roughness: 0.95 }), slab: mat(0xb7b0a2, { roughness: 0.9 }),
    basement: mat(0x8d8a83, { roughness: 1 }), steel: mat(0xaeb8bf, { metalness: 0.75, roughness: 0.3 }), blue: mat(0x1f6fb8, { metalness: 0.3, roughness: 0.4 }),
    red: mat(0xc0392b, { roughness: 0.45 }), black: mat(0x22272c, { roughness: 0.5 }), brass: mat(0xb8913a, { metalness: 0.8, roughness: 0.3 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xcfefff, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide }),
    soil: mat(0x6b5440, { roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }),
  };
  const nrm = waterNormal();
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2e9fd8, emissive: 0x0e5f8c, emissiveIntensity: 0.55, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.88, normalMap: nrm });
  const flowIn = stripeTex('#0b3c58', '#7fe0ff'), flowUp = stripeTex('#0b3c58', '#7fe0ff'), flowMain = stripeTex('#0b3c58', '#7fe0ff');
  const flowMat = (t) => new THREE.MeshStandardMaterial({ color: 0x9fdcf5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.2, map: t, roughness: 0.3, metalness: 0.2 });
  const box = (w, h, d, m, x, y, z, parent = root) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const cyl = (r, h, m, x, y, z, rot = null, seg = 24, parent = root) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m); o.position.set(x, y, z); if (rot) o.rotation.set(...rot); o.castShadow = true; parent.add(o); return o; };
  const tube = (pts, r, m, parent = root) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.02); const o = new THREE.Mesh(new THREE.TubeGeometry(c, 64, r, 12, false), m); parent.add(o); return o; };

  // ekran (kitin üstündeki küçük gösterge)
  const scr = document.createElement('canvas'); scr.width = 256; scr.height = 128;
  const scrTex = new THREE.CanvasTexture(scr); scrTex.colorSpace = THREE.SRGBColorSpace;
  function drawScreen(lines, color = '#7fe0ff') {
    const g = scr.getContext('2d'); g.fillStyle = '#05121a'; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = color; g.lineWidth = 3; g.strokeRect(3, 3, 250, 122);
    g.fillStyle = color; g.font = 'bold 40px Archivo, sans-serif'; g.fillText(lines[0], 14, 52);
    g.font = '22px IBM Plex Sans, sans-serif'; g.fillStyle = '#cfe9f2'; g.fillText(lines[1] || '', 14, 86); g.fillText(lines[2] || '', 14, 112);
    scrTex.needsUpdate = true;
  }
  // manometre
  function gauge() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return { c, t, draw(v, max, label) {
      const g = c.getContext('2d'); g.clearRect(0, 0, 256, 256);
      g.fillStyle = '#f4f1ea'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.lineWidth = 10; g.strokeStyle = '#30363c'; g.stroke();
      for (let k = 0; k <= 10; k++) { const a = Math.PI * (0.75 + 1.5 * k / 10); g.beginPath(); g.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); g.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); g.lineWidth = 4; g.strokeStyle = '#30363c'; g.stroke(); }
      g.fillStyle = '#c0392b'; g.beginPath(); g.arc(128, 128, 96, Math.PI * 0.75 + Math.PI * 1.5 * 0.8, Math.PI * 2.25); g.lineTo(128, 128); g.fill();
      const a = Math.PI * (0.75 + 1.5 * Math.min(v / max, 1));
      g.strokeStyle = '#111'; g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 95, 128 + Math.sin(a) * 95); g.stroke();
      g.fillStyle = '#111'; g.beginPath(); g.arc(128, 128, 10, 0, 7); g.fill();
      g.font = 'bold 34px Archivo'; g.textAlign = 'center'; g.fillText(`${nf(v, 1)} m`, 128, 190); g.font = '20px IBM Plex Sans'; g.fillText(label, 128, 222);
      t.needsUpdate = true;
    } };
  }

  // ---------- seçim (veriye göre)
  const sw = (p, pre) => { let mn = 1e9, mx = -1e9; for (let h = 0; h < 24; h++) { const v = +p[pre + h]; if (Number.isFinite(v)) { mn = Math.min(mn, v); mx = Math.max(mx, v); } } return mx - mn; };
  const cand = [];
  for (let b = 0; b < B.N; b++) { const p = B.info[b].p; if (+p.tv >= 8 && +p.kisi > 0 && +p.h >= 12 && +p.h <= 27 && p.l0 != null) cand.push(b); }
  const best = (f, not = []) => cand.filter((b) => !not.includes(b)).sort((a, b) => f(b) - f(a))[0];
  const pickDolum = best((b) => sw(B.info[b].p, 'l'));
  const pickGunes = best((b) => sw(B.info[b].p, 'ls'), [pickDolum]);
  const pickEnerji = best((b) => +B.info[b].p.et || 0, [pickDolum, pickGunes]);
  const pickGri = best((b) => +B.info[b].p.kisi, [pickDolum, pickGunes, pickEnerji]);
  const pickYagmur = best((b) => B.info[b].area, [pickDolum, pickGunes, pickEnerji, pickGri]);
  const pickBilanco = best((b) => B.info[b].area * +B.info[b].p.kisi, [pickDolum, pickGunes, pickEnerji, pickGri, pickYagmur]);
  const outDma = S.outage ? +S.outage.dma.split('-')[1] : -1;
  const pickKesinti = best((b) => (+B.info[b].p.dma === outDma ? +B.info[b].p.tv : -1));
  const Q = D.quake, brk = Q?.breaks.find((x) => x.kind === 'kirik');
  const brkArea = Q ? Q.areas.findIndex((a) => a.name === brk?.area) : -1;
  const pickDeprem = best((b) => (+B.info[b].p.ar === brkArea ? +B.info[b].p.tv - 0.02 * Math.hypot(...(() => { const [x, y] = ll2xy(...brk.ll); return [B.info[b].x - x, B.info[b].y - y]; })()) : -1e9));
  const prv = D.prvs.features.slice().sort((a, b) => +b.properties.save - +a.properties.save)[0];
  const nodeXY = D.nodes.features.map((f) => ll2xy(...f.geometry.coordinates));
  const nearestNode = (x, y) => { let bi = 0, bd = 1e18; nodeXY.forEach(([nx, ny], i) => { const d = (nx - x) ** 2 + (ny - y) ** 2; if (d < bd) { bd = d; bi = i; } }); return D.nodes.features[bi].properties; };

  // kameranın geleceği en açık yön: 8 yönden, 70 m içinde görüş konisinde en az bina olan
  function bestHeading(x, y, self) {
    let best = 0, bc = 1e9;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, dx = Math.sin(a), dy = -Math.cos(a);   // sahne +z = -y yönü
      let c = 0;
      for (let b = 0; b < B.N; b++) {
        if (b === self) continue; const I = B.info[b], ox = I.x - x, oy = I.y - y, dist = Math.hypot(ox, oy);
        if (dist > 70 || dist < 1) continue; const cos = (ox * dx + oy * dy) / dist; if (cos > 0.55) c += I.h / (dist + 10);
      }
      if (c < bc) { bc = c; best = a; }
    }
    return best;
  }
  // kesitin önünü kapatan komşular (kamera yönünde, 55 m içinde)
  function blockers(x, y, a, self, R = 55) {
    const dx = Math.sin(a), dy = -Math.cos(a), out = [self];
    for (let b = 0; b < B.N; b++) { const I = B.info[b], ox = I.x - x, oy = I.y - y, dist = Math.hypot(ox, oy);
      if (b !== self && dist < R && dist > 0.5 && (ox * dx + oy * dy) / dist > 0.2) out.push(b); }
    return out;
  }

  // ---------- sahne parçaları (her gösterimde yeniden kurulur)
  let cur = null;   // { kind, bid, parts, labels }
  function clear() { while (root.children.length) { const o = root.children.pop(); o.traverse?.((k) => k.geometry?.dispose()); } }

  // su parçacıkları: duş damlası, patlak boru fışkırması, sağanak
  const jets = [];
  function jet(x, y, z, n, color, mode) {
    const pos = new Float32Array(Math.max(n, 1) * 3), vel = new Float32Array(Math.max(n, 1) * 3), life = new Float32Array(Math.max(n, 1));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color, size: mode === 'shower' ? 0.09 : 0.22, transparent: true, opacity: 0.9, depthWrite: false });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; root.add(pts);
    const J = { x, y, z, n, pos, vel, life, g, pts, mode, rate: 1,
      spawn(i) {
        life[i] = Math.random();
        pos[i * 3] = x + (Math.random() - 0.5) * (mode === 'shower' ? 0.5 : 0.2); pos[i * 3 + 1] = y; pos[i * 3 + 2] = z + (Math.random() - 0.5) * (mode === 'shower' ? 0.5 : 0.2);
        if (mode === 'shower') vel.set([0, -4, 0], i * 3);
        else vel.set([(Math.random() - 0.5) * 3, 4 + Math.random() * 5, (Math.random() - 0.5) * 3], i * 3);
      },
      step(dt) {
        for (let i = 0; i < n; i++) {
          life[i] -= dt * (mode === 'shower' ? 1.6 : 0.9);
          if (life[i] <= 0) { if (Math.random() < J.rate) this.spawn(i); else { pos[i * 3 + 1] = -999; life[i] = 0.2; continue; } }
          vel[i * 3 + 1] -= 9.8 * dt * (mode === 'shower' ? 0.3 : 1);
          pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
          if (mode === 'shower' && pos[i * 3 + 1] < y - 2.0) this.spawn(i);
        }
        g.attributes.position.needsUpdate = true;
      } };
    for (let i = 0; i < n; i++) J.spawn(i);
    jets.push(J); return J;
  }

  function buildLeak() {
    clear(); jets.length = 0;
    const L = D.leak, ev = L.events[0], [lo, la] = L.nodes[ev.true], [x, y] = ll2xy(lo, la), z0 = heightAt(x, y) - Z0;
    const PD = 2.2;
    tube([[-25, -PD, 0], [-0.25, -PD, 0]], 0.3, flowMat(flowMain)); tube([[0.25, -PD, 0], [25, -PD, 0]], 0.3, flowMat(flowMain)); flowMain.repeat.set(10, 1);
    const crack = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.06, 8, 24), new THREE.MeshBasicMaterial({ color: 0xff4a33 })); crack.position.set(0, -PD, 0); crack.rotation.y = Math.PI / 2; root.add(crack);
    const spray = jet(0, -PD + 0.3, 0, 260, 0x8fd8ff, 'burst');
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40), new THREE.MeshStandardMaterial({ color: 0x3a7fa6, roughness: 0.1, transparent: true, opacity: 0.7, normalMap: nrm }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, -PD - 0.25, 0); root.add(pool);
    // en yakın 4 sensör (bina girişleri)
    const idx = (L.sensor_idx?.dense || []).map((ni) => { const [sx, sy] = ll2xy(...L.nodes[ni]); return { ni, dx: sx - x, dy: sy - y, dd: Math.hypot(sx - x, sy - y) }; }).filter((q) => q.dd > 4).sort((a, b) => a.dd - b.dd).slice(0, 4);
    const sensors = idx.map((q) => {
      const g = new THREE.Group(); g.position.set(q.dx, heightAt(x + q.dx, y + q.dy) - Z0 - z0, -q.dy); root.add(g);
      cyl(0.08, 2.2, M.steel, 0, 1.1, 0, null, 8, g); box(0.5, 0.4, 0.3, M.blue, 0, 2.3, 0, g);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.75, 40), new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
      return { g, ring, q };
    });
    const vl = new THREE.PointLight(0xdff4ff, 30, 16, 1.6); vl.position.set(0, -1, 2); root.add(vl);
    root.position.set(x, z0, -y); root.rotation.y = 0;
    return { ev, spray, sensors, x, y, z0, PD, L };
  }

  function buildBuilding(bid, kind) {
    clear(); jets.length = 0;
    const I = B.info[bid], p = I.p, n = Math.max(2, Math.min(+p.fl || 5, 9));
    const w = Math.min(Math.max(Math.sqrt(I.area) * 0.95, 14), 24), d = Math.min(Math.max(Math.sqrt(I.area) * 0.85, 12), 20);
    const H = n * FLOOR, BD = 4.6;   // bodrum derinliği
    const wt = windowTex(); wt.repeat.set(Math.round(d / 5), n);
    const facade = mat(0xffffff, { map: wt, roughness: 0.85 });
    // duvarlar: arka ve yanlar (ön kesik)
    box(w, H, 0.35, facade, 0, H / 2, -d / 2);
    for (const sx of [-1, 1]) box(0.35, H, d, facade, sx * w / 2, H / 2, 0);
    // bodrum duvarları
    box(w, BD, 0.4, M.basement, 0, -BD / 2, -d / 2);
    for (const sx of [-1, 1]) box(0.4, BD, d, M.basement, sx * w / 2, -BD / 2, 0);
    box(w, 0.4, d, M.basement, 0, -BD, 0);
    // döşemeler ve daire içleri
    const rooms = [];
    for (let k = 0; k <= n; k++) {
      box(w, 0.28, d, k === 0 ? M.slab : M.concreteIn, 0, k * FLOOR, 0);
      const edge = box(w + 0.1, 0.12, 0.12, mat(0xf3efe6), 0, k * FLOOR + 0.14, d / 2 + 0.06);
      if (k < n) {
        // iki daire: arka duvar sıcak ışık, mutfak tezgahı ve lavabo
        for (const sx of [-1, 1]) {
          const r = box(w / 2 - 1.2, 0.05, d - 1.4, mat(0xd9cdb8, { roughness: 0.8 }), sx * w / 4, k * FLOOR + 0.2, 0);
          const lamp = box(1.2, 0.08, 1.2, new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: 0.0 }), sx * w / 4, (k + 1) * FLOOR - 0.2, -d / 4);
          const sink = box(1.4, 0.9, 0.6, mat(0xf0f0f0), sx * (w / 2 - 1.2), k * FLOOR + 0.6, -d / 2 + 0.8);
          rooms.push(lamp);
        }
      }
    }
    // çatı korkuluğu
    box(w, 0.9, 0.15, M.concrete, 0, H + 0.45, -d / 2);
    // sokak ve şebeke hattı (bina önünde, yerin ~2 m altında)
    // şebeke hattı binanın yanındaki sokaktan geçer (kameraya paralel: depo görüşünü kapatmasın)
    const xMain = -w / 2 - 5, zMain = d / 2 + 7, yMain = -2.0;
    const main = tube([[xMain, yMain, -45], [xMain, yMain, 70]], 0.45, flowMat(flowMain)); flowMain.repeat.set(40, 1);
    // kesilmiş toprak bloğu (önde)
    // depo (bodrum, solda)
    const tv = +p.tv, TL = Math.min(w * 0.42, 9), TD = Math.min(d * 0.55, 7), TH = 3.1;
    const tx = -w / 2 + TL / 2 + 1.0, tz = -d / 2 + TD / 2 + 1.2, ty = -BD + 0.2;
    box(TL, TH, TD, M.glass, tx, ty + TH / 2, tz);
    const tankFrame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(TL, TH, TD)), new THREE.LineBasicMaterial({ color: 0xa9d8ea }));
    tankFrame.position.set(tx, ty + TH / 2, tz); root.add(tankFrame);
    const water = new THREE.Mesh(new THREE.BoxGeometry(TL - 0.15, 1, TD - 0.15), waterMat); water.position.set(tx, ty, tz); root.add(water);
    // bodrum aydınlatması (kesitte içerisi görünsün)
    const bl = new THREE.PointLight(0xdff4ff, 40, 30, 1.6); bl.position.set(0, -1.2, d / 4); root.add(bl);
    const fl2 = new THREE.PointLight(0xfff0d8, 25, 40, 1.6); fl2.position.set(0, H * 0.6, d / 2 + 3); root.add(fl2);
    // akıllı kit: şebekeden giriş, vana + motor + sensör + mini türbin + ekran
    const kx = tx + TL / 2 + 1.6, kz = d / 2 - 1.5, ky = -1.4;
    const inlet = tube([[xMain, yMain, d / 2 - 0.6], [-w / 2 - 0.5, ky, d / 2 - 0.6], [kx, ky, d / 2 - 0.6], [kx, ky, tz], [tx + TL / 2 - 0.1, ty + TH - 0.4, tz]], 0.16, flowMat(flowIn)); flowIn.repeat.set(10, 1);
    const kit = new THREE.Group(); kit.position.set(kx, ky, kz - 2.2); root.add(kit);
    cyl(0.34, 0.7, M.blue, 0, 0, 0, [Math.PI / 2, 0, 0], 20, kit);            // vana gövdesi
    box(0.55, 0.45, 0.45, M.black, 0, 0.55, 0, kit);                          // motor
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 8, 24), M.red); wheel.position.set(0, 0.95, 0); wheel.rotation.x = Math.PI / 2; kit.add(wheel);
    const turbG = new THREE.Group(); turbG.position.set(0, 0, 1.1); kit.add(turbG);
    cyl(0.32, 0.5, M.steel, 0, 0, 0, [Math.PI / 2, 0, 0], 20, turbG);
    const rotor = new THREE.Group(); rotor.position.set(0, 0, 0.3); turbG.add(rotor);
    for (let k = 0; k < 6; k++) { const bl = box(0.08, 0.5, 0.04, M.brass, 0, 0, 0, rotor); bl.rotation.z = k * Math.PI / 3; bl.position.set(Math.sin(k * Math.PI / 3) * 0.17, Math.cos(k * Math.PI / 3) * 0.17, 0); }
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.65), new THREE.MeshBasicMaterial({ map: scrTex })); screen.position.set(0, 1.0, 0.6); kit.add(screen);
    // hidrofor: pompa + genleşme tankı, depodan çıkış ve katlara yükselen kolon
    const px = tx + TL / 2 + 1.4, pz = tz - 0.3, py = -BD + 0.2;
    const pump = new THREE.Group(); pump.position.set(px, py, pz); root.add(pump);
    cyl(0.4, 0.9, M.blue, 0, 0.45, 0, null, 20, pump);
    const fan = cyl(0.42, 0.12, M.steel, 0, 0.95, 0, null, 6, pump);
    cyl(0.35, 1.3, M.red, 1.0, 0.65, -0.4, null, 20, pump);                 // genleşme tankı
    const riserX = w / 2 - 1.2;
    const riser = tube([[tx + TL / 2 - 0.1, ty + 0.4, tz], [px, py + 0.4, pz], [px, py + 1.4, pz], [riserX, py + 1.4, pz], [riserX, H - 1, pz]], 0.12, flowMat(flowUp)); flowUp.repeat.set(1, 1);
    // katlara dağıtım
    const branches = [];
    for (let k = 0; k < n; k++) branches.push(tube([[riserX, k * FLOOR + 1.0, pz], [0, k * FLOOR + 1.0, pz], [-w / 2 + 1.3, k * FLOOR + 1.0, -d / 2 + 1.0]], 0.06, flowMat(flowUp)));
    const X = {};
    // --- gri su: her katta duş, bodrumda arıtma ünitesi, tuvaletlere geri dönüş
    if (kind === 'gri' || kind === 'bilanco') {
      const gx = w / 2 - 3.2, gz = -d / 2 + 2.2;
      const unit = new THREE.Group(); unit.position.set(gx, -BD + 0.2, gz); root.add(unit);
      box(2.6, 1.8, 1.5, mat(0x5f7d5a, { roughness: 0.5 }), 0, 0.9, 0, unit);
      for (const fx of [-0.7, 0, 0.7]) cyl(0.22, 1.6, M.steel, fx, 2.0, 0.2, null, 14, unit);
      const uv = box(2.2, 0.08, 0.08, new THREE.MeshStandardMaterial({ color: 0xc9a0ff, emissive: 0x9b5cff, emissiveIntensity: 2 }), 0, 1.85, 0.78, unit);
      const gtank = box(2.2, 1, 1.2, new THREE.MeshStandardMaterial({ color: 0x8fbf6a, emissive: 0x2f5a22, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }), -2.2, 0.5, 0.1, unit);
      X.gtank = gtank; X.uv = uv;
      const flowGray = stripeTex('#2b3a22', '#b7e08a'), flowBack = stripeTex('#2b1f3a', '#c9a0ff');
      X.flowGray = flowGray; X.flowBack = flowBack;
      const dx = -w / 2 + 0.9, dz = -d / 2 + 0.9;
      tube([[dx, H - 1.2, dz], [dx, -1.0, dz], [gx - 1.2, -1.0, dz], [gx - 1.2, -BD + 1.9, gz]], 0.1, flowMat(flowGray)); flowGray.repeat.set(1, 1);
      const rx = gx + 1.0;
      tube([[gx + 1.4, -BD + 1.0, gz], [rx, -BD + 1.0, gz], [rx, H - 1.6, gz], [rx, H - 1.6, gz]], 0.08, flowMat(flowBack)); flowBack.repeat.set(1, 1);
      X.drops = [];
      for (let k = 0; k < n; k++) {
        // duş kabini (camlı) ve tuvalet rezervuarı
        const sh = cyl(0.5, 2.2, M.glass, dx + 0.6, k * FLOOR + 1.3, dz + 0.7, null, 16);
        tube([[dx + 0.6, k * FLOOR + 0.3, dz + 0.7], [dx, k * FLOOR + 0.3, dz]], 0.06, flowMat(flowGray));
        box(0.5, 0.45, 0.7, mat(0xf4f4f2), rx, k * FLOOR + 0.5, gz + 0.9);
        box(0.45, 0.5, 0.18, mat(0xe8e8e6), rx, k * FLOOR + 1.0, gz + 0.6);
        tube([[rx, k * FLOOR + 1.2, gz], [rx, k * FLOOR + 1.2, gz + 0.5]], 0.05, flowMat(flowBack));
        X.drops.push(jet(dx + 0.6, k * FLOOR + 2.3, dz + 0.7, 40, 0x9fe8ff, 'shower'));
      }
    }
    // --- yağmur: oluk, iniş borusu, bahçedeki yağmur deposu
    if (kind === 'yagmur' || kind === 'bilanco') {
      const coef = S.rain.collectable_m3_y / (S.rain.roof_m2 * S.rain.annual_mm / 1000);
      const rtv = S.rain.tank_share * I.area * S.rain.annual_mm / 1000 * coef;   // m³ (yönetmelik: yıllık toplanabilirin %6'sı)
      for (const sx of [-1, 1]) box(0.3, 0.25, d, mat(0x8e9aa2, { metalness: 0.6 }), sx * (w / 2 + 0.15), H + 0.1, 0);
      const flowRain = stripeTex('#123047', '#9fe0ff'); X.flowRain = flowRain;
      const rx2 = -w / 2 + 3.2, rz2 = d / 2 + 4.0, R = Math.min(Math.max(Math.sqrt(rtv / (Math.PI * 2.6)), 1.1), 2.6);
      tube([[-w / 2 + 0.6, H, d / 2 + 0.2], [-w / 2 + 0.6, 1.0, d / 2 + 0.2], [rx2, 2.8, rz2]], 0.11, flowMat(flowRain)); flowRain.repeat.set(1, 1);
      const shell = cyl(R, 2.6, M.glass, rx2, 1.3, rz2, null, 32);
      const rw = cyl(R * 0.95, 1, new THREE.MeshStandardMaterial({ color: 0x5fc6ee, emissive: 0x1a7fb0, emissiveIntensity: 0.6, transparent: true, opacity: 0.9, normalMap: nrm }), rx2, 0.05, rz2, null, 32);
      X.rain = { rtv, rw, R, rx2, rz2, coef };
      X.roofJet = jet(0, H + 0.4, 0, 0, 0x9fe0ff, 'none');
    }
    // --- deprem: kırık şebeke borusu, çamurlu su
    if (kind === 'deprem') {
      X.mud = jet(xMain, yMain + 0.3, d / 2 + 3, 160, 0x8a5a2b, 'burst');
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.08, 8, 40), new THREE.MeshBasicMaterial({ color: 0xff4a33 })); ring.position.set(xMain, yMain, d / 2 + 3); ring.rotation.x = Math.PI / 2; root.add(ring); X.ring = ring;
    }
    root.position.set(I.x, I.base - Z0, -I.y);
    root.rotation.y = bestHeading(I.x, I.y, bid);
    return { w, d, H, n, BD, water, wheel, rotor, fan, rooms, branches, inlet, riser, main, TH, ty, tz, tx, kx, kz, px, pz, zMain, yMain, xMain, I, p, screen, X };
  }

  function buildValve() {
    clear(); jets.length = 0;
    const f = prv, pr = f.properties, [x, y] = ll2xy(...f.geometry.coordinates), z0 = heightAt(x, y) - Z0;
    const node = nearestNode(x, y);
    const CH = 3.2, CW = 5, CD = 3.6;
    box(CW, 0.3, CD, M.basement, 0, -CH, 0);
    box(CW, CH, 0.3, M.basement, 0, -CH / 2, -CD / 2);
    for (const sx of [-1, 1]) box(0.3, CH, CD, M.basement, sx * CW / 2, -CH / 2, 0);
    box(CW + 0.6, 0.25, CD + 0.6, mat(0x45474a), 0, -0.12, -CD / 2 - 0.1).scale.set(1, 1, 0.15);
    const pipe = tube([[-20, -CH + 1.2, 0], [20, -CH + 1.2, 0]], 0.35, flowMat(flowMain)); flowMain.repeat.set(12, 1);
    const prvG = new THREE.Group(); prvG.position.set(0, -CH + 1.2, 0); root.add(prvG);
    const vl = new THREE.PointLight(0xdff4ff, 30, 14, 1.6); vl.position.set(0, -0.8, 1.5); root.add(vl);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.7, 24, 16), mat(0x1f6fb8, { metalness: 0.4, roughness: 0.35 })); prvG.add(body);
    for (const sx of [-1, 1]) cyl(0.6, 0.12, M.steel, sx * 0.85, 0, 0, [0, 0, Math.PI / 2], 24, prvG);
    cyl(0.18, 0.9, M.steel, 0, 0.9, 0, null, 12, prvG);
    const pilot = tube([[-0.9, 0.3, 0.4], [-0.6, 1.5, 0.5], [0.6, 1.5, 0.5], [0.9, 0.3, 0.4]], 0.04, M.brass); prvG.add(pilot);
    const g1 = gauge(), g2 = gauge();
    const gm = (G) => new THREE.Mesh(new THREE.CircleGeometry(0.45, 32), new THREE.MeshBasicMaterial({ map: G.t }));
    const m1 = gm(g1), m2 = gm(g2); m1.position.set(-1.8, 0.9, 0.36); m2.position.set(1.8, 0.9, 0.36); prvG.add(m1, m2);
    cyl(0.04, 0.5, M.steel, -1.8, 0.4, 0, null, 8, prvG); cyl(0.04, 0.5, M.steel, 1.8, 0.4, 0, null, 8, prvG);
    root.position.set(x, z0, -y);
    root.rotation.y = bestHeading(x, y, -1);
    return { pr, node, g1, g2, prvG, x, y, z0, CH };
  }

  // ---------- canlı güncelleme
  let t = 0, last = -1;
  function update(dt, hour) {
    if (!cur) return;
    t += dt;
    jets.forEach((j) => j.step(dt));
    const P = cur.P, sc = ctx.scen, K = cur.kind, h = Math.floor(hour) % 24;
    const V = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(root.matrixWorld);
    const tick = Math.floor(t * 4) !== last; if (tick) last = Math.floor(t * 4);
    if (K === 'sizinti') {
      flowMain.offset.x -= dt * 0.8; nrm.offset.x += dt * 0.05;
      P.sensors.forEach((s, i) => { const k = (t * 0.7 + i * 0.27) % 1; s.ring.scale.setScalar(1 + k * 5); s.ring.material.opacity = 1 - k; });
      if (tick) {
        const pick = (v) => (v && typeof v === 'object' ? v[sc] ?? v.dense : v), m = P.L.metrics[sc] || P.L.metrics.dense;
        ctx.closeLabels?.([
          { v: V(0, -P.PD + 3.2, 0), html: `<b>Patlak boru · ${nf(P.L.leak_lps, 1)} L/s</b>Gece 0${P.L.hour}.00 · basınç düşüşü ${nf(P.ev.drop_m, 3)} m`, cls: 'alarm' },
          ...P.sensors.slice(0, 3).map((q, i) => ({ v: V(q.g.position.x, q.g.position.y + 3, q.g.position.z), html: `<b>Sensör ${i + 1}</b>${nf(q.q.dd)} m uzakta`, cls: 'water mini' })),
          { v: V(0, -P.PD + 5.2, 0), html: `<b>Yapay zekâ: ${pick(P.ev.rank)}. aday</b>Taranacak boru ${nf(m.search_m / 1000, 1)} km · bölgenin %${nf(100 * m.search_share)} kadarı`, cls: 'ochre' },
        ]);
      }
      return;
    }
    if (cur.kind === 'basinc') {
      const h = Math.floor(hour) % 24;
      const up = +P.node['p' + h], dn = +P.node[(sc === 'pilot' ? 'pb' : 'p') + h];
      flowMain.offset.x -= dt * 0.8;
      if (tick) {
        P.g1.draw(up, 80, 'vana öncesi'); P.g2.draw(dn, 80, sc === 'pilot' ? 'vana sonrası' : 'vana yok');
        const V = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(root.matrixWorld), y0 = -P.CH + 1.2;
        ctx.closeLabels?.([
          { v: V(-1.8, y0 + 1.5, 0.4), html: `<b>${nf(up, 1)} m</b>Vana öncesi basınç`, cls: '' },
          { v: V(1.8, y0 + 1.5, 0.4), html: `<b>${nf(dn, 1)} m</b>${sc === 'pilot' ? 'Vana sonrası (pilotla)' : 'Bugün (vana yok)'}`, cls: sc === 'pilot' ? 'water' : 'alarm' },
          { v: V(0, y0 + 2.6, 0), html: `<b>Basınç düşürücü vana</b>Kaçak −${nf(+P.pr.save, 1)} m³/gün · net ${nf(+P.pr.net, 0)} TL/gün`, cls: 'ochre' },
        ]);
      }
      return;
    }
    const p = P.p, pre = K === 'gunes' && sc === 'solar' ? 'ls' : 'l', X = P.X;
    const lv = (hh) => at(Array.from({ length: 24 }, (_, k) => +p[pre + k] / 100), hh);
    const noKit = sc === 'off' && ['dolum', 'gunes'].includes(K);
    let fill = noKit ? 1 : lv(hour), fNext = noKit ? 1 : lv(hour + 1);
    const cons = +p.q * at(S.pattern, hour) / 24;                              // m³/sa
    let inflow = Math.max(0, (fNext - fill) * +p.tv + cons);                  // m³/sa
    let mainFlow = 1, dirt = 0, sealed = false, status = null;
    if (K === 'kesinti') {
      const O = S.outage[sc === 'off' ? 'off' : 'on'], cut = hour >= S.outage.start && hour < S.outage.end;
      fill = at(O.hourly.stored_m3, hour) / S.outage.tank_m3;
      inflow = cut ? 0 : at(O.hourly.inflow_m3h, hour) * (+p.tv / S.outage.tank_m3) * 3;
      mainFlow = cut ? 0 : 1; status = cut ? 'KESİNTİ: DEPODAN' : hour < S.outage.start ? 'ÖNCEDEN DOLDU' : 'YENİDEN DOLUYOR';
      P.main.material.emissiveIntensity = cut ? 0.15 : 1.2; P.main.material.color.set(cut ? 0x8a2a20 : 0x9fdcf5);
    }
    if (K === 'deprem') {
      const A = Q.areas[+p.ar], hit = hour >= Q.hour, cf = at(A.clean_m3[sc], hour) / Math.max(A.tank_m3, 1);
      X.mud.rate = hit ? 1 : 0; X.ring.visible = hit;
      if (sc === 'on') { fill = Math.min(cf, 1); sealed = hit; inflow = hit ? 0 : inflow; }
      else { fill = 1; dirt = hit ? Math.min(1, (1 - Math.min(cf, 1)) * 2.5) : 0; }
      status = !hit ? 'NORMAL' : sc === 'on' ? 'MÜHÜRLÜ · TEMİZ' : 'KİRLİ SU GİREBİLİR';
      waterMat.color.set(0x2e9fd8).lerp(new THREE.Color(0x9a6a35), dirt); waterMat.emissive.set(0x0e5f8c).lerp(new THREE.Color(0x4a2c0c), dirt);
    } else { waterMat.color.set(0x2e9fd8); waterMat.emissive.set(0x0e5f8c); }
    if (X.drops) { const k = at(S.pattern, hour) / Math.max(...S.pattern); X.drops.forEach((j) => (j.rate = k)); X.flowGray.offset.x -= dt * k * 1.5; X.flowBack.offset.x -= dt * k * 1.2;
      X.uv.material.emissiveIntensity = 1.2 + Math.sin(t * 6) * 0.4; X.gtank.scale.y = 0.35 + 0.5 * k; X.gtank.position.y = 0.5 * X.gtank.scale.y; }
    if (X.rain) {
      const ev = S.rain.events[+(ctx.scen || 'e2').slice(1)] || S.rain.events.at(-1);
      const runoff = P.I.area * ev.mm / 1000 * X.rain.coef, storm = hour >= 12 && hour < 15;
      const pre = hour < 12 ? S.rain.passive_start * (1 - Math.min(hour / 10, 1)) : 0;
      const got = hour < 12 ? 0 : Math.min(X.rain.rtv, runoff * Math.min((hour - 12) / 3, 1));
      const lvl = hour < 12 ? pre : got / X.rain.rtv;
      X.rain.rw.scale.y = Math.max(lvl * 2.5, 0.03); X.rain.rw.position.y = X.rain.rw.scale.y / 2;
      X.flowRain.offset.x -= dt * (storm ? 3 : hour < 12 ? 0.6 : 0);
      X.rain.runoff = runoff; X.rain.got = got; X.rain.lvl = lvl; X.rain.storm = storm; X.rain.ev = ev;
      ctx.setStorm?.(storm || hour < 12 && hour > 9);
    }
    P.water.scale.y = Math.max(fill * (P.TH - 0.2), 0.05); P.water.position.y = P.ty + P.water.scale.y / 2;
    nrm.offset.x += dt * 0.05; nrm.offset.y += dt * 0.03;
    flowIn.offset.x -= dt * inflow * 0.9; flowUp.offset.x -= dt * cons * 2.2; flowMain.offset.x -= dt * 1.2 * mainFlow;
    P.rotor.rotation.z += dt * inflow * 4; P.fan.rotation.y += dt * (0.5 + cons * 8);
    P.wheel.rotation.z = sealed ? 1.6 : inflow > cons * 1.05 ? 0 : 1.2; P.wheel.material = sealed ? M.red : M.red;
    P.rooms.forEach((r, i) => (r.material.emissiveIntensity = ctx.W.env.night * (0.6 + 0.4 * Math.sin(i * 7.3))));
    if (tick) {
      const st = status || (inflow > cons * 1.05 ? 'DOLDURUYOR' : inflow < cons * 0.5 ? 'DEPODAN VERİYOR' : 'DENGEDE');
      drawScreen([`%${nf(fill * 100)}`, `${st}`, `giriş ${nf(inflow, 2)} m³/sa`], /KİRLİ|KESİNTİ/.test(st) ? '#f25a43' : st === 'DOLDURUYOR' || /MÜHÜR/.test(st) ? '#7fe0ff' : st === 'DENGEDE' ? '#9be07a' : '#eba43c');
      ctx.closeLabels?.(labelsFor(fill, inflow, cons, hour, { dirt, sealed, st }));
    }
  }

  function labelsFor(fill, inflow, cons, hour, o = {}) {
    const P = cur.P, p = P.p, h = Math.floor(hour) % 24, X = P.X, K = cur.kind;
    const V = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(root.matrixWorld);
    const L = [
      { v: V(P.tx, P.ty + P.TH + 0.6, P.tz), html: `<b>Bodrum deposu %${nf(fill * 100)}</b>${nf(+p.tv * fill, 1)} / ${nf(+p.tv, 1)} m³`, cls: 'water' },
      { v: V(P.kx, 0.4, P.kz - 2.2), html: `<b>Akıllı kit</b>Şebekeden giriş ${nf(inflow, 2)} m³/sa · vana ${inflow > cons * 1.05 ? 'açık' : 'kısık'}`, cls: '' },
      { v: V(P.px, -P.BD + 2.4, P.pz), html: `<b>Hidrofor</b>Katlara ${nf(cons, 2)} m³/sa · ${+p.kisi} kişi`, cls: '' },
    ];
    const q = +p.q, gs = q * S.gray.source_share * S.gray.treat_yield, gt = q * S.gray.toilet_share;
    if (X.drops) L.push(
      { v: V(-P.w / 2 + 1.5, P.H - 0.5, -P.d / 2 + 1.6), html: `<b>Duş ve lavabo suyu</b>Günde ${nf(gs, 1)} m³ arıtılabilir gri su`, cls: 'gray' },
      { v: V(P.w / 2 - 3.2, -P.BD + 3.2, -P.d / 2 + 2.2), html: `<b>Gri su ünitesi</b>Filtre + UV · tuvalete ${nf(Math.min(gs, gt), 1)} m³/gün`, cls: 'gray' },
      { v: V(P.w / 2 - 2.2, P.H * 0.6, -P.d / 2 + 2.8), html: `<b>Tuvaletlere geri</b>İçme suyu yerine gri su · %${nf(100 * Math.min(gs, gt) / q)} tasarruf`, cls: 'gray' });
    if (X.rain) L.push(
      { v: V(X.rain.rx2, 3.4, X.rain.rz2), html: `<b>Yağmur deposu %${nf(100 * X.rain.lvl)}</b>${nf(X.rain.rtv, 1)} m³ (yönetmelik: yıllık toplanabilirin %6 kadarı)`, cls: 'water' },
      { v: V(-P.w / 2, P.H + 2.5, P.d / 2), html: X.rain.storm || h >= 15 ? `<b>${nf(X.rain.ev.mm, 1)} mm sağanak</b>Çatıdan ${nf(X.rain.runoff, 1)} m³ · depoda tutulan ${nf(X.rain.got, 1)} m³` : `<b>Sağanak bekleniyor</b>Akıllı depo önceden boşaltılıyor (klasik depo %${nf(100 * S.rain.passive_start)} dolu)`, cls: 'ochre' });
    if (K === 'bilanco') L.push({ v: V(0, P.H + 5, 0), html: `<b>Bu binanın tasarrufu</b>Gri su ${nf(Math.min(gs, gt), 1)} m³/gün · yağmur ort. ${nf(P.I.area / S.rain.roof_m2 * S.gray.with_rain_rain_m3_y / 365, 2)} m³/gün`, cls: 'water' });
    if (K === 'kesinti') L.push({ v: V(P.xMain + 4, P.yMain + 2.5, P.d / 2), html: `<b>${o.st}</b>${S.outage.dma} · kesinti ${S.outage.start}.00–${S.outage.end}.00 · ${nf(S.outage.persons)} kişi`, cls: /KESİNTİ/.test(o.st) ? 'alarm' : 'water' });
    if (K === 'deprem') L.push({ v: V(P.xMain, P.yMain + 3, P.d / 2 + 3), html: `<b>${hour >= Q.hour ? 'Boru kırığı · ' + brk.area : 'Deprem 0' + Q.hour + '.00'}</b>Ø${brk.d} mm · ${o.st}`, cls: o.dirt > 0.05 ? 'alarm' : o.sealed ? 'water' : 'ochre' });
    if (cur.kind === 'enerji') L.push({ v: V(P.kx, -0.2, P.kz - 1.1), html: `<b>Mini türbin</b>Ortalama ${nf(+p.et || 0, 1)} W · girişte boşa giden ${nf(+p.ew || 0, 1)} W`, cls: 'ochre' });
    if (cur.kind === 'gunes') L.push({ v: V(0, P.H + 6, 0), html: `<b>Elektrik ${nf(S.solar.price_tl_mwh[h])} TL/MWh</b>${ctx.scen === 'solar' ? 'Piyasa fiyatına göre dolum' : 'Tarifeye göre dolum'} · EPİAŞ ${S.solar.date}`, cls: 'ochre' });
    return L;
  }

  function show(kind) {
    const PICK = { dolum: pickDolum, gunes: pickGunes, enerji: pickEnerji, gri: pickGri, yagmur: pickYagmur, bilanco: pickBilanco, kesinti: pickKesinti, deprem: pickDeprem };
    let P;
    if (kind === 'basinc') P = buildValve();
    else if (kind === 'sizinti') P = buildLeak();
    else P = buildBuilding(PICK[kind], kind);
    cur = { kind, P };
    cur.bid = PICK[kind] ?? -1;
    if (kind === 'sizinti') {
      root.visible = true; root.updateMatrixWorld(true); last = -1;
      return { target: [P.x, P.z0 - 1.5, -P.y], dist: 24, tilt: 48, heading: bestHeading(P.x, P.y, -1) * 180 / Math.PI, hideBid: blockers(P.x, P.y, bestHeading(P.x, P.y, -1), -1, 35).filter((b) => b >= 0),
        hole: [P.x, -P.y, 6, P.z0], title: `${P.L.dma} · gece 0${P.L.hour}.00 · ${P.L.sensors.dense} sensörle sızıntı avı` };
    }
    root.visible = true; root.updateMatrixWorld(true); last = -1;
    const H = P.H || 4, a = root.rotation.y;
    const bx = kind === 'basinc' ? P.x : P.I.x, by = kind === 'basinc' ? P.y : P.I.y;
    // bina: bodrumdan çatıya bütün kesit kadraja girsin (fov 38°); kamera ufka yakın, önündeki kazı çukurundan bakar
    const midY = (H - 5) / 2, dist = kind === 'basinc' ? 15 : 1.5 * (H + 5) + 4;
    // kamera yer seviyesine yakın, hafifçe yukarı bakar: bodrumdaki depo zemin döşemesinin altından görünür
    const target = kind === 'basinc' ? [root.position.x, P.z0 - 2.0, root.position.z] : [root.position.x, root.position.y + midY - 6, root.position.z];
    return { target, dist, tilt: kind === 'basinc' ? 60 : 96, heading: a * 180 / Math.PI + 12,
      hideBid: blockers(bx, by, a, cur.bid).filter((b) => b >= 0),
      hole: kind === 'basinc' ? [root.position.x, root.position.z, 7, root.position.y]
        : [root.position.x + Math.sin(a) * dist * 0.42, root.position.z + Math.cos(a) * dist * 0.42, dist * 0.62, root.position.y],
      title: kind === 'basinc' ? `Vana ${P.pr.name} · kaçak −${nf(+P.pr.save, 1)} m³/gün` : `Bina #${cur.bid + 1} · ${P.n} kat · ${+P.p.kisi} kişi · DMA-${String(P.p.dma).padStart(2, '0')}${kind === 'deprem' ? ' · ' + Q.areas[+P.p.ar].name : ''}` };
  }
  function hide() { cur = null; root.visible = false; clear(); }

  return { show, hide, update, get active() { return !!cur; }, get kind() { return cur?.kind; }, picks: { pickDolum, pickGunes, pickEnerji, pickGri, pickYagmur, pickBilanco, pickKesinti, pickDeprem } };
}
