"""Saha doğrulaması: dijital ikizin "zor durumdaki" mahalleleri gerçekte de zor durumda mı?

İkiz şebekeyi OpenStreetMap'ten üretiyor; gerçek İSKİ şebekesi değil. Bu yüzden mutlak basınçları değil, mahalle
SIRALAMASINI sınıyoruz: ikizin basıncı düşük ya da kotu yüksek bulduğu mahalleler, İBB'nin 2023 kayıtlarında daha çok
susuzluk şikâyeti alıyor mu? Ölçü Spearman sıra korelasyonu (rho) ve permütasyon p değeri (10.000 karıştırma).

Gözlem (data/ref, İBB açık verisi): susuzluk şikâyeti 2023, arıza ihbarı 2023, kesintiler (Şub 2023–Şub 2024, saat).
Hepsi mahalle nüfusuna bölünür (1.000 kişi başına; nüfus ikizin bina-nüfus dağılımından, quake.json alanları).
İkiz göstergeleri (normal gün, bugünkü şamandıralı işletme, nodes.geojson p0..p23 ve z):
  - basinc_min: mahalle düğümlerinin günlük en düşük basıncının ortalaması (m)  → düşükse sorun beklenir
  - basinc_tepe: sabah tepesinde (07–09) ortalama basınç (m)
  - kot: düğüm kotunun ortalaması (m)                                          → yüksekse sorun beklenir
Beklenen yönler (fizik): düşük basınç / yüksek kot → daha çok SUSUZLUK; yüksek basınç / düşük kot → daha çok ARIZA
(basınç boruyu yorar; kesintilerin çoğu arıza onarımı olduğundan kesinti de arıza yönünde beklenir).
Kullanım: .venv/bin/python scripts/saha_dogrulama.py   → data/dogrulama.json ve özet tablo
"""
import csv
import json
import sys
from pathlib import Path

import numpy as np
from scipy.stats import spearmanr
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from twin.ref import mahalle_key, tr_upper  # noqa: E402

ILCELER = ["bayrampasa", "fatih", "bagcilar", "esenler", "kucukcekmece", "avcilar"]
REF = ROOT / "data" / "ref"
rng = np.random.default_rng(42)


def gozlem(dosya, alan):
    out = {}
    with (REF / dosya).open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            k = (tr_upper(r["ilce"]), mahalle_key(r["mahalle"]))
            out[k] = out.get(k, 0.0) + float(r[alan] or 0)
    return out


SUS = gozlem("mahalle_susuzluk_2023.csv", "adet")
ARZ = gozlem("mahalle_ariza_2023.csv", "adet")
KES = gozlem("kesintiler_2023_2024.csv", "sure_saat")


def perm_p(x, y, n=10000):
    """İki yönlü permütasyon p değeri (küçük örneklemde Spearman'ın asimptotik p'sinden güvenilir)."""
    r0 = spearmanr(x, y).statistic
    if not np.isfinite(r0):
        return float("nan"), float("nan")
    y = np.asarray(y)
    cnt = sum(abs(spearmanr(x, rng.permutation(y)).statistic) >= abs(r0) - 1e-12 for _ in range(n))
    return float(r0), (cnt + 1) / (n + 1)


def ilce(slug):
    d = ROOT / "data" / slug
    S = json.loads((d / "summary.json").read_text())
    Q = json.loads((d / "quake.json").read_text())
    if Q.get("kind") != "mahalle":
        return None
    areas = [(a["name"], shape(a["geometry"]), a["persons"]) for a in Q["areas"]]
    tree = STRtree([g for _, g, _ in areas])
    nodes = json.loads((d / "nodes.geojson").read_text())["features"]
    acc = {n: {"pmin": [], "ptepe": [], "z": []} for n, _, _ in areas}
    for f in nodes:
        p = f["properties"]
        pr = [p.get(f"p{h}") for h in range(24)]
        if any(v is None for v in pr):
            continue
        pt = Point(f["geometry"]["coordinates"])
        for i in tree.query(pt):
            if areas[i][1].contains(pt):
                a = acc[areas[i][0]]
                a["pmin"].append(min(pr)); a["ptepe"].append(np.mean(pr[7:10])); a["z"].append(p["z"])
                break
    IL = tr_upper(S.get("ilce") or S["name"])
    rows = []
    for name, _, persons in areas:
        a = acc[name]; k = (IL, mahalle_key(name))
        if not a["pmin"] or persons < 500 or k not in SUS:
            continue
        rows.append({"ilce": S["name"], "mahalle": name, "nufus": int(persons), "dugum": len(a["pmin"]),
                     "basinc_min": round(float(np.mean(a["pmin"])), 2), "basinc_tepe": round(float(np.mean(a["ptepe"])), 2),
                     "kot": round(float(np.mean(a["z"])), 1),
                     "susuzluk_1000": round(1000 * SUS[k] / persons, 2), "ariza_1000": round(1000 * ARZ.get(k, 0) / persons, 2),
                     "kesinti_saat_1000": round(1000 * KES.get(k, 0) / persons, 2), "susuzluk": int(SUS[k])})
    return rows


