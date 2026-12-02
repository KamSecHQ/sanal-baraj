"""Katılım duyarlılığı: akıllı kit binaların yalnız bir kısmına takılırsa sonuçlar ne olur?

Ağ bir kez kurulur; her katılım oranı için depolar yeniden dağıtılır ve normal gün, kesinti günü ve deprem günü
yeniden simüle edilir (sızıntı avı ve dışa aktarım yok). Çıktı: data/<bölge>/katilim.json (3B ikiz okur).
Kullanım: .venv/bin/python scripts/katilim.py Bayrampaşa [oranlar...]   (varsayılan 0 0.1 0.3 0.5 0.7 1)
"""
import json
import sys
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from twin.build import build_twin, parse_args  # noqa: E402
from twin.config import DATA_DIR  # noqa: E402
from twin.export import slugify  # noqa: E402
from twin.pipeline import compare  # noqa: E402


def main():
    ilce = sys.argv[1] if len(sys.argv) > 1 else "Bayrampaşa"
    rates = [float(x) for x in sys.argv[2:]] or [0.0, 0.1, 0.3, 0.5, 0.7, 1.0]
    t0 = time.time()
    log = lambda m: print(f"[{time.time() - t0:6.0f} sn] {m}", flush=True)
    args = parse_args([ilce])
    built = build_twin(args, log)
    out = DATA_DIR / slugify(ilce, None) / "katilim.json"
    rows = json.loads(out.read_text()) if out.exists() else []
    done = {r["participation"] for r in rows}
    for p in rates:
        if p in done:
            continue
        log(f"katılım %{100 * p:.0f}")
        cmp = compare(built.twin, built.buildings, np.random.default_rng(args.seed), participation=p,
                      with_leak=False, quake_areas=built.quake_areas, log=lambda *_: None)
        on, off = cmp.metrics["on"]["daily"], cmp.metrics["off"]["daily"]
        r = {"participation": p,
             "peak_off_m3h": off["peak_inflow_m3h"], "peak_on_m3h": on["peak_inflow_m3h"],
             "peak_pct": 100 * (on["peak_inflow_m3h"] / off["peak_inflow_m3h"] - 1),
             "puant_on": on["puant_share"], "pump_tl_on": on["pump_tl"], "pump_tl_off": off["pump_tl"],
             "smart_tanks": int(cmp.buildings["smart"].sum())}
        if cmp.outage:
            r["outage"] = {k: {kk: v.daily[kk] for kk in ("min_pressure_after", "unserved_after_ph", "refill_peak_m3h")}
                           for k, v in cmp.outage.items()}
        if cmp.quake:
            r["quake"] = {k: {kk: v.daily[kk] for kk in ("clean_m3_end", "risk_persons", "no_clean_end")}
                          for k, v in cmp.quake.runs.items()}
        rows.append(r)
        rows.sort(key=lambda x: x["participation"])
        out.write_text(json.dumps(rows, ensure_ascii=False, indent=1, default=float), encoding="utf-8")
        log(f"  tepe {r['peak_on_m3h']:.0f} m³/sa ({r['peak_pct']:+.1f}%)")
    log("bitti")


if __name__ == "__main__":
    main()
