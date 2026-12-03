"""İklim ve sürdürülebilirlik göstergeleri: simülasyon özetinden (summary.json) türetilir, yeni simülasyon yok.

- Su tasarrufu: kaçak (basınç pilotu), yağmur ve gri su (yağmurun karşılamadığı tuvalet ihtiyacı kadar); bütün
  konutlara kurulum varsayımıyla üst sınır.
- Su–enerji bağı: idarenin pompa enerjisi / şebekeye giren su (bugünkü senaryo, kWh/m³). Şebekeye girmeyen su bu
  kadar pompa enerjisi kazandırır. Arıtma ve iletim enerjisi modelde yok (alt sınır).
- Kitlerin kendi tüketimi (KIT_POWER_W) çıkarılır; türbin bunun bir kısmını karşılar ama binaya göre dağılımı özette
  olmadığı için net hesapta sayılmaz (temkinli).
- Karbon: net elektrik × EMISSION_FACTOR_T_MWH (yıllık ortalama faktör).
- Depo zamanlamasının enerjiye etkisi ayrıca verilir (pompa kWh değişimi): zamanlama enerji değil maliyet kazandırır.
- Sel tamponu: yağmur çalışmasının sağanak denemeleri (pasif ve akıllı depo).
"""
from __future__ import annotations

from .config import EMISSION_FACTOR_SOURCE, EMISSION_FACTOR_T_MWH


def study(S: dict) -> dict:
    cmp, G, E, R = S["comparison"], S["gray"], S["energy"], S["rain"]
    off = S["scenarios"]["off"]["daily"]
    leak = cmp["leak_m3"]["off"] - cmp["leak_m3"]["pilot"]
    rain = G["with_rain_rain_m3_y"] / 365
    gray = G["with_rain_gray_m3_y"] / 365
    water = leak + rain + gray
    kwh_m3 = off["pump_kwh"] / off["inflow_m3"]
    pump_kwh = water * kwh_m3
    kit_kwh = E["kit_w"] * S["counts"]["smart_tanks"] * 24 / 1000
    net_kwh = pump_kwh - kit_kwh
    q = S.get("quake") or {}
    cons = S["calibration"].get("official_daily_m3")   # tek mahallede yok
    return {
        "water_m3_d": water, "water_m3_y": water * 365, "leak_m3_d": leak, "rain_m3_d": rain, "gray_m3_d": gray,
        "consumption_m3_d": cons, "water_days_y": water * 365 / cons if cons else None,
        "persons_equiv": water * 1000 / S["calibration"]["per_capita_lpd"] if S["calibration"].get("per_capita_lpd") else None,
        "kwh_per_m3": kwh_m3, "pump_kwh_d": pump_kwh, "kit_kwh_d": kit_kwh, "net_kwh_d": net_kwh, "turbine_kwh_d": E["turbine_kwh_d"],
        "ef_t_mwh": EMISSION_FACTOR_T_MWH, "ef_source": EMISSION_FACTOR_SOURCE,
        "co2_t_y": net_kwh * 365 / 1000 * EMISSION_FACTOR_T_MWH, "co2_gross_t_y": pump_kwh * 365 / 1000 * EMISSION_FACTOR_T_MWH,
        "timing_pump_kwh_pct": cmp["pump_kwh"]["pct"], "timing_pump_tl_pct": cmp["pump_tl"]["pct"],
        "solar_share": S["solar"]["solar_share"],
        "flood": R["events"], "rain_tank_m3": R["tank_m3"],
        "quake_risk_persons": {k: q[k]["daily"]["risk_persons"] for k in ("off", "on")} if q else None,
        "quake_clean_m3": {k: q[k]["daily"]["clean_m3_end"] for k in ("off", "on")} if q else None,
        "upper_bound": True,
    }
