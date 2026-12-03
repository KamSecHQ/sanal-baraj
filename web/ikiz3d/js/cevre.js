// Çevre: ilçe arazisinin kenarından dışarı uzanan zemin ve komşu semtlerin silüeti (temsilî, simülasyona girmez).
// İlçe boşlukta yüzen bir maket gibi durmasın, ekran kent dokusuyla dolsun diye. Binalar rastgele yerleşir, yükseklikleri
// tipik İstanbul apartmanı (2–8 kat); hiçbir göstergeye rakam vermez. Uzaklaştıkça sise karışıp kaybolur.
// Röntgende gizlenir (yeraltı kesiti görünsün).
import * as THREE from 'three';
import { terrain, heightAt, Z0 } from './veri.js';
import { HIGH } from './sahne.js';

function inPoly(x, y, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// tekrarlanabilir rastgele (her açılışta aynı çevre)
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// Uzakta kaybolan malzeme: dünya konumuna göre saydamlık
function fading(mat, uni) {
  mat.transparent = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#ifdef USE_INSTANCING\nvWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform vec2 uC; uniform vec2 uR; uniform float uVis;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= uVis * (1.0 - smoothstep(uR.x, uR.y, distance(vWP.xz, uC)));');
  };
  return mat;
}

export function createSurroundings(scene, D, B) {
  const T = terrain(), nx = T.nx, ny = T.ny, h = T.hArr;
  const X0 = T.x0, Y0 = T.y0, X1 = T.x0 + T.w, Y1 = T.y0 + T.hgt;
  const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2;
  const R1 = Math.max(T.w, T.hgt) * 0.5 + 1800, R2 = R1 + 4200;          // bu aralıkta sise karışıp kaybolur
  const uni = { uC: { value: new THREE.Vector2(cx, -cy) }, uR: { value: new THREE.Vector2(R1, R2) }, uVis: { value: 1 } };
  const group = new THREE.Group(); scene.add(group);

  // kenar kotu: dikdörtgenin en yakın noktasındaki gerçek kot, uzaklaştıkça ortalamaya yumuşar
  let mean = 0; for (const v of h) mean += v; mean /= h.length;
  const apronH = (x, y) => {
    const qx = Math.min(Math.max(x, X0), X1), qy = Math.min(Math.max(y, Y0), Y1);
    const d = Math.hypot(x - qx, y - qy), k = smooth(0, 2500, d);
    return heightAt(qx, qy) * (1 - k) + mean * k + Math.sin(x * 0.0011) * Math.cos(y * 0.0013) * 14 * k;
  };

  // --- zemin: sınırda arazinin ızgarasıyla birebir çakışan düzensiz ızgara (dikiş yok)
  const EXT = R2 + 500, STEP = 1;   // sınır boyunca arazinin her noktası: dikiş kalmaz
  const sub = (n, a, d) => { const o = []; for (let i = 0; i < n; i += STEP) o.push(a + i * d); if ((n - 1) % STEP) o.push(a + (n - 1) * d); return o; };
  const out = (a, b, dir) => { const o = []; for (let v = 260; v < EXT; v *= 1.35) o.push(dir < 0 ? a - v : b + v); return o; };
  const xs = [...out(X0, X1, -1).reverse(), ...sub(nx, X0, T.d), ...out(X0, X1, 1)];
  const ys = [...out(Y0, Y1, -1).reverse(), ...sub(ny, Y0, T.d), ...out(Y0, Y1, 1)];
  const pos = [], col = [], idx = [];
  let hMin = Infinity; for (const v of h) if (v < hMin) hMin = v;   // bir kez (her noktada yeniden hesaplamak yüklemeyi dakikaya çıkarıyordu)
  const base = new THREE.Color(0x3b2e26), c = new THREE.Color();
  for (let j = 0; j < ys.length; j++) for (let i = 0; i < xs.length; i++) {
    const x = xs[i], y = ys[j], inside = x > X0 + 1 && x < X1 - 1 && y > Y0 + 1 && y < Y1 - 1;
    const z = inside ? hMin - 120 : apronH(x, y);
    pos.push(x, z - Z0, -y);
    const n = 0.85 + 0.15 * Math.sin(x * 0.004 + y * 0.003) * Math.cos(y * 0.005);
    c.copy(base).multiplyScalar(n); col.push(c.r, c.g, c.b);
  }
  const W = xs.length;
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = j * W + i, b = a + 1, d = a + W, e = d + 1;
    const mx = (xs[i] + xs[i + 1]) / 2, my = (ys[j] + ys[j + 1]) / 2;
    if (mx > X0 && mx < X1 && my > Y0 && my < Y1) continue;                 // arazinin altı: çizme
    idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const gm = fading(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), uni);
  const ground = new THREE.Mesh(g, gm); ground.receiveShadow = true; ground.renderOrder = 0; group.add(ground);

  // --- komşu semtlerin binaları: mahalle mahalle dönmüş sokak ızgarası, yoğunluk uzaklıkla azalır
  // ilçe maskesi: 30 m'lik kaba ızgara, iki hücre genişletilmiş (ilçe binalarına değmesin)
  const MC = 30, mw = Math.ceil(T.w / MC) + 1, mh = Math.ceil(T.hgt / MC) + 1, mask = new Uint8Array(mw * mh);
  for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) {
    const x = X0 + i * MC, y = Y0 + j * MC;
    if (D.zemin.boundary.some((r) => inPoly(x, y, r))) mask[j * mw + i] = 1;
  }
  const grow = mask.slice();
  for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) if (mask[j * mw + i])
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < mw && jj < mh) grow[jj * mw + ii] = 1; }
  const nearDistrict = (x, y) => grow[Math.round((y - Y0) / MC) * mw + Math.round((x - X0) / MC)] === 1;
  // 380 m'lik mahalle kareleri, her biri kendi açısında dönmüş; içinde sokaklarla ayrılmış apartman sıraları
  const items = [], LIM = R1 + 800, SB = 380, CELL = HIGH ? 30 : 38;
  for (let by = cy - LIM; by < cy + LIM; by += SB) for (let bx = cx - LIM; bx < cx + LIM; bx += SB) {
    const ang = (rnd() - 0.5) * 0.9, ca = Math.cos(ang), sa = Math.sin(ang), kind = rnd();
    for (let v = -SB / 2 + 18; v < SB / 2 - 18; v += CELL) for (let u = -SB / 2 + 18; u < SB / 2 - 18; u += CELL) {
      if (Math.abs(u) < 14 || (Math.abs(v) < 12 && kind > 0.4)) continue;      // ara sokaklar
      const px = bx + u * ca - v * sa + (rnd() - 0.5) * 4, py = by + u * sa + v * ca + (rnd() - 0.5) * 4;
      const dc = Math.hypot(px - cx, py - cy); if (dc > LIM) continue;
      const dens = (kind < 0.12 ? 0.15 : 0.82) * (1 - smooth(R1 - 1200, LIM, dc));
      if (rnd() > dens) continue;
      const inRect = px > X0 && px < X1 && py > Y0 && py < Y1;
      if (inRect && nearDistrict(px, py)) continue;
      const zz = inRect ? heightAt(px, py) : apronH(px, py);
      if (zz < 2.5) continue;                                              // deniz ve göl: bina yok
      const fl = 2 + Math.floor(rnd() * rnd() * 8);
      items.push([px, py, zz, CELL * (0.55 + rnd() * 0.35), CELL * (0.5 + rnd() * 0.35), fl * 3, ang]);
    }
  }
  const bm = fading(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0 }), uni);
  // gece: soluk pencere ışığı (çatıya değil, duvarlara)
  const prevCompile = bm.onBeforeCompile;
  const night = { value: 0 };
  bm.onBeforeCompile = (sh) => {
    prevCompile(sh); sh.uniforms.uNight = night; sh.uniforms.uGrow = B.uni.uGrow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLN; uniform float uGrow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLN = normal; transformed.y *= clamp(uGrow * 1.4 - 0.4, 0.0, 1.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLN; uniform float uNight;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // gece: duvarlarda yumuşak sıcak ışık (bina başına farklı; tek tek pencere çizmek uzakta karıncalanır)
        if (abs(vLN.y) < 0.5) { float hb = fract(sin(dot(floor(vWP.xz / 24.0), vec2(12.9898, 78.233))) * 43758.5453);
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * uNight * 0.09 * step(0.35, hb) * (0.5 + hb); }`);
  };
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const inst = new THREE.InstancedMesh(box, bm, items.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const PAL = [0xd8d0c2, 0xcdc4b6, 0xe2d8ca, 0xc6c0b8, 0xd9c6b6, 0xbdb6ab, 0xe6ddd0, 0xcfb9a8].map((x) => new THREE.Color(x));
  const ic = new THREE.Color();
  items.forEach(([x, y, z, w, d, hh, rot], k) => {
    q.setFromAxisAngle(up, rot); m4.compose(v.set(x, z - Z0 - 1, -y), q, s.set(w, hh + 1, d)); inst.setMatrixAt(k, m4);
    inst.setColorAt(k, ic.copy(PAL[k % PAL.length]).multiplyScalar(0.4 + 0.1 * ((k * 7919) % 13) / 13));   // ilçeden soluk: ikiz öne çıksın
  });
  inst.receiveShadow = true; group.add(inst);

  return {
    count: items.length,
    setLite(v) { inst.visible = !v; },   // yavaş bilgisayarda yalnız zemin kalır
    update(env, xray) {
      night.value = env.night;
      uni.uVis.value += ((xray ? 0 : 1) - uni.uVis.value) * 0.12;
      group.visible = uni.uVis.value > 0.02;
    },
  };
}
