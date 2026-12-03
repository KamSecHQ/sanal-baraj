"""İklim ve sürdürülebilirlik göstergeleri: her bölgenin summary.json dosyasından data/<bölge>/iklim.json üretir.

Yeni simülasyon yok (twin/climate.py). Ürün stüdyosundaki "İklim ve sürdürülebilirlik" sekmesi okur.
Kullanım: .venv/bin/python scripts/iklim.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from twin.climate import study  # noqa: E402


def main():
    for p in sorted((ROOT / "data").glob("*/summary.json")):
        S = json.loads(p.read_text())
        if "rain" not in S or "gray" not in S:
            continue
        r = study(S)
        (p.parent / "iklim.json").write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{p.parent.name:22s} su {r['water_m3_d']:8.0f} m³/gün · pompa {r['pump_kwh_d']:6.0f} − kit {r['kit_kwh_d']:5.0f} kWh/gün · CO2e {r['co2_t_y']:5.0f} t/yıl")


if __name__ == "__main__":
    main()
