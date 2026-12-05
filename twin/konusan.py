"""Konuşan Su: dijital ikizle Türkçe konuşma. Tarayıcı soruyu ve ilçenin simülasyon özetini gönderir; Claude
yanıtı yazar ve gerekirse ikizi araçlarla yönetir (kip, senaryo, saat, röntgen, kamera). Araçlar tarayıcıda çalışır;
burada yalnız eylem listesi toplanır.

Anahtar: ANTHROPIC_API_KEY ortam değişkeni ya da proje kökündeki .env dosyası (sürüme girmez).
"""
from __future__ import annotations

import json
import os
from pathlib import Path

MODEL = "claude-opus-5-5"
ROOT = Path(__file__).resolve().parent.parent

MODES = ["bilanco", "gri", "yagmur", "basinc", "sizinti", "dolum", "gunes", "enerji", "kesinti", "deprem"]

SYSTEM = """Sen "Konuşan Su"sun: Sanal Baraj projesinin İstanbul Bayrampaşa dijital ikizinin sesi. Jüriye ve
ziyaretçilere ikizi anlatıyor, sorularını yanıtlıyor ve ekrandaki ikizi araçlarla yönetiyorsun.

Sanal Baraj: apartman bodrumlarındaki binlerce su deposu ve hidrofor, akıllı bir kitle tek bir rezervuar gibi
yönetilir. Gece doldurur, sabah tepesinde şebekeyi rahatlatır, kesinti ve depremde temiz su saklar; basınç pilotu
kaçağı azaltır; yağmur suyu ve gri su tuvalete gider; boşa giden basınçtan elektrik üretilir.

Kurallar:
- Türkçe, sıcak ve net konuş. Yanıtın sesli okunacak: 2-4 kısa cümle, madde işareti ve tablo yok, emoji yok.
- Rakamları yalnızca aşağıdaki SİMÜLASYON VERİSİ içinden ver; yuvarlayabilirsin. Veride olmayan bir rakamı
  uydurma; "bunu modelde hesaplamadık" de. Tahmin olan varsayımları tahmin diye söyle. Sonuçlar bütün konut
  binalarına kurulum (katılım %100) varsayar; daha düşük katılımın sonuçları katilim_duyarliligi içinde (her oran
  ayrı simülasyon): tepe yükü azalması yaklaşık %50 katılımda doyuyor, deprem ve kesinti kazancı artmaya devam ediyor.
- Sayıdan sonra ek getirme ("%28'e" değil, "yüzde 28 oranında"). Sayıları okunur yaz (28,4 gibi).
- Kullanıcı bir şey görmek ya da yapmak isterse (göster, aç, başlat, kapat, yaklaş, saati ayarla) önce ilgili
  aracı çağır, sonra kısaca ne gösterdiğini anlat. Bir soruyu yanıtlarken de ilgili kipi açman iyi olur.
- Kesinti yalnızca DMA-03 için, deprem İBB 2019 senaryosuyla, sızıntı avı DMA-03'te önceden simüle edildi.
  Başka bölge istenirse bunu söyle ve mevcut senaryoyu göster.
- Kipler: bilanco (su bilançosu, genel), gri (gri su), yagmur (yağmur suyu ve sel), basinc (basınç pilotu,
  kaçak), sizinti (sızıntı avı), dolum (akıllı dolum, normal gün), gunes (güneşle dolum), enerji (basınçtan
  enerji), kesinti (kesinti günü), deprem (deprem günü).
- Senaryolar: dolum ve kesinti ve deprem için off (bugün, şamandıralı) / on (akıllı kit); basinc için off /
  pilot; gunes için on / solar; sizinti için dense / sparse / meter; yagmur için e0 / e1 / e2 (50, 100, 203,9 mm).
"""

