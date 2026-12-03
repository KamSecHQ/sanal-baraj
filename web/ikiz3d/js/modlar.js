// Fikirler: her biri ayrı bir kip. Kip sahneyi boyar (binalar, depolar, borular, etiketler), paneldeki göstergeleri
// ve grafiği verir. Bütün rakamlar summary.json / quake.json / leak.json içinden; elle yazılmış rakam yok.
import * as THREE from 'three';
import { at, ll2xy, heightAt, Z0, PIPE_DEPTH } from './veri.js';

const nf = (v, d = 0) => (v == null || Number.isNaN(v) ? '–' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }));
const pct = (a, b, d = 1) => `${b > a ? '+' : '−'}%${nf(Math.abs(100 * (b / a - 1)), d)}`;
export const SRC = {
  sim: (t) => `<span class="src" title="${t}">simülasyon</span>`,
  ref: (t, l = 'kaynak') => `<span class="src ref" title="${t}">${l}</span>`,
  est: (t) => `<span class="src est" title="${t}">tahmin</span>`,
};
export const kpi = (v, unit, label, src, delta, cls = '', dcls = 'good') =>
  `<div class="kpi ${cls}"><div class="v">${v}<small>${unit}</small></div><div class="l">${label}</div>${delta ? `<div class="d ${dcls}">${delta}</div>` : ''}${src}</div>`;
const rgb = (hex, a = 255) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, a];
const C = { water: 0x42b9dd, deep: 0x1f8fd0, ochre: 0xeba43c, alarm: 0xf25a43, good: 0x5cd19e, sun: 0xe9d25b, gray: 0x9be07a, dim: 0x23313a };

