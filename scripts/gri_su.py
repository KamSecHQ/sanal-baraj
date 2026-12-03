"""Üretilmiş ilçelerin summary.json dosyasına gri su özetini ekler (bütün ilçeyi yeniden üretmeden).

Kullanım: .venv/bin/python scripts/gri_su.py [slug ...]   (varsayılan: data/index.json içindeki ilçeler)
Bina tablosu buildings.geojson'dan okunur (kisi, q ve ayak izi); hesap twin/greywater.py ile aynıdır.
"""
import json
import sys
from pathlib import Path

import geopandas as gpd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from twin.export import export_gray  # noqa: E402
from twin.greywater import renewal, study  # noqa: E402
from twin.ref import mahalle_key, tr_upper  # noqa: E402
import csv  # noqa: E402

DATA = ROOT / "data"


def run(slug: str) -> None:
    g = gpd.read_file(DATA / slug / "buildings.geojson")
    g["persons"] = g["kisi"].astype(float)
    g["q_m3d"] = g["q"].astype(float)
    r = export_gray(study(g))
    # Kentsel dönüşümle yayılma (mahalle eşlemesi varsa): İBB 2017 envanterinde 2000 öncesi bina payı
    qp = DATA / slug / "quake.json"
    if qp.exists() and "ar" in g.columns:
        Q = json.loads(qp.read_text())
        if Q.get("kind") == "mahalle":
            il = tr_upper(json.loads((DATA / slug / "summary.json").read_text())["ilce"])
            env = {}
            with (DATA / "ref" / "mahalle_bina_2017.csv").open(encoding="utf-8") as f:
                for row in csv.DictReader(f):
                    if tr_upper(row["ilce"]) == il:
                        old = float(row["once_1980"] or 0) + float(row["y1980_2000"] or 0)
                        env[mahalle_key(row["mahalle"])] = (old, old + float(row["sonra_2000"] or 0))
            names = [a["name"] for a in Q["areas"]]
            area = [names[int(x)] if x is not None and x == x else None for x in g["ar"]]
            share = {n: env[mahalle_key(n)][0] / env[mahalle_key(n)][1] for n in names if mahalle_key(n) in env and env[mahalle_key(n)][1] > 0}
            d = renewal(g, area, share)
            tot = [sum(v[0] for v in env.values()), sum(v[1] for v in env.values())]
            d.update({"ibb_old_buildings": int(tot[0]), "ibb_buildings": int(tot[1]), "source": "İBB 2017 bina envanteri (yapım yılı)"})
            d["mahalleler"] = [{k: (round(v, 3) if isinstance(v, float) else v) for k, v in m.items()} for m in d["mahalleler"]]
            r["donusum"] = {k: (round(v, 4) if isinstance(v, float) else v) for k, v in d.items()}
    p = DATA / slug / "summary.json"
    s = json.loads(p.read_text())
    s["gray"] = r
    p.write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{slug}: gri su tek başına {r['alone_m3_d']:.0f} m³/gün (%{100 * r['alone_share']:.1f}); "
          f"yağmurla birlikte içme dışı tasarruf %{100 * r['with_rain_share']:.1f}"
          + (f"; dönüşümle (2000 öncesi binalar) {r['donusum']['saved_m3_d']:.0f} m³/gün" if "donusum" in r else ""))


if __name__ == "__main__":
    slugs = sys.argv[1:] or [x["slug"] for x in json.loads((DATA / "index.json").read_text())]
    for s in slugs:
        if (DATA / s / "buildings.geojson").exists():
            run(s)