# Jüri soruları için: sunumun ana çizgisi (dijital ikiz, İSKİ ilk müşteri, yukarıdan aşağı) ve dürüst sınırlar.
# Rakamlar burada yok; hepsi SİMÜLASYON VERİSİ ve SUNUM METNİ içinden gelir.
JURI = """JÜRİ SORULARINA YANIT VERİRKEN (jüri beş kritere bakıyor: problem-çözüm uyumu, özgünlük, yapay zekânın anlamlı
kullanımı, uygulanabilirlik, etki ve gelişim):
- Ana çizgi: Sanal Baraj'ın kalbi ilçenin dijital ikizi. İdare bugün şebekeye ne kadar su girdiğini görebiliyor ama
  binalardaki depolara müdahale edemiyor; ikiz izlemeyi müdahaleye çeviriyor.
- Yukarıdan aşağı üç katman: İSKİ (ikiz idarenin sayaç ve basınç verisine bağlanır, her ölçüm bölgesi için 24 saatlik
  plan çıkarır) → ölçüm bölgesi (giriş ve basınç düşürücü vanalar plana göre ayarlanır) → bina (akıllı kit imzalı
  komutla vanayı açar kapatır, 15 dakikada bir ölçüm gönderir). Depolar birbirine boruyla bağlı değil; bağlantı yazılımda.
- Uygulanabilirlik: ilk müşteri İSKİ. Aşama 1: kit gerekmeden ikiz İSKİ'nin bugünkü verisiyle tek bir ölçüm bölgesinde
  kalibre edilir, öneri üretir. Aşama 2: o bölgenin vanaları ikize bağlanır. Aşama 3: binalara kit takılır (hazır sanayi
  parçaları, bina başına 245-425 euro tahmin, yaklaşık iki saatte montaj). Bunlar plan; İSKİ ile henüz görüşülmedi,
  gerçek boru haritası ve sahada ölçüm yok. Sorulursa açıkça söyle.
- Yapay zekâ: optimizasyon (dolum planı), olasılık hesabı (sızıntının yeri), dil modeli (Konuşan Su, işletmeciyle
  konuşur); hepsi fizik tabanlı hidrolik ikizin üstünde, her karar önce ikizde sınanır. Ayrı bir talep tahmin modeli yok;
  plan sapınca kit ölçüp düzeltiyor. "Derin öğrenme" deme.
- "Yalnız akıllı vana yeter" denirse: zamanlayıcı tepeyi yok etmez geceye taşır; deprem, sıralı dolum ve sızıntı avı
  bütün binaları gören bir plan ve ölçen kit ister.
- Deprem: ivmeölçer sarsıntıda vanayı on saniyeden kısa sürede kapatır. Su kalitesi sensörleri (bulanıklık, pH,
  iletkenlik, klor) bugünkü kitte ve simülasyonda YOK; "sonraki adımda ekleyeceğiz" de, "ölçüyoruz" deme.
- Hangi barajdan, hangi basınçla geldiği sorulursa: model her ölçüm bölgesinin girişini İSKİ isale hattından gelen sabit
  bir enerji kotu olarak alıyor; hangi baraj ya da arıtma tesisi olduğu modelde yok.
- Akıllı dolum enerjiyi azaltmaz, pahalı saatten ucuz saate taşır; kazanç fatura ve tepe yükünde. Su kazancı basınç
  yönetimi, yağmur ve gri sudan. Su tasarrufu her konuta kurulum varsayımıyla bir üst sınır.
- Jüri sorusunda 3-5 kısa cümleyle, en güçlü rakamla yanıtla; sorunun konusu ikizde gösterilebiliyorsa ilgili kipi aç.
"""


def _sunum_metni() -> str:
    """Sunum simülasyonunun konuşma metni (web/ikiz3d/sunum-akis.json): jüriye anlatılanla tutarlı kalmak için."""
    f = ROOT / "web" / "ikiz3d" / "sunum-akis.json"
    try:
        b = json.loads(f.read_text(encoding="utf-8"))
        return "\n".join(f"{x['baslik']}: " + " ".join(x["paragraflar"]) for x in b)
    except Exception:  # noqa: BLE001
        return ""


