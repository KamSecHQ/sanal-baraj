"""Gri su geri kazanımı: duş ve banyodan gelen az kirli su arıtılıp klozet rezervuarına verilirse şebekeden ne kadar
içme suyu çekilmez?

Senaryo: her konut binasında küçük bir gri su ünitesi. Yönetmelik gri suyu yalnız tuvalette kullandırıyor; yağmur
deposu da aynı ihtiyacı karşıladığı için iki kaynak birlikte hesaplanır: önce yağmur, kalan tuvalet ihtiyacını gri su.
Gri su her gün oluşur (yağmur gibi mevsime bağlı değil), bu yüzden yağmurun kuru aylarda bıraktığı boşluğu doldurur.
"""
from __future__ import annotations

import calendar

import numpy as np
import pandas as pd

from .config import (
    GRAY_RENEW_BEFORE, GRAY_SOURCE_SHARE, GRAY_TOILET_SHARE, GRAY_TREAT_YIELD, RAIN_MONTHLY_MM, RAIN_NONPOTABLE_SHARE, RAIN_RUNOFF_COEF,
    RAIN_TANK_SHARE,
)
from .rain import roof_area


def study(b: pd.DataFrame) -> dict:
    """b: bina tablosu (persons, q_m3d ve geometri ya da area). Yalnız konut binaları (persons > 0) sayılır."""
    res = b["persons"].to_numpy(dtype=float) > 0
    q = np.where(res, b["q_m3d"].to_numpy(dtype=float), 0.0)        # m³/gün
    gray = q * GRAY_SOURCE_SHARE * GRAY_TREAT_YIELD                  # arıtılmış gri su arzı
    toilet = q * GRAY_TOILET_SHARE                                   # tuvalet ihtiyacı
    alone = np.minimum(gray, toilet)                                 # yağmur deposu yokken

    # Yağmurla birlikte: yağmur deposunun aynı günlük dengesi, yağmurun karşılamadığı tuvalet ihtiyacına gri su
    roof = np.where(res, roof_area(b), 0.0)
    tank = RAIN_TANK_SHARE * roof * float(sum(RAIN_MONTHLY_MM)) / 1000.0 * RAIN_RUNOFF_COEF
    demand = q * RAIN_NONPOTABLE_SHARE
    level = np.zeros(len(b))
    rain_used = gray_used = 0.0
    monthly = []
    for m, mm in enumerate(RAIN_MONTHLY_MM):
        days = calendar.monthrange(2025, m + 1)[1]
        inflow = roof * (mm / days) / 1000.0 * RAIN_RUNOFF_COEF
        r_m = g_m = 0.0
        for _ in range(days):
            level = np.minimum(level + inflow, tank)
            take = np.minimum(level, demand)
            level -= take
            g = np.minimum(gray, np.maximum(toilet - take, 0.0))
            r_m += float(take.sum())
            g_m += float(g.sum())
        rain_used += r_m
        gray_used += g_m
        monthly.append({"rain_m3_d": r_m / days, "gray_m3_d": g_m / days})
    year_q = float(q.sum()) * 365.0
    return {
        "buildings": int(res.sum()), "consumption_m3_d": float(q.sum()),
        "gray_supply_m3_d": float(gray.sum()), "toilet_m3_d": float(toilet.sum()),
        "alone_m3_d": float(alone.sum()), "alone_share": float(alone.sum() / max(q.sum(), 1e-9)),
        "with_rain_gray_m3_y": gray_used, "with_rain_rain_m3_y": rain_used,
        "with_rain_share": (gray_used + rain_used) / max(year_q, 1e-9),
        "monthly": monthly,
        "source_share": GRAY_SOURCE_SHARE, "toilet_share": GRAY_TOILET_SHARE, "treat_yield": GRAY_TREAT_YIELD,
    }


def renewal(b: pd.DataFrame, area: list[str | None], old_share: dict[str, float]) -> dict:
    """Kentsel dönüşümle aşamalı yayılma: eski binalar yenilenirken gri su hattını baştan alır.

    area: bina sırasıyla mahalle adı; old_share: mahalle -> eski (GRAY_RENEW_BEFORE öncesi) bina payı.
    Tasarruf, tek başına gri sunun (yağmursuz) mahalledeki eski bina payıyla çarpımıdır (beklenen değer).
    """
    res = b["persons"].to_numpy(dtype=float) > 0
    q = np.where(res, b["q_m3d"].to_numpy(dtype=float), 0.0)
    alone = np.minimum(q * GRAY_SOURCE_SHARE * GRAY_TREAT_YIELD, q * GRAY_TOILET_SHARE)
    w = np.array([old_share.get(a, 0.0) if a else 0.0 for a in area])
    saved = alone * w
    rows = {}
    for a, r, al, sv in zip(area, res, alone, saved):
        if not a or not r:
            continue
        o = rows.setdefault(a, {"mahalle": a, "buildings": 0, "alone_m3_d": 0.0, "saved_m3_d": 0.0, "old_share": old_share.get(a, 0.0)})
        o["buildings"] += 1; o["alone_m3_d"] += float(al); o["saved_m3_d"] += float(sv)
    n = int(res.sum())
    return {
        "before_year": GRAY_RENEW_BEFORE, "saved_m3_d": float(saved.sum()), "alone_m3_d": float(alone.sum()),
        "old_share": float(saved.sum() / max(alone.sum(), 1e-9)),
        "per_1000_buildings_m3_d": 1000.0 * float(alone.sum()) / max(n, 1),
        "mahalleler": sorted(rows.values(), key=lambda r: -r["saved_m3_d"]),
    }