# beklenen işaret: (ikiz göstergesi, gözlem) -> +1 / -1
BEKLENEN = {("basinc_min", "susuzluk_1000"): -1, ("basinc_tepe", "susuzluk_1000"): -1, ("kot", "susuzluk_1000"): 1,
            ("basinc_min", "ariza_1000"): 1, ("basinc_tepe", "ariza_1000"): 1, ("kot", "ariza_1000"): -1,
            ("basinc_min", "kesinti_saat_1000"): 1, ("basinc_tepe", "kesinti_saat_1000"): 1, ("kot", "kesinti_saat_1000"): -1}


def testler(rows):
    """İkiz göstergesi ile gözlem arasındaki sıra korelasyonu; yön BEKLENEN'e göre."""
    out = []
    for ikiz in ("basinc_min", "basinc_tepe", "kot"):
        for gz in ("susuzluk_1000", "ariza_1000", "kesinti_saat_1000"):
            beklenen = BEKLENEN[(ikiz, gz)]
            x = [r[ikiz] for r in rows]; y = [r[gz] for r in rows]
            rho, p = perm_p(x, y, 4000 if len(rows) > 40 else 10000)
            out.append({"ikiz": ikiz, "gozlem": gz, "n": len(rows), "rho": round(rho, 3), "p": round(p, 4),
                        "yon_dogru": bool(np.sign(rho) == beklenen)})
    return out


def main():
    tum, ozet = [], {}
    for s in ILCELER:
        rows = ilce(s)
        if not rows:
            print(f"{s}: mahalle eşlemesi yok, atlandı"); continue
        tum += rows
        ozet[rows[0]["ilce"]] = {"n": len(rows), "testler": testler(rows) if len(rows) >= 6 else []}
        print(f"{rows[0]['ilce']}: {len(rows)} mahalle")
    # ilçeler birlikte: her ilçede sıraya çevrilmiş değerler (ilçeler arası ölçek farkı karışmasın)
    havuz = []
    for il in ozet:
        rs = [r for r in tum if r["ilce"] == il]
        for key in ("basinc_min", "basinc_tepe", "kot", "susuzluk_1000", "ariza_1000", "kesinti_saat_1000"):
            v = np.array([r[key] for r in rs]); rk = v.argsort().argsort() / max(len(v) - 1, 1)
            for r, q in zip(rs, rk):
                r[key + "_sira"] = float(q)
        havuz += rs
    hv = []
    for ikiz in ("basinc_min", "basinc_tepe", "kot"):
        for gz in ("susuzluk_1000", "ariza_1000", "kesinti_saat_1000"):
            beklenen = BEKLENEN[(ikiz, gz)]
            rho, p = perm_p([r[ikiz + "_sira"] for r in havuz], [r[gz + "_sira"] for r in havuz], 4000)
            hv.append({"ikiz": ikiz, "gozlem": gz, "n": len(havuz), "rho": round(rho, 3), "p": round(p, 4), "yon_dogru": bool(np.sign(rho) == beklenen)})
    res = {"aciklama": __doc__.split("\n\n")[1].replace("\n", " "), "mahalleler": tum, "ilceler": ozet, "havuz": hv,
           "kaynak": "İBB Açık Veri (susuzluk şikâyeti ve arıza ihbarı 2023, kesintiler Şub 2023–Şub 2024); ikiz: nodes.geojson, quake.json"}
    def temiz(o):   # NaN (sabit dizide tanımsız korelasyon) JSON'da geçersiz: null yaz
        if isinstance(o, float) and not np.isfinite(o):
            return None
        if isinstance(o, dict):
            return {k: temiz(v) for k, v in o.items()}
        if isinstance(o, list):
            return [temiz(v) for v in o]
        return o
    (ROOT / "data" / "dogrulama.json").write_text(json.dumps(temiz(res), ensure_ascii=False, indent=1, allow_nan=False))
    print("\nHavuz (6 ilçe, ilçe içi sıralar), n =", len(havuz))
    for t in hv:
        print(f"  {t['ikiz']:12s} ~ {t['gozlem']:18s} rho {t['rho']:+.3f}  p {t['p']:.4f}  {'yön doğru' if t['yon_dogru'] else 'yön ters'}")
    for il, o in ozet.items():
        print(f"\n{il} (n={o['n']})")
        for t in o["testler"]:
            if t["gozlem"] == "susuzluk_1000":
                print(f"  {t['ikiz']:12s} ~ susuzluk  rho {t['rho']:+.3f}  p {t['p']:.4f}")


if __name__ == "__main__":
    main()
