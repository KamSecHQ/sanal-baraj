// "Veri ve kaynaklar" penceresi: veri kaynakları, simülasyon zinciri ve twin/config.py'deki bütün varsayımlar.
// Varsayım listesi data/varsayimlar.json'dan gelir (scripts/varsayimlar.py koddan üretir); elle yazılmaz.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
let cache = null;

const SOURCES = [
  ['Bina ayak izi, kat sayısı, yol ağı, park, demiryolu, ilçe sınırı', 'OpenStreetMap katkıcıları (ODbL)', 'twin/osm.py, scripts/ikiz3d_veri.py'],
  ['Arazi kotu (düğüm ve bina kotları, 3B zemin)', 'Copernicus GLO-30 sayısal yükseklik modeli (ESA)', 'twin/dem.py'],
  ['İlçe günlük su tüketimi ve nüfus kalibrasyonu', 'İBB Açık Veri, 2023 ilçe tüketimi', 'data/ref/, twin/ref.py'],
  ['Deprem hasarı (mahalle)', 'İBB 2019 olası İstanbul depremi senaryosu', 'twin/quake.py'],
  ['Elektrik fiyatı (güneşle dolum)', 'EPİAŞ gün öncesi piyasa takas fiyatı', 'scripts/gunes_dolum.py'],
  ['Elektrik tarifesi (üç zamanlı)', 'EPDK tarife cetveli (yaklaşık)', 'twin/config.py'],
  ['Aylık yağış', 'MGM İstanbul resmî istatistikleri, 1950–2025', 'twin/rain.py'],
  ['Konutta suyun kullanım dağılımı (duş %40, klozet %25)', 'Karahan 2011, aktaran Kutlu vd. (DergiPark 645285)', 'twin/greywater.py'],
  ['Gri su ve yağmur suyu kuralları', 'Planlı Alanlar İmar Yönetmeliği değişikliği, Resmî Gazete 11.03.2025, sayı 32838', 'twin/config.py'],
  ['Sağanak örneği 203,9 mm', 'İBB AKOM, 13–14 Ekim 2026, Eyüpsultan', 'twin/config.py'],
  ['Asgari içme suyu 3 L/kişi/gün', 'Sphere El Kitabı', 'twin/quake.py'],
  ['İlçe dışındaki komşu semtlerin silüeti', 'Temsilî görsel: rastgele yerleşim, 2–9 kat; hiçbir hesaba girmez', 'web/ikiz3d/js/cevre.js'],
];
const CHAIN = [
  ['OSM + kot', 'Yol ağından boru şebekesi, binalardan talep (twin/osm, dem, demand)'],
  ['Hidrolik model', 'WNTR (EPANET) ile 23 DMA, boyutlandırma, basınca bağlı kaçak (twin/network)'],
  ['Depolar', 'Bina başına depo ve hidrofor, akıllı kit (twin/tanks)'],
  ['Orkestratör', 'cvxpy ile 24 saatlik dolum planı; tepe yükü ve fatura en aza (twin/orchestrator)'],
  ['Senaryolar', 'Normal gün, basınç pilotu, kesinti, sızıntı, deprem, enerji, güneş, yağmur, gri su'],
  ['3B ikiz', 'Bu sayfa: her rakam simülasyon çıktısından (data/<ilçe>/summary.json) okunur'],
];

export async function openData(D) {
  if (!cache) cache = await fetch('../../data/varsayimlar.json').then((r) => r.json()).catch(() => []);
  const S = D.summary;
  const groups = {};
  for (const v of cache) (groups[v.bolum || 'Genel'] ||= []).push(v);
  const val = (v) => (Array.isArray(v) ? (v.length > 8 ? `[${v.slice(0, 6).join(', ')} …] (${v.length})` : `[${v.join(', ')}]`) : typeof v === 'object' && v ? esc(JSON.stringify(v)).slice(0, 80) : esc(v));
  $('#drawer-body').innerHTML = `
    <h2>Veri ve kaynaklar</h2>
    <p>Ekrandaki her rakam ya simülasyondan ya kaynağı belli veriden gelir. Göstergelerin altındaki etiket hangisi olduğunu söyler:
      <span class="src">simülasyon</span> <span class="src ref">kaynak</span> <span class="src est">tahmin</span>. Etiketin üstüne gelince ayrıntı görünür.</p>
    <h3>Bu ilçenin modeli</h3>
    <table><tr><th>Bina</th><th>Akıllı depo</th><th>Boru</th><th>DMA</th><th>Nüfus</th><th>Üretim</th></tr>
      <tr><td class="n">${S.counts.buildings.toLocaleString('tr-TR')}</td><td class="n">${S.counts.smart_tanks.toLocaleString('tr-TR')}</td>
      <td class="n">${S.counts.pipe_km.toLocaleString('tr-TR')} km</td><td class="n">${S.counts.dmas}</td><td class="n">${S.population.toLocaleString('tr-TR')}</td>
      <td>${esc(S.built_at || '')}</td></tr></table>
    <h3>Simülasyon zinciri</h3>
    <table>${CHAIN.map(([a, b], i) => `<tr><td class="n">${i + 1}</td><td><b>${a}</b></td><td>${esc(b)}</td></tr>`).join('')}</table>
    <h3>Veri kaynakları</h3>
    <table><tr><th>Veri</th><th>Kaynak</th><th>Kodda</th></tr>${SOURCES.map(([a, b, c]) => `<tr><td>${a}</td><td>${b}</td><td><code>${c}</code></td></tr>`).join('')}</table>
    <h3>Bütün varsayımlar (${cache.length}; ${cache.filter((v) => v.tahmin).length} tanesi tahmin)</h3>
    <p>Liste <code>twin/config.py</code> dosyasından otomatik üretilir. Turuncu işaretliler tahmindir ve sahada doğrulanmalıdır.</p>
    ${Object.entries(groups).map(([g, list]) => `<table><tr><th colspan="3">${esc(g)}</th></tr>${list.map((v) => `<tr><td><code>${v.ad}</code>${v.tahmin ? ' <span class="src est">tahmin</span>' : ''}</td><td class="n">${val(v.deger)}</td><td>${esc(v.aciklama)}</td></tr>`).join('')}</table>`).join('')}`;
  $('#drawer').hidden = false;
}
