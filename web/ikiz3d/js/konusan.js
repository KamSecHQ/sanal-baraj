// Konuşan Su: sesle ya da yazıyla sorulur, ikiz sesli yanıt verir ve kendini yönetir (kip, senaryo, saat, röntgen,
// kamera). Yanıtı sunucudaki Claude yazar (twin/konusan.py); sunucu ya da internet yoksa yerel yanıtlar devreye
// girer: anahtar sözcükten kip seçilir, yanıt o kipin simülasyon rakamlarından kurulur.
const $ = (s) => document.querySelector(s);
const API = '/api/konus';

export async function initTalk(ctx) {
  const log = $('#talk-log'), input = $('#talk-input'), mic = $('#talk-mic'), form = $('#talk-form');
  const history = [];
  let online = false, liveVoice = false;
  // statik sitede (GitHub Pages) sunucu yok: hiç sorma, konsolda 404 kalmasın
  if (!/github\.io$/.test(location.hostname)) try { const st = await fetch(API).then((r) => r.json()); online = st.hazir; liveVoice = !!st.ses; } catch { online = false; }
  sys(online ? 'Konuşan Su hazır. Mikrofona dokunun ya da yazın.' : 'Konuşan Su çevrimdışı kipte: hazır yanıtlar, rakamlar simülasyondan.');

  function add(cls, html) { const d = document.createElement('div'); d.className = 'msg ' + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function sys(t) { add('sys', t); }
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  // --- ses: Türkçe okuma
  let voice = null;
  const pickVoice = () => { const vs = speechSynthesis.getVoices(); voice = vs.find((v) => /tr(-|_)TR/i.test(v.lang) && /yelda/i.test(v.name)) || vs.find((v) => /^tr/i.test(v.lang)) || null; };
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(text, done) {
    if (!('speechSynthesis' in window) || !text) { done?.(); return; }
    speechSynthesis.cancel();
    const say = text.replace(/%(\d)/g, 'yüzde $1').replace(/m³\/sa/g, ' metreküp bölü saat').replace(/m³/g, ' metreküp').replace(/TL\/MWh/g, ' lira bölü megavatsaat')
      .replace(/kWh/g, ' kilovatsaat').replace(/(\d) mm/g, '$1 milimetre').replace(/(\d) m\b/g, '$1 metre').replace(/DMA-0?(\d+)/g, 'bölge $1');
    const u = new SpeechSynthesisUtterance(say);
    u.lang = 'tr-TR'; if (voice) u.voice = voice; u.rate = 1.0; u.pitch = 1.0;
    u.onstart = () => $('#talk').classList.add('speaking');
    let fin = false; u.onend = u.onerror = () => { if (fin) return; fin = true; $('#talk').classList.remove('speaking'); done?.(); };
    speechSynthesis.speak(u);
  }
  // Ses zinciri: önceden kaydedilmiş anlatım (ses/<özet>.m4a) → yoksa sunucuda anında Elif sesi (/api/ses) → yoksa
  // tarayıcı sesi. Bütün ses WebAudio'dan geçer: dalga görselleştirmesi ve müziğin anlatım altında kısılması için.
  const fnv = (str) => { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(str)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
  let manifest = null, audio = null, seq = 0;
  fetch('ses/manifest.json').then((r) => (r.ok ? r.json() : null)).then((m) => (manifest = m)).catch(() => {});
  let AC = null, analyser = null, musicGain = null, music = null;
  function audioCtx() {
    if (AC) { if (AC.state === 'suspended') AC.resume(); return AC; }
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      analyser = AC.createAnalyser(); analyser.fftSize = 512; analyser.connect(AC.destination);
    } catch { AC = null; }
    return AC;
  }
  function route(el, wave = true) { const ac = audioCtx(); if (!ac || el._routed) return; try { ac.createMediaElementSource(el).connect(wave ? analyser : ac.destination); el._routed = true; } catch { /* yok */ } }
  function playEl(el, done, fallback) {
    let fin = false; const end = () => { if (!fin) { fin = true; ctx.speaking = false; $('#talk').classList.remove('speaking'); done?.(); } };
    el.onended = end; el.onerror = () => { if (!fin) { fin = true; ctx.speaking = false; fallback(); } };
    route(el); ctx.speaking = true; $('#talk').classList.add('speaking');
    el.play().catch(() => { if (!fin) { fin = true; ctx.speaking = false; fallback(); } });
  }
  // from: kayıtlı sesin kaçıncı saniyesinden (film sarılınca ya da devam edince)
  async function say(text, done, from = 0) {
    stopVoice(); const my = ++seq;
    const key = fnv(text);
    if (manifest && manifest[key]) { audio = new Audio(`ses/${key}.m4a${from > 0.05 ? `#t=${from.toFixed(2)}` : ''}`); return playEl(audio, done, () => (from > 0.4 ? done?.() : speak(text, done))); }
    if (from > 0.4) { done?.(); return; }   // kayıtsız metin ortasından okunamaz
    if (liveVoice) {
      try {
        const r = await fetch('/api/ses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ metin: text }) });
        if (my !== seq) return;
        if (r.ok) { audio = new Audio(URL.createObjectURL(await r.blob())); return playEl(audio, done, () => speak(text, done)); }
      } catch { /* yok */ }
      if (my !== seq) return;
    }
    speak(text, done);
  }
  // durdur / devam: kayıtlı ses kaldığı yerden sürer
  function pauseVoice() { try { audio?.pause(); } catch { /* yok */ } try { speechSynthesis.pause(); } catch { /* yok */ } ctx.speaking = false; }
  function resumeVoice() { if (audio && !audio.ended && audio.paused) { ctx.speaking = true; audio.play().catch(() => {}); } try { speechSynthesis.resume(); } catch { /* yok */ } }
  function stopVoice() { seq++; try { audio?.pause(); } catch { /* yok */ } audio = null; ctx.speaking = false; try { speechSynthesis.cancel(); } catch { /* yok */ } }
  // müzik: projenin özgün müziği, anlatım sırasında kısılır
  ctx.music = {
    start() {
      if (new URLSearchParams(location.search).get('film') === 'sunum') return;   // sunum filminde müzik yok
      if (!music) { music = new Audio('ses/muzik.mp3'); music.loop = true; route(music, false); }
      music.volume = 0; music.currentTime = 0; music.play().catch(() => {}); this.on = true;
    },
    stop() { this.on = false; },
    step(dt) {
      if (!music) return;
      const tgt = this.on ? (ctx.speaking ? 0.06 : 0.2) : 0;   // anlatım net duyulsun
      music.volume = Math.max(0, Math.min(1, music.volume + (tgt - music.volume) * Math.min(dt * 2, 1)));
      if (!this.on && music.volume < 0.01 && !music.paused) music.pause();
    },
  };
  // dalga: konuşurken alt yazının altında
  const wv = document.getElementById('wave'), buf = new Uint8Array(256);
  ctx.drawWave = () => {
    if (!wv) return;
    const on = ctx.speaking && analyser; wv.classList.toggle('on', !!on);
    if (!on) return;
    const w = wv.clientWidth, h = wv.clientHeight, dpr = devicePixelRatio || 1;
    if (wv.width !== w * dpr) { wv.width = w * dpr; wv.height = h * dpr; }
    const g = wv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    analyser.getByteTimeDomainData(buf);
    const grd = g.createLinearGradient(0, 0, w, 0); grd.addColorStop(0, 'rgba(66,185,221,0)'); grd.addColorStop(0.5, 'rgba(127,216,242,1)'); grd.addColorStop(1, 'rgba(66,185,221,0)');
    g.strokeStyle = grd; g.lineWidth = 2.2; g.shadowColor = '#42b9dd'; g.shadowBlur = 10; g.beginPath();
    for (let i = 0; i < buf.length; i++) { const x = (i / (buf.length - 1)) * w, y = h / 2 + ((buf[i] - 128) / 128) * h * 0.9; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  };
  ctx.speak = say; ctx.stopVoice = stopVoice; ctx.pauseVoice = pauseVoice; ctx.resumeVoice = resumeVoice; ctx.voiceDur = (text) => manifest?.[fnv(text)] ?? null;

  // --- ses: Türkçe tanıma
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, listening = false;
  if (SR) {
    rec = new SR(); rec.lang = 'tr-TR'; rec.interimResults = true; rec.continuous = false;
    rec.onresult = (e) => {
      let t = ''; let fin = false;
      for (const r of e.results) { t += r[0].transcript; fin = fin || r.isFinal; }
      input.value = t;
      if (fin) { stop(); ask(t); }
    };
    rec.onerror = (e) => { stop(); if (e.error !== 'no-speech' && e.error !== 'aborted') sys('Ses tanınamadı (' + e.error + '). Yazarak sorabilirsiniz.'); };
    rec.onend = () => stop();
  } else mic.title = 'Bu tarayıcı ses tanımayı desteklemiyor; Chrome kullanın';
  function stop() { listening = false; mic.classList.remove('rec'); }
  mic.onclick = () => {
    if (!rec) return sys('Bu tarayıcıda ses tanıma yok. Chrome ile açın ya da yazın.');
    if (listening) { rec.stop(); return stop(); }
    speechSynthesis?.cancel(); input.value = ''; listening = true; mic.classList.add('rec');
    try { rec.start(); } catch { stop(); }
  };
  form.onsubmit = (e) => { e.preventDefault(); const q = input.value.trim(); if (q) ask(q); };

  // --- ikizi yöneten eylemler
  const api = ctx.api;
  function act(a) {
    const g = a.girdi || {};
    if (a.ad === 'kip_sec') api.setMode(g.kip, g.senaryo ? { scen: g.senaryo } : {});
    else if (a.ad === 'saat_ayarla') api.setHour(Math.max(0, Math.min(23.99, +g.saat)));
    else if (a.ad === 'oynat') api.play(!!g.acik);
    else if (a.ad === 'rontgen') api.setXray(!!g.acik);
    else if (a.ad === 'yaklas') flyTo(String(g.hedef || ''));
    else if (a.ad === 'karsilastir') api.setCompare?.(g.acik !== false);
    else if (a.ad === 'yakin_plan') (g.acik === false ? api.exitClose?.() : api.enterClose?.());
    else if (a.ad === 'tur') api.startTour?.();
    else if (a.ad === 'film') api.film?.(g.bolum || 'ikiz');
    else if (a.ad === 'katilim') api.setKatilim?.(+g.oran);
  }
  const norm = (s) => s.toLocaleLowerCase('tr-TR').replace(/\s+/g, '');
  function flyTo(h) {
    const D = ctx.D, B = ctx.B, n = norm(h);
    if (!n || n === 'ilce' || n === 'ilçe') return api.flyTo({ target: [ctx.center[0], 40, ctx.center[1]], dist: 7600, tilt: 52, heading: 18 });
    const dm = n.match(/dma-?0*(\d+)/);
    if (dm) { const f = D.inlets.features.find((x) => +x.properties.dma === +dm[1]); if (f) { const v = api.toV(...f.geometry.coordinates); return api.flyTo({ target: [v.x, v.y, v.z], dist: 1400, tilt: 55, heading: 25 }); } }
    const ai = (D.quake?.areas || []).findIndex((a) => norm(a.name).startsWith(n.replace('mahallesi', '')));
    if (ai >= 0) {
      let x = 0, y = 0, k = 0, z = 0;
      for (let b = 0; b < B.N; b++) if (+B.info[b].p.ar === ai) { x += B.info[b].x; y += B.info[b].y; z += B.info[b].base; k++; }
      if (k) return api.flyTo({ target: [x / k, z / k - 20, -y / k], dist: 1500, tilt: 55, heading: 30 });
    }
  }

  // --- modele giden özet veri (rakamların tek kaynağı)
  function facts() {
    const S = ctx.D.summary, strip = (o, drop) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !drop.includes(k)));
    const sc = Object.fromEntries(Object.entries(S.scenarios).map(([k, v]) => [k, { gunluk: v.daily, saatlik_giris_m3sa: v.hourly.inflow_m3h }]));
    const cmp = S.comparison;
    const tas = { kacak_azaltma_m3_gun: cmp.leak_m3.off - cmp.leak_m3.pilot, yagmur_m3_gun: S.gray.with_rain_rain_m3_y / 365, gri_su_m3_gun: S.gray.with_rain_gray_m3_y / 365 };
    tas.toplam_m3_gun = tas.kacak_azaltma_m3_gun + tas.yagmur_m3_gun + tas.gri_su_m3_gun;
    return {
      ilce: S.name, sayilar: S.counts, nufus: S.population, kalibrasyon: S.calibration, depo_toplam_m3: S.tank_volume_m3,
      karsilastirma: cmp, senaryolar: sc, basinc_pilotu: strip(S.pilot, ['curve_m3d', 'curve_tl']), vana_sayisi: S.pilot.prvs,
      kesinti: { ...strip(S.outage, ['bbox']), off: S.outage.off.daily, on: S.outage.on.daily },
      sizinti_avi: strip(S.leak, []), gunes: S.solar, yagmur: S.rain, gri_su: strip(S.gray, ['monthly']), enerji: S.energy,
      deprem: { ...strip(S.quake, ['bbox', 'off', 'on']), off: S.quake.off.daily, on: S.quake.on.daily,
        mahalleler: (ctx.D.quake?.areas || []).map((a) => ({ ad: a.name, nufus: a.persons, hasar: a.damage, depo_m3: a.tank_m3 })) },
      su_tasarrufu_ozeti: tas,
      katilim_duyarliligi: ctx.D.katilim || null,
      notlar: 'Ana sonuçlar katılım %100 (bütün konut binalarında kit); katilim_duyarliligi her oran için ayrı simülasyon. Su değeri 3 TL/m³ ve türbin verimi tahmin. Gri su payları Karahan 2011; yağış MGM; fiyat EPİAŞ; deprem İBB 2019.',
    };
  }

  async function ask(q) {
    input.value = '';
    add('u', esc(q));
    const box = add('a', '<span style="opacity:.6">düşünüyor…</span>');
    let res = null;
    if (online) {
      try {
        const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ soru: q, gecmis: history, veri: facts(), durum: { kip: ctx.mode?.id, senaryo: ctx.scen, saat: +ctx.hour.toFixed(1), rontgen: ctx.xray } }) });
        res = await r.json();
        if (!r.ok) throw new Error(res.hata || r.status);
      } catch (e) { res = null; sys('Sunucuya ulaşılamadı; yerel yanıt veriliyor.'); }
    }
    if (!res) res = local(q);
    (res.eylemler || []).forEach(act);
    const acts = (res.eylemler || []).map((a) => `${a.ad}(${Object.values(a.girdi || {}).join(', ')})`).join(' · ');
    box.innerHTML = esc(res.metin || '') + (acts ? `<span class="act">→ ${esc(acts)}</span>` : '');
    history.push({ rol: 'u', metin: q }, { rol: 'a', metin: res.metin || '' });
    speak(res.metin);
  }

  // --- yerel yanıt: anahtar sözcük -> kip; metin kipin ilk göstergelerinden
  const KEYS = [
    [/gri su|duş|tuvalet|klozet/, 'gri'], [/yağmur|sel|sağanak|çatı/, 'yagmur'], [/sızıntı|patlak|sensör/, 'sizinti'],
    [/basınç|kaçak|vana/, 'basinc'], [/güneş|fiyat|piyasa/, 'gunes'], [/enerji|türbin|elektrik/, 'enerji'],
    [/kesinti|susuz/, 'kesinti'], [/deprem|kirli|mühür/, 'deprem'], [/dolum|gece|tepe|sabah|depo|orkestra/, 'dolum'],
    [/tasarruf|bilanço|toplam|ne kadar su|boşa/, 'bilanco'],
  ];
  function local(q) {
    const t = q.toLocaleLowerCase('tr-TR'), eylemler = [], S = ctx.D.summary, K = ctx.D.katilim;
    const n0 = (v, d = 0) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
    const num = t.match(/(?:yüzde|%)\s*(\d+)|(\d+)\s*(?:yüzde|%)/), saat = t.match(/saat\s*(\d{1,2})/);
    // --- komutlar
    if (/film|anlat|tanıt/.test(t)) {
      const FK = [[/tam film|bütün|hepsi|projeyi anlat|baştan sona/, 'tam'], [/dijital ikiz|ikiz|model|nasıl kur/, 'ikiz'], [/gri su|duş/, 'gri'], [/yağmur|sel/, 'yagmur'], [/sızıntı/, 'sizinti'], [/basınç|kaçak|vana/, 'basinc'],
        [/güneş/, 'gunes'], [/enerji|türbin/, 'enerji'], [/kesinti/, 'kesinti'], [/deprem/, 'deprem'], [/dolum|depo|tepe/, 'dolum'], [/tasarruf|bilanço/, 'bilanco']];
      const f = FK.find(([re]) => re.test(t)); if (f) return { metin: 'Filmi başlatıyorum.', eylemler: [{ ad: 'film', girdi: { bolum: f[1] } }] };
    }
    if (/tur|sunum(u)? başlat|anlat bize/.test(t) && /başlat|başla|göster|yap/.test(t)) return { metin: 'Sunum turunu başlatıyorum.', eylemler: [{ ad: 'tur', girdi: {} }] };
    if (/karşılaştır|yan yana|bugünle/.test(t)) eylemler.push({ ad: 'karsilastir', girdi: { acik: !/kapat/.test(t) } });
    if (/yakın plan|yakından|yaklaş|içine gir|binaya gir|zoom/.test(t)) eylemler.push({ ad: 'yakin_plan', girdi: { acik: true } });
    if (/genel bakış|uzaklaş|geri çık/.test(t)) eylemler.push({ ad: 'yakin_plan', girdi: { acik: false } });
    if (/röntgen|içini|altını|yeraltı/.test(t)) eylemler.push({ ad: 'rontgen', girdi: { acik: !/kapat/.test(t) } });
    if (saat) eylemler.push({ ad: 'saat_ayarla', girdi: { saat: +saat[1] } });
    if (/oynat|zamanı akıt|günü oynat/.test(t)) eylemler.push({ ad: 'oynat', girdi: { acik: true } });
    if (/durdur/.test(t)) eylemler.push({ ad: 'oynat', girdi: { acik: false } });
    // --- katılım
    if (K && (/katılım|herkes|takmazsa|yarısı|yarı|bina tak/.test(t) || (num && /tak|katıl/.test(t)))) {
      const want = num ? +(num[1] || num[2]) / 100 : /yarı/.test(t) ? 0.5 : 0.3;
      const r = K.reduce((a, x) => (Math.abs(x.participation - want) < Math.abs(a.participation - want) ? x : a), K[0]);
      eylemler.unshift({ ad: 'kip_sec', girdi: { kip: 'dolum' } }); eylemler.push({ ad: 'katilim', girdi: { oran: r.participation } });
      const o = r.outage?.on, qk = r.quake?.on;
      return { eylemler, metin: `Binaların yüzde ${n0(100 * r.participation)} kadarı kiti taksa sabah tepesi yüzde ${n0(Math.abs(r.peak_pct), 1)} azalıyor.` +
        (o ? ` Kesintiden sonra en düşük basınç ${n0(o.min_pressure_after, 1)} metre oluyor.` : '') + (qk ? ` Depremde gün sonunda binalarda ${n0(qk.clean_m3_end)} metreküp temiz su kalıyor.` : '') +
        ' Tepe yükündeki kazanç yaklaşık yarı katılımda doyuyor; kriz günlerindeki kazanç her yeni binayla artıyor.' };
    }
    // --- sayılar ve kavram
    if (/kaç bina|kaç depo|nüfus|kaç kişi|ne kadar büyük/.test(t))
      return { eylemler, metin: `${S.name} modelinde ${n0(S.counts.buildings)} bina, ${n0(S.counts.smart_tanks)} bina deposu, ${n0(S.counts.pipe_km, 1)} kilometre boru ve ${n0(S.population)} kişi var. Depolarda toplam ${n0(S.tank_volume_m3)} metreküp su duruyor.` };
    if (/sanal baraj nedir|ne yapıyor|nasıl çalış|kimsiniz|projeniz/.test(t))
      return { eylemler: [{ ad: 'kip_sec', girdi: { kip: 'bilanco' } }, ...eylemler], metin: `Sanal Baraj, apartmanların bodrumundaki ${n0(S.counts.smart_tanks)} su deposunu akıllı bir kitle tek bir rezervuar gibi yönetiyor. Depolar gece doluyor, sabah şebekeyi rahatlatıyor; kesintide ve depremde temiz su saklıyor; gri su, yağmur suyu ve basınç yönetimiyle su tasarrufu sağlıyor.` };
    const k = KEYS.find(([re]) => re.test(t));
    const mode = k ? api.modes.find((m) => m.id === k[1]) : null;
    if (mode) eylemler.unshift({ ad: 'kip_sec', girdi: { kip: mode.id } });
    if (!mode) return eylemler.length ? { metin: 'Tamam.', eylemler } : { metin: 'Bunu çevrimdışı kipte yanıtlayamıyorum. Katılım, toplam tasarruf, gri su, yağmur, basınç, sızıntı, dolum, güneş, enerji, kesinti ya da deprem hakkında sorabilir; "karşılaştır", "yakın plan" ya da "turu başlat" diyebilirsiniz.', eylemler };
    const tmp = document.createElement('div'); tmp.innerHTML = mode.kpis(mode.defScen);
    const first = [...tmp.querySelectorAll('.kpi')].slice(0, 2).map((d) => `${d.querySelector('.l').textContent}: ${d.querySelector('.v').textContent.replace(/(\d)([a-zçğıöşü%])/i, '$1 $2')}`);
    return { metin: `${mode.title}. ${mode.lead} ${first.join('. ')}.`, eylemler };
  }
}
