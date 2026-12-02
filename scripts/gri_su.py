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
from twin.greywater import study  # noqa: E402

DATA = ROOT / "data"


def run(slug: str) -> None:
    g = gpd.read_file(DATA / slug / "buildings.geojson")
    g["persons"] = g["kisi"].astype(float)
    g["q_m3d"] = g["q"].astype(float)
    r = export_gray(study(g))
    p = DATA / slug / "summary.json"
    s = json.loads(p.read_text())
    s["gray"] = r
    p.write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{slug}: gri su tek başına {r['alone_m3_d']:.0f} m³/gün (%{100 * r['alone_share']:.1f}); "
          f"yağmurla birlikte içme dışı tasarruf %{100 * r['with_rain_share']:.1f}")


if __name__ == "__main__":
    slugs = sys.argv[1:] or [x["slug"] for x in json.loads((DATA / "index.json").read_text())]
    for s in slugs:
        if (DATA / s / "buildings.geojson").exists():
            run(s)
