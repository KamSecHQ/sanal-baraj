// Küçük çizgi grafik (canvas): saatlik ya da aylık seriler, şimdiki saat işareti, isteğe bağlı kesinti bandı.
const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

export function drawChart(cv, ch, hour, legendEl) {
  const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const n = ch.x, mini = !!ch.mini;
  const pad = mini ? { l: 6, r: 6, t: 6, b: 14 } : { l: 40, r: 8, t: 8, b: 18 };
  const vals = ch.series.flatMap((s) => s.data.filter((v) => v != null));
  const max = ch.max ?? (Math.max(...vals) * 1.08 || 1);
  const X = (i) => pad.l + (w - pad.l - pad.r) * (n === 12 ? (i + 0.5) / 12 : i / 23);
  const Y = (v) => h - pad.b - (h - pad.t - pad.b) * (v / max);
  g.font = '10.5px "IBM Plex Mono", monospace'; g.fillStyle = 'rgba(232,241,243,.45)'; g.strokeStyle = 'rgba(232,241,243,.08)'; g.lineWidth = 1;
  if (!mini) for (let k = 0; k <= 3; k++) { const v = max * k / 3, y = Y(v); g.beginPath(); g.moveTo(pad.l, y); g.lineTo(w - pad.r, y); g.stroke(); g.fillText(Math.round(v).toLocaleString('tr-TR'), 2, y + 3); }
  if (ch.band) { g.fillStyle = 'rgba(242,90,67,.12)'; g.fillRect(X(ch.band[0]), pad.t, X(ch.band[1]) - X(ch.band[0]), h - pad.t - pad.b); g.fillStyle = 'rgba(232,241,243,.45)'; }
  const ticks = n === 12 ? AY : [0, 6, 12, 18, 23];
  ticks.forEach((t, i) => { const x = n === 12 ? X(i) : X(t); g.textAlign = 'center'; g.fillText(n === 12 ? t : String(t).padStart(2, '0'), x, h - 3); });
  g.textAlign = 'left';
  for (const s of ch.series) {
    g.beginPath(); let started = false;
    s.data.forEach((v, i) => { if (v == null) return; const x = X(i), y = Y(v); started ? g.lineTo(x, y) : g.moveTo(x, y); started = true; });
    g.strokeStyle = s.color; g.lineWidth = mini ? 1.5 : 2; g.setLineDash(s.dash ? [4, 3] : []); g.stroke(); g.setLineDash([]);
  }
  if (n === 24 && hour != null) {
    const x = X(hour);
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, pad.t); g.lineTo(x, h - pad.b); g.stroke();
    for (const s of ch.series) {
      const i = Math.floor(hour) % 24, f = hour % 1, a = s.data[i], b = s.data[(i + 1) % 24];
      if (a == null || b == null) continue;
      g.fillStyle = s.color; g.beginPath(); g.arc(x, Y(a * (1 - f) + b * f), mini ? 2.5 : 3.5, 0, 7); g.fill();
    }
  }
  if (legendEl) legendEl.innerHTML = ch.series.map((s) => `<span><i style="background:${s.color}"></i>${s.label}</span>`).join('') + (ch.unit ? `<span style="margin-left:auto;color:var(--ink-3)">${ch.unit}</span>` : '');
}
