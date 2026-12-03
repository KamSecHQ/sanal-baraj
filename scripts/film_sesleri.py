"""Film ve tur anlatımını önceden ses dosyasına kaydeder (macOS `say`, Türkçe ses; ffmpeg ile AAC).

Tarayıcının anlık sesi uzun cümlede duraksıyor ve "37.470", "%28,4" gibi yazımları yanlış okuyor. Bu betik her
cümleyi okunuşa çevirir ("otuz yedi bin dört yüz yetmiş", "yüzde yirmi sekiz virgül dört") ve tek parça kaydeder.
Dosya adı metnin FNV-1a özeti: metin değişirse eski ses kullanılmaz (tarayıcı kendi sesine döner).

Kullanım:
  1) Metinleri çıkar: 3B ikizde tarayıcı konsolunda
       copy(JSON.stringify({films: ikiz.FILM.texts(), tur: ikiz.tourTexts()}))
     ve web/ikiz3d/ses/metinler.json olarak kaydet; ürün stüdyosunun anlatımı için urun.html konsolunda
       urun.texts()  → aynı dosyaya "urun" anahtarıyla ekle.
  2) .venv/bin/python scripts/film_sesleri.py [--ses Yelda] [--hiz 175]
Varsayılan: sistem sesi (Sistem Ayarları > Erişilebilirlik > Seslendirilmiş İçerik'te seçilen Türkçe ses; bu Mac'te
Siri "Elif", yapay sinir ağı sesi). Yeniden kaydetmek için web/ikiz3d/ses/*.m4a ve manifest.json silinir.
"""
import argparse
import json
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "ikiz3d" / "ses"

BIR = ["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz"]
ON = ["", "on", "yirmi", "otuz", "kırk", "elli", "altmış", "yetmiş", "seksen", "doksan"]


def uc(n: int) -> str:
    y, o, b = n // 100, (n // 10) % 10, n % 10
    s = ("" if y == 0 else ("yüz" if y == 1 else BIR[y] + " yüz"))
    return " ".join(x for x in (s, ON[o], BIR[b]) if x)


def sayi(n: int) -> str:
    """Tam sayının Türkçe okunuşu."""
    if n == 0:
        return "sıfır"
    parts, names = [], ["", "bin", "milyon", "milyar"]
    k = 0
    while n:
        g = n % 1000
        if g:
            w = "bin" if (k == 1 and g == 1) else (uc(g) + (" " + names[k] if names[k] else ""))
            parts.insert(0, w.strip())
        n //= 1000
        k += 1
    return " ".join(parts)


def ondalik(s: str) -> str:
    """'37.470' → otuz yedi bin dört yüz yetmiş; '28,4' → yirmi sekiz virgül dört; '0,175' → sıfır virgül yüz yetmiş beş."""
    tam, _, kes = s.partition(",")
    w = sayi(int(tam.replace(".", "")))
    if kes:
        w += " virgül " + ("sıfır" if not kes.strip("0") else ("sıfır " * (len(kes) - len(kes.lstrip("0")))) + sayi(int(kes)))
    return w


def okunus(t: str) -> str:
    t = t.replace("İBB", "İ Be Be").replace("EPİAŞ", "Epiaş").replace("OpenStreetMap", "Open Street Map")
    t = (t.replace("ESP32-S3", "E S P otuz iki S üç").replace("LTE-M / NB-IoT", "L T E M ya da N B nesnelerin interneti")
         .replace("LiFePO₄", "lityum demir fosfat").replace("IP65", "İ Pe altmış beş").replace("MEMS", "Mems")
         .replace(" (cvxpy)", "").replace("kit–bulut", "kit bulut"))
    t = t.replace("EPANET", "Epanet").replace("Copernicus", "Kopernikus").replace("UV", "ultraviyole")
    t = re.sub(r"DMA-0?(\d+) bölgesinde", r"\1 numaralı ölçüm bölgesinde", t)
    t = re.sub(r"DMA-0?(\d+)", r"\1 numaralı bölge", t)
    t = re.sub(r"([\d.,]+) TL/MWh", r"megavatsaat başına \1 lira", t)
    t = re.sub(r"([\d.,]+) m³/sa", r"saatte \1 metreküp", t)
    t = t.replace("m³", "metreküp").replace("kWh", "kilovatsaat")
    t = re.sub(r"(\d) KB\b", r"\1 kilobayt", t)
    t = re.sub(r"(\d) MB\b", r"\1 megabayt", t)
    t = re.sub(r"(\d) km\b", r"\1 kilometre", t)
    t = re.sub(r"(\d) mm\b", r"\1 milimetre", t)
    t = re.sub(r"(\d) m\b", r"\1 metre", t)
    t = re.sub(r"%\s?([\d.,]+)", r"yüzde \1", t)
    t = re.sub(r"\d[\d.]*(?:,\d+)?", lambda m: ondalik(m.group(0).rstrip(".")), t)
    t = t.replace(";", ",").replace(":", ",")
    return re.sub(r"\s+", " ", t).strip()


def fnv(s: str) -> str:
    h = 0x811C9DC5
    for b in s.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ses", default="", help="boş: sistem sesi (Seslendirilmiş İçerik'te seçilen; ör. Siri Elif)")
    ap.add_argument("--hiz", type=int, default=0, help="dakikada kelime; 0: sesin doğal hızı")
    ap.add_argument("--metinler", default=str(OUT / "metinler.json"))
    a = ap.parse_args()
    data = json.loads(Path(a.metinler).read_text(encoding="utf-8"))
    texts = [t for lst in data.get("films", {}).values() for t in lst] + data.get("tur", []) + data.get("urun", [])
    OUT.mkdir(parents=True, exist_ok=True)
    man_p = OUT / "manifest.json"
    man = json.loads(man_p.read_text()) if man_p.exists() else {}
    keep = set()
    with tempfile.TemporaryDirectory() as td:
        for t in dict.fromkeys(texts):
            k = fnv(t)
            keep.add(k)
            dst = OUT / f"{k}.m4a"
            if dst.exists() and k in man:
                continue
            aiff = Path(td) / f"{k}.aiff"
            cmd = ["say"] + (["-v", a.ses] if a.ses else []) + (["-r", str(a.hiz)] if a.hiz else []) + ["-o", str(aiff), okunus(t)]
            subprocess.run(cmd, check=True)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(aiff), "-af", "loudnorm=I=-16:TP=-1.5",
                            "-c:a", "aac", "-b:a", "80k", str(dst)], check=True)
            dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(dst)],
                                       capture_output=True, text=True).stdout.strip())
            man[k] = round(dur, 2)
            print(f"{k} {dur:5.1f} sn  {okunus(t)[:90]}")
    for k in list(man):
        if k not in keep:
            (OUT / f"{k}.m4a").unlink(missing_ok=True)
            man.pop(k)
    man_p.write_text(json.dumps(man, indent=1), encoding="utf-8")
    print(f"{len(man)} ses dosyası; toplam {sum(man.values()) / 60:.1f} dk")


if __name__ == "__main__":
    main()
