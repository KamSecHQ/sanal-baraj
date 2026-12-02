// Şehrin hayatı: parklarda ve bulvarlarda ağaçlar, çatılarda güneşli su ısıtıcıları ve klima üniteleri, gün içinde
// yoğunluğu değişen trafik (gece farlar), gökte bulutlar. Bunlar yalnız görseldir; hiçbir göstergeye rakam vermez.
// Hepsi çoklu örnek (instanced) çizilir: birkaç çizim çağrısı, ekran kartını yormaz.
import * as THREE from 'three';
import { heightAt, Z0 } from './veri.js';
import { DOT } from './sebeke.js';

const rnd = (a, b) => a + Math.random() * (b - a);
function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// trafik yoğunluğu (görsel; tipik kent günü biçimi, ölçüm değil)
const TRAFFIC = [0.15, 0.1, 0.08, 0.07, 0.08, 0.18, 0.45, 0.85, 1, 0.8, 0.65, 0.65, 0.7, 0.7, 0.68, 0.72, 0.85, 1, 0.95, 0.75, 0.55, 0.42, 0.32, 0.22];

export function createLife(scene, D, B) {
  const Zm = D.zemin;
  const group = new THREE.Group(); scene.add(group);

  // ---------- ağaçlar
  const spots = [];
  const PARK = new Set(['park', 'garden', 'cemetery', 'grave_yard', 'forest', 'wood', 'recreation_ground', 'scrub', 'grass']);
  for (const [kind, pts] of Zm.green) {
    if (!PARK.has(kind)) continue;
    let mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9;
    for (const [x, y] of pts) { mnx = Math.min(mnx, x); mny = Math.min(mny, y); mxx = Math.max(mxx, x); mxy = Math.max(mxy, y); }
    const dens = kind === 'grass' || kind === 'scrub' ? 260 : kind === 'forest' || kind === 'wood' ? 60 : 110;
    const n = Math.min(900, ((mxx - mnx) * (mxy - mny)) / dens);
    for (let k = 0; k < n; k++) { const x = rnd(mnx, mxx), y = rnd(mny, mxy); if (inPoly(x, y, pts)) spots.push([x, y, rnd(0.8, 1.25)]); }
  }
  const BOUL = new Set(['primary', 'secondary', 'tertiary', 'trunk']);
  for (const [hw, pts] of Zm.roads) {
    if (!BOUL.has((hw || '').replace('_link', ''))) continue;
    const off = hw === 'tertiary' ? 7.5 : 10;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], L = Math.hypot(x2 - x1, y2 - y1); if (L < 1) continue;
      const nx = -(y2 - y1) / L, ny = (x2 - x1) / L;
      for (let s = 6; s < L; s += 16) for (const side of [-1, 1]) {
        if (Math.random() < 0.25) continue;
        spots.push([x1 + (x2 - x1) * s / L + nx * off * side, y1 + (y2 - y1) * s / L + ny * off * side, rnd(0.7, 1)]);
      }
    }
  }
  if (spots.length > 26000) spots.length = 26000;
  const crown = new THREE.IcosahedronGeometry(1, 0); crown.scale(1, 1.15, 1); crown.translate(0, 1.55, 0);
  const trunk = new THREE.CylinderGeometry(0.12, 0.18, 1, 5, 1, true); trunk.translate(0, 0.5, 0);
  const paint = (g, c) => { const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set(c, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const tg = mergeGeo([paint(crown.toNonIndexed(), [1, 1, 1]), paint(trunk.toNonIndexed(), [0.42, 0.3, 0.22])]);
  const trees = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), spots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color(), e = new THREE.Euler();
  spots.forEach(([x, y, s], i) => {
    const h = rnd(3.2, 5.2) * s;
    m4.compose(v.set(x, heightAt(x, y) - Z0, -y), q.setFromEuler(e.set(0, rnd(0, 6.28), 0)), sc.set(h * 0.62, h, h * 0.62));
    trees.setMatrixAt(i, m4);
    trees.setColorAt(i, col.setHSL(rnd(0.22, 0.33), rnd(0.35, 0.55), rnd(0.2, 0.32)));
  });
  trees.castShadow = true; trees.receiveShadow = true; group.add(trees);

  // ---------- çatılar: güneşli su ısıtıcısı (İstanbul çatılarının simgesi) ve klima / baca kutuları
  const heaters = [], boxes = [];
  for (let b = 0; b < B.N; b++) {
    const I = B.info[b]; if (I.area < 70 || I.h < 6) continue;
    const r = Math.sqrt(I.area) * 0.28, top = I.base - Z0 + I.h;
    if (+I.p.kisi > 0 && Math.random() < 0.3) heaters.push([I.x + rnd(-r, r), I.y + rnd(-r, r), top, rnd(0, 6.28)]);
    const k = Math.random() < 0.6 ? 1 + Math.floor(Math.random() * 2) : 0;
    for (let j = 0; j < k; j++) boxes.push([I.x + rnd(-r, r), I.y + rnd(-r, r), top, rnd(0, 6.28), rnd(0.8, 1.6)]);
  }
  const panel = new THREE.BoxGeometry(2.2, 0.08, 1.2); panel.rotateX(-0.6); panel.translate(0, 0.75, 0.25);
  const tank = new THREE.CylinderGeometry(0.32, 0.32, 2.2, 10); tank.rotateZ(Math.PI / 2); tank.translate(0, 1.25, -0.45);
  const legs = new THREE.BoxGeometry(2, 0.6, 0.08); legs.translate(0, 0.3, -0.3);
  const hg = mergeGeo([paint(panel.toNonIndexed(), [0.12, 0.2, 0.38]), paint(tank.toNonIndexed(), [0.85, 0.86, 0.86]), paint(legs.toNonIndexed(), [0.5, 0.5, 0.5])]);
  const heat = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4 }), heaters.length);
  heaters.forEach(([x, y, z, a], i) => { m4.compose(v.set(x, z, -y), q.setFromEuler(e.set(0, a, 0)), sc.set(1, 1, 1)); heat.setMatrixAt(i, m4); });
  const bx = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xb9b6ae, roughness: 0.8 }), boxes.length);
  boxes.forEach(([x, y, z, a, s], i) => { m4.compose(v.set(x, z, -y), q.setFromEuler(e.set(0, a, 0)), sc.set(1.4 * s, 1.1 * s, 1 * s)); bx.setMatrixAt(i, m4); });
  heat.castShadow = bx.castShadow = true; group.add(heat, bx);

  // ---------- trafik
  const roads = [];
  for (const [hw, pts] of Zm.roads) {
    if (pts.length < 2) continue;
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = cum.at(-1); if (L < 50) continue;
    const big = BOUL.has((hw || '').replace('_link', '')) || hw === 'motorway';
    roads.push({ pts, cum, L, w: big ? 3 : 1, lane: big ? 3.2 : 1.6, v: big ? 13 : 7 });
  }
  const wsum = roads.reduce((a, r) => a + r.L * r.w, 0);
  const pickRoad = () => { let t = Math.random() * wsum; for (const r of roads) { t -= r.L * r.w; if (t <= 0) return r; } return roads[0]; };
  const NC = 1600;
  const cars = Array.from({ length: NC }, () => { const r = pickRoad(); return { r, s: Math.random() * r.L, d: Math.random() < 0.5 ? 1 : -1, k: 0, vv: rnd(0.75, 1.15), on: Math.random() }; });
  const carG = new THREE.BoxGeometry(1.9, 1.45, 4.3); carG.translate(0, 0.72, 0);
  const carM = new THREE.InstancedMesh(carG, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.5 }), NC);
  const PAL = [0xf2f2f0, 0xc9ccd0, 0x23262b, 0x8b9096, 0xf2c21b, 0xf2c21b, 0x9b2b2b, 0x2c4f8a, 0xe8e2d4];
  cars.forEach((c, i) => carM.setColorAt(i, col.set(PAL[i % PAL.length])));
  carM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); carM.castShadow = true; group.add(carM);
  const lp = new Float32Array(NC * 2 * 3), lc = new Float32Array(NC * 2 * 3);
  for (let i = 0; i < NC; i++) { lc.set([1, 0.95, 0.8], i * 6); lc.set([1, 0.12, 0.08], i * 6 + 3); }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage));
  lg.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  const lights = new THREE.Points(lg, new THREE.PointsMaterial({ size: 7, map: DOT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  lights.frustumCulled = false; group.add(lights);
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);

  function stepCars(dt, hour) {
    const dens = TRAFFIC[Math.floor(hour) % 24] * (1 - (hour % 1)) + TRAFFIC[(Math.floor(hour) + 1) % 24] * (hour % 1);
    for (let i = 0; i < NC; i++) {
      const c = cars[i], r = c.r;
      if (c.on > dens) { carM.setMatrixAt(i, hide); lp.fill(-1e5, i * 6, i * 6 + 6); continue; }
      c.s += c.d * r.v * c.vv * dt * (0.7 + 0.6 * (1 - dens));
      if (c.s > r.L || c.s < 0) { c.d = -c.d; c.s = Math.min(Math.max(c.s, 0), r.L); }
      let k = c.k; while (k < r.cum.length - 2 && r.cum[k + 1] < c.s) k++; while (k > 0 && r.cum[k] > c.s) k--; c.k = k;
      const [x1, y1] = r.pts[k], [x2, y2] = r.pts[k + 1], segL = r.cum[k + 1] - r.cum[k] || 1, t = (c.s - r.cum[k]) / segL;
      const dx = (x2 - x1) / segL, dy = (y2 - y1) / segL;
      const ox = dy * r.lane * c.d, oy = -dx * r.lane * c.d;   // sağdan git
      const x = x1 + (x2 - x1) * t + ox, y = y1 + (y2 - y1) * t + oy, z = heightAt(x, y) - Z0;
      const ang = Math.atan2(dx * c.d, dy * c.d);
      m4.compose(v.set(x, z, -y), q.setFromEuler(e.set(0, ang, 0)), sc.set(1, 1, 1));
      carM.setMatrixAt(i, m4);
      const fx = dx * c.d * 2.3, fy = dy * c.d * 2.3;
      lp.set([x + fx, z + 0.7, -(y + fy), x - fx, z + 0.8, -(y - fy)], i * 6);
    }
    carM.instanceMatrix.needsUpdate = true; lg.attributes.position.needsUpdate = true;
  }

  // ---------- bulutlar
  const cc = document.createElement('canvas'); cc.width = cc.height = 512;
  const cg = cc.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, r = rnd(30, 90);
    const gr = cg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    cg.fillStyle = gr; cg.beginPath(); cg.arc(x, y, r, 0, 7); cg.fill();
  }
  const ctex = new THREE.CanvasTexture(cc); ctex.wrapS = ctex.wrapT = THREE.RepeatWrapping; ctex.repeat.set(3, 3);
  const cloudMat = new THREE.MeshBasicMaterial({ map: ctex, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000), cloudMat);
  clouds.rotation.x = Math.PI / 2; clouds.position.y = 2600; clouds.renderOrder = -1; group.add(clouds);

  let storm = false, lite = false;
  return {
    setVisible(v) { group.visible = v; },
    setLite(v) { lite = v; carM.visible = lights.visible = heat.visible = bx.visible = !v; },
    counts: { trees: spots.length, heaters: heaters.length, cars: NC },
    setStorm(v) { storm = v; },
    update(env, dt, hour, xray) {
      if (!lite) stepCars(dt, hour);
      lights.material.opacity = Math.min(1, env.night * 1.3) * (xray ? 0.3 : 1);
      ctex.offset.x += dt * 0.004; ctex.offset.y += dt * 0.0015;
      const tgt = storm ? 0.95 : 0.45 * (1 - env.night * 0.7);
      cloudMat.opacity += (tgt - cloudMat.opacity) * 0.05;
      cloudMat.color.setScalar(storm ? 0.55 : 1 - env.night * 0.8);
      trees.visible = !xray; heat.visible = bx.visible = carM.visible = !xray && !lite;
    },
  };
}

// küçük birleştirme (BufferGeometryUtils'e gerek kalmasın): aynı öznitelikli, indekssiz geometriler
function mergeGeo(list) {
  const names = ['position', 'normal', 'color'], out = new THREE.BufferGeometry();
  for (const n of names) {
    const total = list.reduce((a, g) => a + g.attributes[n].array.length, 0), arr = new Float32Array(total);
    let o = 0; for (const g of list) { arr.set(g.attributes[n].array, o); o += g.attributes[n].array.length; }
    out.setAttribute(n, new THREE.BufferAttribute(arr, 3));
  }
  return out;
}
