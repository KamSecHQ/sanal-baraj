// Ürün stüdyosunda Konuşan Su: bölümleri sesle anlatır, yazılı ya da sesli soruyu yanıtlar ve stüdyoyu yönetir.
// Ses zinciri 3B ikizdekiyle aynı: önceden kaydedilmiş Siri Elif sesi (ses/<özet>.m4a, scripts/film_sesleri.py) →
// sunucuda anında Elif (/api/ses) → tarayıcı sesi. Yanıtı sunucudaki Claude yazar (twin/konusan.py, bağlam "urun");
// sunucu ya da anahtar yoksa soru en uygun bölüme eşlenir ve o bölüm anlatılır.
const $ = (s) => document.querySelector(s);
const fnv = (str) => { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(str)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export async function createVoice() {
  let manifest = null, online = false, live = false, audio = null, seq = 0, ttsVoice = null;
  try { manifest = await fetch('ses/manifest.json').then((r) => (r.ok ? r.json() : null)); } catch { manifest = null; }
  if (!/github\.io$/.test(location.hostname)) try { const st = await fetch('/api/konus').then((r) => r.json()); online = !!st.hazir; live = !!st.ses; } catch { /* sunucusuz */ }
  const pick = () => { const vs = speechSynthesis.getVoices(); ttsVoice = vs.find((v) => /^tr/i.test(v.lang)) || null; };
  if ('speechSynthesis' in window) { pick(); speechSynthesis.onvoiceschanged = pick; }
  const okun = (t) => t.replace(/%(\d)/g, 'yüzde $1').replace(/m³\/gün/g, ' metreküp bölü gün').replace(/m³\/sa/g, ' metreküp bölü saat').replace(/m³/g, ' metreküp').replace(/(\d) €/g, '$1 euro').replace(/€/g, 'euro');
  function tts(text, done) {
    if (!('speechSynthesis' in window)) return done?.();
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(okun(text)); u.lang = 'tr-TR'; if (ttsVoice) u.voice = ttsVoice;
    let fin = false; u.onend = u.onerror = () => { if (!fin) { fin = true; done?.(); } }; speechSynthesis.speak(u);
  }
  function stop() { seq++; if (audio) { audio.pause(); audio = null; } if ('speechSynthesis' in window) speechSynthesis.cancel(); document.body.classList.remove('speaking'); }
  function play(el, done, fb) {
    let fin = false; const end = () => { if (!fin) { fin = true; document.body.classList.remove('speaking'); done?.(); } };
    el.onended = end; el.onerror = () => { if (!fin) { fin = true; fb(); } };
    document.body.classList.add('speaking'); el.play().catch(() => { if (!fin) { fin = true; fb(); } });
  }
  async function say(text, done) {
    stop(); const my = seq, k = fnv(text);
    if (manifest && manifest[k]) { audio = new Audio(`ses/${k}.m4a`); return play(audio, done, () => tts(text, done)); }
    if (live) {
      try {
        const r = await fetch('/api/ses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ metin: text }) });
        if (my !== seq) return;
        if (r.ok) { audio = new Audio(URL.createObjectURL(await r.blob())); return play(audio, done, () => tts(text, done)); }
      } catch { /* yerel sese dön */ }
    }
    tts(text, done);
  }
  return { say, stop, dur: (t) => manifest?.[fnv(t)] ?? null, get online() { return online; } };
}

// Soru paneli. studio: { products(), current(), go(urun, i), explode(v), play(v), narration(c) }
export function initTalk(studio, voice) {
  const box = $('#u-talk'), log = $('#u-talk-log'), input = $('#u-talk-in'), mic = $('#u-talk-mic'), hist = [];
  $('#u-talk-toggle').onclick = () => { box.classList.toggle('open'); if (box.classList.contains('open')) input.focus(); };
  const add = (cls, html) => { const d = document.createElement('div'); d.className = 'm ' + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; };
  add('sys', voice.online ? 'Konuşan Su hazır: ürünler hakkında sorun, ekranı ben yöneteyim.' : 'Konuşan Su çevrimdışı kipte: sorunuzu en uygun bölüme götürüp anlatırım.');

  // ürün bilgisi: bütün bölümlerin metni ve özellikleri (Claude'a ve yerel eşlemeye)
  // özellik satırları "ad: değer" olarak (bilgi kartındaki .spec ve .rules)
  const specText = (html) => { const d = document.createElement('div'); d.innerHTML = html || '';
    const rows = [...d.querySelectorAll('.spec')].map((e) => `${e.querySelector('span')?.textContent}: ${e.querySelector('b')?.textContent}`);
    const rules = [...d.querySelectorAll('.rules li')].map((e) => e.textContent);
    const big = d.querySelector('.big') ? [d.querySelector('.big').textContent.replace(/\s+/g, ' ').trim()] : [];
    return big.concat(rules, rows).join('. '); };
  const catalog = () => studio.products().map((p) => ({ urun: p.id, ad: p.name, bolumler: p.chapters.map((c, i) => ({ no: i + 1, baslik: c.title, ust: c.kicker, metin: c.text,
    ozellik: specText(c.specs ? c.specs() : '') })) }));
  const norm = (s) => s.toLocaleLowerCase('tr').replace(/[^a-zçğıöşü0-9 ]/g, ' ');
  const STOP = new Set(['ne', 'nasıl', 'kadar', 'için', 'bir', 've', 'mi', 'mı', 'mu', 'mü', 'ile', 'bu', 'şu', 'neden', 'nedir', 'var', 'olur', 'oluyor', 'yapıyor', 'mısın', 'misin', 'bana', 'anlat', 'göster']);
  const stem = (w) => (w.length > 5 ? w.slice(0, Math.max(4, w.length - 3)) : w);
  function local(q) {
    const words = norm(q).split(/\s+/).filter((w) => w.length >= 2 && !STOP.has(w)).map(stem);
    let best = null;
    for (const p of catalog()) for (const b of p.bolumler) {
      const ti = norm(b.baslik), ku = norm(b.ust || ''), rest = norm(`${b.metin} ${b.ozellik}`), pn = norm(p.ad);
      let s = 0;
      // kısa kelime (uv, su) yalnız tam kelime olarak: "uv" "tuvalet" içinde sayılmasın
      const has = (hay, w) => (w.length <= 3 ? hay.split(/\s+/).includes(w) : hay.includes(w));
      for (const w of words) { if (has(ti, w)) s += 4; else if (has(ku, w)) s += 2; else if (has(rest, w)) s += 1; if (has(pn, w)) s += 0.6; }
      const first = stem(ti.split(/\s+/)[0] || '');   // başlığın ilk kelimesi bölümün konusudur: soruda geçiyorsa öne al
      if (first.length >= 3 && words.some((w) => w.length >= 3 && (w.startsWith(first) || first.startsWith(w)))) s += 1.5;
      if (!best || s > best.s) best = { s, p, b };
    }
    if (!best || best.s < 1) return { metin: 'Bunu stüdyoda anlatmadım. Akıllı kitin parçalarını, pompa ve enerjiyi, gri su ünitesini, yapay zekâyı, iklim etkisini ya da dijital ikizin katmanlarını sorabilirsiniz.' };
    studio.go(best.p.urun, best.b.no - 1);
    const oz = best.b.ozellik.split('. ').slice(0, 3).join('. ');
    return { metin: `${best.b.baslik}. ${best.b.metin}${oz ? ' ' + oz + '.' : ''}` };
  }
  async function ask(q) {
    if (!q.trim()) return;
    add('u', esc(q)); hist.push({ rol: 'u', metin: q }); input.value = '';
    const wait = add('a wait', '…');
    let res = null;
    if (voice.online) {
      try {
        const cur = studio.current();
        const r = await fetch('/api/konus', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ baglam: 'urun', soru: q, gecmis: hist.slice(-8), veri: catalog(), durum: { urun: cur.urun, bolum: cur.bolum + 1, baslik: cur.baslik } }) });
        if (r.ok) res = await r.json();
      } catch { res = null; }
      for (const e of res?.eylemler || []) {
        if (e.ad === 'bolum_ac') studio.go(e.girdi.urun, (e.girdi.bolum || 1) - 1);
        if (e.ad === 'patlat') studio.explode(!!e.girdi.acik);
        if (e.ad === 'oynat') studio.play(!!e.girdi.acik);
      }
    }
    if (!res?.metin) res = local(q);
    wait.classList.remove('wait'); wait.textContent = res.metin; hist.push({ rol: 'a', metin: res.metin });
    studio.play(false); voice.say(res.metin);
  }
  $('#u-talk-form').onsubmit = (e) => { e.preventDefault(); ask(input.value); };
  // mikrofon (tarayıcının konuşma tanıma özelliği)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) mic.hidden = true;
  else mic.onclick = () => {
    const rec = new SR(); rec.lang = 'tr-TR'; rec.interimResults = false; mic.classList.add('on'); voice.stop();
    rec.onresult = (e) => ask(e.results[0][0].transcript); rec.onend = () => mic.classList.remove('on'); rec.onerror = () => mic.classList.remove('on'); rec.start();
  };
  return { ask };
}