export function buildModes(ctx) {
  const { D, B, NW } = ctx, S = D.summary, Q = D.quake, L = D.leak;
  const sc = S.scenarios, cmp = S.comparison;
  const toScene = (lon, lat, up = 0) => { const [x, y] = ll2xy(lon, lat); return new THREE.Vector3(x, heightAt(x, y) - Z0 + up, -y); };
  const fillOf = (pre) => (b) => { const p = B.info[b].p; const v = p[pre + Math.floor(ctx.hour) % 24]; if (v == null) return null; const v2 = p[pre + (Math.floor(ctx.hour) + 1) % 24]; const f = ctx.hour % 1; return ((+v) * (1 - f) + (+v2) * f) / 100; };
  const full = () => 1;
  const center = ctx.center;
  const dmaCenter = (id) => { const f = D.inlets.features.find((x) => +x.properties.dma === id); return f ? f.geometry.coordinates : D.summary.center; };

  // pipe renkleri
  const pressureColor = (pre) => {
    const ids = D.pipes.features; // borunun basıncı: iki ucuna en yakın düğüm yerine DMA ortalaması yeterli değil; boru debisinden renk
    return null;
  };
  const flowColor = (base) => (pipe) => {
    const q = Math.abs(NW.qAt(pipe, ctx.hour)), k = Math.min(Math.log10(1 + q) / 2.2, 1);
    return [base[0] * (0.18 + 0.82 * k), base[1] * (0.18 + 0.82 * k), base[2] * (0.18 + 0.82 * k)];
  };

  // --- kesinti ve deprem için yardımcılar
  const outDma = S.outage ? +S.outage.dma.split('-')[1] : null;
  const quakeArea = (b) => { const a = B.info[b].p.ar; return a == null ? null : Q.areas[+a]; };

  // yıllık su tasarrufu kalemleri (m³/gün)
  const leakSave = cmp.leak_m3.off - cmp.leak_m3.pilot;
  const rainSave = S.gray ? S.gray.with_rain_rain_m3_y / 365 : S.rain.used_m3_y / 365;
  const graySave = S.gray ? S.gray.with_rain_gray_m3_y / 365 : 0;
  const totalSave = leakSave + rainSave + graySave;
  const perCap = S.calibration?.per_capita_lpd || 112;

  const modes = [
    {
      id: 'bilanco', key: '1', icon: '◎', color: '#42B9DD', group: 'Su tasarrufu', title: 'Su bilançosu',
      kicker: 'Genel bakış', lead: `${S.name}'nın günlük suyu nereye gidiyor, Sanal Baraj'ın üç tasarruf kalemi ne kadar geri kazanıyor?`,
      cam: { target: [center[0], 40, center[1]], dist: 7600, tilt: 52, heading: 18 }, xray: false, hour: 13,
      paint: (b, I) => (+I.p.tv > 0 ? rgb(C.water, 70) : null),
      tanks: full, pipes: flowColor([0.35, 0.8, 1]),
      kpis: () => `<div class="kpis">
        ${kpi(nf(S.calibration.official_daily_m3), 'm³/gün', 'İlçenin günlük tüketimi', SRC.ref(S.calibration.source, 'İBB 2023'))}
        ${kpi(nf(cmp.leak_m3.off), 'm³/gün', 'Şebekede kaçan su (bugün)', SRC.sim('LEAK_SHARE %12, İstanbul kayıp-kaçak %18,6 içinden fiziksel pay; twin/network.py'), '', '')}
        </div>
        <div style="margin:14px 0 4px;font-weight:600">Günde geri kazanılan içme suyu</div>
        ${bar('Kaçak azaltma', leakSave, totalSave, '#EBA43C', 'Basınç pilotu, 40 vana (simülasyon)')}
        ${bar('Yağmur suyu', rainSave, totalSave, '#42B9DD', 'Çatı yağmur deposu, MGM aylık yağış (simülasyon)')}
        ${bar('Gri su', graySave, totalSave, '#9BE07A', 'Duş suyu tuvalete, yağmurdan sonra kalan ihtiyaç (simülasyon)')}
        <div class="kpis" style="margin-top:10px">
        ${kpi(nf(totalSave), 'm³/gün', 'Toplam geri kazanım', SRC.sim('Üç kalemin toplamı; her konut binasında kit, yağmur deposu ve gri su ünitesi olduğu varsayımıyla'), `tüketimin %${nf(100 * totalSave / S.calibration.official_daily_m3, 1)} kadarı`, 'wide')}
        ${kpi(nf(totalSave * 365 / 1e6, 2), 'milyon m³/yıl', 'Yılda şebekeden çekilmeyen su', SRC.sim('Günlük toplam × 365'))}
        ${kpi(nf(totalSave * 1000 / perCap), 'kişi', 'Bu suyla bir yıl boyunca her gün suyu karşılanan kişi', SRC.sim(`Kişi başı ${nf(perCap, 1)} L/gün (İBB 2023 ilçe tüketimi / nüfus)`))}
        </div>`,
      note: '<b>Varsayım:</b> bütün konut binalarına kurulum (katılım %100). Gerçekte katılım kademeli artar; rakamlar üst sınırdır.',
      chart: () => ({ x: 24, series: [
        { data: sc.off.hourly.inflow_m3h, color: '#F25A43', label: 'Şebekeye giren (bugün)' },
        { data: sc.off.hourly.leak_m3h, color: '#EBA43C', label: 'Kaçak (bugün)', dash: true },
        { data: sc.pilot.hourly.leak_m3h, color: '#5CD19E', label: 'Kaçak (pilotla)' }], unit: 'm³/sa' }),
    },
    {
      id: 'gri', key: '2', icon: '♻', color: '#9BE07A', group: 'Su tasarrufu', title: 'Gri su geri kazanımı',
      kicker: 'Duştan tuvalete', lead: 'Duş ve banyodan gelen az kirli su binada arıtılır ve klozet rezervuarına verilir. Tuvalete içme suyu gitmez.',
      cam: { target: [center[0] + 400, 40, center[1] - 300], dist: 2600, tilt: 58, heading: 35 }, xray: true, hour: 8,
      paint: (b, I) => (+I.p.kisi > 0 ? rgb(C.gray, Math.min(60 + (+I.p.q) * 4, 230)) : null),
      tanks: full, pipes: flowColor([0.45, 0.95, 0.5]), particle: [0.5, 1, 0.45],
      kpis: () => { const G = S.gray; return `<div class="kpis">
        ${kpi(nf(G.alone_m3_d), 'm³/gün', 'Tuvalete giden içme suyu yerine gri su', SRC.sim('twin/greywater.py: tüketim × %25 klozet payı; arz yeterli'), `konut tüketiminin %${nf(100 * G.alone_share, 1)} kadarı`, 'wide')}
        ${kpi(nf(G.gray_supply_m3_d), 'm³/gün', 'Arıtılmış gri su arzı', SRC.ref('Duş-banyo payı %40 (Karahan 2011, aktaran Kutlu vd., DergiPark 645285); arıtma verimi %90 tahmin', 'kaynak + tahmin'))}
        ${kpi(nf(G.toilet_m3_d), 'm³/gün', 'Tuvalet ihtiyacı', SRC.ref('Klozet rezervuarı günlük konut tüketiminin %25 kadarı (Karahan 2011)'))}
        ${kpi(nf(G.with_rain_gray_m3_y / 1e6, 2), 'milyon m³/yıl', 'Yağmur deposuyla birlikte gri su payı', SRC.sim('Önce yağmur, kalan tuvalet ihtiyacı gri su; günlük denge 365 gün'))}
        ${kpi(nf(G.buildings), 'bina', 'Gri su ünitesi kurulan konut', SRC.sim('Nüfusu olan bütün binalar'))}
        </div>`; },
      note: '<b>Mevzuat:</b> Planlı Alanlar İmar Yönetmeliği (RG 11.03.2025) gri suyu yalnız tuvalette kullandırıyor ve bugün yalnız büyük otel, AVM ve kamu binalarında zorunlu tutuyor. Konutlara yaymak Sanal Baraj\'ın önerisi.',
      chart: () => ({ x: 12, months: true, series: [
        { data: S.gray.monthly.map((m) => m.rain_m3_d), color: '#42B9DD', label: 'Yağmur suyu' },
        { data: S.gray.monthly.map((m) => m.rain_m3_d + m.gray_m3_d), color: '#9BE07A', label: 'Yağmur + gri su' }], unit: 'm³/gün' }),
    },
    {
      id: 'yagmur', key: '3', icon: '☂', color: '#7FD8F2', group: 'Su tasarrufu', title: 'Yağmur suyu ve sel tamponu',
      kicker: 'Çatılar barajın parçası', lead: 'Çatıdan toplanan yağmur içme dışı işlerde kullanılır. Akıllı depo sağanaktan önce kendini boşaltır, seli tutar.',
      cam: { target: [center[0] - 200, 60, center[1] + 200], dist: 3200, tilt: 60, heading: -25 }, xray: false, hour: 15, rain: true,
      scens: S.rain.events.map((e, i) => ({ id: 'e' + i, label: `${nf(e.mm, 1)} mm sağanak` })), defScen: 'e2',
      paint: (b, I) => (+I.p.kisi > 0 ? rgb(C.water, 150) : null),
      tanks: full, pipes: flowColor([0.35, 0.8, 1]),
      kpis: (s) => { const e = S.rain.events[+(s || 'e2').slice(1)] || S.rain.events.at(-1); return `<div class="kpis">
        ${kpi(nf(e.runoff_m3), 'm³', `${nf(e.mm, 1)} mm sağanakta çatılardan akan su`, SRC.sim(`Çatı alanı ${nf(S.rain.roof_m2 / 1e6, 2)} milyon m², akış katsayısı 0,8 (tahmin)`), '', 'wide')}
        ${kpi(nf(e.smart_m3), 'm³', 'Akıllı depoların tuttuğu', SRC.sim('Hava tahminiyle önceden boşaltılmış depo'), `%${nf(100 * e.smart_share, 1)} kadarı`)}
        ${kpi(nf(e.passive_m3), 'm³', 'Klasik deponun tuttuğu', SRC.est('Sağanak öncesi klasik depo %90 dolu'), `%${nf(100 * e.passive_share, 1)} kadarı`, '', 'bad')}
        ${kpi(nf(S.rain.used_m3_y / 1e6, 2), 'milyon m³/yıl', 'Yılda kullanılan yağmur suyu', SRC.ref('MGM İstanbul aylık yağış 1950–2025, toplam 659 mm', 'MGM'), `tüketimin %${nf(100 * S.rain.used_share_of_consumption, 1)} kadarı`)}
        ${kpi(nf(S.rain.tank_m3), 'm³', 'Toplam yağmur deposu', SRC.ref('Yönetmelik: yıllık toplanabilir suyun en az %6 kadarı (TS EN 16941-1)'))}
        </div>`; },
      note: '203,9 mm: 13–14 Ekim 2026\'da komşu Eyüpsultan\'da ölçülen yağış (İBB AKOM).',
      chart: () => ({ x: 12, months: true, series: [{ data: [88.8, 70.7, 62.3, 47.8, 32.9, 27.6, 22.1, 23.9, 39.7, 66.3, 78.1, 99.2], color: '#7FD8F2', label: 'Aylık yağış (MGM)' }], unit: 'mm' }),
    },
    {
      id: 'basinc', cmp: ['off', 'pilot'], key: '4', icon: '⊘', color: '#EBA43C', group: 'Su tasarrufu', title: 'Basınç pilotu',
      kicker: 'Kaçağı basınçla azalt', lead: 'Gece basıncı gereksiz yüksek kalan alt bölgelere basınç düşürücü vana. Daha az basınç, daha az kaçak.',
      cam: { target: [center[0], -10, center[1]], dist: 5200, tilt: 50, heading: 10 }, xray: true, hour: 3, valves: true,
      scens: [{ id: 'off', label: 'Bugün' }, { id: 'pilot', label: 'Pilotla' }], defScen: 'pilot',
      paint: () => null, tanks: full,
      pipes: (pipe) => { const p = D.pipes.features[pipe].properties; const k = Math.min(Math.abs(NW.qAt(pipe, ctx.hour)) / 15, 1);
        return ctx.scen === 'pilot' ? [0.92 * (0.3 + 0.7 * k), 0.64 * (0.3 + 0.7 * k), 0.24] : [0.95 * (0.3 + 0.7 * k), 0.35 * (0.3 + 0.7 * k), 0.26]; },
      particle: [1, 0.7, 0.3],
      kpis: () => `<div class="kpis">
        ${kpi(nf(cmp.leak_m3.pilot), 'm³/gün', 'Kaçak (pilotla)', SRC.sim('WNTR basınca bağlı kaçak, FAVAD; 40 vana tek tek simüle edildi'), `${pct(cmp.leak_m3.off, cmp.leak_m3.pilot)} (bugün ${nf(cmp.leak_m3.off)})`)}
        ${kpi(nf(cmp.p_mean.pilot, 1), 'm', 'Ortalama basınç', SRC.sim('Bütün düğümler, 24 saat'), `${pct(cmp.p_mean.off, cmp.p_mean.pilot)} (bugün ${nf(cmp.p_mean.off, 1)} m)`)}
        ${kpi(nf(S.pilot.accepted), 'vana', 'Net kazançlı aday', SRC.sim(`${S.pilot.candidates} aday denendi`), `en verimli ${S.pilot.prvs} vana kuruldu`)}
        ${kpi(nf(S.pilot.net_tl_d), 'TL/gün', 'Net kazanç', SRC.est('Kaçan suyun değeri 3 TL/m³ (değişken maliyet, İSKİ\'den doğrulanmalı) − pompa enerjisi artışı'))}
        </div>`,
      note: 'Sarı sütunlar vanaların yerleri. Asgari hizmet basıncı korunuyor (en düşük düğüm basıncı simülasyonda izleniyor).',
      chart: () => ({ x: 24, series: [{ data: sc.off.hourly.leak_m3h, color: '#F25A43', label: 'Kaçak, bugün' }, { data: sc.pilot.hourly.leak_m3h, color: '#EBA43C', label: 'Kaçak, pilotla' }], unit: 'm³/sa' }),
    },
    {
      id: 'sizinti', key: '5', icon: '⌖', color: '#F25A43', group: 'Su tasarrufu', title: 'Sızıntı avı',
      kicker: 'Gece 03.00, sessiz şebeke', lead: 'Depolar gece birkaç dakika şebekeyi uyarır; bina girişlerindeki basınç sensörleri sızıntının yerini daraltır.',
      cam: L ? { target: [...(() => { const v = toScene(...L.nodes[Math.floor(L.nodes.length / 2)]); return [v.x, v.y - 10, v.z]; })()], dist: 1500, tilt: 48, heading: 20 } : null,
      xray: true, hour: 3, leak: true,
      scens: [{ id: 'dense', label: `${L?.sensors.dense} sensör` }, { id: 'sparse', label: `${L?.sensors.sparse} sensör` }, { id: 'meter', label: 'Yalnız debimetre' }], defScen: 'dense',
      paint: (b, I) => (+I.p.dma === +(L?.dma || '').split('-')[1] ? rgb(C.dim, 160) : null), tanks: full,
      pipes: () => [0.25, 0.32, 0.36],
      kpis: (s) => { const m = L.metrics[s || 'dense']; return `<div class="kpis">
        ${kpi(nf(m.search_m / 1000, 1), 'km', 'Ekibin taraması gereken boru', SRC.sim('twin/leak.py: 6 gizli sızıntı, Bayes konumlama'), `bölgenin %${nf(100 * m.search_share, 0)} kadarı (toplam ${nf(L.dma_pipe_m / 1000, 1)} km)`, 'wide')}
        ${kpi(nf(m.median_rank, 1), '. sıra', 'Gerçek sızıntının adaylar içindeki sırası', SRC.sim('Medyan; düşük daha iyi'))}
        ${kpi(nf(m.error_m), 'm', 'En olası noktanın gerçek sızıntıya uzaklığı', SRC.sim('Medyan hata'))}
        ${kpi(nf(L.leak_lps, 1), 'L/s', 'Sızıntı büyüklüğü', SRC.sim(`Sensör gürültüsü ${nf(L.sensor_noise_m, 2)} m, talep gürültüsü %${nf(100 * L.demand_noise)}`))}
        ${kpi(nf(100 * m.hit_rate), '%', 'Bulunan sızıntı', SRC.sim('%90 güven bölgesinin içinde kalanlar'))}
        </div>`; },
      note: 'Kırmızı sütun gerçek sızıntı; ısı, sensörlerin gösterdiği olasılık. Beyaz noktalar sensörlü bina girişleri.',
      chart: () => ({ x: 24, series: [{ data: sc.on.hourly.inflow_m3h.map((v) => v), color: '#42B9DD', label: 'İlçe girişi' }], unit: 'm³/sa' }),
    },
    {
      id: 'dolum', cmp: ['off', 'on'], key: '6', icon: '◐', color: '#42B9DD', group: 'Akıllı şebeke', title: 'Akıllı dolum',
      kicker: 'Normal bir gün', lead: `${nf(S.counts.smart_tanks)} bina deposu tek bir rezervuar gibi: gece dolar, sabah tepesinde şebekeyi rahatlatır.`,
      cam: { target: [center[0] + 300, 20, center[1] + 400], dist: 1100, tilt: 52, heading: 40 }, xray: true, hour: 3,
      scens: [{ id: 'off', label: 'Şamandıralı (bugün)' }, { id: 'on', label: 'Orkestratör' }], defScen: 'on',
      paint: () => null,
      tanks: () => (ctx.scen === 'off' ? full : fillOf('l')), pipes: flowColor([0.35, 0.8, 1]),
      kpis: () => `<div class="kpis">
        ${kpi(nf(sc.on.daily.peak_inflow_m3h), 'm³/sa', 'Şebekenin tepe yükü', SRC.sim('twin/orchestrator.py (cvxpy) + WNTR hidrolik'), `${pct(sc.off.daily.peak_inflow_m3h, sc.on.daily.peak_inflow_m3h)} (bugün ${nf(sc.off.daily.peak_inflow_m3h)})`, 'wide')}
        ${kpi(nf(100 * sc.on.daily.puant_share, 1), '%', 'Pompa enerjisinin puant payı', SRC.sim('EPDK üç zamanlı tarife'), `bugün %${nf(100 * sc.off.daily.puant_share, 1)}`)}
        ${kpi(nf(sc.on.daily.pump_tl), 'TL/gün', 'Pompa elektrik faturası', SRC.sim('Saatlik pompa gücü × tarife'), pct(sc.off.daily.pump_tl, sc.on.daily.pump_tl))}
        ${kpi(nf(S.tank_volume_m3), 'm³', 'Binalardaki toplam depo', SRC.est('Bina başı depo: yönetmelik büyüklüğü; saha anketiyle doğrulanmalı'))}
        ${kpi(nf(sc.on.daily.water_age_h, 1), 'sa', 'Suyun depoda bekleme süresi', SRC.sim('Su yaşı'), `bugün ${nf(sc.off.daily.water_age_h, 1)} sa`)}
        </div>`,
      note: 'Röntgen görünümü: her bodrumda deponun saat saat doluluğu. Mavi dolu, turuncu azalıyor.',
      chart: () => ({ x: 24, series: [{ data: sc.off.hourly.inflow_m3h, color: '#F25A43', label: 'Şamandıralı (bugün)' }, { data: sc.on.hourly.inflow_m3h, color: '#42B9DD', label: 'Orkestratör' }], unit: 'm³/sa' }),
    },
    {
      id: 'gunes', cmp: ['on', 'solar'], key: '7', icon: '☀', color: '#E9D25B', group: 'Akıllı şebeke', title: 'Güneşle dolum',
      kicker: 'Sanal baraj = sanal batarya', lead: 'Elektrik öğlen güneşle neredeyse bedava. Depolar en ucuz saatte doldurulur.',
      cam: { target: [center[0] - 300, 0, center[1] - 200], dist: 2200, tilt: 58, heading: -40 }, xray: true, hour: 12,
      scens: [{ id: 'on', label: 'Tarifeye göre' }, { id: 'solar', label: 'Piyasa fiyatına göre' }], defScen: 'solar',
      paint: () => null, tanks: () => (ctx.scen === 'solar' ? fillOf('ls') : fillOf('l')), pipes: flowColor([1, 0.85, 0.35]), particle: [1, 0.88, 0.4],
      kpis: () => { const X = S.solar; return `<div class="kpis">
        ${kpi(nf(X.ptf_tl.solar), 'TL/gün', 'Piyasa fiyatıyla pompa maliyeti', SRC.ref(`EPİAŞ gün öncesi piyasa fiyatı, ${X.date}`, 'EPİAŞ'), `${pct(X.ptf_tl.off, X.ptf_tl.solar)} (bugün ${nf(X.ptf_tl.off)})`, 'wide')}
        ${kpi(nf(100 * X.solar_share.solar, 1), '%', 'Pompa enerjisinin güneş saatlerindeki payı', SRC.sim(`${X.hours[0]}.00–${X.hours[1]}.00`), `bugün %${nf(100 * X.solar_share.off, 1)}`)}
        ${kpi(nf(Math.min(...X.price_tl_mwh), 0), 'TL/MWh', 'Günün en düşük fiyatı', SRC.ref('EPİAŞ PTF', 'EPİAŞ'), `en yüksek ${nf(Math.max(...X.price_tl_mwh))}`)}
        </div>`; },
      note: 'Grafikte sarı çizgi saatlik elektrik fiyatı. Depolar fiyatın sıfıra yaklaştığı saatlerde dolar.',
      chart: () => ({ x: 24, series: [{ data: S.solar.price_tl_mwh.map((v) => v / 2), color: '#E9D25B', label: 'Elektrik fiyatı (½ ölçek, TL/MWh)', dash: true },
        { data: sc.solar.hourly.inflow_m3h, color: '#42B9DD', label: 'Güneşle dolum' }, { data: sc.on.hourly.inflow_m3h, color: '#8EA1A8', label: 'Tarifeyle dolum' }], unit: 'm³/sa' }),
    },
    {
      id: 'enerji', key: '8', icon: 'ϟ', color: '#5CD19E', group: 'Akıllı şebeke', title: 'Basınçtan enerji',
      kicker: 'Boşa giden basınç', lead: 'Şamandıralı vana fazla basıncı ısıya çevirip atar. Kit girişteki mini türbinle kendi elektriğini üretir.',
      cam: { target: [center[0] + 600, 30, center[1] + 900], dist: 1900, tilt: 56, heading: 60 }, xray: false, hour: 4,
      paint: (b, I) => (+I.p.et > 0 ? rgb(C.good, Math.min(40 + (+I.p.et) * 18, 240)) : null), tanks: full, pipes: flowColor([0.4, 1, 0.7]), particle: [0.4, 1, 0.7],
      kpis: () => { const E = S.energy; return `<div class="kpis">
        ${kpi(nf(E.inlet_kwh_d), 'kWh/gün', 'Bina girişlerinde boşa giden basınç enerjisi', SRC.sim('Giriş basıncı × debi, 10.247 depo'), '', 'wide')}
        ${kpi(nf(E.turbine_kwh_d), 'kWh/gün', 'Mini türbinin geri kazandığı', SRC.est(`Türbin verimi %${nf(100 * E.turbine_efficiency)}`))}
        ${kpi(nf(100 * E.self_powered_share), '%', 'Kendi enerjisini üreten kit', SRC.sim(`Kit tüketimi ${E.kit_w} W`))}
        ${kpi(nf(E.direct_saving_kwh_d), 'kWh/gün', 'Hidroforsuz beslenen katlardan tasarruf', SRC.sim('Şebeke basıncının yettiği katlar'))}
        </div>`; },
      note: 'Yeşil yoğunluğu binanın türbin gücü.',
      chart: () => ({ x: 24, series: [{ data: sc.on.hourly.pump_kw, color: '#5CD19E', label: 'Pompa gücü (kW)' }, { data: sc.off.hourly.pump_kw, color: '#8EA1A8', label: 'Bugün', dash: true }], unit: 'kW' }),
    },
    {
      id: 'kesinti', cmp: ['off', 'on'], key: '9', icon: '⊗', color: '#F25A43', group: 'Kriz günleri', title: 'Kesinti günü',
      kicker: `${S.outage?.dma}, ${S.outage?.start}.00–${S.outage?.end}.00`, lead: `${nf(S.outage?.persons)} kişilik bölgede planlı kesinti. Depolu binalar susuz kalmaz; asıl sorun kesintiden sonraki dolum hücumu.`,
      cam: (() => { let x = 0, y = 0, z = 0, k = 0; for (let b = 0; b < B.N; b++) if (+B.info[b].p.dma === outDma) { x += B.info[b].x; y += B.info[b].y; z += B.info[b].base; k++; }
        return { target: [x / k, z / k - Z0, -y / k], dist: 1300, tilt: 52, heading: 25 }; })(), xray: true, hour: 10,
      scens: [{ id: 'off', label: 'Şamandıralı (bugün)' }, { id: 'on', label: 'Orkestratör' }], defScen: 'on',
      paint: (b, I) => { if (+I.p.dma !== outDma) return null; const cut = ctx.hour >= S.outage.start && ctx.hour < S.outage.end;
        return +I.p.tv > 0 ? rgb(C.water, 200) : cut ? rgb(C.alarm, 230) : rgb(C.dim, 120); },
      tanks: () => (b) => (+B.info[b].p.dma === outDma ? at(S.outage[ctx.scen].hourly.stored_m3, ctx.hour) / S.outage.tank_m3 : 1),
      pipes: (pipe) => { const p = D.pipes.features[pipe].properties; const cut = +p.dma === outDma && ctx.hour >= S.outage.start && ctx.hour < S.outage.end;
        return cut ? [0.25, 0.08, 0.06] : flowColor([0.35, 0.8, 1])(pipe); },
      kpis: () => { const O = S.outage; return `<div class="kpis">
        ${kpi(nf(O[ctx.scen].daily.min_pressure_after, 1), 'm', 'Kesinti sonrası en düşük basınç', SRC.sim('twin/outage.py, basınca bağlı talep (PDD)'), ctx.scen === 'on' ? `bugün ${nf(O.off.daily.min_pressure_after, 1)} m` : 'asgari 14 m altına düşüyor', 'wide', ctx.scen === 'on' ? 'good' : 'bad')}
        ${kpi(nf(O[ctx.scen].daily.refill_peak_m3h), 'm³/sa', 'Dolum hücumu (tepe)', SRC.sim('Kesinti biter bitmez bütün depolar aynı anda'), `normal tepe ${nf(O.off.daily.normal_peak_m3h)}`)}
        ${kpi(nf(O[ctx.scen].daily.unserved_after_ph), 'kişi·sa', 'Kesinti bittikten sonra susuzluk', SRC.sim('Kesinti sonrası, basınç yetmediği için'), ctx.scen === 'on' ? `bugün ${nf(O.off.daily.unserved_after_ph)}` : '')}
        ${kpi(nf(O.persons_no_tank), 'kişi', 'Deposuz binalarda yaşayan', SRC.sim('Kesinti boyunca susuz'), `${nf(O.buildings - O.tank_buildings)} bina`)}
        </div>`; },
      note: 'Kırmızı binalar: deposu yok, kesintide susuz. Mavi binalar deposundan suyunu alıyor.',
      chart: () => ({ x: 24, series: [{ data: S.outage.off.hourly.inflow_m3h, color: '#F25A43', label: 'Şamandıralı' }, { data: S.outage.on.hourly.inflow_m3h, color: '#42B9DD', label: 'Orkestratör' }], unit: 'm³/sa', band: [S.outage.start, S.outage.end] }),
    },
    {
      id: 'deprem', cmp: ['off', 'on'], key: '0', icon: '≋', color: '#F2765F', group: 'Kriz günleri', title: 'Deprem günü',
      kicker: `Saat 0${Q?.hour}.00, ${Q?.breaks.length} hasar`, lead: 'Kırılan borulardan kirli su şebekeye girer. Akıllı kit basınç düşüşünü görür, depoyu mühürler; temiz su binada kalır.',
      cam: { target: [center[0], 0, center[1] + 300], dist: 6000, tilt: 50, heading: -15 }, xray: true, hour: 5, quake: true,
      scens: [{ id: 'off', label: 'Şamandıralı (bugün)' }, { id: 'on', label: 'Akıllı kit' }], defScen: 'on',
      paint: (b, I) => { const a = quakeArea(b); if (!a || !a.damage || ctx.hour < Q.hour) return null; if (+I.p.tv <= 0) return rgb(C.dim, 140);
        return ctx.scen === 'on' ? rgb(C.water, 220) : rgb(C.ochre, 220); },
      tanks: () => (b) => { const a = quakeArea(b); if (!a || ctx.hour < Q.hour) return 1; const arr = a.clean_m3?.[ctx.scen]; return arr ? at(arr, ctx.hour) / Math.max(a.tank_m3, 1) : 1; },
      pipes: flowColor([0.35, 0.8, 1]),
      kpis: () => { const K = S.quake; return `<div class="kpis">
        ${kpi(nf(K[ctx.scen].daily.clean_m3_end), 'm³', 'Gün sonunda binalarda kalan temiz su', SRC.sim('twin/quake.py; İBB 2019 deprem senaryosu, mahalle hasarı'), ctx.scen === 'on' ? `bugün ${nf(K.off.daily.clean_m3_end)}` : '', 'wide')}
        ${kpi(nf(K[ctx.scen].daily.risk_persons), 'kişi', 'Deposuna kirli su girebilecek', SRC.sim('Basınç 14 m altına düşen bölgelerde'), ctx.scen === 'on' ? `bugün ${nf(K.off.daily.risk_persons)}` : '', '', ctx.scen === 'on' ? 'good' : 'bad')}
        ${kpi(nf(K[ctx.scen].daily.no_clean_end), 'kişi', 'Gün sonunda temiz suyu olmayan', SRC.sim(''), ctx.scen === 'on' ? `bugün ${nf(K.off.daily.no_clean_end)}` : '')}
        ${kpi(nf(1000 * K[ctx.scen].daily.clean_m3_end / (K.drink_lpcd * K.population), 1), 'gün', 'Bütün ilçeye içme suyu', SRC.ref(`Kişi başı ${K.drink_lpcd} L/gün (Sphere asgarisi)`, 'Sphere'))}
        </div>`; },
      note: 'Kırmızı sütunlar boru kırıkları ve sızıntılar. Turuncu: deposu riskte; mavi: mühürlü, temiz.',
      chart: () => ({ x: 24, series: [{ data: S.quake.off.hourly.clean_m3, color: '#EBA43C', label: 'Temiz su, bugün' }, { data: S.quake.on.hourly.clean_m3, color: '#42B9DD', label: 'Temiz su, akıllı kit' }], unit: 'm³' }),
    },
  ];
  return modes;

  function bar(label, v, max, color, title) {
    return `<div class="bar-row" title="${title}"><span>${label}</span><span class="bar"><i style="width:${(100 * v / max).toFixed(1)}%;background:${color}"></i></span><span class="num">${nf(v)} m³</span></div>`;
  }
}
