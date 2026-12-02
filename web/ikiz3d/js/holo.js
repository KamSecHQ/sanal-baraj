// Holografik veri sütunları: her DMA'nın şebeke girişinde, o saatte bölgeye giren su miktarıyla yükselip alçalan ışık
// sütunu. Değer summary.json'daki DMA saatlik giriş debisinden (senaryoya göre); yükseklik ilçedeki en büyük değere göre.
import * as THREE from 'three';
import { at, ll2xy, heightAt, Z0 } from './veri.js';

export function createHolo(scene, D) {
  const dmas = D.summary.dmas.map((d) => {
    const f = D.inlets.features.find((x) => +x.properties.dma === d.id); if (!f) return null;
    const [x, y] = ll2xy(...f.geometry.coordinates); return { d, x, y, z: heightAt(x, y) - Z0 };
  }).filter(Boolean);
  let vmax = 1;
  for (const { d } of dmas) for (const k of ['off', 'on', 'pilot', 'solar']) if (d[k]) vmax = Math.max(vmax, ...d[k].inflow_m3h);
  const n = dmas.length, MAXH = 760;
  const uni = { uTime: { value: 0 }, uOpacity: { value: 0 } };
  const geo = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true); geo.translate(0, 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying float vY; varying vec3 vC; varying float vH;
      void main(){ vY = position.y; vC = instanceColor; vec4 w = instanceMatrix * vec4(position, 1.0); vH = w.y;
        gl_Position = projectionMatrix * modelViewMatrix * w; }`,
    fragmentShader: `uniform float uTime; uniform float uOpacity; varying float vY; varying vec3 vC; varying float vH;
      void main(){ float scan = 0.55 + 0.45 * step(0.5, fract(vH * 0.06 - uTime * 0.8));
        float a = (0.15 + 0.85 * pow(1.0 - vY, 1.6)) * scan * uOpacity + smoothstep(0.96, 1.0, vY) * uOpacity;
        gl_FragColor = vec4(vC * (1.0 + 0.6 * smoothstep(0.9, 1.0, vY)), a * 0.75); }`,
  });
  const cols = new THREE.InstancedMesh(geo, mat, n);
  cols.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  cols.frustumCulled = false; cols.renderOrder = 8; scene.add(cols);
  // tepe halkaları
  const ringM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.08, 6, 40).rotateX(Math.PI / 2), ringM, n);
  rings.frustumCulled = false; scene.add(rings);
  const cur = new Float32Array(n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const cOn = new THREE.Color(0x42b9dd), cOff = new THREE.Color(0xf25a43), cSun = new THREE.Color(0xe9d25b), cPil = new THREE.Color(0xeba43c);
  let on = false, scen = 'on';
  return {
    set(visible, sc) { on = visible; scen = sc; },
    update(dt, hour) {
      uni.uTime.value += dt;
      uni.uOpacity.value += ((on ? 1 : 0) - uni.uOpacity.value) * Math.min(dt * 3, 1);
      cols.visible = rings.visible = uni.uOpacity.value > 0.01;
      if (!cols.visible) return;
      ringM.opacity = uni.uOpacity.value * 0.8;
      const col = scen === 'off' ? cOff : scen === 'solar' ? cSun : scen === 'pilot' ? cPil : cOn;
      dmas.forEach((o, i) => {
        const arr = (o.d[scen] || o.d.on).inflow_m3h, val = at(arr, hour);
        const tgt = 12 + MAXH * val / vmax; cur[i] += (tgt - cur[i]) * Math.min(dt * 2.5, 1);
        const r = 26 + 44 * Math.sqrt(val / vmax);
        m4.compose(v.set(o.x, o.z, -o.y), q, s.set(r, cur[i], r)); cols.setMatrixAt(i, m4);
        m4.compose(v.set(o.x, o.z + cur[i], -o.y), q, s.set(r * 1.25, 1, r * 1.25)); rings.setMatrixAt(i, m4);
        cols.setColorAt(i, c.copy(col));
      });
      cols.instanceMatrix.needsUpdate = true; cols.instanceColor.needsUpdate = true; rings.instanceMatrix.needsUpdate = true;
    },
  };
}
