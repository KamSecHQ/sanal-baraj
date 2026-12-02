// Canlı göstergeler: zaman çizelgesinin üstünde beş sayaç (o saatin simülasyon değeri, yumuşak geçişle, 24 saatlik
// küçük eğri üstünde imleç) ve sol altta saat saat akan olay akışı. Bütün rakamlar summary.json'dan; elle rakam yok.
import { at } from './veri.js';

const $ = (s) => document.querySelector(s);
const nf = (v, d = 0) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const hh = (h) => `${String(Math.floor(((h % 24) + 24) % 24)).padStart(2, '0')}:00`;
const TARIFE = { gece: 'gece', gunduz: 'gündüz', puant: 'puant' };

export function createLive(ctx) {
  const S = ctx.D.summary, SC = S.scenarios, c = S.comparison;
  const scen = () => (SC[ctx.scen] ? ctx.scen : 'on');
  const H = () => SC[scen()].hourly;
  // günlük geri kazanım: kaçak azaltma (pilot) + yağmur + gri su (yıllık / 365), Su bilançosu ile aynı hesap
  const save = c.leak_m3.off - c.leak_m3.pilot + S.gray.with_rain_rain_m3_y / 365 + S.gray.with_rain_gray_m3_y / 365;
  const CH = [
    { id: 'in', l: 'Şebekeden giriş', u: 'm³/sa', arr: () => H().inflow_m3h, col: '#42B9DD' },
    { id: 'st', l: 'Bina depolarında', u: 'm³', arr: () => H().stored_m3, col: '#7FD8F2', trend: true },
    { id: 'kw', l: 'Pompa gücü', u: 'kW', arr: () => H().pump_kw, col: '#EBA43C', tariff: true },
    { id: 'lk', l: 'Şebekede kaçak', u: 'm³/sa', arr: () => H().leak_m3h, col: '#F25A43' },
    { id: 'sv', l: 'Bugün geri kazanılan', u: 'm³', arr: null, col: '#5CD19E' },
  ];
  const bar = document.createElement('div'); bar.id = 'live';
  bar.innerHTML = CH.map((x) => `<div class="lv glass" data-id="${x.id}" style="--lc:${x.col}"><div class="lt"><i></i><span>${x.l}</span></div>
    <div class="lvv"><b>–</b><small>${x.u}</small><em></em></div><canvas width="132" height="22"></canvas></div>`).join('');
  document.body.appendChild(bar);
  const feed = document.createElement('div'); feed.id = 'feed'; feed.className = 'glass';
  feed.innerHTML = '<div class="fh"><i></i>Canlı olaylar · simülasyon</div><ul></ul>';
  document.body.appendChild(feed);
  const ul = feed.querySelector('ul');
  const cur = {}; CH.forEach((x) => (cur[x.id] = null));

  function spark(cv, arr, hour, col) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height; g.clearRect(0, 0, w, h);
    if (!arr) { // birikim: gün boyunca doğrusal artış
      g.fillStyle = col + '33'; g.fillRect(0, 0, (w * (hour % 24)) / 24, h);
      g.fillStyle = col; g.fillRect((w * (hour % 24)) / 24 - 1, 0, 2, h); return;
    }
    let lo = Math.min(...arr), hi = Math.max(...arr); if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
    const y = (v) => h - 3 - ((v - lo) / (hi - lo)) * (h - 6);
    g.beginPath(); arr.forEach((v, i) => { const x = (i / 23) * w; i ? g.lineTo(x, y(v)) : g.moveTo(x, y(v)); });
    g.strokeStyle = col; g.globalAlpha = 0.55; g.lineWidth = 1.3; g.stroke(); g.globalAlpha = 1;
    g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fillStyle = col + '1f'; g.fill();
    const x = ((hour % 24) / 24) * w, v = at(arr, hour);
    g.fillStyle = col; g.beginPath(); g.arc(Math.min(x, w - 3), y(v), 2.6, 0, 7); g.fill();
  }

  let lastH = null, sparkT = 0;
  function events(h) {
    const out = [], A = H(), O = SC.off.hourly, p = (h + 23) % 24;
    const per = S.tariff.period[h], perP = S.tariff.period[p];
    if (per !== perP) out.push(['t', `${TARIFE[per][0].toUpperCase() + TARIFE[per].slice(1)} tarifesi başladı: kWh ${nf(S.tariff.tl_per_kwh[per], 1)} TL`]);
    const ds = A.stored_m3[h] - A.stored_m3[p];
    if (Math.abs(ds) > 50) out.push(ds > 0 ? ['w', `Depolar doluyor: son saatte +${nf(ds)} m³`] : ['o', `Depolar şebekeyi destekliyor: ${nf(-ds)} m³ suyu binalar kendi deposundan kullandı`]);
    if (scen() !== 'off') {
      const d = O.inflow_m3h[h] - A.inflow_m3h[h];
      if (d > 30) out.push(['g', `Tepe yükü tıraşlandı: giriş bugüne göre ${nf(d)} m³/sa az`]);
      else if (d < -30) out.push(['w', `Ucuz saatte dolum: giriş bugüne göre ${nf(-d)} m³/sa fazla`]);
    }
    const dm = S.dmas.map((x) => [x.name || `DMA-${String(x.id).padStart(2, '0')}`, (x[scen()] || x.on).inflow_m3h[h]]).sort((a, b) => b[1] - a[1])[0];
    if (dm) out.push(['i', `En çok su alan bölge ${dm[0]}: ${nf(dm[1])} m³/sa`]);
    out.push(['r', `Basınç ${nf(A.p_min[h], 1)}–${nf(A.p_max[h], 1)} m · kaçak ${nf(A.leak_m3h[h])} m³/sa`]);
    return out.slice(0, 3);
  }
  function push(h) {
    for (const [k, t] of events(h).reverse()) {
      const li = document.createElement('li'); li.className = 'in ' + k; li.innerHTML = `<span>${hh(h)}</span>${t}`;
      ul.prepend(li);
    }
    while (ul.children.length > 6) ul.lastChild.remove();
  }

  return {
    update(dt) {
      const hour = ctx.hour, h = Math.floor(((hour % 24) + 24) % 24);
      if (h !== lastH) { push(h); lastH = h; }
      sparkT += dt;
      const doSpark = sparkT > 0.25; if (doSpark) sparkT = 0;
      for (const x of CH) {
        const el = bar.querySelector(`[data-id="${x.id}"]`);
        const v = x.arr ? at(x.arr(), hour) : (save * (((hour % 24) + 24) % 24)) / 24;
        cur[x.id] = cur[x.id] == null ? v : cur[x.id] + (v - cur[x.id]) * Math.min(dt * 4, 1);
        el.querySelector('b').textContent = nf(cur[x.id]);
        if (doSpark) {
          spark(el.querySelector('canvas'), x.arr ? x.arr() : null, hour, x.col);
          const em = el.querySelector('em');
          if (x.trend) { const a = x.arr(), d = at(a, hour + 0.5) - at(a, hour - 0.5); em.textContent = d > 20 ? '▲' : d < -20 ? '▼' : '■'; em.className = d > 20 ? 'up' : d < -20 ? 'dn' : ''; }
          else if (x.tariff) { const per = S.tariff.period[h]; em.textContent = TARIFE[per]; em.className = per === 'puant' ? 'dn' : per === 'gece' ? 'up' : ''; }
          else if (x.id === 'sv') { em.textContent = `/ ${nf(save)}`; em.className = 'up'; }
        }
      }
    },
  };
}
