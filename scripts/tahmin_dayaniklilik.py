"""Tahmin hatası dayanıklılığı: gerçek talep plandan saparsa tepe kazancı ve deprem yedeği ne olur?

Ağ kurulur, normal gündeki gibi depolar dağıtılır, bugünkü (şamandıra) senaryo bir kez simüle edilir ve plan
çıkarılır; sonra twin/robust.py talebi σ = ROBUST_SIGMAS ile saptırıp planı kitin kurallarıyla uygular.
Çıktı: data/<bölge>/dayaniklilik.json (ürün stüdyosu okur).
Kullanım: .venv/bin/python scripts/tahmin_dayaniklilik.py Bayrampaşa
"""
import json
import sys
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from twin.build import build_twin, parse_args  # noqa: E402
from twin.config import DATA_DIR, PARTICIPATION, ROBUST_RUNS, ROBUST_SIGMAS  # noqa: E402
from twin.export import slugify  # noqa: E402
from twin.orchestrator import float_valve_plan, orchestrate  # noqa: E402
from twin.pipeline import uncontrolled_flows  # noqa: E402
from twin.robust import study  # noqa: E402
from twin.scenario import run, step_prices  # noqa: E402
from twin.tanks import aggregate, assign_tanks  # noqa: E402


def main():
    ilce = sys.argv[1] if len(sys.argv) > 1 else "Bayrampaşa"
    t0 = time.time()
    log = lambda m: print(f"[{time.time() - t0:6.0f} sn] {m}", flush=True)
    args = parse_args([ilce])
    built = build_twin(args, log)
    twin = built.twin
    b = assign_tanks(built.buildings, np.random.default_rng(args.seed), participation=PARTICIPATION)
    storage = aggregate(b, "junction", twin.junctions, twin.pattern)
    off = run(twin, storage, float_valve_plan(storage), "off", "Yapay zekâ kapalı", retune=True)
    unc = uncontrolled_flows(twin, storage, off)
    prices = step_prices(twin.steps)
    plan = orchestrate(storage, {d.name: d.junctions for d in twin.dmas}, unc, prices / prices.mean(), log=log)
    U = np.sum([v for v in unc.values()], axis=0)
    log(f"dayanıklılık: σ {ROBUST_SIGMAS}, {ROBUST_RUNS} deneme")
    r = study(storage, plan, U, ROBUST_SIGMAS, ROBUST_RUNS, np.random.default_rng(args.seed))
    r["storage_nodes"] = len(storage.junctions)
    out = DATA_DIR / slugify(ilce, None) / "dayaniklilik.json"
    out.write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
    d = r["deterministic"]
    log(f"sapma yok: tepe {d['peak_off_m3h']:.0f} → {d['peak_on_m3h']:.0f} m³/sa ({d['peak_pct']:+.1f}%)")
    for row in r["levels"]:
        o, f = row["open"], row["feedback"]
        log(f"σ {row['sigma']:.1f}: açık döngü {o['peak_pct_mean']:+.1f}% (yedek altı {100*o['below_reserve_share']:.1f}%, kural {100*o['floor_share']:.1f}%)"
            f" · geri besleme {f['peak_pct_mean']:+.1f}% [{f['peak_pct_p05']:+.1f}, {f['peak_pct_p95']:+.1f}] (yedek altı {100*f['below_reserve_share']:.1f}%, kural {100*f['floor_share']:.1f}%)")
    log(f"yazıldı: {out}")


if __name__ == "__main__":
    main()
