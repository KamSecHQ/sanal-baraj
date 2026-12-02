// Binalar: OSM ayak izi ve kat yüksekliğiyle, gerçek arazi kotuna oturtulmuş 17 bin bina.
// Her binanın durumu (renk, vurgu) bir veri dokusunda; gece pencereler yanar; röntgen kipinde bina saydamlaşır
// ve bodrumdaki su deposu görünür (doluluk saat saat simülasyondan).
import * as THREE from 'three';
import { ll2xy, Z0 } from './veri.js';

const TEXW = 256;

export function createBuildings(scene, D, show = true) {
  const feats = D.buildings.features, N = feats.length, base = D.zemin.base;
  const info = new Array(N);
  const pos = [], nor = [], bidA = [], wallA = [], hA = [];
  const pushV = (x, y, z, nx, ny, nz, b, w, h) => { pos.push(x, y, z); nor.push(nx, ny, nz); bidA.push(b); wallA.push(w); hA.push(h); };

  for (let b = 0; b < N; b++) {
    const f = feats[b], p = f.properties;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const h = Math.max(3, +p.h || 3), y0 = base[b] - Z0 - 1.5, y1 = base[b] - Z0 + h;
    let cx = 0, cy = 0, cn = 0, area = 0;
    for (const poly of polys) {
      const ring = poly[0].map(([lo, la]) => ll2xy(lo, la));
      if (ring.length > 1 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1]) ring.pop();
      if (ring.length < 3) continue;
      // saat yönünün tersine çevir
      let a2 = 0; for (let i = 0; i < ring.length; i++) { const [x1, y1_] = ring[i], [x2, y2] = ring[(i + 1) % ring.length]; a2 += x1 * y2 - x2 * y1_; }
      if (a2 < 0) ring.reverse();
      area += Math.abs(a2) / 2;
      // duvarlar
      let u = 0;
      for (let i = 0; i < ring.length; i++) {
        const [xa, ya] = ring[i], [xb, yb] = ring[(i + 1) % ring.length];
        const len = Math.hypot(xb - xa, yb - ya); if (len < 0.01) continue;
        const nx = (yb - ya) / len, nz = (xb - xa) / len; // dış normal (x, -y)
        const A = [xa, -ya], B = [xb, -yb];
        pushV(A[0], y0, A[1], nx, 0, nz, b, u, y0 - y1 + h);
        pushV(B[0], y0, B[1], nx, 0, nz, b, u + len, y0 - y1 + h);
        pushV(B[0], y1, B[1], nx, 0, nz, b, u + len, h);
        pushV(A[0], y0, A[1], nx, 0, nz, b, u, y0 - y1 + h);
        pushV(B[0], y1, B[1], nx, 0, nz, b, u + len, h);
        pushV(A[0], y1, A[1], nx, 0, nz, b, u, h);
        u += len;
      }
      // çatı
      const tri = THREE.ShapeUtils.triangulateShape(ring.map(([x, y]) => new THREE.Vector2(x, y)), []);
      for (const [i, j, k] of tri) for (const q of [i, j, k]) pushV(ring[q][0], y1, -ring[q][1], 0, 1, 0, b, -1, h);
      for (const [x, y] of ring) { cx += x; cy += y; cn++; }
    }
    cx /= cn || 1; cy /= cn || 1;
    info[b] = { x: cx, y: cy, base: base[b], h, area, p };
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('bid', new THREE.Float32BufferAttribute(bidA, 1));
  geo.setAttribute('wallu', new THREE.Float32BufferAttribute(wallA, 1));
  geo.setAttribute('hy', new THREE.Float32BufferAttribute(hA, 1));
  geo.computeBoundingSphere();

  // durum dokusu: r,g,b = vurgu rengi, a = vurgu gücü
  const TH = Math.ceil(N / TEXW);
  const state = new Uint8Array(TEXW * TH * 4);
  const stex = new THREE.DataTexture(state, TEXW, TH, THREE.RGBAFormat);
  stex.needsUpdate = true;

  const uni = { uState: { value: stex }, uNight: { value: 0 }, uXray: { value: 0 }, uTime: { value: 0 }, uTexW: { value: TEXW }, uGrow: { value: 1 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.02, transparent: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float bid; attribute float wallu; attribute float hy; uniform float uGrow;
        varying float vBid; varying float vWall; varying float vH; varying float vRoof; varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBid = bid; vWall = wallu; vH = hy; vRoof = step(wallu, -0.5); vWN = normal;
        float gr = clamp(uGrow * 1.6 - fract(sin(bid * 12.9898) * 43758.5453) * 0.6, 0.0, 1.0);   // binalar sırayla yükselir
        transformed.y -= max(hy, 0.0) * (1.0 - gr * gr * (3.0 - 2.0 * gr));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uState; uniform float uNight; uniform float uXray; uniform float uTime; uniform float uTexW;
        varying float vBid; varying float vWall; varying float vH; varying float vRoof; varying vec3 vWN;
        float hsh(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
        int idb = int(vBid + 0.5), tw = int(uTexW);
        vec4 st = texelFetch(uState, ivec2(idb - (idb / tw) * tw, idb / tw), 0);   // yuvarla: ara değer 1862,9999 olabilir
        if (st.r > 0.99 && st.g < 0.01 && st.b > 0.99 && st.a > 0.99) discard;   // yakın planda kesiti çizilen bina
        float r1 = hsh(vec3(vBid, 1.0, 7.0));
        // İstanbul apartmanları: bej, krem, açık gri, soluk terrakota
        vec3 facade = r1 < 0.35 ? vec3(0.80,0.76,0.68) : r1 < 0.6 ? vec3(0.86,0.85,0.82) : r1 < 0.8 ? vec3(0.72,0.70,0.66) : vec3(0.78,0.62,0.52);
        facade *= 0.92 + 0.12 * hsh(vec3(vBid, 3.0, 1.0));
        vec3 roofc = hsh(vec3(vBid, 5.0, 2.0)) < 0.45 ? vec3(0.55,0.33,0.26) : vec3(0.46,0.46,0.47);
        vec3 col = mix(facade, roofc, vRoof);
        float win = 0.0, lit = 0.0;
        if (vRoof < 0.5 && vH > 0.0) {
          float fl = floor(vH / 3.0), cl = floor(vWall / 3.4);
          vec2 cell = vec2(fract(vWall / 3.4), fract(vH / 3.0));
          float balc = step(hsh(vec3(vBid, 9.0, 4.0)), 0.55);           // binaların yarısında balkon şeridi
          float shop = step(hsh(vec3(vBid, 2.0, 8.0)), 0.4) * (1.0 - step(1.0, fl));  // zemin katta dükkân
          // pencere (üst katlar) ve vitrin (zemin kat)
          win = step(0.22, cell.x) * step(cell.x, 0.78) * step(0.3, cell.y) * step(cell.y, 0.82) * step(1.0, fl);
          float vit = shop * step(0.06, cell.x) * step(cell.x, 0.94) * step(0.12, cell.y) * step(cell.y, 0.86);
          lit = win * step(hsh(vec3(vBid, fl, cl)), 0.62 * uNight - 0.04) + vit * step(0.25, uNight) * step(hsh(vec3(vBid, 0.0, cl)), 0.8);
          // balkon döşemesi: açık şerit, altında gölge
          float slab = balc * step(1.0, fl) * (step(cell.y, 0.1)) ;
          float under = balc * step(1.0, fl) * step(0.1, cell.y) * step(cell.y, 0.2);
          col = mix(col, vec3(0.93,0.92,0.88), slab * 0.8);
          col *= 1.0 - under * 0.35;
          // cam: gündüz gökyüzünü yansıtır
          vec3 glass = mix(vec3(0.30,0.42,0.52), vec3(0.08,0.1,0.13), uNight);
          // uzakta pencere deseni piksele sığmaz: ortalama tona geç (karıncalanma olmasın)
          float aa = clamp(1.6 - 2.2 * max(fwidth(vWall / 3.4), fwidth(vH / 3.0)), 0.0, 1.0);
          float wv = mix(0.24, max(win, vit), aa);
          lit = mix(0.24 * step(hsh(vec3(vBid, fl, 1.0)), 0.62 * uNight - 0.04), lit, aa);
          col = mix(col, glass, wv * 0.88);
          // kat ve bina köşesinde hafif kir / yaşlanma
          col *= 0.94 + 0.06 * hsh(vec3(vBid, fl, floor(vWall / 7.0)));
        }
        col = mix(col, st.rgb, st.a * (0.55 + 0.45 * uXray) * (1.0 - 0.6 * uNight * (1.0 - uXray)));
        vec4 diffuseColor = vec4(col, opacity * mix(1.0, 0.16 + 0.5 * st.a, uXray));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float flick = 0.85 + 0.15 * hsh(vec3(vBid, floor(vH/3.0), floor(vWall/3.4)));
        vec3 warm = mix(vec3(1.0, 0.72, 0.42), vec3(0.75, 0.85, 1.0), step(0.8, hsh(vec3(vBid, floor(vH/3.0), 3.0))));
        totalEmissiveRadiance += warm * lit * flick * 1.6 * (1.0 - uXray);
        totalEmissiveRadiance += st.rgb * st.a * (0.06 * uNight + 0.55 * uXray);`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.renderOrder = 3;
  mesh.visible = show; scene.add(mesh);

  // --- depolar (deposu olan binalar): bodrumda silindir kabuk + içindeki su
  const tankIdx = [];
  for (let b = 0; b < N; b++) if (+info[b].p.tv > 0) tankIdx.push(b);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 18, 1); cyl.translate(0, 0.5, 0);
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xbfe9f5, transparent: true, opacity: 0.18, roughness: 0.1, metalness: 0.2, depthWrite: false });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2fa9de, emissive: 0x1a8fc8, emissiveIntensity: 0.9, roughness: 0.2 });
  const shells = new THREE.InstancedMesh(cyl, shellMat, tankIdx.length);
  const water = new THREE.InstancedMesh(cyl, waterMat, tankIdx.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const tankGeom = tankIdx.map((b, k) => {
    const I = info[b], tv = +I.p.tv;
    const hT = 7, r = Math.min(Math.max(Math.sqrt(tv / (Math.PI * 1.2)) * 2.4, 2.2), 9);
    const y = I.base - Z0 - 1.5;
    m4.compose(v.set(I.x, y, -I.y), q, sc.set(r, hT, r)); shells.setMatrixAt(k, m4);
    return { b, r, y, hT };
  });
  water.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  water.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(tankIdx.length * 3), 3);
  shells.renderOrder = 5; water.renderOrder = 4;
  shells.visible = water.visible = false;
  scene.add(shells, water);

  const cFull = new THREE.Color(0x2fb6ee), cMid = new THREE.Color(0x3fd0c0), cLow = new THREE.Color(0xf2a03c), cEmpty = new THREE.Color(0xf2553f), tmp = new THREE.Color();
  // fill: (b) => 0..1 ya da null (o binada depo seviyesi yok)
  function setTanks(fill) {
    for (let k = 0; k < tankGeom.length; k++) {
      const t = tankGeom[k]; let f = fill(t.b); if (f == null) f = 1;
      f = Math.min(Math.max(f, 0), 1);
      m4.compose(v.set(info[t.b].x, t.y, -info[t.b].y), q, sc.set(t.r * 0.94, Math.max(t.hT * f, 0.05), t.r * 0.94));
      water.setMatrixAt(k, m4);
      if (f > 0.6) tmp.copy(cMid).lerp(cFull, (f - 0.6) / 0.4); else if (f > 0.25) tmp.copy(cLow).lerp(cMid, (f - 0.25) / 0.35); else tmp.copy(cEmpty).lerp(cLow, f / 0.25);
      water.setColorAt(k, tmp);
    }
    water.instanceMatrix.needsUpdate = true; water.instanceColor.needsUpdate = true;
  }

  // vurgu: (b) => [r,g,b,a] 0..255 ya da null
  let hidden = null, tankOff = false;
  function paint(fn) {
    state.fill(0);
    for (let b = 0; b < N; b++) { const c = fn(b, info[b]); if (c) state.set(c, b * 4); }
    if (hidden) for (const h of hidden) state.set([255, 0, 255, 255], h * 4);
    stex.needsUpdate = true;
  }
  function hide(list) { hidden = list == null ? null : [].concat(list); tankOff = hidden != null; }

  function update(env, xray, t) {
    uni.uNight.value = env.night;
    uni.uXray.value += ((xray ? 1 : 0) - uni.uXray.value) * 0.12;
    uni.uTime.value = t;
    mat.depthWrite = uni.uXray.value < 0.5;
    shells.visible = water.visible = uni.uXray.value > 0.05 && !tankOff;
  }

  // karşılaştırma için anlık durum: bina boyası ve depo dolulukları kopyalanıp geri yüklenebilir
  const snap = () => ({ st: state.slice(), m: water.instanceMatrix.array.slice(), c: water.instanceColor.array.slice() });
  function use(sn) {
    state.set(sn.st); stex.needsUpdate = true;
    water.instanceMatrix.array.set(sn.m); water.instanceColor.array.set(sn.c);
    water.instanceMatrix.needsUpdate = true; water.instanceColor.needsUpdate = true;
  }

  return { mesh, info, N, tankIdx, paint, setTanks, update, uni, snap, use, hide };
}