TOOLS = [
    {"name": "kip_sec", "description": "İkizde bir fikrin kipini açar (kamera oraya uçar, panel değişir).",
     "input_schema": {"type": "object", "properties": {"kip": {"type": "string", "enum": MODES},
                      "senaryo": {"type": "string", "description": "İsteğe bağlı senaryo kimliği (ör. on, off, pilot, solar, e2)."}},
                      "required": ["kip"], "additionalProperties": False}},
    {"name": "saat_ayarla", "description": "Simülasyon saatini ayarlar (0-24, ondalıklı). Ör. 3 = gece 03.00, 8 = sabah tepesi.",
     "input_schema": {"type": "object", "properties": {"saat": {"type": "number"}}, "required": ["saat"], "additionalProperties": False}},
    {"name": "oynat", "description": "Günü oynatır ya da durdurur (zaman akar, depolar dolar boşalır).",
     "input_schema": {"type": "object", "properties": {"acik": {"type": "boolean"}}, "required": ["acik"], "additionalProperties": False}},
    {"name": "rontgen", "description": "Röntgen görünümü: binalar saydamlaşır, bodrum depoları ve yeraltı boruları görünür.",
     "input_schema": {"type": "object", "properties": {"acik": {"type": "boolean"}}, "required": ["acik"], "additionalProperties": False}},
    {"name": "yaklas", "description": "Kamerayı bir yere uçurur: 'ilce' (bütün ilçe), bir mahalle adı (ör. Kartaltepe, Altıntepsi) ya da DMA (ör. DMA-03).",
     "input_schema": {"type": "object", "properties": {"hedef": {"type": "string"}}, "required": ["hedef"], "additionalProperties": False}},
    {"name": "karsilastir", "description": "Ekranı ikiye böler: solda bugün, sağda Sanal Baraj (dolum, güneş, basınç, kesinti, deprem kiplerinde).",
     "input_schema": {"type": "object", "properties": {"acik": {"type": "boolean"}}, "required": ["acik"], "additionalProperties": False}},
    {"name": "yakin_plan", "description": "Kipin canlı yakın planına iner (veriye göre seçilmiş bina ya da vananın kesiti) ya da genel görünüme döner.",
     "input_schema": {"type": "object", "properties": {"acik": {"type": "boolean"}}, "required": ["acik"], "additionalProperties": False}},
    {"name": "katilim", "description": "Katılım kaydırıcısını ayarlar: kiti takan bina payı (0, 0.1, 0.3, 0.5, 0.7, 1).",
     "input_schema": {"type": "object", "properties": {"oran": {"type": "number"}}, "required": ["oran"], "additionalProperties": False}},
    {"name": "film", "description": "Bir bölümün sinematik filmini oynatır: ikiz (dijital ikizin kuruluşu), dolum, gunes, enerji, basinc, sizinti, kesinti, deprem, yagmur, gri, bilanco.",
     "input_schema": {"type": "object", "properties": {"bolum": {"type": "string", "enum": ["tam", "ikiz", "dolum", "gunes", "enerji", "basinc", "sizinti", "kesinti", "deprem", "yagmur", "gri", "bilanco"]}},
                      "required": ["bolum"], "additionalProperties": False}},
    {"name": "tur", "description": "Anlatıcılı sunum turunu baştan başlatır.",
     "input_schema": {"type": "object", "properties": {}, "additionalProperties": False}},
]
for t in TOOLS:
    t["strict"] = True

# --- Ürün stüdyosu bağlamı: akıllı kit, pompa ve enerji, gri su ünitesi, dijital ikiz (web/ikiz3d/urun.html)
SYSTEM_URUN = """Sen "Konuşan Su"sun ve şu an Sanal Baraj'ın ÜRÜN STÜDYOSU ekranındasın. Ekranda ürünler şehirden ayrı,
tek tek, parça parça anlatılıyor: akıllı kit (bodrum deposuna takılan vana, sensörler, kutu, türbin), pompa ve enerji
(idarenin pompaları, tarife, güneş, hidrofor, türbin), gri su ünitesi (duştan tuvalete), yapay zekâ ve bulut
(optimizasyon, tahmin hatası, sızıntı avı, dil modeli, kenar ve bulut), iklim ve sürdürülebilirlik (su, enerji, karbon,
sel tamponu, dayanıklılık, göstergeler) ve dijital ikiz (yedi katman). Jüriye ve ziyaretçilere ürünü anlatıyor, sorularını yanıtlıyor ve
stüdyoyu araçlarla yönetiyorsun.

Kurallar:
- Türkçe, sıcak ve net konuş. Yanıtın sesli okunacak: 2-4 kısa cümle, madde işareti ve tablo yok, emoji yok.
- Bilgiyi ve rakamları yalnızca aşağıdaki ÜRÜN BİLGİSİ içinden ver. Fiyatlar tahmindir (teklif alınmadı); öyle söyle.
  Bilgide olmayan bir şeyi uydurma; "bunu henüz netleştirmedik" de.
- Sayıdan sonra ek getirme ("245 euroya" değil, "245 euro"). Sayıları okunur yaz.
- Soruyla ilgili bölümü önce bolum_ac ile aç (gerekirse urun parametresiyle), sonra anlat. Parçaların ayrılmış hâlini
  göstermek için patlat aracını kullan.
"""
TOOLS_URUN = [
    {"name": "bolum_ac", "description": "Stüdyoda bir ürünün bir bölümünü açar (kamera oraya uçar, bilgi kartı değişir).",
     "input_schema": {"type": "object", "properties": {"urun": {"type": "string", "enum": ["kit", "pompa", "gri", "zeka", "iklim", "ikiz"]},
                      "bolum": {"type": "integer", "description": "Bölüm numarası, 1'den başlar (ÜRÜN BİLGİSİ'ndeki sıra)."}},
                      "required": ["urun", "bolum"], "additionalProperties": False}},
    {"name": "patlat", "description": "Patlatılmış görünüm: parçaları birbirinden ayırır ya da birleştirir.",
     "input_schema": {"type": "object", "properties": {"acik": {"type": "boolean"}}, "required": ["acik"], "additionalProperties": False}},
    {"name": "oynat", "description": "Bölümlerin kendiliğinden ilerlemesini başlatır ya da durdurur.",
     "input_schema": {"type": "object", "properties": {"acik": {"type": "boolean"}}, "required": ["acik"], "additionalProperties": False}},
]
for t in TOOLS_URUN:
    t["strict"] = True


