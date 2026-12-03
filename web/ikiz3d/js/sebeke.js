// Yeraltı şebekesi: 237 km boru (çap sınıfına göre kalınlık), içinde akan su parçacıkları (yön ve hız saat saat
// simülasyondaki debiden), DMA giriş noktaları ve basınç pilotu vanaları.
import * as THREE from 'three';
import { HIGH } from './sahne.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { ll2xy, heightAt, Z0, PIPE_DEPTH } from './veri.js';

export const PREFIX_Q = { off: 'q', on: 'qa', pilot: 'qb', solar: 'qs' };
export const PREFIX_P = { off: 'p', on: 'pa', pilot: 'pb', solar: 'ps' };

function dot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export const DOT = dot();

export function createNetwork(scene, D, size, show = true) {
  const feats = D.pipes.features, P = feats.length;
  const flows = {};
  for (const [k, pre] of Object.entries(PREFIX_Q)) {
    const a = new Float32Array(P * 24);
    feats.forEach((f, i) => { for (let h = 0; h < 24; h++) a[i * 24 + h] = +(f.properties[pre + h] ?? 0); });
    flows[k] = a;
  }
  const diam = feats.map((f) => +f.properties.d || 100);
  const segs = [];            // [x1,y1,z1,x2,y2,z2,pipe,len]
  const pipeSegs = feats.map(() => []);
  feats.forEach((f, i) => {
    const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const ln of lines) {
      const pts = ln.map(([lo, la]) => { const [x, y] = ll2xy(lo, la); return [x, heightAt(x, y) - Z0 - PIPE_DEPTH, -y]; });
      for (let k = 0; k < pts.length - 1; k++) {
        const [a, b] = [pts[k], pts[k + 1]];
        const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
        if (len < 0.5) continue;
        pipeSegs[i].push(segs.length);
        segs.push([...a, ...b, i, len]);
      }
    }
  });

  // borular: üç çap sınıfı
  const classes = [[0, 149, 1.1], [150, 299, 2.0], [300, 1e9, 3.4]];
  const groups = classes.map(([lo, hi, w]) => {
    const ids = segs.map((s, k) => k).filter((k) => { const d = diam[segs[k][6]]; return d >= lo && d <= hi; });
    const g = new LineSegmentsGeometry();
    g.setPositions(ids.flatMap((k) => segs[k].slice(0, 6)));
    g.setColors(new Float32Array(ids.length * 6).fill(0.3));
    const m = new LineMaterial({ linewidth: w, worldUnits: true, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: true });
    m.resolution.set(size.w, size.h);
    const l = new LineSegments2(g, m); l.renderOrder = 2; l.frustumCulled = false;
    scene.add(l);
    return { ids, g, m, l, cols: new Float32Array(ids.length * 6) };
  });

  const pipeSnap = () => groups.map((G) => G.cols.slice());
  function usePipes(sn) {
    groups.forEach((G, i) => { const d = G.g.attributes.instanceColorStart.data; d.array.set(sn[i]); d.needsUpdate = true; });
  }
  function colorPipes(fn) {
    for (const G of groups) {
      for (let n = 0; n < G.ids.length; n++) {
        const c = fn(segs[G.ids[n]][6]);
        G.cols.set(c, n * 6); G.cols.set(c, n * 6 + 3);
      }
      G.g.setColors(G.cols);
    }
  }

  // akış parçacıkları
  const parts = [];
  segs.forEach((s, k) => { const n = Math.max(1, Math.round(s[7] / (HIGH ? 12 : 15))); for (let j = 0; j < n; j++) parts.push([k, (j + Math.random() * 0.8) / n]); });
  const M = parts.length;
  const ppos = new Float32Array(M * 3), pcol = new Float32Array(M * 3), psz = new Float32Array(M);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(ppos, 3).setUsage(THREE.DynamicDrawUsage));
  pg.setAttribute('color', new THREE.BufferAttribute(pcol, 3).setUsage(THREE.DynamicDrawUsage));
  pg.setAttribute('psize', new THREE.BufferAttribute(psz, 1).setUsage(THREE.DynamicDrawUsage));
  const pm = new THREE.ShaderMaterial({
    uniforms: { map: { value: DOT }, scale: { value: size.h / 2 } },
    vertexShader: `uniform float scale; attribute float psize; varying vec3 vC;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = min(psize * scale / max(-mv.z, 1.0), 48.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec3 vC; void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vC * a, a); }`,
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(pg, pm); points.frustumCulled = false; points.renderOrder = 6;
  scene.add(points);

  // giriş noktaları (DMA besleme) ve vanalar
  const mk = (feat, color, h, r) => {
    const [x, y] = ll2xy(...feat.geometry.coordinates), y0 = heightAt(x, y) - Z0;
    const g = new THREE.CylinderGeometry(r, r, h, 20, 1, true); g.translate(0, h / 2, 0);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(x, y0 - PIPE_DEPTH, -y);
    const core = new THREE.Mesh(new THREE.SphereGeometry(r * 0.9, 16, 10), new THREE.MeshBasicMaterial({ color }));
    core.position.set(x, y0 - PIPE_DEPTH, -y);
    const grp = new THREE.Group(); grp.add(m, core); scene.add(grp); return grp;
  };
  const inlets = new THREE.Group(); D.inlets.features.forEach((f) => inlets.add(mk(f, 0x4fd6ff, 70, 5)));
  const valves = new THREE.Group(); D.prvs.features.forEach((f) => valves.add(mk(f, 0xffc04d, 60, 4)));
  scene.add(inlets, valves); valves.visible = false;

  let scen = 'on', speedK = 1, partColor = [0.45, 0.85, 1.0], visible = show;
  if (!show) { points.visible = false; groups.forEach((G) => (G.l.visible = false)); inlets.visible = false; }
  const qAt = (pipe, hour) => {
    const a = flows[scen], h = ((hour % 24) + 24) % 24, i = Math.floor(h), f = h - i;
    return a[pipe * 24 + i] * (1 - f) + a[pipe * 24 + (i + 1) % 24] * f;
  };
  function step(hour, dt) {
    if (!visible) return;
    for (let n = 0; n < M; n++) {
      const p = parts[n], s = segs[p[0]], pipe = s[6];
      const q = qAt(pipe, hour);                       // L/s
      const d = diam[pipe] / 1000, v = Math.abs(q) / 1000 / (Math.PI * d * d / 4);  // m/s
      const vis = Math.min(v * 140, 260) * speedK;      // görsel hız (m/s, hızlandırılmış)
      p[1] += Math.sign(q) * vis * dt / s[7];
      p[1] -= Math.floor(p[1]);
      const t = p[1];
      ppos[n * 3] = s[0] + (s[3] - s[0]) * t; ppos[n * 3 + 1] = s[1] + (s[4] - s[1]) * t + 0.6; ppos[n * 3 + 2] = s[2] + (s[5] - s[2]) * t;
      const k = Math.min(Math.log10(1 + Math.abs(q)) / 2.2, 1);
      const kk = 0.35 + 1.1 * k; pcol[n * 3] = partColor[0] * kk; pcol[n * 3 + 1] = partColor[1] * kk; pcol[n * 3 + 2] = partColor[2] * kk;
      psz[n] = (2.6 + diam[pipe] / 60) * (0.55 + k);
    }
    pg.attributes.position.needsUpdate = true; pg.attributes.color.needsUpdate = true; pg.attributes.psize.needsUpdate = true;
  }

  return {
    segs, diam, flows, groups, points, inlets, valves, colorPipes, step, qAt, pipeSnap, usePipes,
    setScenario(s) { scen = flows[s] ? s : 'on'; },
    setParticleColor(c) { partColor = c; },
    setVisible(v) { visible = v; points.visible = v; groups.forEach((G) => (G.l.visible = v)); inlets.visible = v; },
    resize(w, h) { groups.forEach((G) => G.m.resolution.set(w, h)); pm.uniforms.scale.value = h / 2; },
    // 2B haritada şebeke yerin altından yüzeye kalkar (görsel); 0 = gerçek derinlik
    setLift(dy) { for (const o of [points, inlets, valves, ...groups.map((G) => G.l)]) o.position.y = dy; },
  };
}
