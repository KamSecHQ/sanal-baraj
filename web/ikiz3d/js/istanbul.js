// İstanbul ölçeği, "Nereden başlamalı": 39 ilçe, su sorunu ve Sanal Baraj'a uygunluk (scripts/oncelik.py, İBB açık
// verisi). Her ilçe seçilen göstergeyle yükselen bir sütun; açık olan ilçe sütunsuz kalır, kendi ikizi yerinde görünür.
// Rakamlar data/ref/ilce_oncelik.csv ve data/ref/ilceler.geojson'dan; elle rakam yok.
import * as THREE from 'three';
import { ll2xy } from './veri.js';

const f1 = (v) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const METRICS = [
  { key: 'oncelik', label: 'Öncelik', desc: 'Su sorunu ile uygunluğun geometrik ortalaması' },
  { key: 'sorun', label: 'Su sorunu', desc: 'Şikâyet, arıza, kesinti, basınç olayı ve deprem hasarı göstergelerinin yüzdelik sırası' },
  { key: 'uygunluk', label: 'Uygunluk', desc: '5 ve üzeri katlı bina sayısı ve payı: Sanal Baraj apartman depolarıyla çalışır' },
  { key: 'susuzluk_1000', label: 'Susuzluk şikâyeti', desc: '1.000 abone başına, İSKİ 2023' },
];
const MAIN = 'BAYRAMPAŞA', VALIDATION = ['FATİH', 'BAĞCILAR', 'KÜÇÜKÇEKMECE', 'ESENLER'];
const toSlug = (s) => s.toLocaleLowerCase('tr').replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c]).replace(/[^a-z0-9]+/g, '-');
const LOW = new THREE.Color(0x1f6f8b), MID = new THREE.Color(0xeba43c), HIGH = new THREE.Color(0xf25a43);

export function createIstanbul(scene, current) {
  let data = null, loading = null, group = null, on = false, k = 0;
  const cols = [];
  const state = { metric: 'oncelik' };

  async function load() {
    if (data) return data;
    loading = loading || (async () => {
      const [geo, csv, twins] = await Promise.all([
        fetch('../../data/ref/ilceler.geojson').then((r) => r.json()),
        fetch('../../data/ref/ilce_oncelik.csv').then((r) => r.text()),
        fetch('../../data/ikiz3d_ilceler.json').then((r) => r.json()).catch(() => []),
      ]);
      const [head, ...lines] = csv.trim().split(/\r?\n/), cs = head.split(',');
      const rows = lines.map((l) => { const v = l.split(','), o = {}; cs.forEach((c, i) => (o[c] = i ? +v[i] : v[i])); return o; });
      const byIlce = Object.fromEntries(rows.map((r) => [r.ilce, r]));
      const twinSet = new Set(twins.map((t) => t.slug));
      for (const f of geo.features) { f.row = byIlce[f.properties.ilce]; f.slug = toSlug(f.properties.name); f.twin = twinSet.has(f.slug); }
      data = { geo, rows, byIlce, twinSet };
      build();
      return data;
    })();
    return loading;
  }

  function build() {
    group = new THREE.Group(); group.visible = false; scene.add(group);
    for (const f of data.geo.features) {
      if (!f.row) continue;
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      const geos = [];
      let cx = 0, cy = 0, n = 0;
      for (const p of polys) {
        const sh = new THREE.Shape(p[0].map(([lo, la]) => { const [x, y] = ll2xy(lo, la); cx += x; cy += y; n++; return new THREE.Vector2(x, y); }));
        const g = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); geos.push(g);
      }
      const isCur = f.properties.ilce === current;
      const mat = new THREE.MeshStandardMaterial({ color: 0x2a6f86, roughness: 0.55, metalness: 0.1, transparent: true, opacity: isCur ? 0 : 0.92, emissive: 0x0a2a36, emissiveIntensity: 0.6 });
      for (const g of geos) {
        const m = new THREE.Mesh(g, mat); m.scale.y = 1; group.add(m);
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: isCur ? 0x7fd8f2 : 0xe8f1f3, transparent: true, opacity: isCur ? 0.95 : 0.25 }));
        m.add(edge);
        cols.push({ f, m, mat, cur: isCur });
      }
      f.c = [cx / n, cy / n];
    }
  }

  const H = (v, max) => 200 + 4200 * (v / max);
  function target() {
    const mk = state.metric, max = Math.max(...data.rows.map((r) => r[mk]));
    return cols.map((c) => ({ c, h: c.cur ? 1 : H(c.f.row[mk], max), t: c.f.row[mk] / max }));
  }

  return {
    state, METRICS,
    get ready() { return !!data; },
    load,
    show(v) { on = v; if (v) load(); },
    update(dt) {
      if (!group) return;
      k += ((on ? 1 : 0) - k) * Math.min(dt * 2.2, 1);
      group.visible = k > 0.01;
      if (!group.visible) return;
      for (const { c, h, t } of target()) {
        const tgt = h * k; c.m.scale.y += (tgt - c.m.scale.y) * Math.min(dt * 3, 1);
        const col = t < 0.5 ? LOW.clone().lerp(MID, t * 2) : MID.clone().lerp(HIGH, (t - 0.5) * 2);
        c.mat.color.lerp(col, Math.min(dt * 4, 1)); c.mat.emissive.copy(c.mat.color).multiplyScalar(0.25);
      }
    },
    // sıralama: seçili göstergeye göre
    ranking() {
      if (!data) return [];
      const mk = state.metric;
      return [...data.rows].sort((a, b) => b[mk] - a[mk]).map((r, i) => {
        const f = data.geo.features.find((x) => x.properties.ilce === r.ilce);
        return { rank: i + 1, ilce: r.ilce, name: f?.properties.name || r.ilce, v: r[mk], slug: f?.slug, twin: !!f?.twin, main: r.ilce === MAIN, val: VALIDATION.includes(r.ilce), row: r };
      });
    },
    // etiket konumları: ilk sıradakiler, açık ilçe ve ikizi hazır olanlar
    labelSpots(n = 8) {
      if (!data) return [];
      const mk = state.metric, max = Math.max(...data.rows.map((r) => r[mk])), rank = this.ranking();
      const pick = new Set(rank.slice(0, n).map((r) => r.ilce)); for (const r of rank) if (r.twin || r.ilce === current) pick.add(r.ilce);
      return rank.filter((r) => pick.has(r.ilce)).map((r) => {
        const f = data.geo.features.find((x) => x.properties.ilce === r.ilce);
        const h = r.ilce === current ? 400 : H(r.v, max);
        return { x: f.c[0], y: f.c[1], h, r };
      });
    },
    center() {
      if (!data) return [0, 0];
      let mnx = 1e12, mny = 1e12, mxx = -1e12, mxy = -1e12;
      for (const c of cols) { const b = new THREE.Box3().setFromObject(c.m); mnx = Math.min(mnx, b.min.x); mxx = Math.max(mxx, b.max.x); mny = Math.min(mny, b.min.z); mxy = Math.max(mxy, b.max.z); }
      return [(mnx + mxx) / 2, (mny + mxy) / 2, Math.max(mxx - mnx, mxy - mny)];
    },
    f1,
  };
}
