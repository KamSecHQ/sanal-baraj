// Filmler: her bölüm için kendi kendine oynayan, sinematik, zaman akan (4B) anlatım. Bir film sahnelerden oluşur;
// her sahne kipi, senaryoyu, saati, kamerayı (yörünge ya da yakın plan), röntgeni, karşılaştırmayı ve alt yazıyı
// belirler. Alt yazılardaki rakamlar simülasyon özetinden hesaplanır; istenirse ikiz sesle okur.
import * as THREE from 'three';
import { ek } from './veri.js';

const nf = (v, d = 0) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

export function createFilm(ctx) {
  const $ = (s) => document.querySelector(s);
  const { D, W, B, NW } = ctx, S = D.summary, api = ctx.api;
  const C = ctx.center, sc = S.scenarios, cmp = S.comparison;
  const P = ctx.CU.picks, info = (b) => B.info[b];
  const lv = (b, pre = 'l') => Array.from({ length: 24 }, (_, h) => +info(b).p[pre + h]);
  const T = D.zemin.terrain; let tmin = Infinity, tmax = -Infinity; for (const v of T.h) { if (v < tmin) tmin = v; if (v > tmax) tmax = v; }
  const K = D.katilim, half = K?.find((r) => r.participation === 0.5);
  const save = cmp.leak_m3.off - cmp.leak_m3.pilot + S.gray.with_rain_rain_m3_y / 365 + S.gray.with_rain_gray_m3_y / 365;
  // yörünge kamerası: ilçe merkezinin çevresinde, sahne boyunca yön değişir
  const orbit = (dist, tilt, h0, h1, tgt = [C[0], 40, C[1]]) => ({ orbit: true, dist, tilt, h0, h1, tgt });

  const FILMS = {
    ikiz: { title: 'Dijital ikiz', sub: `${S.name} nasıl sanala taşındı`, shots: () => [
      { mode: 'bilanco', hour: 6.3, play: true, speed: 0.4, grow: [0, 0], net: false, life: false, cam: orbit(9000, 58, -40, -10),
        k: 'Arazi', text: `Her şey gerçek verilerle başlıyor. Copernicus uydu ölçümünden ${ek(S.name, 'in')} arazisi: kotlar ${nf(tmin)} ile ${nf(tmax)} metre arasında.` },
      { mode: 'bilanco', grow: [0, 1], net: false, life: false, cam: orbit(6200, 60, -10, 25),
        k: 'Binalar', text: `OpenStreetMap'ten ${nf(S.counts.buildings)} bina, gerçek taban alanı ve kat sayısıyla yerine oturuyor.` },
      { mode: 'bilanco', xray: true, net: true, life: false, cam: orbit(4200, 55, 25, 60),
        k: 'Boru şebekesi', text: `Yolların altına ${nf(S.counts.pipe_km, 1)} kilometre boru şebekesi kuruluyor: ${S.counts.dmas} ölçüm bölgesi, EPANET hidrolik modeli.` },
      { mode: 'dolum', hour: 1, play: true, speed: 1, xray: true, cam: orbit(1500, 55, 60, 95, [C[0] + 300, 20, C[1] + 400]),
        k: 'Bodrum depoları', text: `Bodrumlarda ${nf(S.counts.smart_tanks)} su deposu, toplam ${nf(S.tank_volume_m3)} metreküp. Bu, ${ek(S.name, 'in')} sanal barajı.` },
      { mode: 'dolum', hour: 6, play: true, speed: 1.5, xray: false, cam: orbit(5600, 58, 95, 130),
        k: 'Hidrolik model', text: `Model her saat her borunun debisini, her düğümün basıncını ve her deponun doluluğunu hesaplıyor: ${nf(S.population)} kişinin suyu.` },
      { mode: 'dolum', scen: 'on', hour: 0, play: true, speed: 5, xray: false, cam: orbit(7200, 56, 130, 220),
        k: 'Bir gün', text: `Bir gün, kırk saniyede: gece depolar doluyor, sabah tepesi geliyor, akşam şehir yeniden su çekiyor. Işık sütunları her bölgenin o saatteki su girişi.` },
      { mode: 'bilanco', hour: 13, cam: orbit(6400, 58, 220, 250),
        k: 'Veri kaynakları', text: `Veriler gerçek kaynaklardan: İBB tüketim ve deprem senaryosu, MGM yağış, EPİAŞ elektrik fiyatı, OpenStreetMap ve Copernicus. Ekrandaki her rakamın kaynağı açıkça yazıyor.` },
      { mode: 'dolum', close: true, hour: 22, play: true, speed: 1, cam: 'keep',
        k: 'Bina içi', text: `Ve her binanın içi: bu bina ${info(P.pickDolum).p.fl} katlı, ${nf(+info(P.pickDolum).p.kisi)} kişi yaşıyor; deposu ${nf(+info(P.pickDolum).p.tv)} metreküp.` },
    ] },
    dolum: { title: 'Akıllı dolum', sub: 'Gece dolan depolar, rahatlayan şebeke', shots: () => [
      { mode: 'dolum', scen: 'off', hour: 5.5, play: true, speed: 1.2, xray: false, cam: orbit(5600, 58, -20, 15),
        k: 'Sabah tepesi', text: `Bugün sabah sekizde herkes aynı anda su açıyor. Şebekeye giren su saatte ${nf(sc.off.daily.peak_inflow_m3h)} metreküp ile tepe yapıyor.` },
      { mode: 'dolum', scen: 'on', compare: true, hour: 0, play: true, speed: 1.6, xray: true, cam: orbit(2600, 58, 15, 40, [C[0] + 300, 20, C[1] + 400]),
        k: 'Bugün ↔ Sanal Baraj', text: `Solda bugün, sağda Sanal Baraj. Akıllı kit depoları gece, şebeke boşken dolduruyor.` },
      { mode: 'dolum', scen: 'on', close: true, hour: 1, play: true, speed: 1.2, cam: 'keep',
        k: 'Bina deposu', text: `Bina ${P.pickDolum + 1}: deposu gece yüzde ${nf(Math.max(...lv(P.pickDolum)))} seviyesine doluyor, sabah tepesinde yüzde ${nf(Math.min(...lv(P.pickDolum)))} seviyesine iniyor. Su şebekeden değil depodan geliyor.` },
      ...(half ? [{ mode: 'dolum', scen: 'on', kat: true, hour: 8, xray: true, cam: orbit(5200, 60, 40, 70),
        k: 'Katılım', text: `Herkesin takması gerekmiyor: binaların yarısı taktığında tepe yüzde ${nf(Math.abs(half.peak_pct), 1)} azalıyor.` }] : []),
      { mode: 'dolum', scen: 'on', hour: 6, play: true, speed: 1.5, xray: false, cam: orbit(6000, 58, 70, 100),
        k: 'Sonuç', text: `Sonuç: sabah tepesi yüzde ${nf(Math.abs(cmp.peak_inflow_m3h.pct), 1)} düşüyor, pompa faturası günde ${nf(sc.off.daily.pump_tl - sc.on.daily.pump_tl)} lira azalıyor.` },
    ] },
    gunes: { title: 'Güneşle dolum', sub: 'Sanal baraj, sanal batarya', shots: () => [
      { mode: 'gunes', scen: 'on', hour: 6, play: true, speed: 1.4, cam: orbit(5800, 58, -30, 0),
        k: 'Elektrik fiyatı', text: `Elektrik fiyatı gün içinde ${nf(Math.max(...S.solar.price_tl_mwh))} ile ${nf(Math.min(...S.solar.price_tl_mwh))} TL/MWh arasında değişiyor; öğlen güneş bolken neredeyse bedava.` },
      { mode: 'gunes', scen: 'solar', compare: true, hour: 8, play: true, speed: 1.4, xray: true, cam: orbit(2600, 58, 0, 30, [C[0] - 300, 20, C[1] - 200]),
        k: 'Tarife ↔ piyasa', text: `Solda tarifeye göre, sağda piyasa fiyatına göre dolum. Sağdaki depolar öğlen doluyor.` },
      { mode: 'gunes', scen: 'solar', close: true, hour: 9, play: true, speed: 1.2, cam: 'keep',
        k: 'Bina deposu', text: `Bu binanın deposu güneş saatlerinde yüzde ${nf(Math.max(...lv(P.pickGunes, 'ls')))} seviyesine çıkıyor; akşam puantında şebekeden su çekmiyor.` },
      { mode: 'gunes', scen: 'solar', hour: 13, cam: orbit(6000, 60, 30, 60),
        k: 'Sonuç', text: `Pompa enerjisinin güneş saatlerindeki payı yüzde ${nf(100 * S.solar.solar_share.off, 1)} yerine yüzde ${nf(100 * S.solar.solar_share.solar, 1)}; piyasa maliyeti yüzde ${nf(100 * (1 - S.solar.ptf_tl.solar / S.solar.ptf_tl.off), 1)} düşüyor.` },
    ] },
    enerji: { title: 'Basınçtan enerji', sub: 'Boşa giden basınç elektriğe dönüşüyor', shots: () => [
      { mode: 'enerji', hour: 6, play: true, speed: 1, cam: orbit(5200, 58, 10, 40),
        k: 'Boşa giden basınç', text: `Şamandıralı vana fazla basıncı ısıya çevirip atıyor: bina girişlerinde günde ${nf(S.energy.inlet_kwh_d)} kilovatsaat.` },
      { mode: 'enerji', close: true, hour: 7, play: true, speed: 1, cam: 'keep',
        k: 'Mini türbin', text: `Akıllı kitin girişindeki mini türbin bu basınçla dönüyor. Bu binada ortalama ${nf(+info(P.pickEnerji).p.et, 1)} watt.` },
      { mode: 'enerji', close: true, hour: 19, play: true, speed: 1, cam: 'keep',
        k: 'Hidroforsuz kat', text: `Şebeke basıncının yettiği alt katlar hidrofora hiç uğramadan doğrudan beslenebiliyor; bu ilçede hidroforun günde ${nf(S.energy.direct_saving_kwh_d)} kilovatsaatlik işini azaltıyor.` },
      { mode: 'enerji', hour: 12, cam: orbit(6000, 60, 40, 75),
        k: 'Sonuç', text: `İlçede günde ${nf(S.energy.turbine_kwh_d)} kilovatsaat geri kazanılıyor; kitlerin yüzde ${nf(100 * S.energy.self_powered_share)} kadarı kendi elektriğini üretiyor.` },
    ] },
    basinc: { title: 'Basınç pilotu', sub: 'Daha az basınç, daha az kaçak', shots: () => [
      { mode: 'basinc', scen: 'off', hour: 2, play: true, speed: 0.8, xray: true, cam: orbit(5200, 52, -10, 20),
        k: 'Gece basıncı', text: `Gece tüketim düşünce şebeke basıncı gereksiz yükseliyor; kaçak bu basınçla büyüyor: günde ${nf(cmp.leak_m3.off)} metreküp.` },
      { mode: 'basinc', scen: 'pilot', compare: true, hour: 3, xray: true, cam: orbit(4200, 55, 20, 45),
        k: 'Aday vanalar', text: `${S.pilot.candidates} aday vana tek tek simüle edildi; net kazancı olan en verimli ${S.pilot.prvs} vana seçildi.` },
      { mode: 'basinc', scen: 'pilot', close: true, hour: 3, play: true, speed: 0.6, cam: 'keep',
        k: 'Bir vana', text: `Bu vana basıncı düşürüyor; kaçak yalnız burada günde yaklaşık ${nf(+D.prvs.features.slice().sort((a, b) => +b.properties.save - +a.properties.save)[0].properties.save, 1)} metreküp azalıyor.` },
      { mode: 'basinc', scen: 'pilot', hour: 12, cam: orbit(6000, 58, 45, 70),
        k: 'Sonuç', text: `İlçede kaçak günde ${nf(cmp.leak_m3.off - cmp.leak_m3.pilot)} metreküp azalıyor; ortalama basınç ${nf(cmp.p_mean.off, 1)} metreden ${nf(cmp.p_mean.pilot, 1)} metreye iniyor.` },
    ] },
    sizinti: { title: 'Sızıntı avı', sub: 'Gece üçte sessiz şebeke', shots: () => [
      { mode: 'sizinti', scen: 'meter', hour: 3, cam: orbit(2600, 50, 0, 25, null),
        k: 'Sayaç yetmez', text: `Yalnız bölge debimetresiyle bir sızıntı bulunabilir ama yeri bilinmez: ekip ${nf(S.leak.metrics.meter.search_m / 1000, 1)} kilometre boruyu taramak zorunda.` },
      { mode: 'sizinti', scen: 'dense', hour: 3, cam: orbit(1800, 50, 25, 50, null),
        k: 'Kontrollü yükleme', text: `Depolar birkaç dakika şebekeyi uyarıyor; bina girişlerindeki ${S.leak.sensors.dense} basınç sensörü küçük düşüşü yakalıyor.` },
      { mode: 'sizinti', scen: 'dense', close: true, hour: 3, cam: 'keep',
        k: 'Olasılık', text: `Yapay zekâ olasılıkları hesaplıyor: taranacak boru ${nf(S.leak.metrics.dense.search_m / 1000, 1)} kilometreye iniyor, en olası noktanın hatası ortalama ${nf(S.leak.metrics.dense.error_m)} metre.` },
    ] },
    kesinti: { title: 'Kesinti günü', sub: `${S.outage?.dma}, ${S.outage?.start}.00–${S.outage?.end}.00`, shots: () => [
      { mode: 'kesinti', scen: 'on', hour: 9, play: true, speed: 1, xray: true, cam: orbit(2200, 55, 0, 25, null),
        k: 'Kesinti', text: `${S.outage.dma} bölgesinde ${nf(S.outage.persons)} kişi için planlı kesinti. Orkestratör depoları önceden dolduruyor.` },
      { mode: 'kesinti', scen: 'on', close: true, hour: 10.5, play: true, speed: 1.2, cam: 'keep',
        k: 'Depodan su', text: `Kesintide şebeke boş; depolu binalar suyunu deposundan alıyor. Deposuz ${nf(S.outage.persons_no_tank)} kişi ise susuz kalıyor.` },
      { mode: 'kesinti', scen: 'on', hour: 16, play: true, speed: 0.8, xray: true, cam: orbit(1600, 50, 50, 80, null),
        k: 'Sıralı dolum', text: `Orkestratör dolumu sıraya koyuyor: her bina sırası gelince doluyor, şebeke çökmüyor. Dolum hücumu saatte ${nf(S.outage.off.daily.refill_peak_m3h)} yerine ${nf(S.outage.on.daily.refill_peak_m3h)} metreküp.` },
      { mode: 'kesinti', scen: 'on', compare: true, hour: 15.5, play: true, speed: 1, xray: true, cam: orbit(2200, 55, 25, 50, null),
        k: 'Su dönünce', text: `Asıl sorun su dönünce başlıyor: bütün depolar aynı anda doldurmaya çalışınca basınç ${nf(S.outage.off.daily.min_pressure_after, 1)} metreye düşüyor. Orkestratörle ${nf(S.outage.on.daily.min_pressure_after, 1)} metrede kalıyor.` },
    ] },
    deprem: { title: 'Deprem günü', sub: `Saat 0${S.quake?.hour}.00 · İBB 2019 senaryosu`, shots: () => [
      { mode: 'deprem', scen: 'off', hour: 2.6, play: true, speed: 0.7, xray: true, cam: orbit(6200, 52, -15, 10),
        k: 'Deprem', text: `Gece üçte deprem. İBB senaryosuna göre ${S.quake.damage_ibb} boru hasarı; kırıklardan şebekeye kirli su giriyor.` },
      { mode: 'deprem', scen: 'off', close: true, hour: 3.2, play: true, speed: 0.8, cam: 'keep',
        k: 'Kirli su riski', text: `Bugün şamandıralı depo basınç düşünce kirli suyu da içeri alıyor; depodaki temiz su kirleniyor.` },
      { mode: 'deprem', scen: 'on', close: true, hour: 3.2, play: true, speed: 0.8, cam: 'keep',
        k: 'Mühür', text: `Akıllı kit basınç düşüşünü görüyor ve depoyu mühürlüyor. Temiz su binada kalıyor.` },
      ...(half?.quake ? [{ mode: 'deprem', scen: 'on', kat: true, hour: 8, xray: true, cam: orbit(6000, 52, -30, 0),
        k: 'Katılım', text: `Her yeni bina koruma demek: katılım arttıkça deposuna kirli su girebilecek kişi sayısı ${nf(K[0].quake.on.risk_persons)} kişiden sıfıra iniyor. Yarı katılımda ${nf(half.quake.on.risk_persons)} kişi.` }] : []),
      { mode: 'deprem', scen: 'on', compare: true, hour: 8, xray: true, cam: orbit(6200, 52, 10, 40),
        k: 'Gün sonu', text: `Gün sonunda binalarda ${nf(S.quake.on.daily.clean_m3_end)} metreküp temiz su kalıyor; bugün ${nf(S.quake.off.daily.clean_m3_end)}. Bu, bütün ilçeye ${nf(1000 * S.quake.on.daily.clean_m3_end / (S.quake.drink_lpcd * S.quake.population), 1)} günlük içme suyu.` },
    ] },
    yagmur: { title: 'Yağmur suyu ve sel', sub: 'Çatılar da barajın parçası', shots: () => [
      { mode: 'yagmur', scen: 'e2', hour: 9, play: true, speed: 1.2, cam: orbit(4800, 58, -20, 10),
        k: 'Çatılar', text: `${ek(S.name, 'in')} konut çatıları ${nf(S.rain.roof_m2 / 1e6, 2)} milyon metrekare. Yılda ${nf(S.rain.annual_mm)} milimetre yağış düşüyor.` },
      { mode: 'yagmur', scen: 'e2', close: true, hour: 10, play: true, speed: 1.5, cam: 'keep',
        k: 'Ön boşaltma', text: `Hava tahmini sağanağı haber veriyor; akıllı yağmur deposu önceden boşalıyor. Sağanakta çatıdan gelen suyu tutuyor.` },
      { mode: 'yagmur', scen: 'e2', hour: 14, cam: orbit(5200, 58, 10, 40),
        k: 'Sağanak', text: `${nf(S.rain.events.at(-1).mm, 1)} milimetrelik sağanakta akıllı depolar ${nf(S.rain.events.at(-1).smart_m3)} metreküp suyu kanalizasyondan uzak tutuyor; klasik depolar yalnız ${nf(S.rain.events.at(-1).passive_m3)}. Yıl boyunca ${nf(S.rain.used_m3_y / 1e6, 2)} milyon metreküp yağmur suyu kullanılıyor.` },
    ] },
    gri: { title: 'Gri su', sub: 'Duştan tuvalete', shots: () => [
      { mode: 'gri', hour: 6.5, play: true, speed: 1, cam: orbit(4600, 58, 0, 30),
        k: 'Evdeki su', text: `Evde kullanılan suyun yüzde ${nf(100 * S.gray.source_share)} kadarı duş ve banyodan, yüzde ${nf(100 * S.gray.toilet_share)} kadarı tuvaletten geçiyor.` },
      { mode: 'gri', close: true, hour: 7, play: true, speed: 1, cam: 'keep',
        k: 'Arıtma', text: `Duştan gelen az kirli su bodrumda filtre ve ultraviyole ile arıtılıyor, tuvalet rezervuarına geri gidiyor.` },
      { mode: 'gri', hour: 12, cam: orbit(5200, 58, 30, 60),
        k: 'Sonuç', text: `${ek(S.name, 'de')} günde ${nf(S.gray.alone_m3_d)} metreküp içme suyu tuvalete gitmiyor. Yönetmelik bugün bunu yalnız büyük binalarda istiyor; Sanal Baraj konutlara taşıyor.` },
    ] },
    bilanco: { title: 'Su tasarrufu', sub: 'Bir damla bile boşa gitmesin', shots: () => [
      { mode: 'bilanco', hour: 8, play: true, speed: 1, cam: orbit(7000, 55, -20, 10),
        k: 'Tüketim ve kaçak', text: `${S.name} günde ${nf(S.calibration.official_daily_m3)} metreküp su tüketiyor; şebekeye verilen suyun ${nf(cmp.leak_m3.off)} metreküp kadarı yolda kaçıyor.` },
      { mode: 'basinc', scen: 'pilot', hour: 3, xray: true, cam: orbit(5200, 52, 10, 30),
        k: 'Basınç pilotu', text: `Birinci kalem: basınç pilotu kaçağı günde ${nf(cmp.leak_m3.off - cmp.leak_m3.pilot)} metreküp azaltıyor.` },
      { mode: 'yagmur', scen: 'e2', hour: 13, cam: orbit(5200, 58, 30, 50),
        k: 'Yağmur', text: `İkinci kalem: yağmur suyu, yıl ortalamasında günde ${nf(S.gray.with_rain_rain_m3_y / 365)} metreküp.` },
      { mode: 'gri', hour: 7, play: true, cam: orbit(5200, 58, 50, 70),
        k: 'Gri su', text: `Üçüncü kalem: gri su, yağmurdan kalan tuvalet ihtiyacıyla günde ${nf(S.gray.with_rain_gray_m3_y / 365)} metreküp.` },
      { mode: 'bilanco', close: true, hour: 8, play: true, cam: 'keep',
        k: 'Bir binada', text: `Hepsi bir binada: akıllı kit, yağmur deposu ve gri su ünitesi.` },
      { mode: 'bilanco', hour: 13, cam: orbit(7400, 55, 70, 100),
        k: 'Toplam', text: `Toplam günde ${nf(save)} metreküp, yılda ${nf(save * 365 / 1e6, 2)} milyon metreküp: ${nf(save * 1000 / (S.calibration.per_capita_lpd || 112))} kişinin her günkü suyu. Yeni bir baraj kurmadan: Sanal Baraj.` },
    ] },
  };

  // sunum açılışı (?film=acilis): Konuşan Su ikizi tanıtır, sözü takıma bırakır; tam filme girmez
  FILMS.acilis = { title: 'Sanal Baraj', sub: 'AQUAİST · Water AI Hackathon 2026', shots: () => [
    { mode: 'dolum', scen: 'off', hour: 21.5, play: true, speed: 0.6, xray: false, cam: orbit(7600, 60, -30, 10),
      k: 'Merhaba', text: `Merhaba, ben Konuşan Su. Gördüğünüz, ${ek(S.name, 'in')} dijital ikizi: ${nf(S.counts.buildings)} bina, ${nf(S.counts.pipe_km, 1)} kilometre boru ve ${nf(S.population)} kişinin suyu.` },
    { mode: 'dolum', scen: 'off', hour: 22, play: true, speed: 0.6, xray: true, cam: orbit(2600, 56, 10, 40, [C[0] + 300, 20, C[1] + 400]),
      k: 'Depolar', text: `Bu binaların bodrumlarında ${nf(S.counts.smart_tanks)} su deposu var, toplam ${nf(S.tank_volume_m3)} metreküp. Bugün her biri kendi başına doluyor.` },
    { mode: 'dolum', scen: 'on', hour: 5, play: true, speed: 1.5, xray: false, cam: orbit(6400, 58, 40, 80),
      k: 'Sanal Baraj', text: 'Ben onları yapay zekâyla tek bir rezervuar gibi yönetmek için buradayım. Bu, Sanal Baraj. Sözü takıma bırakıyorum.' },
  ] };

  // sunum filminin girişi (?film=sunum başı): Sanal Baraj nedir ve neleri kapsıyor. Konu başlıkları harita üstünde sırayla belirir.
  const KONULAR = ['dolum', 'basinc', 'sizinti', 'kesinti', 'deprem', 'yagmur', 'gri', 'bilanco'].map((id) => FILMS[id].title).concat('Ürün stüdyosu');
  FILMS.giris = { title: 'Sanal Baraj', sub: `${ek(S.name, 'in')} sanal barajı`, shots: () => [
    { mode: 'dolum', scen: 'on', hour: 21.5, play: true, speed: 0.6, xray: true, cam: orbit(4200, 58, -30, 15),
      k: 'Sanal Baraj nedir', text: `Sanal Baraj nedir? ${ek(S.name, 'in')} bodrumlarında ${nf(S.counts.smart_tanks)} su deposu var, toplam ${nf(S.tank_volume_m3)} metreküp. Bugün her biri kendi başına doluyor. Sanal Baraj bu depoları yapay zekâyla tek bir rezervuar gibi yönetiyor; yeni baraj ya da yeni boru yapmadan.` },
    { mode: 'bilanco', hour: 13, cam: orbit(8200, 60, 15, 75), konular: KONULAR,
      k: 'Kapsadıkları', text: 'Sanal Baraj şunları kapsıyor: akıllı dolum, basınç pilotu, sızıntı avı, kesinti ve deprem günü, yağmur suyu, gri su ve su tasarrufu. Sonunda da bunları sahaya taşıyan ürünler.' },
  ] };

  // tam film: bütün bölümler sırayla, her bölümün başında başlık kartı
  const ORDER = ['ikiz', 'dolum', 'gunes', 'basinc', 'sizinti', 'enerji', 'kesinti', 'deprem', 'yagmur', 'gri', 'bilanco'];
  FILMS.tam = { title: 'Sanal Baraj', sub: 'İstanbul\'un altındaki baraj · tam film', shots: () =>
    ORDER.flatMap((id) => FILMS[id].shots().map((x, i) => (i === 0 ? { ...x, chapter: [FILMS[id].title, FILMS[id].sub] } : x))) };
  // sunum filmi (?film=sunum): sunum sırasında arkada oynar, tam 5 dakika. Her bölümün ana fikri ve sonucu, ardından ürün
  // stüdyosunun altı ürünü (stüdyo aynı sayfada gömülü çerçevede açılır; tek film, tek ilerleme çubuğu). Her sahnede üstte
  // o sahnenin sayısal verileri (veri paneli) durur. Şimdilik anlatım ve alt yazı açık (ezber için); ?ses=0 ve ?yazi=0 ile
  // kapanır, veri paneli kalır. Sahne süresi kayıtlı anlatımdan, toplam 5:00 olacak biçimde eşit payla sabitlenir.
  const SUNUM = [['giris', ['Sanal Baraj nedir', 'Kapsadıkları']], ['dolum', ['Sabah tepesi', 'Bugün ↔ Sanal Baraj', 'Sonuç']],
    ['basinc', ['Sonuç']], ['sizinti', ['Kontrollü yükleme', 'Olasılık']], ['kesinti', ['Kesinti', 'Su dönünce']],
    ['deprem', ['Deprem', 'Mühür', 'Gün sonu']], ['yagmur', ['Sağanak']], ['gri', ['Arıtma', 'Sonuç']], ['bilanco', ['Toplam']]];
  const SUNUM_URUN = [['kit', 'Maliyet'], ['pompa', 'Pompa ile ikiz konuşursa'], ['gri', 'Kalite güvencesi'], ['zeka', 'Dört ayrı zekâ'],
    ['iklim', 'Karbon'], ['ikiz', 'Gerçekle sınama']];
  const SUNUM_SN = 300, CARD = 2.6, GAP = 0.7, VD = 0.3;   // toplam süre, açılış kartı, sahne arası, anlatım gecikmesi (sn)
  const pc = (v, d = 1) => `${v < 0 ? '−' : v > 0 ? '+' : ''}%${nf(Math.abs(v), d)}`;
  const qd = (m3) => 1000 * m3 / (S.quake.drink_lpcd * S.quake.population);   // depremde temiz içme suyu, gün
  const ev = S.rain.events, evx = ev.at(-1), L = S.leak, O = S.outage, Qd = S.quake;
  const VERI = {
    'ag': () => { const h = S.dmas.map((d) => d.off.head_m), pl = S.dmas.map((d) => Math.min(...d.off.p_min)), ph = S.dmas.map((d) => Math.max(...d.off.p_max));
      return [['Ölçüm bölgesi (DMA)', nf(S.counts.dmas)], ['DMA girişinde enerji kotu', `${nf(Math.min(...h))}–${nf(Math.max(...h))} m`], ['Binalardaki basınç', `${nf(Math.min(...pl))}–${nf(Math.max(...ph))} m`], ['Boru', `${nf(S.counts.pipe_km, 1)} km`]]; },
    'ikiz:Bina içi': () => [['Bina deposu', nf(S.counts.smart_tanks)], ['Toplam hacim', `${nf(S.tank_volume_m3)} m³`], ['İlçe tüketimi', `${nf(S.calibration.official_daily_m3)} m³/gün`]],
    'dolum:Bina deposu': () => [['Her depoda en az', '%40 yedek'], ['Suyun binada bekleme süresi', `${nf(cmp.water_age_h.off, 1)} → ${nf(cmp.water_age_h.on, 1)} sa`]],
    'basinc:Gece basıncı': () => [['Ortalama basınç (bugün)', `${nf(cmp.p_mean.off, 1)} m`], ['Fiziksel kaçak (bugün)', `${nf(cmp.leak_m3.off)} m³/gün`], ['İstanbul kayıp-kaçak (İSKİ 2024)', '%18,63']],
    'basinc:Aday vanalar': () => [['Denenen aday vana', nf(S.pilot.candidates)], ['Net kazançlı', nf(S.pilot.accepted)], ['Seçilen', nf(S.pilot.prvs)]],
    'basinc:Bir vana': () => [['Ortalama basınç', `${nf(cmp.p_mean.off, 1)} → ${nf(cmp.p_mean.pilot, 1)} m`], ['Kaçak', pc(cmp.leak_m3.pct_pilot)]],
    'yagmur:Çatılar': () => [['Sağanak (İBB AKOM)', `${nf(evx.mm, 1)} mm · 13–14 Ekim 2026`], ['Yıllık yağış', `${nf(S.rain.annual_mm)} mm`], ['Konut çatıları', `${nf(S.rain.roof_m2 / 1e6, 2)} milyon m²`]],
    'yagmur:Ön boşaltma': () => [['Akıllı yağmur deposu', `${nf(S.rain.tank_m3)} m³`], ['Klasik depo sağanak öncesi', `%${nf(100 * S.rain.passive_start)} dolu (tahmin)`]],
    'deprem:Kirli su riski': () => [['Senaryo', 'İBB 2019 · 7,5 Mw'], ['Boru hasarı', nf(Qd.damage_ibb)], ['Asgari içme suyu (Sphere)', '2,5–3 L/kişi/gün']],
    'giris:Sanal Baraj nedir': () => [['Bina deposu', nf(S.counts.smart_tanks)], ['Toplam hacim', `${nf(S.tank_volume_m3)} m³`], ['Bina', nf(S.counts.buildings)], ['Nüfus', nf(S.population)]],
    'ikiz:Bodrum depoları': () => [['Akıllı depo', nf(S.counts.smart_tanks)], ['Toplam hacim', `${nf(S.tank_volume_m3)} m³`], ['Nüfus', nf(S.population)]],
    'ikiz:Bir gün': () => [['Bina', nf(S.counts.buildings)], ['Boru', `${nf(S.counts.pipe_km, 1)} km`], ['Ölçüm bölgesi', nf(S.counts.dmas)]],
    'dolum:Sabah tepesi': () => [['Tepe debi (bugün)', `${nf(sc.off.daily.peak_inflow_m3h)} m³/sa`], ['Puant saatteki pay', `%${nf(100 * sc.off.daily.puant_share, 1)}`]],
    'dolum:Bugün ↔ Sanal Baraj': () => [['Tepe / ortalama', `${nf(sc.off.daily.peak_to_mean, 2)} → ${nf(sc.on.daily.peak_to_mean, 2)}`], ['Günlük su', 'aynı']],
    'dolum:Sonuç': () => [['Tepe debi', `${nf(sc.off.daily.peak_inflow_m3h)} → ${nf(sc.on.daily.peak_inflow_m3h)} m³/sa`], ['Tepe', pc(cmp.peak_inflow_m3h.pct)], ['Pompa faturası', pc(cmp.pump_tl.pct)]],
    'gunes:Sonuç': () => [['Güneş saatinde dolum', `%${nf(100 * S.solar.solar_share.off, 1)} → %${nf(100 * S.solar.solar_share.solar, 1)}`], ['Piyasa maliyeti', pc(100 * (S.solar.ptf_tl.solar / S.solar.ptf_tl.off - 1))], ['Tepe (bu kipte)', pc(cmp.peak_inflow_m3h.pct_solar)]],
    'basinc:Sonuç': () => [['Basınç vanası', nf(S.pilot.prvs)], ['Kaçak', `${nf(cmp.leak_m3.off)} → ${nf(cmp.leak_m3.pilot)} m³/gün`], ['Değişim', pc(cmp.leak_m3.pct_pilot)]],
    'sizinti:Kontrollü yükleme': () => [['Basınç sensörü', nf(L.sensors.dense)], ['Aranacak boru (yalnız sayaç)', `${nf(L.metrics.meter.search_m / 1000, 1)} km`]],
    'sizinti:Olasılık': () => [['Aranacak boru', `${nf(L.metrics.meter.search_m / 1000, 1)} → ${nf(L.metrics.dense.search_m / 1000, 1)} km`], ['Sensör', nf(L.sensors.dense)], ['Konum hatası', `${nf(L.metrics.meter.error_m)} → ${nf(L.metrics.dense.error_m)} m`]],
    'enerji:Hidroforsuz kat': () => [['Hidroforun azalan işi', `${nf(S.energy.direct_saving_kwh_d)} kWh/gün`], ['Girişte boşa giden', `${nf(S.energy.inlet_kwh_d)} kWh/gün`]],
    'enerji:Sonuç': () => [['Türbin', `${nf(S.energy.turbine_kwh_d)} kWh/gün`], ['Kendi elektriğini üreten kit', `%${nf(100 * S.energy.self_powered_share, 1)}`], ['Girişte boşa giden', `${nf(S.energy.inlet_kwh_d)} kWh/gün`]],
    'kesinti:Kesinti': () => [['Bölge', O.dma], ['Kişi', nf(O.persons)], ['Kesinti', `${O.start}.00–${O.end}.00`]],
    'kesinti:Su dönünce': () => [['En düşük basınç', `${nf(O.off.daily.min_pressure_after, 1)} → ${nf(O.on.daily.min_pressure_after, 1)} m`], ['Susuz kişi-saat', `${nf(O.off.daily.unserved_after_ph)} → ${nf(O.on.daily.unserved_after_ph)}`]],
    'deprem:Deprem': () => [['Boru hasarı', nf(Qd.damage_ibb)], ['Saat', `0${Qd.hour}.00`], ['Senaryo', 'İBB 2019']],
    'deprem:Mühür': () => [['Kirli su riski olan kişi', `${nf(Qd.off.daily.risk_persons)} → ${nf(Qd.on.daily.risk_persons)}`], ['Riskteki depo', `${nf(Qd.off.daily.risk_tanks)} → ${nf(Qd.on.daily.risk_tanks)}`], ['Vana kapanması', '< 10 sn']],
    'deprem:Gün sonu': () => [['Temiz su', `${nf(Qd.off.daily.clean_m3_end)} → ${nf(Qd.on.daily.clean_m3_end)} m³`], ['İçme suyu', `${nf(qd(Qd.off.daily.clean_m3_end), 1)} → ${nf(qd(Qd.on.daily.clean_m3_end), 1)} gün`]],
    'yagmur:Sağanak': () => [['Sağanak', `${nf(evx.mm, 1)} mm`], ['Tutulan çatı suyu', `%${nf(100 * evx.passive_share, 1)} → %${nf(100 * evx.smart_share, 1)}`], [`${nf(ev[0].mm)} mm sağanakta`, `%${nf(100 * ev[0].passive_share, 1)} → %${nf(100 * ev[0].smart_share, 1)}`]],
    'gri:Arıtma': () => [['Duş ve banyo payı', `%${nf(100 * S.gray.source_share)}`], ['Tuvalet payı', `%${nf(100 * S.gray.toilet_share)}`]],
    'gri:Sonuç': () => [['Tuvalete gitmeyen içme suyu', `${nf(S.gray.alone_m3_d)} m³/gün`], ...(S.gray.donusum ? [['Kentsel dönüşümle', `${nf(S.gray.donusum.saved_m3_d)} m³/gün`]] : [])],
    'ikiz:Arazi': () => [['Arazi kotu', `${nf(tmin)}–${nf(tmax)} m`, 'Copernicus GLO-30 uydu ölçümü'], ['İlçe', S.name, 'İBB sınırı']],
    'ikiz:Binalar': () => [['Bina', nf(S.counts.buildings), 'OpenStreetMap'], ['Nüfus', nf(S.population)], ['İlçe tüketimi', `${nf(S.calibration.official_daily_m3)} m³/gün`]],
    'ikiz:Boru şebekesi': () => [['Boru', `${nf(S.counts.pipe_km, 1)} km`], ['Ölçüm bölgesi', nf(S.counts.dmas)], ['Hidrolik model', 'EPANET · WNTR', 'açık kaynak model']],
    'ikiz:Bir gün': () => [['Hesap', '24 saat · her boru · her düğüm', 'dijital ikiz'], ['İlçe tüketimi', `${nf(S.calibration.official_daily_m3)} m³/gün`], ['Kayıp-kaçak (İSKİ)', '%18,63']],
    'kesinti:Sıralı dolum': () => [['Dolum hücumu', `${nf(O.off.daily.refill_peak_m3h)} → ${nf(O.on.daily.refill_peak_m3h)} m³/sa`], ['Bölge', O.dma]],
    'bilanco:Toplam': () => [['Su tasarrufu', `${nf(save)} m³/gün`], ['Yılda', `${nf(save * 365 / 1e6, 2)} milyon m³`], ['İlçe tüketiminin', `%${nf(100 * save / S.calibration.official_daily_m3, 1)}`]],
  };
  // veri kartı kaynakları: gerçek veri kaynağıyla, gerisi simülasyon
  const KAYNAK = [[/İSKİ/, 'İSKİ, 2024'], [/İlçe tüketimi/, 'İBB Açık Veri, 2023'], [/^Bina$/, 'OpenStreetMap'], [/Konut çatıları/, 'OpenStreetMap'],
    [/Sağanak/, 'İBB AKOM'], [/Yıllık yağış/, 'MGM'], [/Senaryo|Boru hasarı|^Saat$/, 'İBB 2019 deprem senaryosu'], [/Sphere/, 'Sphere el kitabı'],
    [/Nüfus/, 'ikiz tahmini (OSM + İBB)'], [/Bina deposu|Akıllı depo|Toplam hacim/, 'ikiz tahmini (OSM bina verisi)'], [/^Boru$/, 'OSM yollarından model'],
    [/enerji kotu|Ölçüm bölgesi/, 'model'], [/^Bölge$|^Kişi$|^Kesinti$/, 'ikiz, kesinti senaryosu'], [/Vana kapanması/, 'kit tasarımı'],
    [/Her depoda/, 'plan kuralı']];
  const kaynak = (ad) => KAYNAK.find(([re]) => re.test(ad))?.[1] || 'dijital ikiz simülasyonu';
  // karşılaştırma grafikleri (sunum simülasyonu): bugün ↔ Sanal Baraj, hepsi simülasyondan
  const yTL = (tl) => tl * 365 / 1e6;
  const cubuk = (baslik, birim, satir, not = '') => {
    const mx = Math.max(...satir.map((r) => r[1]));
    return `<h5>${baslik}</h5>` + satir.map(([ad, v, cls]) => `<div class="gr-row ${cls || ''}"><span>${ad}</span><i style="width:${(100 * v / mx).toFixed(1)}%"></i><b>${nf(v, v < 100 ? 1 : 0)} ${birim}</b></div>`).join('') + (not ? `<small>${not}</small>` : '');
  };
  const GRAFIK = {
    tepe: () => {
      const a = sc.off.hourly.inflow_m3h, b = sc.on.hourly.inflow_m3h, mx = Math.max(...a, ...b), W0 = 360, H0 = 120;
      const pl = (v) => v.map((y, h) => `${(h / 23 * W0).toFixed(1)},${(H0 - y / mx * (H0 - 8)).toFixed(1)}`).join(' ');
      return `<h5>Şebekeye giren su, saat saat (m³/sa)</h5><svg viewBox="0 0 ${W0} ${H0 + 14}" class="gr-line">
        <polyline points="${pl(a)}" class="off"/><polyline points="${pl(b)}" class="on"/>
        ${[0, 6, 12, 18, 23].map((h) => `<text x="${(h / 23 * W0).toFixed(0)}" y="${H0 + 12}">${String(h).padStart(2, '0')}</text>`).join('')}</svg>
        <div class="gr-leg"><span class="off">Bugün · tepe ${nf(Math.max(...a))}</span><span class="on">Sanal Baraj · tepe ${nf(Math.max(...b))}</span></div>`;
    },
    fatura: () => cubuk('İdarenin pompa faturası (milyon TL/yıl)', '', [['Bugün', yTL(cmp.pump_tl.off), 'off'], ['Sanal Baraj', yTL(cmp.pump_tl.on), 'on'], ['+ basınç pilotu', yTL(cmp.pump_tl.pilot), 'on']],
      `Yılda ${nf(yTL(cmp.pump_tl.off - cmp.pump_tl.on), 1)} milyon TL daha az, basınç pilotuyla ${nf(yTL(cmp.pump_tl.off - cmp.pump_tl.pilot), 1)} · enerji neredeyse aynı, ucuz saate kayıyor · EPDK tarifesi (yaklaşık)`),
    kacak: () => cubuk('Şebekede kaçan su (m³/gün)', '', [['Bugün', cmp.leak_m3.off, 'off'], ['Basınç pilotu', cmp.leak_m3.pilot, 'on']],
      `Günde ${nf(cmp.leak_m3.off - cmp.leak_m3.pilot)} m³ daha az · yılda ~${nf(yTL((cmp.leak_m3.off - cmp.leak_m3.pilot) * S.pilot.water_value_tl_m3), 1)} milyon TL (m³ ${nf(S.pilot.water_value_tl_m3)} TL, tahmin)`),
    fiyat: () => `<h5>Elektrik pahalanırsa: yıllık pompa faturası (milyon TL)</h5>` + [1, 1.5, 2].map((k) => {
      const o = k * yTL(cmp.pump_tl.off), n = k * yTL(cmp.pump_tl.on), mx = 2 * yTL(cmp.pump_tl.off);
      return `<div class="gr-pair"><span>× ${nf(k, k % 1 ? 1 : 0)}</span><div><i class="off" style="width:${(100 * o / mx).toFixed(1)}%"></i><i class="on" style="width:${(100 * n / mx).toFixed(1)}%"></i></div><b>fark ${nf(o - n, 1)}</b></div>`;
    }).join('') + `<div class="gr-leg"><span class="off">Bugün</span><span class="on">Sanal Baraj</span></div><small>Fiyat çarpanı senaryo; kazanç fiyatla birlikte büyür</small>`,
  };
  const SIM = 'Kaynak: Bayrampaşa dijital ikizi, simülasyon';
  GRAFIK.basinc = () => cubuk('Ortalama şebeke basıncı (m)', '', [['Bugün', cmp.p_mean.off, 'off'], ['Basınç pilotu', cmp.p_mean.pilot, 'on']],
    `${S.pilot.candidates} aday vana ikizde tek tek denendi, ${S.pilot.prvs} vana seçildi · ${SIM}`);
  GRAFIK.sizinti = () => cubuk('Sızıntı için taranacak boru (km)', '', [['Yalnız bölge sayacı', L.metrics.meter.search_m / 1000, 'off'], [`Kit + ${L.sensors.dense} sensör`, L.metrics.dense.search_m / 1000, 'on']],
    `Gece 03.00, kontrollü yükleme, 6 rastgele sızıntı · ${SIM}`);
  GRAFIK.kesinti = () => cubuk('Su dönünce en düşük basınç (m)', '', [['Şamandıra (bugün)', O.off.daily.min_pressure_after, 'off'], ['Orkestratör', O.on.daily.min_pressure_after, 'on']],
    `${O.dma}, ${nf(O.persons)} kişi, ${O.start}.00–${O.end}.00 kesinti · ${SIM}`);
  GRAFIK.deprem = () => cubuk('Depremde gün sonu temiz su (m³)', '', [['Şamandıra (bugün)', Qd.off.daily.clean_m3_end, 'off'], ['Akıllı kit (mühür)', Qd.on.daily.clean_m3_end, 'on']],
    `Hasar: İBB 2019 deprem senaryosu (7,5 Mw) · içme suyu 3 L/kişi/gün (Sphere) · ${SIM}`);
  GRAFIK.tasarruf = () => cubuk('Günde kazanılan içme suyu (m³)', '', [['Basınç pilotu (kaçak)', cmp.leak_m3.off - cmp.leak_m3.pilot, 'on'], ['Yağmur suyu', S.gray.with_rain_rain_m3_y / 365, 'on'], ['Gri su', S.gray.with_rain_gray_m3_y / 365, 'on']],
    `Toplam ${nf(save)} m³/gün, tüketimin %${nf(100 * save / S.calibration.official_daily_m3, 1)} kadarı (üst sınır) · yağış: MGM · tüketim: İBB 2023`);
  GRAFIK.yedek = () => cubuk('Deprem yedeğinin altına inen depo hacmi (%)', '', [['Ölçmeden plan (zamanlayıcı)', 15.6, 'off'], ['Kit ölçüp düzeltiyor', 0.8, 'on']],
    `Talep ±%20 saptığında, 200 deneme · ${SIM}`);
  // dijital ikiz nasıl çalışır: gerçek veri → model → yapay zekâ → saha, her kutunun kaynağıyla
  GRAFIK.zincir = () => `<h5>Dijital ikiz nasıl çalışıyor?</h5><div class="gr-zincir">` + [
    ['Gerçek veri', `İBB tüketim ${nf(S.calibration.official_daily_m3)} m³/gün · İSKİ kayıp-kaçak %18,63 · OSM ${nf(S.counts.buildings)} bina · Copernicus kot`],
    ['Hidrolik model', `EPANET/WNTR: ${nf(S.counts.pipe_km, 1)} km boru, ${S.counts.dmas} ölçüm bölgesi, her saat debi ve basınç`],
    ['Yapay zekâ', 'Optimizasyon dolum planı · olasılıkla sızıntı yeri · dil modeliyle konuşma'],
    ['Saha', `${nf(S.counts.smart_tanks)} depodaki kit planı alır, 15 dakikada bir ölçüm gönderir`],
  ].map(([a, b], j) => `<div><i>${j + 1}</i><b>${a}</b><span>${b}</span></div>`).join('<em>↓</em>') + `</div>`;
  // hangi paragrafta hangi grafik: 'bölüm-paragraf' → parça parça liste (son öğe tekrar eder)
  const GRAFIK_PLAN = { '1-0': ['tepe'], '2-0': ['zincir'], '2-1': ['zincir'], '3-1': ['tepe'], '4-0': ['kacak'], '4-1': ['basinc', null],
    '5-0': ['tepe'], '5-1': ['sizinti'], '5-3': ['yedek'], '6-1': ['deprem'], '6-2': [null, 'deprem'], '7-0': ['fatura'], '7-1': ['sizinti'],
    '7-2': ['kesinti'], '7-3': ['tasarruf'], '8-1': ['tasarruf'] };
  // gömülü ürün stüdyosu: sunum filminin son bölümü. Arka planda bir kez yüklenir; yalnız kendi sahnelerinde çizer.
  const UF = {
    el: null, ready: false, data: null, wait: null,
    load() {
      if (this.el) return;
      const f = document.createElement('iframe'); f.id = 'film-urun'; f.setAttribute('aria-hidden', 'true');
      const q = new URLSearchParams({ gom: '1' }), bl = new URLSearchParams(location.search).get('bolge'); if (bl) q.set('bolge', bl);
      f.src = `urun.html?${q}`; document.body.appendChild(f); this.el = f;
      addEventListener('message', (e) => {
        if (e.source !== f.contentWindow || e.data?.sb !== 'urun-hazir') return;
        try { this.data = f.contentWindow.urunGom.list(); this.ready = true; } catch { this.ready = false; }
        const w = this.wait; this.wait = null; w?.();
      });
    },
    api() { try { return this.ready ? this.el.contentWindow.urunGom : null; } catch { return null; } },
    show(pid, title, off, paused) { const a = this.api(); if (!a) return; this.el.classList.add('on'); a.show(pid, title, off); a.pause(!!paused); },
    hide() { if (!this.el) return; this.el.classList.remove('on'); this.api()?.active(false); },
    pause(v) { if (this.el?.classList.contains('on')) this.api()?.pause(v); },
  };
  // sunum simülasyonu (?film=sunum): alt yazılar takımın iki sayfalık konuşma metni (web/ikiz3d/sunum-metin.json, scripts/
  // iki_sayfa_metin.py üretir), sırasıyla. Ses yok. Her paragraf cümle sınırından okunur parçalara bölünür; her parçanın süresi
  // kelime sayısıyla orantılı, toplam tam 5 dk (SUNUM_SN_TOPLAM). Sahneler paragraf paragraf PLAN'dan; veri kartları VERI'den.
  const SUNUM_SN_TOPLAM = 300, SUNUM_GAP = 0.25, PARCA = 28;   // sunum tam 5 dk; sahne arası; bir parçada en çok kelime
  let METIN = null;
  const metinYukle = () => METIN ? Promise.resolve(METIN) : fetch('sunum-akis.json').then((r) => r.json()).then((m) => (METIN = m)).catch(() => (METIN = []));
  const sh = (id, k, extra = {}) => { const x = FILMS[id].shots().find((y) => y.k === k); return { ...x, ...extra, vk: `${id}:${k}` }; };
  const us = (pid, bolum) => ({ urun: pid, bolum, vk: `urun:${bolum}` });
  const ag = { mode: 'dolum', scen: 'on', hour: 6, play: true, speed: 0.8, xray: false, cam: orbit(6400, 58, 0, 45), vk: 'ag', dmaEtiket: true };
  const kapanis = { mode: 'bilanco', hour: 18, play: true, speed: 0.6, cam: orbit(8200, 60, 0, 70), vk: 'bilanco:Toplam' };
  const BASLIKLAR = ['Akıllı dolum', 'Basınç yönetimi', 'Sızıntı tespiti', 'Yağmur suyu', 'Gri su', 'Kesinti ve deprem'];
  // PLAN[bölüm][paragraf] = o paragrafın sahneleri (alt yazı parçalarına sırayla dağılır, son sahne gerekirse tekrar eder)
  const ug = (x) => ({ ...x, genis: true });   // geniş kalsın (arazi ve binaların yükselişi)
  const PLAN = () => [
    [[sh('giris', 'Sanal Baraj nedir')], [ag], [sh('ikiz', 'Bodrum depoları'), sh('ikiz', 'Bina içi')]],
    [[sh('dolum', 'Sabah tepesi')]],
    [[ug(sh('ikiz', 'Arazi')), ug(sh('ikiz', 'Binalar'))], [sh('ikiz', 'Boru şebekesi'), sh('ikiz', 'Bir gün')]],
    [[us('kit', '24 saat çalışırken')], [sh('dolum', 'Bugün ↔ Sanal Baraj')]],
    [[sh('basinc', 'Gece basıncı')], [sh('basinc', 'Aday vanalar'), us('kit', 'Kit kutusu: denetleyici ve modem')], [us('ikiz', 'Gerçekle sınama')]],
    [[sh('dolum', 'Bina deposu')], [sh('sizinti', 'Kontrollü yükleme'), sh('sizinti', 'Olasılık')], [us('ikiz', 'Konuşan Su')], [sh('dolum', 'Bugün ↔ Sanal Baraj')]],
    [[sh('deprem', 'Deprem')], [sh('deprem', 'Kirli su riski'), sh('deprem', 'Mühür')], [us('kit', 'Deprem anı'), sh('deprem', 'Gün sonu')]],
    [[sh('dolum', 'Sonuç')], [sh('sizinti', 'Olasılık')], [sh('kesinti', 'Sıralı dolum'), sh('kesinti', 'Su dönünce')], [sh('yagmur', 'Sağanak'), sh('gri', 'Arıtma'), sh('bilanco', 'Toplam')]],
    [[sh('ikiz', 'Bir gün')], [kapanis]],
  ];
  // sunum kamerası: geniş dış görünüm yerine konunun olduğu yere iner, sahne boyunca yavaşça yaklaşır ve döner
  const merkezde = (t) => !t || (Math.abs(t[0] - C[0]) < 1 && Math.abs(t[2] - C[1]) < 1);
  const yakin = (c) => (!c || c === 'keep' || !c.orbit) ? c : { ...c, dist: Math.min(Math.max(c.dist * 0.42, 900), 2600), d1: 0.72,
    tilt: Math.min(c.tilt, 54), h1: c.h0 + Math.sign(c.h1 - c.h0 || 1) * Math.max(Math.abs(c.h1 - c.h0), 45), tgt: merkezde(c.tgt) ? null : c.tgt };
  // jüri soruları (sunum simülasyonu): fareyle; "Sorular" düğmesi listeyi açar, soruya tıklayınca simülasyon o sahneye gider, cevap kartı ve grafik çıkar.
  // "Filme dön" filmi kaldığı saniyeden sürdürür. Rakamlar simülasyon ve RAPOR'dan; tahminler "tahmin" yazılı.
  const SORULAR = [
    { q: 'Yapay zekâ ne yapıyor? Bu bir zamanlayıcıdan farklı mı?', shot: () => sh('dolum', 'Bugün ↔ Sanal Baraj'), grafik: 'yedek',
      c: ['Üç iş: optimizasyon dolum planını kurar, olasılık hesabı sızıntının yerini bulur, dil modeli işletmeciyle konuşur.',
        'Herkes vanayı geceye ayarlarsa tepe yok olmaz, geceye taşınır: altı gece saatinde ~4.300 m³/sa (bugünkü tepe 2.612).',
        'Talep %20 saparsa ölçmeden uygulanan plan depoların %15,6 kadarını yedeğin altına indiriyor; kit ölçüp düzeltince %0,8.'] },
    { q: 'Dijital ikiz hangi verilerle kuruldu, gerçekle tutarlı mı?', shot: () => sh('ikiz', 'Boru şebekesi'), grafik: 'zincir',
      c: [`OpenStreetMap ${nf(S.counts.buildings)} bina, Copernicus uydu kotu, İBB 2023 ilçe tüketimi (${nf(S.calibration.official_daily_m3)} m³/gün), İSKİ kayıp-kaçak %18,63.`,
        `${nf(S.counts.pipe_km, 1)} km boru yollardan türetildi; gerçek İSKİ boru haritası pilotta gelecek.`,
        'Sınama: ikizin basıncı yüksek bulduğu mahallelerde İBB kayıtlarında arıza gerçekten fazla. Susuzluk şikâyetini açıklamıyor (arza da bağlı).'] },
    { q: 'Gri su sağlık açısından güvenli mi?', shot: () => us('gri', 'Kalite güvencesi'), grafik: 'tasarruf',
      c: ['Yalnız duş ve lavabo suyu; filtre ve ultraviyoleyle arıtılıp yalnız tuvalette kullanılıyor (yönetmelikle aynı).',
        'Bulanıklık ve UV lambası sürekli ölçülür; kalite bozulursa üç yollu vana suyu kanalizasyona çevirir, tuvalet şebekeden beslenir.',
        `Hava boşluğu: içme suyuna geri akış yok. Sınırlar TS EN 16941-2; pilotta ölçeceğiz. Kazanç günde ${nf(S.gray.alone_m3_d)} m³.`] },
    { q: 'Kit ne kadar, parayı kim öder?', shot: () => us('kit', 'Maliyet'), grafik: 'fatura',
      c: ['Bina başına 245–425 € (tahmin), standart sanayi parçaları; bir tesisatçı yaklaşık iki saatte takar.',
        `İlk müşteri İSKİ: pompa faturası yılda ~${nf(yTL(cmp.pump_tl.off - cmp.pump_tl.on), 1)} milyon TL azalıyor, tepe düşünce terfi ve boru yatırımı ertelenir.`,
        'Kentsel dönüşümde müteahhit gri su ve yağmur deposu yükümlülüğüne aynı kitle uyar.'] },
    { q: 'Herkes kit takmazsa işe yarar mı?', shot: () => sh('dolum', 'Katılım'), grafik: 'tepe',
      c: [`Binaların yarısı takınca tepe kazancının tamamı geliyor (%50 katılımda −%${nf(Math.abs(half?.peak_pct ?? 29.1), 1)}).`,
        '%10 katılımda bile tepe −%6,1; her oran ayrı simüle edildi.',
        'Kriz kazancı her yeni binayla artıyor: depremde kirli su riski katılımla doğrusal azalıyor.'] },
    { q: 'Enerji tasarrufu var mı?', shot: () => sh('dolum', 'Sonuç'), grafik: 'fatura',
      c: [`Pompa enerjisi neredeyse aynı (%${nf(Math.abs(cmp.pump_kwh.pct), 1)}); enerji ucuz saate kayıyor. Kazanç fatura ve tepe yükünde (fatura −%${nf(Math.abs(cmp.pump_tl.pct), 1)}).`,
        'Pompa daha az değil, daha düz yükte çalışır.',
        'Gerçek enerji kazancı tasarruf edilen sudan: yılda ~1,4 milyon kWh pompa enerjisi.'] },
    { q: 'Kaçağı gerçekten azaltıyor mu?', shot: () => sh('basinc', 'Sonuç'), grafik: 'kacak',
      c: ['Depo zamanlaması tek başına kaçağı neredeyse hiç düşürmüyor (−%0,2); bunu açıkça söylüyoruz.',
        `Kaçağı düşüren basınç yönetimi: ${S.pilot.candidates} aday vana ikizde tek tek denendi, ${S.pilot.prvs} vana seçildi, kaçak −%12,5.`,
        'Vana yeri tahminle seçilince enerji %8,9 artıyordu; ikizde denenince enerji de düştü.'] },
    { q: 'Depremde elektrik ve internet kesilirse ne olur?', shot: () => us('kit', 'Deprem anı'), grafik: 'deprem',
      c: ['Hayati karar kitte: ivmeölçer sarsıntıyı hisseder, vana buluta sormadan on saniyeden kısa sürede kapanır.',
        'Batarya elektrik kesilince kiti çalışır tutar; internet koparsa kit son planı sürdürür.',
        `Deposuna kirli su girebilecek kişi ${nf(Qd.off.daily.risk_persons)} → 0; gün sonunda ${nf(Qd.on.daily.clean_m3_end)} m³ temiz su (${nf(qd(Qd.on.daily.clean_m3_end), 1)} gün).`] },
    { q: 'Biri sistemi ele geçirirse? Siber güvenlik?', shot: () => us('kit', 'Bağlantı koparsa, biri saldırırsa'), grafik: null,
      c: ['Kit yalnız çift imzalı komutu kabul eder: planlayıcı ve planı ikizin güvenli sınırlarına göre denetleyen bağımsız doğrulayıcı.',
        'Her kitin kendi anahtarı ve sıra numarası var; eski komut tekrar gönderilemez.',
        'Komut ne derse desin fiziksel sınırlar geçerli: depo %20 altına inmez, deprem mührü yerelde.'] },
    { q: 'Pilot nasıl olacak, ilk adım ne?', shot: () => ({ ...ag }), grafik: 'zincir',
      c: ['İSKİ ile tek bir ölçüm bölgesi (DMA). 1. aşamada kit bile gerekmez: ikiz İSKİ verisiyle kalibre edilir, öneri üretir.',
        '2. aşamada bölgenin vanaları ikize bağlanır, 3. aşamada binalara kit takılır.',
        'Ölçülecekler: tepe debi, basınç, kaçak, depo seviyesi. Aynı yöntem ek ayarsız altı ilçede çalıştı.'] },
  ];
  // paragrafı cümle sınırından en çok PARCA kelimelik alt yazılara böl
  const parcala = (p) => {
    // önce cümleler (nokta + boşluk; "76.992" gibi sayıları bölmez), çok uzun cümle noktalı virgülden bölünür
    const bol = (t, re) => t.split(re).map((x) => x.trim()).filter(Boolean);
    const cumle = bol(p, /(?<=[.!?])\s+/).flatMap((c) => (c.split(/\s+/).length > PARCA ? bol(c, /(?<=;)\s+/) : [c]));
    const out = []; let cur = '';
    for (const c of cumle) { const n = (cur + ' ' + c).trim().split(/\s+/).length; if (cur && n > PARCA) { out.push(cur); cur = c; } else cur = (cur + ' ' + c).trim(); }
    if (cur) out.push(cur); return out;
  };
  FILMS.sunum = { title: 'Sanal Baraj', sub: 'Sunum simülasyonu', noMusic: true, noVoice: true, studio: true, metin: true, gap: SUNUM_GAP,
    shots: () => {
      if (!METIN?.length) return [];
      const plan = PLAN(), all = [];
      // her bölümün bütün parçaları: konu bitene kadar küçük metin panelinde durur, okunan parça vurgulanır
      const bolumParca = METIN.map((b) => b.paragraflar.map((p) => parcala(p)));
      METIN.forEach((b, bi) => b.paragraflar.forEach((p, pi) => {
        const sahne = plan[bi]?.[pi] || plan[bi]?.at(-1) || [kapanis];
        const parca = parcala(p), n = Math.max(parca.length, sahne.length), gl = GRAFIK_PLAN[`${bi}-${pi}`];
        const kelP = Math.max(p.split(/\s+/).length, 7 * sahne.length);   // kısa paragrafta sahne çok kısa kalmasın
        for (let j = 0; j < n; j++) {
          const sc = sahne[Math.floor(j * sahne.length / n)], k = Math.floor(j * parca.length / n), t = parca[k];
          all.push({ ...sc, cam: sc.genis ? sc.cam : yakin(sc.cam), speed: sc.play ? (sc.speed || 1) * 1.5 : sc.speed,
            text: t, k: b.baslik, sec: bi, secBaslik: b.baslik, secParca: bolumParca[bi], pi, ki: k, veri: VERI[sc.vk]?.(), kel: kelP / n,
            grafik: gl ? gl[Math.min(j, gl.length - 1)] : null,
            ...(pi === 0 && j === 0 ? { chapter: [b.baslik.replace(/"/g, ''), 'Sanal Baraj · Bayrampaşa dijital ikizi'] } : {}), ...(j > 0 ? { konular: undefined } : {}) });
        }
      }));
      // süre: toplam tam 5 dakika; her parça kelime sayısıyla orantılı (metin kısalırsa ya da uzarsa kendiliğinden uyar)
      const kelTop = all.reduce((a, x) => a + x.kel, 0), kalan = SUNUM_SN_TOPLAM - CARD - all.length * SUNUM_GAP;
      return all.map((x) => ({ ...x, dur: kalan * x.kel / kelTop }));
    } };
  let F = null, voice = true;
  // süre: her sahne konuşma süresi kadar (en az 9 sn) + geçiş; başta 2,6 sn başlık kartı
  const shotDur = (x) => x.dur || Math.max(9, (voice && ctx.voiceDur?.(x.text)) ? ctx.voiceDur(x.text) + 1.2 : x.text.length / 13);
  const gapOf = (f) => f.gap ?? GAP;
  const duration = (id) => CARD + FILMS[id].shots().reduce((a, x) => a + shotDur(x) + gapOf(FILMS[id]), 0);
  const mmss = (t) => { t = Math.floor(t + 0.01); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  const clock = () => (F.paused || F.soru ? F.at : F.at + (performance.now() - F.t0) / 1000);   // filmin içindeki saniye
  // geri oku: film yavaşça kararır, sonra ikize döner
  function leave() {
    if (!F || F.leaving) return; F.leaving = true;
    pause(true); document.body.classList.add('film-out');
    setTimeout(() => { stop(); document.body.classList.remove('film-out'); }, 450);
  }
  function stop() {
    if (!F) return;
    F = null; $('#film-soru')?.classList.remove('on'); $('#film-sorular')?.classList.remove('on'); if ($('#film-konu')) $('#film-konu').innerHTML = ''; if ($('#film-metin')) { $('#film-metin').hidden = true; $('#film-metin').dataset.sec = ''; } if ($('#film-grafik')) { $('#film-grafik').innerHTML = ''; $('#film-grafik').dataset.g = ''; $('#film-grafik').classList.remove('in'); }
    document.body.classList.remove('film', 'film-paused', 'sunum-sim'); $('#film').hidden = true; if ($('#film-veri')) $('#film-veri').innerHTML = ''; W.controls.enabled = true;
    B.uni.uGrow.value = 1; NW.setVisible(true); ctx.LIFE?.setVisible(true); ctx.holoOff = false;
    UF.hide(); ctx.hide3d = false; ctx.filmDma = false;
    ctx.stopVoice?.(); ctx.music?.stop();
    api.setCompare(false); api.exitClose(true);
  }
  function play(id) {
    const film = FILMS[id]; if (!film) return;
    // sunum filmi stüdyo yüklenmeden başlamaz (en çok 25 sn beklenir; gelmezse stüdyosuz oynar)
    if (film.metin && !METIN) { metinYukle().then(() => play(id)); return; }
    if (film.studio && !UF.ready && !UF.gaveUp) {
      UF.load(); let done = false; const go = () => { if (done) return; done = true; play(id); };
      UF.wait = go; setTimeout(() => { UF.gaveUp = true; go(); }, 25000);
      api.toast?.('Ürün stüdyosu hazırlanıyor…'); return;
    }
    api.stopTour?.(); stop();
    F = { id, film, shots: film.shots(), i: -1, cam: null, t: 0, at: 0, t0: performance.now(), paused: false, card: true };
    // sahnelerin film içindeki başlangıç saniyeleri (ileri/geri sarma ve ilerleme çubuğu için)
    F.starts = []; let acc = CARD; for (const x of F.shots) { F.starts.push(acc); acc += shotDur(x) + gapOf(film); }
    F.total = acc;
    marks(); ui();
    $('#film-time').textContent = `0:00 / ${mmss(F.total)}`; $('#film-bar').style.width = '0%';
    document.body.classList.add('film'); document.body.classList.toggle('sunum-sim', id === 'sunum'); $('#film').hidden = false; W.controls.enabled = false;
    if (!film.noMusic) ctx.music?.start(); else ctx.music?.stop();
    $('#film-title').textContent = film.title; $('#film-sub').textContent = film.sub;
    $('#film-card').classList.remove('in'); void $('#film-card').offsetWidth; $('#film-card').classList.add('in');
    if (film.studio) UF.load();
  }
  // k. sahneye gir; off: sahnenin içinde kaçıncı saniyeden (sarma ve devam için). Anlatım update içinde başlar.
  function enter(k, off, s0) {
    const s = s0 || F.shots[k], tok = (F.tok = {});
    F.i = k; F.t = off; F.dur = shotDur(s); F.vs = false; F.katI = -1;
    ctx.filmDma = !!s.dmaEtiket;
    ctx.stopVoice?.();
    if (s.urun) {   // stüdyo sahnesi: ikiz çizmeyi bırakır, stüdyo çerçevesi öne gelir
      ctx.hide3d = true; api.play(false); UF.show(s.urun, s.bolum, off, F.paused); F.cam = null; F.grow = null;
    } else {
      if (ctx.hide3d) { ctx.hide3d = false; UF.hide(); }
      api.exitClose(false); api.setCompare(false);
      ctx.holoOff = s.net === false || !!s.grow;
      const hour = s.hour != null && s.play ? s.hour + off * (s.speed || 1) * 0.5 : s.hour;
      api.setMode(s.mode, { scen: s.scen, hour, noClose: true, keepCam: true });
      if (s.xray != null) api.setXray(s.xray);
      if (s.compare) api.setCompare(true);
      if (!s.kat) api.setKatilim?.(1);
      NW.setVisible(s.net !== false); ctx.LIFE?.setVisible(s.life !== false);
      F.grow = s.grow || null; B.uni.uGrow.value = s.grow ? s.grow[0] : 1;
      api.play(!!s.play && !F.paused); ctx.speed = s.speed || 1;
      if (s.close) api.enterClose();
      F.cam = s.cam === 'keep' ? null : s.cam;
      if (F.cam && F.cam.tgt === null) F.cam = { ...F.cam, tgt: api.modes.find((m) => m.id === s.mode)?.cam?.target || [C[0], 40, C[1]] };
    }
    if (s.chapter && off < 1) { $('#film-title').textContent = s.chapter[0]; $('#film-sub').textContent = s.chapter[1];
      $('#film-card').classList.remove('in'); void $('#film-card').offsetWidth; $('#film-card').classList.add('in'); }
    else $('#film-card').classList.remove('in');
    const vp = $('#film-veri'); if (vp) { vp.innerHTML = (s.veri || []).map(([a, b, k]) => `<div><small>${a}</small><b>${b}</b>${F.film.metin ? `<em>${k || kaynak(a)}</em>` : ''}</div>`).join(''); vp.classList.remove('in'); void vp.offsetWidth; vp.classList.toggle('in', !!s.veri?.length); }
    const kn = $('#film-konu'); if (kn) {   // konu başlıkları: anlatım boyunca sırayla; sarıldıysa geçmişler hemen görünür
      const L = s.konular || [], step = (F.dur * 0.82) / Math.max(L.length, 1);
      kn.innerHTML = L.map((t, j) => `<span style="animation-delay:${Math.max(0, 0.6 + j * step - off).toFixed(2)}s"><i>${j + 1}</i>${t}</span>`).join('');
      kn.classList.toggle('on', L.length > 0);
    }
    const gp = $('#film-grafik'); if (gp) {   // karşılaştırma grafiği
      const id = s.grafik || ''; gp.classList.toggle('sol', !!s.urun);   // stüdyoda bilgi kartı sağda: grafik sola
      if (gp.dataset.g !== id) { gp.dataset.g = id; gp.innerHTML = id ? GRAFIK[id]() : ''; gp.classList.remove('in'); void gp.offsetWidth; gp.classList.toggle('in', !!id); }
    }
    const mp = $('#film-metin'); if (mp) {   // sunum: konu metni bölüm boyunca ekranda, okunan parça vurgulu
      if (s.secParca) {
        if (mp.dataset.sec !== String(s.sec)) {
          mp.dataset.sec = s.sec;
          mp.innerHTML = `<h4>${s.secBaslik}</h4>` + s.secParca.map((ps, a) => `<p>${ps.map((t, b) => `<span data-k="${a}-${b}">${t}</span>`).join(' ')}</p>`).join('');
        }
        mp.querySelectorAll('span').forEach((x) => x.classList.toggle('on', x.dataset.k === `${s.pi}-${s.ki}`));
        const on = mp.querySelector('span.on'); if (on) mp.scrollTo({ top: Math.max(0, on.offsetTop - mp.clientHeight * 0.3), behavior: 'smooth' });
        mp.hidden = false;
      } else { mp.hidden = true; mp.dataset.sec = ''; }
    }
    $('#film-cap').textContent = s.text; $('#film-cap').classList.remove('in'); void $('#film-cap').offsetWidth; $('#film-cap').classList.add('in');
    $('#film-n').textContent = `${F.film.title} · ${k + 1} / ${F.shots.length}`;
    void tok; ui();
  }
  const v = new THREE.Vector3(), tv = new THREE.Vector3();
  const shotAt = (t) => { let k = -1; F.starts.forEach((s0, j) => { if (s0 <= t) k = j; }); return k; };
  // --- oynatıcı: video gibi. Durdur/devam kaldığı yerden; çubukta tıklanan saniyeye atlar; sahne başına dönmez.
  function seekTo(t) {
    if (!F) return;
    F.at = Math.max(0, Math.min(t, F.total - 0.05)); F.t0 = performance.now();
    const k = shotAt(F.at);
    if (k < 0) { F.i = -1; ctx.stopVoice?.(); if (ctx.hide3d) { ctx.hide3d = false; UF.hide(); } }
    else enter(k, F.at - F.starts[k]);
    tick(0, true);
  }
  function pause(want) {
    if (!F) return;
    if (F.soru) { donus(); return; }
    want = want ?? !F.paused;
    if (want === F.paused) return;
    const s = F.shots[F.i];
    if (want) { F.at = clock(); F.paused = true; ctx.pauseVoice?.(); api.play(false); UF.pause(true); }
    else {
      F.t0 = performance.now(); F.paused = false;
      if (F.vs) ctx.resumeVoice?.();
      if (s && !s.urun) api.play(!!s.play);
      UF.pause(false);
    }
    ui();
  }
  const goto = (k) => { if (F) seekTo(F.starts[Math.max(0, Math.min(F.shots.length - 1, k))]); };
  const prev = () => { if (!F) return; goto(Math.max(0, F.i - 1)); };   // bir sahne geri
  const fwd = () => { if (!F) return; if (F.i >= F.shots.length - 1) stop(); else goto(F.i + 1); };
  const seek = (frac) => { if (F) seekTo(frac * F.total); };
  function ui() {
    const b = $('#film-play'); if (b) { b.textContent = F?.paused ? '▶' : '❚❚'; b.title = F?.paused ? 'Devam (boşluk)' : 'Durdur (boşluk)'; }
    document.body.classList.toggle('film-paused', !!F?.paused);
    markOn();
  }
  // ilerleme çubuğu: her bölmenin başında çizgi, üstünde konusu. Tam filmde sahneler yerine bölümler (bölüm başlığı).
  function marks() {
    const el = $('#film-marks'); if (!el || !F) return;
    const seg = [];
    if (F.shots.some((x) => x.chapter)) F.shots.forEach((x, j) => { if (j === 0 || x.chapter) seg.push({ j, k: x.chapter?.[0] || F.film.title }); });
    else F.shots.forEach((x, j) => seg.push({ j, k: x.k || `Sahne ${j + 1}` }));
    F.seg = seg;
    el.innerHTML = seg.map((g, n) => {
      const a = F.starts[g.j], b = n + 1 < seg.length ? F.starts[seg[n + 1].j] : F.total;
      return `<i style="left:${(100 * a / F.total).toFixed(2)}%"></i><b data-n="${n}" style="left:${(100 * (a + b) / 2 / F.total).toFixed(2)}%;max-width:${(100 * (b - a) / F.total).toFixed(2)}%">${g.k}</b>`;
    }).join('');
  }
  function markOn() {   // içinde bulunulan bölmenin konusunu vurgula
    if (!F?.seg) return; let n = 0; F.seg.forEach((g, m) => { if (g.j <= F.i) n = m; });
    document.querySelectorAll('#film-marks b').forEach((b) => b.classList.toggle('on', +b.dataset.n === n));
  }
  function tick(dt, still) {
    if (F.soru) { F.t = (performance.now() - F.soru.t0) / 1000; kamera(dt, still, F.soru.s); return; }
    const el = Math.min(clock(), F.total);
    $('#film-time').textContent = `${mmss(el)} / ${mmss(F.total)}`; $('#film-bar').style.width = `${(100 * el / F.total).toFixed(2)}%`;
    if (F.paused && !still) return;
    if (el >= F.total - 0.05 && !F.paused) { stop(); return; }
    const k = shotAt(el);
    if (k < 0) return;   // açılış kartı
    if (k !== F.i) enter(k, el - F.starts[k]);
    const s = F.shots[k]; F.t = el - F.starts[k];
    // anlatım: sahne başından VD sn sonra; sarıldıysa kayıtlı sesin o saniyesinden
    if (!F.paused && voice && !F.film.noVoice && ctx.speak && !F.vs && F.t >= VD && F.t < F.dur) {
      F.vs = true; const from = F.t - VD, d = ctx.voiceDur?.(s.text);
      if (from < 0.4 || (d && from < d - 0.3)) ctx.speak(s.text, null, from);
    }
    if (s.kat && D.katilim) { const j = Math.min(D.katilim.length - 1, Math.floor((F.t - 0.6) / 1.5)); if (j >= 0 && j !== F.katI) { F.katI = j; api.setKatilim(D.katilim[j].participation); } }
    if (F.grow) B.uni.uGrow.value = F.grow[0] + (F.grow[1] - F.grow[0]) * ease(Math.min(F.t / (F.dur * 0.8), 1));
    kamera(dt, still, s);
  }
  function kamera(dt, still, s) {
    if (s.kat && D.katilim) { const j = Math.min(D.katilim.length - 1, Math.floor((F.t - 0.6) / 1.5)); if (F.soru && j >= 0 && j !== F.katI) { F.katI = j; api.setKatilim(D.katilim[j].participation); } }
    const c = F.cam; if (!c) return;
    const q = Math.min(F.t / F.dur, 1), r = Math.PI / 180, hd = (c.h0 + (c.h1 - c.h0) * q) * r, tl = c.tilt * r;
    const tg = c.tgt || [W.controls.target.x, W.controls.target.y, W.controls.target.z];
    const ds = c.dist * (1 + ((c.d1 || 1) - 1) * ease(q));   // d1: sahne sonunda uzaklık çarpanı (yavaş yaklaşma)
    v.set(tg[0] + ds * Math.sin(tl) * Math.sin(hd), tg[1] + ds * Math.cos(tl), tg[2] + ds * Math.sin(tl) * Math.cos(hd));
    // yumuşak takip: sahne değişince kamera kayarak yeni yörüngeye girer; sarınca hemen yerine oturur
    const a = still ? 1 : Math.min(dt * 1.6, 1);
    W.camera.position.lerp(v, a); W.controls.target.lerp(tv.set(...tg), a);
  }
  function update(dt) { if (F) tick(dt, false); }
  function soruListe(v) {
    const el = $('#film-sorular'); if (!el || !F) return;
    if (!el.innerHTML) el.innerHTML = '<h5>Jüri soruları <small>Soruya tıkla: simülasyon o konuya gider · tekrar "Sorular" ile kapanır</small></h5>' +
      SORULAR.map((x, i) => `<button data-i="${i}"><i>${i + 1}</i>${x.q}</button>`).join('');
    el.classList.toggle('on', v ?? !el.classList.contains('on'));
  }
  function soru(i) {
    const Q = SORULAR[i]; if (!F || !Q) return;
    if (!F.soru) { F.at = clock(); F.donusAt = F.at; F.donusPaused = F.paused; }
    F.paused = false; soruListe(false);
    const s = { ...Q.shot(), grafik: Q.grafik || '', veri: null }; s.cam = yakin(s.cam);
    if (s.speed && s.play) s.speed *= 1.5;
    F.soru = { s, t0: performance.now(), i };
    enter(-2, 0, { ...s, text: Q.q, dur: 40, chapter: undefined }); F.dur = 40; F.katI = -1;
    $('#film-card').classList.remove('in');
    const vp = $('#film-veri'); if (vp) vp.innerHTML = '';
    $('#film-n').textContent = `Jüri sorusu ${i + 1}`;
    const sp = $('#film-soru');
    sp.innerHTML = `<small>Soru ${i + 1}</small><h4>${Q.q}</h4><ul>${Q.c.map((x) => `<li>${x}</li>`).join('')}</ul><button id="film-soru-don">▶ Filme dön</button>`;
    sp.classList.remove('on'); void sp.offsetWidth; sp.classList.add('on');
    $('#film-soru-don').onclick = donus;
    document.querySelectorAll('#film-sorular button').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
    ui();
  }
  function donus() {
    if (!F?.soru) return;
    F.soru = null; $('#film-soru').classList.remove('on');
    if (ctx.hide3d) { ctx.hide3d = false; UF.hide(); }
    F.paused = false; seekTo(F.donusAt); if (F.donusPaused) pause(true); ui();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('#film-sorular button'); if (b) soru(+b.dataset.i);
    if (e.target.closest?.('#film-soru-ac')) soruListe();
  });
  // seslendirme için bütün metinler (scripts/film_sesleri.py okur)
  const texts = () => Object.fromEntries(Object.entries(FILMS).filter(([k]) => k !== 'tam' && k !== 'sunum').map(([k, f]) => [k, f.shots().map((x) => x.text)]));
  return { FILMS, texts, duration, mmss, play, stop, leave, update, pause, prev, next: fwd, seek, preload: () => { UF.load(); metinYukle(); }, get studioReady() { return UF.ready && !!METIN; }, get active() { return !!F; }, get paused() { return !!F?.paused; }, setVoice(x) { voice = x; } };
}
