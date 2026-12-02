"""Önbelleksiz yerel sunucu: web/ ve data/ değişince tarayıcı her zaman en son dosyayı alır.

Büyük GeoJSON dosyaları gzip ile sıkıştırılarak gönderilir (bir ilçe ~13 MB yerine ~3 MB); sıkıştırılmış
hâli dosya değişene kadar bellekte tutulur.

Çalıştırma:  python3 scripts/serve.py            ->  http://localhost:8765/web/
             .venv/bin/python scripts/serve.py  ->  Konuşan Su da açık (3B ikiz: /web/ikiz3d/; anahtar .env içinde)
             python3 scripts/serve.py --lan      ->  aynı ağdaki tablet ya da ikinci bilgisayar da açabilir
"""
import argparse
import gzip
import http.server
import os
import json
import socket
import sys
from functools import partial
from pathlib import Path

PORT = int(os.environ.get("PORT", "8765"))
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
try:  # Konuşan Su: anthropic paketi yalnız .venv içinde; yoksa ikiz yerel yanıtlarla çalışır
    from twin import konusan
except Exception:  # noqa: BLE001
    konusan = None
sys.path.insert(0, str(ROOT / "scripts"))
try:  # anında seslendirme: macOS sistem sesi (Siri Elif), metin okunuşa çevrilir
    import shutil
    import subprocess
    import tempfile
    from film_sesleri import fnv, okunus
    SAY = shutil.which("say")
except Exception:  # noqa: BLE001
    SAY = None
_voice: dict[str, bytes] = {}


def tts(text: str) -> bytes:
    """Metni sistem sesiyle WAV'a çevirir; aynı metin bellekte saklanır."""
    k = fnv(text)
    if k not in _voice:
        with tempfile.TemporaryDirectory() as td:
            out = Path(td) / "s.wav"
            subprocess.run([SAY, "-o", str(out), "--data-format=LEI16@22050", okunus(text)], check=True, timeout=60)
            _voice[k] = out.read_bytes()
    return _voice[k]
COMPRESS = {".json", ".geojson", ".js", ".css", ".html", ".csv", ".svg"}
_cache: dict[str, tuple[float, bytes]] = {}


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".geojson": "application/geo+json", ".js": "text/javascript", ".woff2": "font/woff2"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.startswith("/api/konus"):
            return self._json(200, {"hazir": bool(konusan and konusan.available()), "ses": bool(SAY)})
        return super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/ses"):
            if not SAY:
                return self._json(503, {"hata": "say yok"})
            try:
                n = int(self.headers.get("Content-Length", "0"))
                text = json.loads(self.rfile.read(min(n, 20000)) or b"{}").get("metin", "")[:1500]
                body = tts(text)
                self.send_response(200)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return None
            except Exception as e:  # noqa: BLE001
                return self._json(502, {"hata": f"{type(e).__name__}: {e}"[:300]})
        if not self.path.startswith("/api/konus"):
            return self._json(404, {"hata": "yok"})
        if not (konusan and konusan.available()):
            return self._json(503, {"hata": "Konuşan Su için API anahtarı ya da anthropic paketi yok"})
        try:
            n = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(min(n, 2_000_000)) or b"{}")
            return self._json(200, konusan.answer(payload))
        except Exception as e:  # noqa: BLE001
            return self._json(502, {"hata": f"{type(e).__name__}: {e}"[:300]})

    def send_head(self):
        path = Path(self.translate_path(self.path))
        if (path.suffix in COMPRESS and path.is_file()
                and "gzip" in self.headers.get("Accept-Encoding", "")):
            mtime = path.stat().st_mtime
            hit = _cache.get(str(path))
            if not hit or hit[0] != mtime:
                hit = (mtime, gzip.compress(path.read_bytes(), compresslevel=6))
                _cache[str(path)] = hit
            body = hit[1]
            self.send_response(200)
            self.send_header("Content-Type", self.guess_type(str(path)))
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            return _Bytes(body)
        return super().send_head()


class _Bytes:
    """send_head'in döndürdüğü dosya benzeri nesne."""

    def __init__(self, data: bytes):
        self.data = data

    def read(self, *_):
        d, self.data = self.data, b""
        return d

    def close(self):
        pass


def main():
    ap = argparse.ArgumentParser(description="Sanal Baraj yerel sunucusu")
    ap.add_argument("--lan", action="store_true", help="yerel ağdaki diğer cihazlara da aç (yalnız güvendiğiniz ağda)")
    args = ap.parse_args()
    host = "0.0.0.0" if args.lan else "127.0.0.1"
    handler = partial(Handler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer((host, PORT), handler) as httpd:
        print(f"http://localhost:{PORT}/web/")
        if args.lan:
            try:
                ip = socket.gethostbyname(socket.gethostname())
                print(f"Ağdaki cihazlardan: http://{ip}:{PORT}/web/")
            except OSError:
                pass
        httpd.serve_forever()


if __name__ == "__main__":
    main()
