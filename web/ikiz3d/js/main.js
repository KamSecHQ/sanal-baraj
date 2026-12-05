// Sanal Baraj · 3B dijital ikiz: parçaları bağlar, zamanı akıtır, kipleri ve arayüzü yönetir.
import * as THREE from 'three';
import { load, at, ll2xy, heightAt, Z0, PIPE_DEPTH, SLUG, ek } from './veri.js';
import { createScene } from './sahne.js';
import { createGround } from './zemin.js';
import { createBuildings } from './binalar.js';
import { createNetwork, DOT } from './sebeke.js';
import { buildModes, kpi, SRC } from './modlar.js';
import { drawChart } from './grafik.js';
import { openData } from './kaynaklar.js';
import { initTalk } from './konusan.js';
import { createLife } from './yasam.js';
import { createCloseup } from './yakin.js';
import { createHolo } from './holo.js';
import { createSurroundings } from './cevre.js';
import { createLive } from './canli.js';
import { createFilm } from './film.js';
import { createIstanbul } from './istanbul.js';

const $ = (s) => document.querySelector(s);
const ld = (msg, k) => { console.log('[yükleme]', msg, Math.round(performance.now())); $('#ld-msg').textContent = msg; if (k != null) $('#ld-fill').style.width = `${k}%`; };
for (const el of ['#brand', '#clock', '#modes', '#panel', '#timeline', '#inspector', '#talk', '#drawer-inner']) $(el)?.classList.add('glass');
$('#tools').querySelectorAll('button').forEach((b) => b.classList.add('glass'));

