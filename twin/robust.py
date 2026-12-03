"""Tahmin hatasına dayanıklılık: plan ortalama talebe göre yapılır, gerçek talep ondan saparsa ne olur?

Orkestratör her deponun dolumunu İBB'nin ortalama günlük örüntüsüyle planlar; ayrı bir talep tahmin modeli yok.
Bu modül gerçek talebi rastgele saptırır ve planı kitin kendi kurallarıyla uygular (hidrolik çözüm yok, depo
kütle dengesi düzeyinde):

    gerçek talep  c'(t) = c(t) · f_ilçe · f_düğüm · f_düğüm,t,   f = exp(N(0, σ) − σ²/2) (log-normal, ortalama 1, hep > 0)
    açık döngü    kit planı uygular; depo KIT_FLOOR_FRACTION altına inecekse vana açılır (yerel kural),
                  depo dolarsa vana kapanır
    geri besleme  kit her adımda plandaki seviyeyle ölçülen seviye farkını ROBUST_GAIN_H saatte kapatacak kadar
                  dolumu düzeltir (bulutun seviye ölçümüyle planı yenilemesinin basit karşılığı; tam yeniden
                  planlama değil)

Şamandıralı vana (bugün) aynı gerçek talebi anında karşılar: giriş = c'. Kontrol edilemeyen debi (deposuz binalar,
kaçak) yalnız ilçe ortak sapmasıyla ölçeklenir. Göstergeler: ilçe girişindeki tepe debinin bugüne göre değişimi,
deprem yedeğinin (RESERVE_FRACTION) altına inen depo payı, yerel kuralın devreye girdiği depo payı. Bina susuz
kalmaz: depo hiç boşalmaz, yerel kural en kötü durumda şamandıra gibi davranır.
"""
from __future__ import annotations

import numpy as np

from .config import KIT_FLOOR_FRACTION, RESERVE_FRACTION, ROBUST_GAIN_H
from .orchestrator import Plan
from .tanks import NodeStorage


def _execute(c: np.ndarray, plan: Plan, storage: NodeStorage, feedback: bool) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Planı gerçek talep c [n, T] altında uygular. Dönüş: giriş [n, T], en düşük seviye payı [n], yerel kural [n]."""
    n, T = c.shape
    dt = 24.0 / T
    vmax, qmax = storage.volume, storage.inlet_max
    floor = KIT_FLOOR_FRACTION * vmax
    V = plan.level[:, 0].copy()
    q_out = np.zeros((n, T))
    vmin = V / np.maximum(vmax, 1e-9)
    hit = np.zeros(n, dtype=bool)
    for t in range(T):
        q = plan.inflow[:, t].copy()
        if feedback:
            q += (plan.level[:, t] - V) / ROBUST_GAIN_H
        q = np.clip(q, 0.0, qmax)
        Vn = V + dt * (q - c[:, t])
        low = Vn < floor
        hit |= low
        q = np.where(low, np.minimum(qmax, q + (floor - Vn) / dt), q)       # yerel kural: vana açılır
        Vn = V + dt * (q - c[:, t])
        over = Vn > vmax
        q = np.where(over, np.maximum(0.0, q - (Vn - vmax) / dt), q)         # depo dolu: vana kapanır
        V = np.clip(V + dt * (q - c[:, t]), 0.0, vmax)
        q_out[:, t] = q
        vmin = np.minimum(vmin, V / np.maximum(vmax, 1e-9))
    return q_out, vmin, hit


def study(storage: NodeStorage, plan: Plan, uncontrolled: np.ndarray, sigmas, runs: int,
          rng: np.random.Generator) -> dict:
    """uncontrolled: ilçe toplamı kontrol edilemeyen debi [T] (m³/sa). σ başına `runs` deneme."""
    c0 = storage.consumption
    n, T = c0.shape
    w = storage.volume / max(storage.volume.sum(), 1e-9)       # depo hacmiyle ağırlıklı paylar
    q_det, _, _ = _execute(c0, plan, storage, feedback=False)
    base_off = (c0.sum(axis=0) + uncontrolled).max()
    base_on = (q_det.sum(axis=0) + uncontrolled).max()
    out = {"runs": runs, "floor_fraction": KIT_FLOOR_FRACTION, "reserve_fraction": RESERVE_FRACTION, "gain_h": ROBUST_GAIN_H,
           "deterministic": {"peak_off_m3h": float(base_off), "peak_on_m3h": float(base_on), "peak_pct": float(100 * (base_on / base_off - 1))},
           "levels": []}
    for s in sigmas:
        row = {"sigma": float(s)}
        for mode, fb in (("open", False), ("feedback", True)):
            pct, below_res, floor_hit = [], [], []
            ln = lambda size=None: np.exp(rng.normal(-s * s / 2, s, size))
            for _ in range(runs):
                f_all = ln()
                c = c0 * f_all * ln((n, 1)) * ln((n, T))
                U = uncontrolled * f_all
                q, vmin, hit = _execute(c, plan, storage, feedback=fb)
                p_on, p_off = (q.sum(axis=0) + U).max(), (c.sum(axis=0) + U).max()
                pct.append(100 * (p_on / p_off - 1))
                below_res.append(float(w[vmin < RESERVE_FRACTION - 1e-6].sum()))
                floor_hit.append(float(w[hit].sum()))
            pct = np.asarray(pct)
            row[mode] = {"peak_pct_mean": float(pct.mean()), "peak_pct_p05": float(np.percentile(pct, 5)),
                         "peak_pct_p95": float(np.percentile(pct, 95)),
                         "below_reserve_share": float(np.mean(below_res)), "floor_share": float(np.mean(floor_hit))}
        out["levels"].append(row)
    return out