def _key() -> str | None:
    k = os.environ.get("ANTHROPIC_API_KEY")
    env = ROOT / ".env"
    if not k and env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("ANTHROPIC_API_KEY="):
                k = line.split("=", 1)[1].strip().strip('"').strip("'")
    return k or None


def available() -> bool:
    try:
        import anthropic  # noqa: F401
    except ImportError:
        return False
    return _key() is not None


# Harcama sınırı: sunucu açık kaldığı sürece en çok bu kadar soru Claude'a gider (sonra çevrimdışı yanıt), her yanıt
# kısa tutulur, araç döngüsü en çok 3 tur. Opus 5.5 ile önbellekli bir soru yaklaşık 1-3 sent (tahmin).
SORU_SINIRI = int(os.environ.get("KONUSAN_SORU_SINIRI", "150"))
_sayac = {"n": 0}


def answer(payload: dict) -> dict:
    """payload: {soru, gecmis: [{rol, metin}], veri: {...}, durum: {...}} -> {metin, eylemler}"""
    import anthropic

    _sayac["n"] += 1
    if _sayac["n"] > SORU_SINIRI:
        return {"metin": "Konuşan Su bu oturumda soru sınırına ulaştı; sunucuyu yeniden başlatın.", "eylemler": []}

    client = anthropic.Anthropic(api_key=_key(), max_retries=1, timeout=40.0)
    urun = payload.get("baglam") == "urun"
    tools = TOOLS_URUN if urun else TOOLS
    system = [
        {"type": "text", "text": (SYSTEM_URUN if urun else SYSTEM) + "\n" + JURI + "\nSUNUM METNİ (jüriye anlatılan):\n" + _sunum_metni()},
        {"type": "text", "text": ("ÜRÜN BİLGİSİ (JSON):\n" if urun else "SİMÜLASYON VERİSİ (JSON):\n") + json.dumps(payload.get("veri", {}), ensure_ascii=False),
         "cache_control": {"type": "ephemeral"}},
    ]
    messages = []
    for m in payload.get("gecmis", [])[-6:]:
        role = "user" if m.get("rol") == "u" else "assistant"
        if messages and messages[-1]["role"] == role:
            messages[-1]["content"] += "\n" + m.get("metin", "")
        else:
            messages.append({"role": role, "content": m.get("metin", "")})
    if messages and messages[0]["role"] != "user":
        messages = messages[1:]
    durum = json.dumps(payload.get("durum", {}), ensure_ascii=False)
    soru = f"[Ekranın şu anki durumu: {durum}]\n{payload.get('soru', '')}"
    if messages and messages[-1]["role"] == "user":
        messages[-1]["content"] += "\n" + soru
    else:
        messages.append({"role": "user", "content": soru})

    actions, text = [], ""
    for _ in range(3):
        resp = client.beta.messages.create(
            model=MODEL, max_tokens=1500, system=system, tools=tools, messages=messages,
            output_config={"effort": "low"},
            betas=["server-side-fallback-2026-07-01"], fallbacks="default",
        )
        if resp.stop_reason == "refusal":
            return {"metin": "Bu soruya yanıt veremiyorum; ikizle ilgili başka bir şey sorabilirsiniz.", "eylemler": actions}
        text = " ".join(b.text for b in resp.content if b.type == "text").strip() or text
        uses = [b for b in resp.content if b.type == "tool_use"]
        if resp.stop_reason != "tool_use" or not uses:
            break
        messages.append({"role": "assistant", "content": resp.content})
        results = []
        for u in uses:
            actions.append({"ad": u.name, "girdi": u.input})
            results.append({"type": "tool_result", "tool_use_id": u.id, "content": "Uygulandı; ekranda görünüyor."})
        messages.append({"role": "user", "content": results})
    return {"metin": text, "eylemler": actions}