let step = 0;
const D = await load((m) => ld(m + '…', (step += 18)));
D.katilim = await fetch(`../../data/${D.summary.slug}/katilim.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
ld('Sahne kuruluyor…', 80);
await new Promise((r) => setTimeout(r, 30));

// katmanlar: ?katman=zemin,bina,sebeke (sorun ayıklamak için tek tek açılabilir)
const KAT = (new URLSearchParams(location.search).get('katman') || 'zemin,bina,sebeke').split(',');
const W = createScene($('#gl'));
ld('Zemin çiziliyor…', 84); await new Promise((r) => setTimeout(r, 20));
const G = KAT.includes('zemin') ? createGround(W.scene, D.zemin) : { center: [0, 0], update() {}, setHole() {} };
ld('Binalar kuruluyor…', 90); await new Promise((r) => setTimeout(r, 20));
const B = createBuildings(W.scene, D, KAT.includes('bina'));
const size = { w: innerWidth, h: innerHeight };
ld('Şebeke kuruluyor…', 96); await new Promise((r) => setTimeout(r, 20));
const NW = createNetwork(W.scene, D, size, KAT.includes('sebeke'));
console.log('[yükleme] şebeke bitti', Math.round(performance.now()));
ld('Ağaçlar, trafik ve çatılar…', 98); await new Promise((r) => setTimeout(r, 20));
const LIFE = KAT.includes('yasam') || !new URLSearchParams(location.search).get('katman') ? createLife(W.scene, D, B) : { update() {}, setStorm() {}, setLite() {} };
addEventListener('resize', () => NW.resize(innerWidth, innerHeight));

const ctx = { D, B, NW, W, hour: 3, scen: 'on', mode: null, xray: false, playing: false, speed: 1, center: G.center };
window.ikiz = ctx; ctx.W = W;   // hata ayıklama ve Konuşan Su için
const MODES = buildModes(ctx);
const CU = createCloseup(W.scene, ctx);
const HOLO = createHolo(W.scene, D);
const ENV = KAT.includes('zemin') && new URLSearchParams(location.search).get('cevre') !== '0' ? createSurroundings(W.scene, D, B) : { update() {}, setLite() {} };
const LIVE = createLive(ctx);
ctx.CU = CU; ctx.LIFE = LIFE;
const HOLO_MODES = new Set(['bilanco', 'dolum', 'gunes', 'basinc']);
console.log('[yükleme] kipler', Math.round(performance.now()));

// --- sahne efektleri: deprem hasarları, sızıntı ısısı, yağmur
const fx = new THREE.Group(); W.scene.add(fx);
const toV = (lon, lat, up = 0) => { const [x, y] = ll2xy(lon, lat); return new THREE.Vector3(x, heightAt(x, y) - Z0 + up, -y); };
function beam(v, color, h = 420, r = 9) {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 2.6, h, 24, 1, true).translate(0, h / 2, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  const s = new THREE.Mesh(new THREE.SphereGeometry(r * 1.6, 20, 12), new THREE.MeshBasicMaterial({ color }));
  g.add(c, s); g.position.copy(v); return g;
}
const quakeFx = new THREE.Group(); fx.add(quakeFx);
if (D.quake) for (const b of D.quake.breaks) quakeFx.add(beam(toV(...b.ll, -PIPE_DEPTH), b.kind === 'kirik' ? 0xff4a33 : 0xff9a3c, b.kind === 'kirik' ? 520 : 300, b.kind === 'kirik' ? 10 : 6));
const leakFx = new THREE.Group(); fx.add(leakFx);
let leakPts = null, leakTrue = null, sensorPts = null;
if (D.leak) {
  const L = D.leak, n = L.nodes.length, pos = new Float32Array(n * 3);
  L.nodes.forEach(([lo, la], i) => { const v = toV(lo, la, -PIPE_DEPTH + 1.5); pos.set([v.x, v.y, v.z], i * 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  leakPts = new THREE.Points(g, new THREE.PointsMaterial({ size: 34, map: DOT, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  leakFx.add(leakPts);
  leakTrue = beam(new THREE.Vector3(), 0xff3b2b, 360, 7); leakFx.add(leakTrue);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  sensorPts = new THREE.Points(sg, new THREE.PointsMaterial({ size: 10, map: DOT, color: 0xffffff, transparent: true, depthWrite: false }));
  leakFx.add(sensorPts);
}
let leakEvent = 0, leakT = 0;
const pick = (v) => (v && typeof v === 'object' ? v[ctx.scen] ?? v.dense : v);
function paintLeak() {
  if (!D.leak) return;
  const L = D.leak, ev = L.events[leakEvent % L.events.length], post = ev.post[ctx.scen] || ev.post.dense;
  const mx = Math.max(...post, 1e-9), col = leakPts.geometry.attributes.color;
  post.forEach((p, i) => { const k = Math.pow(p / mx, 0.5); col.setXYZ(i, 1.0 * k, 0.35 * k, 0.15 * k); });
  col.needsUpdate = true;
  const [lo, la] = L.nodes[ev.true]; leakTrue.position.copy(toV(lo, la, -PIPE_DEPTH));
  const idx = (L.sensor_idx && L.sensor_idx[ctx.scen]) || [];
  const sp = sensorPts.geometry.attributes.position;
  for (let i = 0; i < L.nodes.length; i++) sp.setXYZ(i, 0, -1e5, 0);
  idx.forEach((ni, k) => { const [x, y] = ll2xy(...L.nodes[ni]); sp.setXYZ(k, x, heightAt(x, y) - Z0 + 2, -y); });
  sp.needsUpdate = true;
  if (!CU.active) setLabels([{ v: toV(lo, la, 30), html: `<b>Gerçek sızıntı</b>Olay ${leakEvent % L.events.length + 1}/${L.events.length} · adaylar içinde ${pick(ev.rank)}. sırada · en olası noktaya ${Math.round(pick(ev.error_m))} m`, cls: 'alarm' }]);
}
// yağmur
const RN = 9000, rp = new Float32Array(RN * 6), rg = new THREE.BufferGeometry();
rg.setAttribute('position', new THREE.BufferAttribute(rp, 3).setUsage(THREE.DynamicDrawUsage));
const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaad8ee, transparent: true, opacity: 0.45, depthWrite: false }));
rain.frustumCulled = false; rain.visible = false; W.scene.add(rain);
const rs = Array.from({ length: RN }, () => [Math.random(), Math.random(), Math.random()]);
function stepRain(dt) {
  const t = W.controls.target, R = 1600;
  for (let i = 0; i < RN; i++) {
    const s = rs[i]; s[1] -= dt * 0.9; if (s[1] < 0) { s[1] += 1; s[0] = Math.random(); s[2] = Math.random(); }
    const x = t.x + (s[0] - 0.5) * 2 * R, z = t.z + (s[2] - 0.5) * 2 * R, y = t.y + s[1] * 900;
    rp.set([x, y, z, x + 4, y - 28, z + 2], i * 6);
  }
  rg.attributes.position.needsUpdate = true;
}

// --- etiketler (HTML, sahneye iliştirilmiş)
let labels = [];
function setLabels(list) {
  $('#labels').innerHTML = '';
  labels = list.map((l) => { const el = document.createElement('div'); el.className = 'lab ' + (l.cls || ''); el.innerHTML = l.html; $('#labels').appendChild(el); return { ...l, el }; });
}
const pv = new THREE.Vector3();
function placeLabels() {
  const boxes = [];
  for (const l of labels) {
    pv.copy(l.v).project(W.camera);
    const vis = pv.z < 1 && Math.abs(pv.x) < 1.1 && Math.abs(pv.y) < 1.1;
    l.el.style.display = vis ? '' : 'none';
    l.el.style.left = l.el.style.top = '0';
    if (!vis) continue;
    let x = (pv.x + 1) / 2 * innerWidth, y = (1 - pv.y) / 2 * innerHeight;
    const w = l.el.offsetWidth || 160, h = l.el.offsetHeight || 36;
    // çakışan etiketi yukarı it (aynı sırayla, kararlı)
    for (let k = 0; k < 6; k++) {
      const hit = boxes.find((b) => Math.abs(b.x - x) < (b.w + w) / 2 + 4 && Math.abs(b.y - y) < (b.h + h) / 2 + 4);
      if (!hit) break; y = hit.y - (hit.h + h) / 2 - 6;
    }
    boxes.push({ x, y, w, h });
    l.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }
}

// --- canlı DMA etiketleri (akıllı dolum): her bölgenin o saatteki şebeke girişi, simülasyondan
function dmaLabels() {
  const sc = ctx.compare ? ctx.mode.cmp[1] : ctx.scen;
  const list = D.summary.dmas.map((d) => {
    const f = D.inlets.features.find((x) => +x.properties.dma === d.id); if (!f) return null;
    const v = at(d[sc]?.inflow_m3h || d.on.inflow_m3h, ctx.hour), v0 = at(d.off.inflow_m3h, ctx.hour);
    const ds = d[sc] || d.on, pl = Math.round(Math.min(...ds.p_min)), ph = Math.round(Math.max(...ds.p_max));
    return { v: toV(...f.geometry.coordinates, 80), html: `<b>${Math.round(v).toLocaleString('tr-TR')} m³/sa</b>${d.name}${sc !== 'off' ? ` · bugün ${Math.round(v0).toLocaleString('tr-TR')}` : ''}<br>giriş kotu ${Math.round(ds.head_m)} m · basınç ${pl}–${ph} m`, cls: 'water mini' };
  }).filter(Boolean);
  if (labels.length === list.length) list.forEach((l, i) => (labels[i].el.innerHTML = l.html)); else setLabels(list);
}

// --- yakın plan: ilçeden tek bir gerçek örneğe (bina ya da vana) iner, kesitte canlı gösterir
const CLOSE = { dolum: { hour: 0.5 }, gunes: { hour: 7.5 }, enerji: { hour: 5.5 }, basinc: { hour: 10 }, gri: { hour: 6.5 }, yagmur: { hour: 9 },
  bilanco: { hour: 7, manual: true }, kesinti: { hour: 8.5 }, deprem: { hour: 2.5 }, sizinti: { hour: 3, still: true } };
let closeTimer = null;
function enterClose() {
  const m = ctx.mode; if (!CLOSE[m.id]) return;
  if (ctx.view === '2b') setView('3b');
  clearTimeout(closeTimer);
  setXray(false);
  const v = CU.show(m.id);
  B.hide(v.hideBid ?? null); refresh(true);
  NW.valves.visible = false; NW.inlets.visible = false; quakeFx.visible = false; if (leakTrue) leakTrue.visible = false;
  G.setHole?.(...v.hole);
  W.controls.maxPolarAngle = Math.PI * 0.62;
  W.flyTo({ target: v.target, dist: v.dist, tilt: v.tilt, heading: v.heading, dur: 3 });
  setHour(CLOSE[m.id].hour); togglePlay(!CLOSE[m.id].still); ctx.speed = 0.5;
  document.querySelectorAll('#speed button').forEach((x) => x.classList.toggle('on', +x.dataset.s === 0.5));
  $('#close-title').textContent = v.title; $('#close-title').hidden = false; $('#close-back').hidden = false;
  $('#btn-close')?.classList.add('on');
}
function exitClose(fly = true) {
  clearTimeout(closeTimer);
  if (!CU.active) return;
  CU.hide(); B.hide(null); G.setHole?.(0, 0, 0); W.controls.maxPolarAngle = Math.PI * 0.47; $('#close-title').hidden = true; $('#close-back').hidden = true; $('#btn-close')?.classList.remove('on');
  NW.inlets.visible = true; if (leakTrue) leakTrue.visible = true; if (ctx.mode) { NW.valves.visible = !!ctx.mode.valves; quakeFx.visible = !!ctx.mode.quake; rain.visible = !!ctx.mode.rain; LIFE.setStorm(!!ctx.mode.rain); }
  setLabels([]);
  if (ctx.mode) { setXray(ctx.mode.xray); if (fly && ctx.mode.cam) W.flyTo(ctx.mode.cam); }
  refresh(true);
}
ctx.closeLabels = (list) => { if (CU.active) setLabels(list); };
ctx.setStorm = (v) => { LIFE.setStorm(v); rain.visible = v; };

// --- İstanbul ölçeği: 39 ilçe öncelik haritası (eski 2B arayüzdeki "Nereden başlamalı")
const IST = createIstanbul(W.scene, (D.summary.ilce || D.summary.name).toLocaleUpperCase('tr'));
{
  const B0 = MODES[0], nfI = (v) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  MODES.push({
    id: 'istanbul', key: 'i', icon: '◈', color: '#EBA43C', group: 'İstanbul ölçeği', title: 'Nereden başlamalı', istanbul: true,
    kicker: "İstanbul'un 39 ilçesi", lead: 'Sanal Baraj nereden başlamalı? Su sorunu çok, apartmanı çok olan yerden. Sütun yüksekliği seçilen gösterge; İBB açık verisinden.',
    hour: 13, xray: false, paint: B0.paint, tanks: B0.tanks, pipes: B0.pipes, chart: B0.chart,
    kpis: () => {
      if (!IST.ready) return '<p class="ist-wait">İlçe verisi yükleniyor…</p>';
      const M = IST.METRICS.find((x) => x.key === IST.state.metric), rk = IST.ranking(), mx = Math.max(...rk.map((r) => r.v));
      return `<div class="ist-m">${IST.METRICS.map((x) => `<button data-ist-m="${x.key}" class="${x.key === M.key ? 'on' : ''}">${x.label}</button>`).join('')}</div>
        <p class="ist-d">${M.desc}.</p>
        <ol class="ist-r">${rk.map((r) => `<li class="${r.slug === SLUG ? 'cur' : ''}"><span class="n">${r.rank}</span><span class="nm">${r.name}${r.main ? '<em>ana ilçe</em>' : r.val ? '<em class="v">doğrulama</em>' : ''}</span>
          <span class="b"><i style="width:${(100 * r.v / mx).toFixed(1)}%"></i></span><span class="vv">${nfI(r.v)}</span>
          ${r.twin && r.slug !== SLUG ? `<button data-ist-open="${r.slug}" title="Bu ilçenin dijital ikizini aç">ikizi aç ↗</button>` : r.slug === SLUG ? '<span class="here">açık</span>' : ''}</li>`).join('')}</ol>`;
    },
    note: 'En çok su sorunu yaşayan ilçeler (Silivri, Çatalca, Şile, Beykoz, Arnavutköy, Sarıyer) apartman az olduğu için bu çözüme uygun değil; orada çözüm şebeke yenileme. Kaynak: İBB Açık Veri (susuzluk şikâyeti ve arıza 2023, kesintiler, abone, bina 2017, deprem senaryosu 2019); yöntem scripts/oncelik.py.',
  });
}
// --- saha doğrulaması: ikizin basınç alanı, İBB'nin 2023 mahalle kayıtlarıyla sıra korelasyonu (scripts/saha_dogrulama.py)
let DOG = null;
fetch('../../data/dogrulama.json').then((r) => (r.ok ? r.json() : null)).then((d) => { DOG = d; if (ctx.mode?.id === 'dogrulama') { refresh(true); dogLabels(); } }).catch(() => {});
const dogRows = () => (DOG ? DOG.mahalleler.filter((r) => r.ilce === D.summary.name) : []);
function dogLabels() {
  if (!D.quake?.areas) return;
  const rows = dogRows(), nfD = (v, d = 1) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  setLabels(D.quake.areas.map((a) => {
    const r = rows.find((x) => x.mahalle === a.name); if (!r || !a.geometry) return null;
    const ring = a.geometry.type === 'Polygon' ? a.geometry.coordinates[0] : a.geometry.coordinates[0][0];
    let x = 0, y = 0; for (const q of ring) { x += q[0]; y += q[1]; }
    return { v: toV(x / ring.length, y / ring.length, 60), html: `<b>${a.name}</b>arıza ${nfD(r.ariza_1000)}/1.000 kişi · ikiz basınç ${nfD(r.basinc_min, 0)} m`, cls: 'mini' };
  }).filter(Boolean));
}
{
  const B0 = MODES[0], nfD = (v, d = 2) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const ramp = [[31, 111, 139], [235, 164, 60], [242, 90, 67]];
  MODES.push({
    id: 'dogrulama', key: 'd', icon: '✓', color: '#5CD19E', group: 'İstanbul ölçeği', title: 'Saha doğrulaması',
    kicker: 'İkiz gerçekle sınandı', lead: 'İkizin basınç alanı, İBB\'nin 2023 mahalle kayıtlarıyla karşılaştırıldı: mahalle sıralamaları tutuyor mu? Binalar gerçek arıza oranına göre boyalı.',
    hour: 8, xray: false, cam: B0.cam, tanks: B0.tanks, pipes: B0.pipes, chart: B0.chart,
    paint: (b, I) => {
      const rows = dogRows(); if (!rows.length || I.p.ar == null) return null;
      const a = D.quake.areas[+I.p.ar], r = a && rows.find((x) => x.mahalle === a.name); if (!r) return [60, 70, 76, 200];
      const v = rows.map((x) => x.ariza_1000).sort((p, q) => p - q), t = v.indexOf(r.ariza_1000) / Math.max(v.length - 1, 1);
      const [c0, c1] = t < 0.5 ? [ramp[0], ramp[1]] : [ramp[1], ramp[2]], k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
      return [0, 1, 2].map((i) => Math.round(c0[i] + (c1[i] - c0[i]) * k)).concat(235);
    },
    kpis: () => {
      if (!DOG) return '<p class="ist-wait">Doğrulama verisi yükleniyor… (scripts/saha_dogrulama.py)</p>';
      const h = (i, g) => DOG.havuz.find((t) => t.ikiz === i && t.gozlem === g);
      const ar = h('basinc_min', 'ariza_1000'), kt = h('kot', 'ariza_1000'), su = h('basinc_min', 'susuzluk_1000');
      const il = DOG.ilceler[D.summary.name], my = il?.testler || [], t1 = (i, g) => my.find((t) => t.ikiz === i && t.gozlem === g);
      const pts = DOG.mahalleler.map((r) => `<circle cx="${(8 + 184 * r.basinc_min_sira).toFixed(1)}" cy="${(132 - 124 * r.ariza_1000_sira).toFixed(1)}" r="${r.ilce === D.summary.name ? 4 : 2.6}" fill="${r.ilce === D.summary.name ? '#7FD8F2' : 'rgba(235,164,60,.55)'}"/>`).join('');
      const sig = (t) => (t.p < 0.05 ? '<em class="ok">anlamlı</em>' : '<em class="no">anlamlı değil</em>');
      return `<div class="kpis">
        ${kpi(nfD(ar.rho), 'rho', 'İkizin basıncı ↔ gerçek arıza ihbarı', SRC.sim(`Spearman sıra korelasyonu, ${ar.n} mahalle, 6 ilçe, ilçe içi sıralar; permütasyon testi`), `p = ${nfD(ar.p, 3)} · yüksek basınç, çok arıza`, 'wide')}
        ${kpi(nfD(kt.rho), 'rho', 'Kot ↔ arıza', SRC.sim('Yüksek kot = düşük basınç = az arıza'), `p = ${nfD(kt.p, 3)}`)}
        ${kpi(nfD(su.rho), 'rho', 'İkizin basıncı ↔ susuzluk şikâyeti', SRC.ref('İBB 2023 susuzluk şikâyeti, mahalle', 'İBB'), 'tutmuyor: arz tarafı modelde yok', '', 'bad')}
        </div>
        <div class="dog-sc"><svg viewBox="0 0 200 140" aria-label="Mahalle sıraları: ikiz basıncı ve arıza">
          <line x1="8" y1="132" x2="192" y2="132" stroke="rgba(232,241,243,.25)"/><line x1="8" y1="8" x2="8" y2="132" stroke="rgba(232,241,243,.25)"/>${pts}
          <text x="100" y="140" fill="#6F8790" font-size="7" text-anchor="middle">ikizin basıncı (ilçe içi sıra) →</text>
          <text x="3" y="70" fill="#6F8790" font-size="7" text-anchor="middle" transform="rotate(-90 3 70)">arıza / kişi (sıra) →</text></svg>
          <div class="dog-n">Her nokta bir mahalle (${DOG.mahalleler.length}); mavi: ${D.summary.name}.</div></div>
        ${il ? `<div class="dog-il"><b>${D.summary.name}</b> · ${il.n} mahalle: basınç ↔ arıza rho ${nfD(t1('basinc_min', 'ariza_1000')?.rho ?? 0)} ${sig(t1('basinc_min', 'ariza_1000') || { p: 1 })}, basınç ↔ susuzluk rho ${nfD(t1('basinc_min', 'susuzluk_1000')?.rho ?? 0)} ${sig(t1('basinc_min', 'susuzluk_1000') || { p: 1 })}</div>` : ''}`;
    },
    note: 'Şebeke OpenStreetMap\'ten üretilmiş modeldir; mutlak basınç değil, mahalle sıralaması sınandı. Sonuç: ikizin basınç alanı borunun nerede daha çok kırıldığını gösteriyor (basınç pilotunun hedefi); susuzluk şikâyetini açıklamıyor, çünkü susuzluk büyük ölçüde iletim ve arz tarafından geliyor ve bu taraf modelde yok. Kaynak: İBB Açık Veri 2023.',
  });
}
let istSaved = null, istFrom = null;   // İstanbul haritasına hangi kipten girildi (geri dönüş için)
function istLabels() {
  setLabels(IST.labelSpots().map(({ x, y, h, r }) => ({ v: new THREE.Vector3(x, h + 120, -y), html: `<b>${r.rank}. ${r.name}</b>${IST.f1(r.v)}${r.twin ? ' · ikiz hazır' : ''}`, cls: (r.slug === SLUG ? 'water' : r.rank <= 3 ? 'ochre' : '') + ' mini' })));
}
async function enterIstanbul() {
  ctx.ist = true; IST.show(true); exitClose(false); clearTimeout(closeTimer); $('#ist-back').hidden = false;
  await IST.load(); if (!ctx.ist) return;
  if (!istSaved) istSaved = { far: W.camera.far, max: W.controls.maxDistance, fog: W.scene.fog.density };
  W.camera.far = 400000; W.camera.updateProjectionMatrix(); W.controls.maxDistance = 260000; W.scene.fog.density = 0.0000022; W.sky.scale.setScalar(8);
  const [cx, cz, size] = IST.center();
  W.flyTo(ctx.view === '2b' ? { target: [cx, 0, cz], dist: size * 1.25, tilt: 0.4, heading: 0, dur: 2.6 } : { target: [cx, 0, cz], dist: size * 1.05, tilt: 50, heading: 8, dur: 2.8 });
  istLabels(); refresh(true);
}
function exitIstanbul() {
  ctx.ist = false; IST.show(false); $('#ist-back').hidden = true;
  if (istSaved) { W.camera.far = istSaved.far; W.camera.updateProjectionMatrix(); W.controls.maxDistance = istSaved.max; W.scene.fog.density = istSaved.fog; W.sky.scale.setScalar(1); istSaved = null; }
}
$('#panel-kpis').addEventListener('click', (e) => {
  const m = e.target.closest('[data-ist-m]'), o = e.target.closest('[data-ist-open]');
  if (m) { IST.state.metric = m.dataset.istM; refresh(true); istLabels(); }
  if (o) { const q = new URLSearchParams(location.search); q.set('bolge', o.dataset.istOpen); q.set('giris', '0'); location.search = '?' + q; }
});

// --- kip listesi
const nav = $('#modes');
let lastGroup = '';
for (const m of MODES) {
  if (m.group !== lastGroup) { nav.insertAdjacentHTML('beforeend', `<div class="grp">${m.group}</div>`); lastGroup = m.group; }
  const b = document.createElement('button'); b.dataset.id = m.id; b.style.setProperty('--mc', m.color);
  b.innerHTML = `<span class="ic">${m.icon}</span><span>${m.title}</span><span class="k">${m.key}</span>`;
  b.onclick = () => { stopTour(); ctx.FILM?.stop(); setMode(m.id); }; nav.appendChild(b);
}

function setMode(id, opts = {}) {
  const m = MODES.find((x) => x.id === id); if (!m) return;
  if (ctx.mode) ctx.userActed = true;
  if (document.body.classList.contains('intro')) { document.body.classList.remove('intro'); $('#intro').hidden = true; }
  exitClose(false);
  const prevMode = ctx.mode?.id;
  if (ctx.mode && ctx.mode.id !== id) ripple(m.color);
  ctx.mode = m;
  nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
  document.documentElement.style.setProperty('--mc', m.color);
  ctx.scen = opts.scen || m.defScen || 'on';
  if (opts.hour != null) setHour(opts.hour); else if (m.hour != null) setHour(m.hour);
  setXray(opts.xray ?? m.xray);
  NW.valves.visible = !!m.valves;
  quakeFx.visible = !!m.quake; leakFx.visible = !!m.leak; rain.visible = !!m.rain; LIFE.setStorm(!!m.rain);
  if (!m.cmp && ctx.compare) setCompare(false);
  NW.setParticleColor(m.particle || [0.45, 0.85, 1.0]);
  $('#panel-kicker').textContent = m.kicker; $('#panel-title').textContent = m.title; $('#panel-lead').textContent = m.lead;
  renderScens(); renderKat(); setLabels([]);
  if (m.id === 'dogrulama') dogLabels();
  if (m.quake) setLabels(D.quake.breaks.map((b) => ({ v: toV(...b.ll, 40), html: `<b>${b.kind === 'kirik' ? 'Boru kırığı' : 'Sızıntı'}</b>${b.area} · Ø${b.d} mm`, cls: b.kind === 'kirik' ? 'alarm' : 'ochre' })));
  if (m.istanbul && !ctx.ist) istFrom = prevMode;
  if (m.istanbul) enterIstanbul(); else if (ctx.ist) exitIstanbul();
  if (m.istanbul) { /* kamera enterIstanbul içinde */ } else
  if (m.cam && !opts.keepCam) W.flyTo(ctx.view === '2b' ? { target: m.cam.target, dist: Math.min(m.cam.dist * 1.1, 11000), tilt: 0.4, heading: 0 } : m.cam);
  if (ctx.view === '2b' && !labels.length && !m.istanbul) dmaNames();
  refresh(true);
  if (ctx.view !== '2b' && CLOSE[m.id] && !CLOSE[m.id].manual && !opts.noClose) closeTimer = setTimeout(enterClose, opts.closeAfter ?? 3200);
}
function renderScens() {
  const m = ctx.mode, box = $('#panel-scen'); box.innerHTML = '';
  // bölüm filmleri kaldırıldı (5 Ara): yalnız sunum simülasyonu var
  if (CLOSE[m.id]) { const b = document.createElement('button'); b.id = 'btn-close'; b.textContent = '⌖ Yakın plan'; b.className = 'close' + (CU.active ? ' on' : '');
    b.onclick = () => (CU.active ? exitClose() : enterClose()); box.appendChild(b); }
  for (const s of m.scens || []) {
    const b = document.createElement('button'); b.textContent = s.label; b.classList.toggle('on', s.id === ctx.scen);
    b.onclick = () => setScen(s.id); box.appendChild(b);
  }
}
function setScen(id) { ctx.scen = id; renderScens(); refresh(true); }

// --- katılım kaydırıcısı: kit binaların yalnız bir kısmına takılırsa (her oran ayrı simülasyon, scripts/katilim.py)
const KAT_MODES = new Set(['bilanco', 'dolum', 'kesinti', 'deprem']);
ctx.katilim = 1;
const hashB = (b) => { const x = Math.sin(b * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
function katRow(p) { return D.katilim?.reduce((a, r) => (Math.abs(r.participation - p) < Math.abs(a.participation - p) ? r : a), D.katilim[0]); }
function renderKat() {
  const box = $('#panel-kat'), m = ctx.mode;
  if (!D.katilim || !KAT_MODES.has(m.id) || D.katilim.length < 2) { box.hidden = true; return; }
  box.hidden = false;
  const rows = D.katilim, r = katRow(ctx.katilim), full = katRow(1) || rows.at(-1);
  const nf = (v, d = 0) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  let main = `Tepe yükü <b>${nf(r.peak_on_m3h)} m³/sa</b> · %${nf(Math.abs(r.peak_pct), 1)} azalma`;
  if (m.id === 'kesinti' && r.outage) main = `Kesinti sonrası en düşük basınç <b>${nf(r.outage.on.min_pressure_after, 1)} m</b> (kitsiz ${nf(r.outage.off.min_pressure_after, 1)} m)`;
  if (m.id === 'deprem' && r.quake) main = `Gün sonu temiz su <b>${nf(r.quake.on.clean_m3_end)} m³</b> · riskte ${nf(r.quake.on.risk_persons)} kişi`;
  box.innerHTML = `<div class="kat-h"><span>Katılım: kiti takan bina payı</span><b>%${nf(100 * r.participation)}</b></div>
    <input id="kat" type="range" min="0" max="${rows.length - 1}" step="1" value="${rows.indexOf(r)}">
    <div class="kat-m">${main}</div><canvas id="kat-c"></canvas>
    ${ctx.katilim < 1 ? '<div class="kat-w">Aşağıdaki göstergeler tam katılım (%100) içindir.</div>' : ''}
    <div class="kat-n"><span class="src" title="Her oran için ağ yeniden simüle edildi (scripts/katilim.py); haritada hangi binaların katıldığı temsilîdir">simülasyon</span> ${nf(r.smart_tanks)} akıllı depo</div>`;
  $('#kat').oninput = (e) => { ctx.katilim = rows[+e.target.value].participation; renderKat(); refresh(true); };
  // eğri: katılım -> tepe azalması
  const cv = $('#kat-c'), dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr;
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const val = (x) => (m.id === 'deprem' && x.quake ? x.quake.on.clean_m3_end : m.id === 'kesinti' && x.outage ? x.outage.on.min_pressure_after : -x.peak_pct);
  const vs = rows.map(val), mx = Math.max(...vs) * 1.1 || 1, X = (p) => 8 + (w - 16) * p, Y = (v) => h - 14 - (h - 24) * v / mx;
  g.strokeStyle = 'rgba(232,241,243,.12)'; g.beginPath(); g.moveTo(8, h - 14); g.lineTo(w - 8, h - 14); g.stroke();
  g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--mc') || '#42B9DD'; g.lineWidth = 2; g.beginPath();
  rows.forEach((x, i) => { const px = X(x.participation), py = Y(vs[i]); i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke();
  rows.forEach((x, i) => { g.fillStyle = x === r ? '#fff' : 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(X(x.participation), Y(vs[i]), x === r ? 4.5 : 2.5, 0, 7); g.fill(); });
  g.fillStyle = 'rgba(232,241,243,.5)'; g.font = '10px IBM Plex Mono'; g.fillText('%0', 4, h - 2); g.fillText('%100', w - 30, h - 2);
}

function setXray(v) { ctx.xray = !!v; $('#btn-xray').classList.toggle('on', ctx.xray); }

// --- 2B harita görünümü: aynı ikiz, kuşbakışı. Binalar yere iner (kipin boyası kalır), şebeke yüzeye kalkar, DMA sınırları
// ve adları çizilir, kamera dönmez. 3B'ye dönünce her şey geri yükselir. Kip, saat ve senaryo korunur.
ctx.view = '3b';
const dmaLines = (() => {
  const pos = [];
  for (const f of D.dmas.features) {
    const g = f.geometry, rings = g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]);
    for (const r of rings) for (let i = 0; i < r.length - 1; i++) { const a = toV(...r[i], 4), b = toV(...r[i + 1], 4); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x7fd8f2, transparent: true, opacity: 0, depthTest: false }));
  l.renderOrder = 9; l.visible = false; W.scene.add(l); return l;
})();
const dmaCenter = (f) => { const r = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates[0][0];
  let x = 0, y = 0; for (const p of r) { x += p[0]; y += p[1]; } return [x / r.length, y / r.length]; };
function dmaNames() {
  const list = D.dmas.features.map((f) => ({ v: toV(...dmaCenter(f), 6), html: `<b>${f.properties.name}</b>`, cls: 'mini dma' }));
  setLabels(list); labels.dmaNames = true;
}
function setView(v) {
  if (v === ctx.view) return;
  if (v === '2b') { ctx.FILM?.stop(); stopTour(); exitClose(false); clearTimeout(closeTimer); if (vitrin) stopVitrin(); }
  ctx.view = v; document.body.classList.toggle('v2b', v === '2b');
  $('#btn-2b').classList.toggle('on', v === '2b'); $('#btn-3b').classList.toggle('on', v === '3b');
  const c = W.controls, t = c.target, d = W.camera.position.distanceTo(t);
  if (v === '2b') {
    c.enableRotate = false;
    W.flyTo({ target: [t.x, t.y, t.z], dist: ctx.ist ? d * 1.15 : Math.min(Math.max(d * 1.15, 900), 11000), tilt: 0.4, heading: 0, dur: 1.6 });
    dmaLines.visible = true; if (!labels.length && !ctx.ist) dmaNames();
  } else {
    c.enableRotate = true; c.minPolarAngle = 0; c.maxPolarAngle = Math.PI * 0.47;
    const cam = ctx.mode?.cam || {};
    W.flyTo({ target: [t.x, t.y, t.z], dist: ctx.ist ? d : Math.min(d, 9000), tilt: ctx.ist ? 50 : cam.tilt ?? 52, heading: ctx.ist ? 8 : cam.heading ?? 18, dur: 1.8 });
    if (labels.dmaNames) setLabels([]);
  }
  refresh(true);
}
function stepView(dt) {
  const k = Math.min(dt * 3, 1), two = ctx.view === '2b';
  if (!FILM.active) B.uni.uGrow.value += ((two ? 0.02 : 1) - B.uni.uGrow.value) * k;
  ctx.lift = (ctx.lift || 0) + ((two ? PIPE_DEPTH + 1.5 : 0) - (ctx.lift || 0)) * k; NW.setLift(ctx.lift); fx.position.y = ctx.lift;
  dmaLines.material.opacity += ((two ? 0.8 : 0) - dmaLines.material.opacity) * k; dmaLines.visible = dmaLines.material.opacity > 0.02;
  if (two && !W.flying) W.controls.maxPolarAngle = 0.01;
}

// --- yenileme: kipin boyası, depolar, borular, panel
let lastQ = -1;
const SNAP = { a: null, b: null };
function refresh(force = false) {
  const m = ctx.mode; if (!m) return;
  const q = Math.floor(ctx.hour * 4);
  NW.setScenario(['off', 'on', 'pilot', 'solar'].includes(ctx.scen) ? ctx.scen : 'on');
  HOLO.set(HOLO_MODES.has(m.id) && !CU.active && !ctx.compare && !ctx.holoOff && ctx.view !== '2b', ['off', 'on', 'pilot', 'solar'].includes(ctx.scen) ? ctx.scen : 'on');
  if (force || q !== lastQ) {
    lastQ = q;
    const katPaint = (b, I) => { if (+I.p.tv <= 0) return m.paint(b, I); return hashB(b) < ctx.katilim ? (m.paint(b, I) || [66, 185, 221, 150]) : [70, 82, 90, 200]; };
    const usePaint = KAT_MODES.has(m.id) && ctx.katilim < 1 && D.katilim ? katPaint : m.paint;
    const fillScene = () => { B.paint(usePaint); const tf = m.tanks(); B.setTanks(typeof tf === 'function' ? tf : () => 1); };
    if (ctx.compare && m.cmp) {
      const keep = ctx.scen;
      ctx.scen = m.cmp[0]; fillScene(); NW.colorPipes(m.pipes); SNAP.a = B.snap(); SNAP.pa = NW.pipeSnap();
      ctx.scen = m.cmp[1]; fillScene(); NW.colorPipes(m.pipes); SNAP.b = B.snap(); SNAP.pb = NW.pipeSnap();
      ctx.scen = keep;
    } else { fillScene(); NW.colorPipes(m.pipes); }
    if (m.id === 'dolum' && !CU.active && (!FILM.active || ctx.filmDma)) dmaLabels();
    else if (m.id === 'dolum' && !CU.active && FILM.active && labels.length) setLabels([]);   // sunumda DMA etiketleri yalnız şebeke sahnesinde
    if (m.leak) paintLeak();
    if (force || !m.istanbul) $('#panel-kpis').innerHTML = m.kpis(ctx.scen);
    $('#panel-note').innerHTML = m.note || '';
  }
  const ch = m.chart();
  drawChart($('#chart'), ch, ctx.hour, $('#chart-legend'));
  drawChart($('#track-chart'), { ...ch, x: 24, months: false, series: ch.months ? [{ data: D.summary.scenarios.on.hourly.inflow_m3h, color: '#42B9DD' }] : ch.series, mini: true }, ctx.hour);
}

// --- saat
const PHASE = (h) => (h < 5 ? 'gece' : h < 7 ? 'şafak' : h < 11 ? 'sabah' : h < 15 ? 'öğle' : h < 19 ? 'ikindi' : h < 21 ? 'akşam' : 'gece');
function setHour(h) {
  ctx.hour = ((h % 24) + 24) % 24;
  const hh = Math.floor(ctx.hour), mm = Math.floor((ctx.hour % 1) * 60);
  $('#clock-time').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  $('#clock-phase').textContent = PHASE(ctx.hour);
  $('#hour').value = ctx.hour;
  W.setHour(ctx.hour);
}
$('#hour').addEventListener('input', (e) => { setHour(+e.target.value); refresh(); });
$('#play').onclick = () => togglePlay();
function togglePlay(v) { ctx.playing = v ?? !ctx.playing; $('#play').textContent = ctx.playing ? '❚❚' : '▶'; }
document.querySelectorAll('#speed button').forEach((b) => (b.onclick = () => { ctx.speed = +b.dataset.s; document.querySelectorAll('#speed button').forEach((x) => x.classList.toggle('on', x === b)); }));
$('#btn-xray').onclick = () => { setXray(!ctx.xray); };
$('#btn-2b').onclick = () => setView('2b');
$('#btn-3b').onclick = () => setView('3b');
// ilçe seçici: 3B zemin verisi üretilmiş ilçeler (scripts/ikiz3d_veri.py); seçince sayfa o ilçeyle açılır
$('#brand-sub').textContent = `${D.summary.name} · dijital ikiz`; document.title = `Sanal Baraj · ${D.summary.name} 3B Dijital İkiz`;
document.querySelector('#film-card .fk').textContent = `Sanal Baraj · ${D.summary.name}`;
(async () => {
  const sel = $('#bolge'); if (!sel) return;
  const idx = await fetch('../../data/ikiz3d_ilceler.json').then((r) => r.json()).catch(() => []);
  const list = idx.slice().sort((a, b) => (a.slug === 'bayrampasa' ? -1 : b.slug === 'bayrampasa' ? 1 : a.name.localeCompare(b.name, 'tr')));
  for (const i of list) sel.add(new Option(i.name, i.slug, false, i.slug === SLUG));
  sel.closest('.bolge').hidden = list.length < 2;
  sel.onchange = () => { const q = new URLSearchParams(location.search); q.set('bolge', sel.value); q.set('giris', '0'); if (ctx.view === '2b') q.set('gorunum', '2b'); else q.delete('gorunum'); location.search = '?' + q; };
})();
$('#btn-data').onclick = () => openData(D);

// --- 4B karşılaştırma: ekranın solu bugün, sağı Sanal Baraj; aynı kamera, aynı saat, zaman birlikte akar
function setCompare(v) {
  const m = ctx.mode; v = !!v && !!m?.cmp;
  if (v) exitClose(false);
  ctx.compare = v; $('#btn-cmp').classList.toggle('on', v); $('#split').hidden = !v;
  if (v) {
    const lab = (id) => (m.scens.find((x) => x.id === id) || {}).label || id;
    $('#split-a').textContent = lab(m.cmp[0]); $('#split-b').textContent = lab(m.cmp[1]);
    ctx.scen = m.cmp[1]; renderScens();
  }
  W.resize(); refresh(true);
}
$('#btn-cmp').onclick = () => setCompare(!ctx.compare);
function renderCompare() {
  const r = W.renderer, w = innerWidth, h = innerHeight, cam = W.camera;
  cam.aspect = w / 2 / h; cam.updateProjectionMatrix();
  r.setScissorTest(true);
  for (const [k, x] of [['a', 0], ['b', w / 2]]) {
    if (SNAP[k]) { B.use(SNAP[k]); NW.usePipes(SNAP['p' + k]); }
    r.setViewport(x, 0, w / 2, h); r.setScissor(x, 0, w / 2, h); r.render(W.scene, cam);
  }
  r.setScissorTest(false); r.setViewport(0, 0, w, h);
}

// --- sunum turu: fikirler sırayla, saat akarken (T ya da Tur düğmesi; herhangi bir tıklama turu durdurmaz, Esc durdurur)
// --- anlatıcılı sunum turu (T): her adımda kip, saat, alt yazı; istenirse ikiz alt yazıyı sesle okur.
// Alt yazılardaki bütün rakamlar simülasyon özetinden hesaplanır.
const nfT = (v, d = 0) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
function tourSteps() {
  const S = D.summary, c = S.comparison, sc = S.scenarios, K = D.katilim, half = K?.find((r) => r.participation === 0.5);
  const save = c.leak_m3.off - c.leak_m3.pilot + S.gray.with_rain_rain_m3_y / 365 + S.gray.with_rain_gray_m3_y / 365;
  const L = S.leak.metrics.dense, O = S.outage, Q = S.quake;
  return [
    { m: 'bilanco', h: 13, d: 11, t: `${S.name} günde ${nfT(S.calibration.official_daily_m3)} m³ su tüketiyor. Şebekeye verilen suyun ${nfT(c.leak_m3.off)} m³ kadarı yolda kaçıyor.` },
    { m: 'dolum', sc: 'off', h: 6.5, d: 11, play: true, close: false, t: `Bugün sabah sekizde ${nfT(S.counts.smart_tanks)} bina deposu aynı anda şebekeden su çekiyor. Tepe yükü saatte ${nfT(sc.off.daily.peak_inflow_m3h)} m³.` },
    { m: 'dolum', sc: 'on', h: 0.5, d: 15, play: true, t: `Sanal Baraj bu depoları tek bir rezervuar gibi yönetiyor. Depolar gece doluyor, sabah tepesi yüzde ${nfT(Math.abs(c.peak_inflow_m3h.pct), 1)} düşüyor.` },
    ...(half ? [{ m: 'dolum', sc: 'on', h: 8, d: 13, kat: true, close: false, t: `Herkesin kiti takması gerekmiyor. Binaların yarısı taktığında tepe yükündeki azalma yüzde ${nfT(Math.abs(half.peak_pct), 1)} oluyor.` }] : []),
    { m: 'gunes', sc: 'solar', h: 9, d: 13, play: true, t: `Öğlen güneş bolken elektrik fiyatı ${nfT(Math.min(...S.solar.price_tl_mwh))} TL/MWh seviyesine iniyor. Depolar bu saatlerde doluyor, pompa faturası yüzde ${nfT(100 * (1 - S.solar.ptf_tl.solar / S.solar.ptf_tl.off), 1)} azalıyor.` },
    { m: 'basinc', sc: 'pilot', h: 3, d: 13, t: `Gece basıncı gereksiz yüksek kalan bölgelere ${S.pilot.prvs} basınç düşürücü vana. Kaçak günde ${nfT(c.leak_m3.off - c.leak_m3.pilot)} m³ azalıyor.` },
    { m: 'sizinti', sc: 'dense', h: 3, d: 13, t: `Gece üçte bina girişlerindeki ${L ? S.leak.sensors.dense : ''} sensör yeni bir sızıntıyı yakalıyor. Ekibin tarayacağı boru ${nfT(L.search_m / 1000, 1)} km kalıyor.` },
    { m: 'kesinti', sc: 'on', h: 9, d: 15, play: true, t: `${O.dma} bölgesinde planlı kesinti. Depolu binalar susuz kalmıyor; su dönünce en düşük basınç ${nfT(O.on.daily.min_pressure_after, 1)} m, bugün ise ${nfT(O.off.daily.min_pressure_after, 1)} m.` },
    { m: 'deprem', sc: 'on', h: 2.5, d: 15, play: true, t: `Gece üçte deprem. Kırık borulardan kirli su giriyor; akıllı kit depoları mühürlüyor. Gün sonunda binalarda ${nfT(Q.on.daily.clean_m3_end)} m³ temiz su kalıyor.` },
    { m: 'yagmur', sc: 'e2', h: 9, d: 14, play: true, t: `${nfT(S.rain.events.at(-1).mm, 1)} mm sağanakta akıllı yağmur depoları önceden boşalıp ${nfT(S.rain.events.at(-1).smart_m3)} m³ suyu tutuyor; klasik depolar yalnız ${nfT(S.rain.events.at(-1).passive_m3)} m³.` },
    { m: 'gri', h: 7, d: 13, play: true, t: `Duş suyu arıtılıp tuvalete gidiyor. ${ek(S.name, 'de')} günde ${nfT(S.gray.alone_m3_d)} m³ içme suyu tuvalete gitmiyor.` },
    { m: 'enerji', h: 6, d: 12, play: true, t: `Şebekede boşa giden basınç enerjiye dönüşüyor: bina girişlerindeki mini türbinler günde ${nfT(S.energy.turbine_kwh_d)} kWh üretiyor.` },
    { m: 'bilanco', h: 13, d: 14, close: false, t: `Toplamda günde ${nfT(save)} m³, yılda ${nfT(save * 365 / 1e6, 2)} milyon m³ içme suyu şebekeden çekilmiyor. Yeni bir baraj kurmadan: Sanal Baraj.` },
  ];
}
let tour = null, tourVoice = true, tourList = null, tourIdx = 0, tourPaused = false;
ctx.tourTexts = () => tourSteps().map((x) => x.t);
function startTour(from = 0) {
  stopTour(); tourList = tourSteps(); tourIdx = from; tourPaused = false;
  document.body.classList.add('tour'); $('#btn-tour').classList.add('on'); ctx.music?.start();
  ctx.userActed = true; tourStep();
}
function tourStep() {
  if (tourIdx >= tourList.length) return stopTour();
  const st = tourList[tourIdx++], tok = {}, n = tourIdx;
  tour = tok; tourPaused = false; tourUi();
  setMode(st.m, { scen: st.sc, hour: st.h, noClose: st.close === false || st.kat });
  togglePlay(!!st.play); ctx.speed = 1;
  $('#caption').textContent = st.t; $('#caption').hidden = false; $('#caption').classList.remove('in'); void $('#caption').offsetWidth; $('#caption').classList.add('in');
  $('#caption-n').textContent = `${n} / ${tourList.length}`;
  if (st.kat && D.katilim) { setXray(true); D.katilim.forEach((r, k) => setTimeout(() => { if (tour !== tok) return; ctx.katilim = r.participation; renderKat(); refresh(true); }, 900 + k * 1700)); }
  let spoke = !tourVoice, timed = false;
  const next = () => { if (tour !== tok || tok.sent || !(spoke && timed)) return; tok.sent = true; if (st.kat) ctx.katilim = 1; tok.t = setTimeout(tourStep, 900); };
  tok.t = setTimeout(() => { timed = true; next(); }, st.d * 1000);
  if (tourVoice && ctx.speak) { setTimeout(() => { if (tour === tok) ctx.speak(st.t, () => { spoke = true; next(); }); }, 700); setTimeout(() => { spoke = true; next(); }, (st.d + 14) * 1000); }
}
// tur denetimi: önceki/sonraki adım, durdur/devam (devamda adım baştan)
function tourGoto(k) {
  if (!tourList) return;
  if (tour) clearTimeout(tour.t); ctx.stopVoice?.();
  tourIdx = Math.max(0, Math.min(tourList.length - 1, k)); tourStep();
}
function tourPause(v) {
  if (!tourList) return;
  const want = v ?? !tourPaused; if (want === tourPaused) return;
  if (want) { if (tour) clearTimeout(tour.t); tour = { paused: true }; tourPaused = true; ctx.stopVoice?.(); togglePlay(false); tourUi(); }
  else tourGoto(tourIdx - 1);
}
function tourUi() { const b = $('#tour-play'); if (b) b.textContent = tourPaused ? '▶' : '❚❚'; document.body.classList.toggle('tour-paused', tourPaused); }
function stopTour() { if (tour) clearTimeout(tour.t); tour = null; tourList = null; tourPaused = false; document.body.classList.remove('tour', 'tour-paused'); $('#btn-tour').classList.remove('on'); $('#caption').hidden = true; ctx.stopVoice?.(); ctx.music?.stop(); }
$('#tour-prev').onclick = () => tourGoto(tourIdx - 2);
$('#tour-next').onclick = () => (tourIdx >= tourList.length ? stopTour() : tourGoto(tourIdx));
$('#tour-play').onclick = () => tourPause();
$('#tour-exit').onclick = () => stopTour();
$('#btn-voice').onclick = () => { tourVoice = !tourVoice; ctx.FILM?.setVoice(tourVoice); $('#btn-voice').classList.toggle('on', tourVoice); $('#btn-voice').textContent = tourVoice ? '🔊 Anlatım' : '🔇 Anlatım'; if (!tourVoice) ctx.stopVoice?.(); };
$('#btn-tour').onclick = () => (tourList ? stopTour() : startTour());
$('#drawer-close').onclick = () => ($('#drawer').hidden = true);
$('#drawer').onclick = (e) => { if (e.target.id === 'drawer') $('#drawer').hidden = true; };

function ripple(color) {
  const el = document.createElement('div'); el.className = 'ripple'; el.style.setProperty('--rc', color); document.body.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}
function toast(msg) { const el = document.createElement('div'); el.className = 'toast glass'; el.textContent = msg; document.body.appendChild(el); setTimeout(() => el.remove(), 5000); }

// --- bina kartı (tıkla)
const ray = new THREE.Raycaster();
let down = null;
W.renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
W.renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), W.camera);
  const hit = ray.intersectObject(B.mesh)[0];
  if (!hit) { $('#inspector').hidden = true; return; }
  const bid = B.mesh.geometry.attributes.bid.getX(hit.face.a);
  inspect(bid);
});
const TYPE = { yes: 'Konut', apartments: 'Apartman', house: 'Ev', residential: 'Konut', mosque: 'Cami', school: 'Okul', commercial: 'Ticari', retail: 'Mağaza', industrial: 'Sanayi', office: 'Ofis' };
function inspect(bid) {
  const I = B.info[bid], p = I.p, el = $('#inspector'); el.hidden = false;
  const lv = Array.from({ length: 24 }, (_, h) => (p['l' + h] != null ? +p['l' + h] : null));
  el.innerHTML = `<button class="x" aria-label="Kapat">×</button>
    <h3>${TYPE[p.t] || p.t} · ${p.fl} kat</h3><div class="sub">Bina #${bid + 1} · DMA-${String(p.dma).padStart(2, '0')} · zemin kotu ${Math.round(I.base)} m</div>
    <dl><dt>Nüfus</dt><dd>${(+p.kisi).toLocaleString('tr-TR')} kişi</dd><dt>Günlük tüketim</dt><dd>${(+p.q).toLocaleString('tr-TR')} m³</dd>
    <dt>Su deposu</dt><dd>${+p.tv > 0 ? (+p.tv).toLocaleString('tr-TR') + ' m³' : 'yok'}</dd><dt>Akıllı kit</dt><dd>${+p.sm ? 'var' : 'yok'}</dd>
    ${p.hb != null ? `<dt>Hidrofor basma yüksekliği</dt><dd>${p.hb} m</dd>` : ''}${p.et != null ? `<dt>Türbin gücü</dt><dd>${p.et} W</dd>` : ''}
    <dt>Gri su potansiyeli</dt><dd>${(+p.kisi > 0 ? +p.q * D.summary.gray.toilet_share : 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m³/gün</dd></dl>
    ${lv[0] != null ? '<canvas id="insp-c"></canvas>' : ''}`;
  el.querySelector('.x').onclick = () => (el.hidden = true);
  if (lv[0] != null) drawChart(el.querySelector('#insp-c'), { x: 24, series: [{ data: lv, color: '#42B9DD', label: 'Depo doluluğu (%)' }], unit: '%', mini: false, max: 100 }, ctx.hour);
}

// --- klavye
// kip listesi marka kutusunun hemen altından başlasın (kutu yazı tipine ve satır sayısına göre uzayabilir)
function placeModes() { const b = $('#brand').getBoundingClientRect(), m = $('#modes'); if (!b.height) return; const top = Math.round(b.bottom + 10); m.style.top = top + 'px'; m.style.maxHeight = `calc(100vh - ${top}px - 120px)`; }
addEventListener('resize', placeModes); document.fonts?.ready.then(placeModes); setTimeout(placeModes, 300);
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (FILM.active) {   // film sırasında: boşluk durdur/devam, oklar bir sahne geri/ileri. Esc filmi kapatmaz (tam ekrandan çıkar).
    if (e.key === ' ') { e.preventDefault(); return FILM.pause(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); return FILM.prev(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); return FILM.next(); }
    return;
  }
  if (tourList) {   // tur sırasında da aynı tuşlar
    if (e.key === ' ') { e.preventDefault(); return tourPause(); }
    if (e.key === 'ArrowLeft') return tourGoto(tourIdx - 2);
    if (e.key === 'ArrowRight') return (tourIdx >= tourList.length ? stopTour() : tourGoto(tourIdx));
    if (e.key === 'Escape') return;   // Esc turu kapatmaz; çıkış düğmesiyle
  }
  const m = MODES.find((x) => x.key === e.key); if (m) return setMode(m.id);
  if (e.key === 'x' || e.key === 'X') setXray(!ctx.xray);
  else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
  else if (e.key === 'v' || e.key === 'V') openData(D);
  else if (e.key === 'ArrowRight') { setHour(ctx.hour + 1); refresh(); }
  else if (e.key === 'ArrowLeft') { setHour(ctx.hour - 1); refresh(); }
  else if (e.key === 'Escape') { $('#drawer').hidden = true; $('#inspector').hidden = true; stopTour(); FILM.stop(); exitClose(); }
  else if (e.key === 'z' || e.key === 'Z') (CU.active ? exitClose() : enterClose());
  else if (e.key === 't' || e.key === 'T') (tourList ? stopTour() : startTour());
  else if (e.key === 'k' || e.key === 'K') setCompare(!ctx.compare);
  else if (e.key === 'h' || e.key === 'H') setView(ctx.view === '2b' ? '3b' : '2b');
  else if (e.key === 'u' || e.key === 'U') location.href = 'urun.html';
  else if (e.key === 'f' || e.key === 'F') (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  else if (e.key === 'm' || e.key === 'M') $('#talk-mic').click();
});

// Konuşan Su'nun kullandığı arayüz
ctx.api = { toast: (m) => toast(m), setView: (v) => setView(v), startVitrin: () => startVitrin(), setKatilim: (p) => { ctx.katilim = p; renderKat(); refresh(true); }, enterClose, exitClose, setCompare, startTour, stopTour, setMode, setScen, setHour: (h) => { setHour(h); refresh(); }, play: (v) => togglePlay(v), setXray, flyTo: W.flyTo, modes: MODES, toV, inspect };
const FILM = createFilm(ctx); ctx.FILM = FILM; ctx.api.film = (id) => FILM.play(id);
$('#film-close').onclick = () => FILM.leave();
$('#close-back').onclick = () => exitClose();
$('#ist-back').onclick = () => setMode(istFrom && istFrom !== 'istanbul' ? istFrom : 'bilanco');
$('#split-x').onclick = () => setCompare(false);
$('#film-play').onclick = () => FILM.pause();
$('#film-prev').onclick = () => FILM.prev();
$('#film-next').onclick = () => FILM.next();
$('#film-prog').onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); FILM.seek((e.clientX - r.left) / r.width); };
// sunum simülasyonu büyük projeksiyonda oynar: kalite düşürülmez (piksel oranı en çok 2, parlama açık, kendiliğinden hafifletme yok)
function sunumKalite() { W.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); W.resize(); W.enableBloom?.(); ctx.perfStage = 'bitti'; }
$('#btn-sunumfilm').onclick = () => { sunumKalite(); FILM.play('sunum'); };
FILM.preload();   // sunum simülasyonunun metni ve gömülü stüdyosu arka planda hazırlanır
initTalk(ctx);

// --- vitrin modu: 40 sn dokunulmazsa kamera dron gibi ilçenin çevresinde döner, kipler sırayla değişir
let lastInput = performance.now(), vitrin = null;
for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, () => { lastInput = performance.now(); if (vitrin && !GOMULU) stopVitrin(); }, true);
const VITRIN = ['bilanco', 'dolum', 'deprem', 'gunes', 'kesinti', 'yagmur'];
function startVitrin() {
  vitrin = { a: GOMULU ? 0.75 : Math.atan2(W.camera.position.x - ctx.center[0], W.camera.position.z - ctx.center[1]), k: 0, t: 0 };
  exitClose(false); setCompare(false); setMode(VITRIN[0], { noClose: true, keepCam: true }); togglePlay(true); ctx.speed = GOMULU ? 0.4 : 1;
  if (GOMULU) setHour(21.4);   // ana sayfadaki açılış görseliyle aynı kare: gece, aynı açı
  document.body.classList.add('vitrin');
}
function stopVitrin() { vitrin = null; document.body.classList.remove('vitrin'); }
function stepVitrin(dt) {
  vitrin.a += dt * 0.045; vitrin.t += dt;
  if (vitrin.t > 30) { vitrin.t = 0; vitrin.k = (vitrin.k + 1) % VITRIN.length; setMode(VITRIN[vitrin.k], { noClose: true, keepCam: true }); togglePlay(true); }
  // ana sayfada (gömülü) daha yakın ve alçak, sinematik tur; uygulamada geniş tur
  const R = GOMULU ? 4300 : 5200, cx = ctx.center[0], cz = ctx.center[1];
  const y = GOMULU ? 1900 + 250 * Math.sin((vitrin.a - 0.75) * 0.7) : 2600 + 500 * Math.sin(vitrin.a * 0.7);
  W.camera.position.set(cx + Math.sin(vitrin.a) * R, y, cz + Math.cos(vitrin.a) * R);
  if (GOMULU) W.controls.target.set(cx + 250, 40, cz - 300); else W.controls.target.set(cx, 40, cz);
}

// --- gömülü kip (?gomulu=1): ana sayfanın arka planı. Arayüz gizli, kamera dron turunda, zaman akar; ana sayfaya
// her yarım saniyede saat ve kip bildirilir (rakamları sayfa kendisi summary.json'dan hesaplar). ?kaydir=0.2 görüntüyü
// sağa kaydırır (soldaki yazıya yer açar). Ana sayfa ekrandan çıkınca {sb:'durdur'} ile çizim durur.
const QS = new URLSearchParams(location.search), GOMULU = QS.get('gomulu') === '1';
// ?ses=0: anlatım kapalı (filmler ve tur), ?yazi=0: alt yazılar kapalı. Sunum filminin ezber sonrası hâli: yalnız veri kalır.
if (QS.get('ses') === '0') { tourVoice = false; FILM.setVoice(false); $('#btn-voice').classList.remove('on'); $('#btn-voice').textContent = '🔇 Anlatım'; }
if (QS.get('yazi') === '0') document.body.classList.add('no-yazi');
if (GOMULU) {
  document.body.classList.add('gomulu');
  // ana sayfanın arka planı hafif çalışsın: tek piksel oranı, sade şehir hayatı, parlama/gölge yok, saniyede 30 kare
  W.renderer.setPixelRatio(1); W.resize(); LIFE.setLite(true); ctx.perfStage = 'bitti';
  const k = +QS.get('kaydir') || 0;
  const off = () => { const w = innerWidth, h = innerHeight; W.camera.setViewOffset(w, h, -w * k, 0, w, h); W.camera.updateProjectionMatrix(); };
  if (k) { off(); addEventListener('resize', off); }
  addEventListener('message', (e) => { if (e.source !== parent) return; if (e.data?.sb === 'durdur') ctx.paused = true; if (e.data?.sb === 'devam') ctx.paused = false; });
  setInterval(() => { if (!ctx.paused) parent.postMessage({ sb: 'ikiz', hour: ctx.hour, mode: ctx.mode?.id, title: ctx.mode?.title, scen: ctx.scen }, '*'); }, 500);
}
// ?film=dolum: o bölümün filmi; ses için bir tıklama gerekir (tarayıcı kuralı)
const FILM_Q = QS.get('film') ? 'sunum' : null;   // bütün film bağlantıları sunum simülasyonunu açar

// --- döngü
console.log('[yükleme] kip açılıyor', Math.round(performance.now()));
setHour(3);
setMode('bilanco'); togglePlay(true);   // zaman açılışta akar
if (QS.get('gorunum') === '2b') setTimeout(() => setView('2b'), 300);
console.log('[yükleme] kip açıldı', Math.round(performance.now()));
let last = performance.now();
function frame(now) {
  if (ctx.paused) { last = now; requestAnimationFrame(frame); return; }
  if (GOMULU && now - (ctx.lastDraw || 0) < 32) { requestAnimationFrame(frame); return; }
  ctx.lastDraw = now;
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  if (ctx.hide3d) { FILM.update(dt); requestAnimationFrame(frame); return; }   // sunum filminde stüdyo önde: ikiz çizilmez
  if (ctx.playing) { setHour(ctx.hour + dt * ctx.speed * 0.5); refresh(); }
  if (!vitrin && !tour && !FILM.active && !document.body.classList.contains('intro') && now - lastInput > 40000) startVitrin();
  FILM.update(dt); ctx.music?.step(dt); ctx.drawWave?.();
  if (vitrin) stepVitrin(dt);
  stepView(dt); W.stepFly(now); W.controls.update(); if (W.renderer.shadowMap.enabled) W.fitShadow();
  G.update(W.env, ctx.xray, CU.active); B.update(W.env, ctx.xray, now / 1000);
  NW.step(ctx.hour, dt);
  CU.update(dt * (ctx.playing ? 1 : 0.3), ctx.hour);
  HOLO.update(dt, ctx.hour); ENV.update(W.env, ctx.xray || ctx.ist); LIVE.update(dt); IST.update(dt);
  LIFE.update(W.env, dt * (ctx.playing ? 1 + ctx.speed : 1), ctx.hour, ctx.xray);
  if (rain.visible) stepRain(dt);
  if (ctx.mode?.leak && !CU.active) { leakT += dt; if (leakT > 4) { leakT = 0; leakEvent++; paintLeak(); } }
  // kalite yönetimi: açılıştan sonra 6 sn ölç. Yavaşsa (24 kare/sn altı) hafiflet; hızlıysa (50 üstü) parlama ve gölge aç,
  // sonra bir daha ölç: gölgeyle 30 altına düşerse gölgeyi geri kapat.
  if (ctx.perfStage !== 'bitti' && !document.body.classList.contains('intro') && window._f) {
    ctx.pf = ctx.pf || { n: 0, t: 0 }; ctx.pf.n++; ctx.pf.t += dt;
    if (ctx.pf.t > 6) {
      const fps = ctx.pf.n / ctx.pf.t; ctx.pf = null; console.log('[performans]', ctx.perfStage || 'ilk', fps.toFixed(1), 'kare/sn');
      const forced = new URLSearchParams(location.search).get('kalite');
      if (!ctx.perfStage) {
        if (fps < 24 && !forced) { W.renderer.setPixelRatio(1); W.resize(); LIFE.setLite(true); ENV.setLite(true); toast('Akıcılık için sahne hafifletildi'); ctx.perfStage = 'bitti'; }
        else if (fps > 50 && FILM_Q) { W.enableBloom(); ctx.perfStage = 'bitti'; }   // filmde şehir gölgesi yok: en pahalı iş, filmde fark edilmiyor
        else if (fps > 50) { W.enableBloom(); W.setShadows(true); ctx.perfStage = 'golge'; }
        else ctx.perfStage = 'bitti';
      } else if (ctx.perfStage === 'golge') { if (fps < 30 && forced !== 'yuksek') W.setShadows(false); ctx.perfStage = 'bitti'; }
    }
  }
  const r0 = performance.now(); if (ctx.compare) renderCompare(); else W.composer.render(); if (!window._f) { window._f = 1; console.log('[yükleme] ilk kare', Math.round(performance.now() - r0), 'ms'); setTimeout(firstFrame, 0); }
  placeLabels();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
$('#loading').classList.add('done');

function firstFrame() {
  if (GOMULU) { startVitrin(); parent.postMessage({ sb: 'hazir' }, '*'); return; }
  // ?kip=<kip>: o kiple aç (eski 2B arayüzden gelen bağlantılar da buraya çevrilir); ?tur=1: sunum turu düğmesi
  const KIP = QS.get('kip');
  if (KIP && MODES.find((m) => m.id === KIP)) setMode(KIP, { noClose: QS.get('gorunum') === '2b' });
  // başlat ekranı: büyük düğme ve altında "geç" (filmi ya da turu açmadan ikize geç)
  const overlay = (html, go) => {
    const b = document.createElement('button'); b.id = 'film-start'; b.innerHTML = html;
    const k = document.createElement('button'); k.id = 'film-skip'; k.textContent = 'Geç, dijital ikize git →';
    b.onclick = () => { b.remove(); k.remove(); go(); };
    k.onclick = () => { b.remove(); k.remove(); if (!KIP) setMode('bilanco'); };
    document.body.append(b, k); return b;
  };
  if (QS.get('tur') === '1') { overlay(`<span>▶</span><b>Sunum turu</b><small>Bütün fikirler sırayla · anlatımlı</small>`, () => startTour()); return; }
  if (FILM_Q && FILM.FILMS[FILM_Q]) {
    const lbl = () => `<span>▶</span><b>Sunum simülasyonu</b><small>${FILM.studioReady ? `Başlat · ${FILM.mmss(FILM.duration(FILM_Q))}` : 'Hazırlanıyor…'}</small>`;
    sunumKalite();
    const b = overlay(lbl(), () => FILM.play(FILM_Q));
    setTimeout(() => { if (b.isConnected) b.innerHTML = lbl(); }, 1500);   // ses süreleri yüklenince doğru süre
    if (FILM.FILMS[FILM_Q].studio) {   // sunum filmi: ürün stüdyosu arka planda hazırlanır, hazır olunca süre kesinleşir
      FILM.preload();
      const t = setInterval(() => { if (FILM.studioReady) { clearInterval(t); if (b.isConnected) b.innerHTML = lbl(); } }, 500);
    }
    return;
  }
  startIntro();
}

// --- sinematik açılış: uzaktan ilçeye süzülen kamera ve başlık (?giris=0 kapatır; tıklama atlatır)
function startIntro() {
  if (new URLSearchParams(location.search).get('giris') === '0' || ctx.userActed) return;
  const S = D.summary, cam = MODES[0].cam;
  $('#intro-s').textContent = `${S.name}'nın altındaki baraj · ${S.counts.smart_tanks.toLocaleString('tr-TR')} bina deposu · ${Math.round(S.tank_volume_m3).toLocaleString('tr-TR')} m³ su`;
  document.body.classList.add('intro'); $('#intro').hidden = false;
  setHour(6.2); W.setHour(6.2);
  W.camera.position.set(cam.target[0] - 9000, 6500, cam.target[2] + 12000); W.controls.target.set(...cam.target);
  W.flyTo({ ...cam, dur: 6.5 });
  let t0 = performance.now();
  const sunrise = () => { const k = Math.min((performance.now() - t0) / 6500, 1); setHour(6.2 + k * (13 - 6.2)); if (k < 1 && document.body.classList.contains('intro')) requestAnimationFrame(sunrise); else refresh(true); };
  requestAnimationFrame(sunrise);
  const end = () => { document.body.classList.remove('intro'); $('#intro').hidden = true; };
  setTimeout(end, 6600); addEventListener('pointerdown', end, { once: true });
}
