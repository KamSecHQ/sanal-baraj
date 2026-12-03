"""3B dijital ikiz için zemin verisini hazırlar: ilçe sınırı, arazi kotu, yollar, yeşil alan, demiryolu, bina taban kotu.

Kullanım: .venv/bin/python scripts/ikiz3d_veri.py [slug]   (varsayılan bayrampasa)
Çıktı: data/<slug>/ikiz3d.json. Koordinatlar ilçe merkezine göre metre (x doğu, y kuzey).
Kaynaklar: OpenStreetMap (yol, yeşil alan, demiryolu, sınır), Copernicus GLO-30 (kot).
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import osmnx as ox
import rasterio
from rasterio.windows import from_bounds
from scipy.ndimage import gaussian_filter, minimum_filter
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from twin import osm  # noqa: E402
from twin.config import CACHE_DIR  # noqa: E402
from twin.dem import _tile_name, _tile_path  # noqa: E402

SLUG = sys.argv[1] if len(sys.argv) > 1 else "bayrampasa"
OUT = ROOT / "data" / SLUG
S = json.loads((OUT / "summary.json").read_text())
LON0, LAT0 = S["center"]
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110540
GRID_M = 25  # arazi ızgarası


def xy(lon, lat):
    return (round((lon - LON0) * KX, 1), round((lat - LAT0) * KY, 1))


def ring(coords, step=1):
    return [xy(*c) for c in coords[::step]]


def polys(geom):
    """Poligon ya da çoklu poligonun dış halkaları."""
    if geom.geom_type == "Polygon":
        return [geom]
    if geom.geom_type == "MultiPolygon":
        return list(geom.geoms)
    return []


def terrain(bbox):
    """Copernicus yüzey modeli; binaları atmak için 5x5 minimum, sonra yumuşatma."""
    w, s, e, n = bbox
    path = _tile_path(_tile_name(math.floor(s), math.floor(w)), CACHE_DIR / "dem")
    with rasterio.open(path) as src:
        win = from_bounds(w - 0.003, s - 0.003, e + 0.003, n + 0.003, src.transform)
        arr = src.read(1, window=win).astype(float)
        tr = src.window_transform(win)
    arr = gaussian_filter(minimum_filter(arr, size=5), 1.2)
    nx_, ny_ = int((e - w) * KX / GRID_M) + 3, int((n - s) * KY / GRID_M) + 3
    gx, gy = xy(w, s)
    hs = []
    for j in range(ny_):
        for i in range(nx_):
            lon = w + (i * GRID_M) / KX
            lat = s + (j * GRID_M) / KY
            r, c = rasterio.transform.rowcol(tr, lon, lat)
            r = min(max(r, 0), arr.shape[0] - 1)
            c = min(max(c, 0), arr.shape[1] - 1)
            hs.append(round(float(max(arr[r, c], 0)), 1))
    return {"x0": gx, "y0": gy, "nx": nx_, "ny": ny_, "d": GRID_M, "h": hs}


def main():
    w, s, e, n = S["bbox"]
    print("sınır…", flush=True)
    b = osm.fetch_boundary(osm.place_query(S["ilce"])).geometry.iloc[0]
    boundary = [ring(list(p.exterior.coords)) for p in polys(b)]
    poly = b.buffer(0.004)

    print("arazi…", flush=True)
    ter = terrain((w, s, e, n))

    print("yollar…", flush=True)
    g = osm.fetch_roads(b)
    roads = []
    for _, _, d in g.edges(data=True):
        hw = d.get("highway")
        hw = hw[0] if isinstance(hw, list) else hw
        if "geometry" in d:
            coords = list(d["geometry"].coords)
        else:
            continue
        roads.append([hw, ring(coords)])
    # kenar geometrisi olmayan kısa yollar için düğümler
    for u, v, d in g.edges(data=True):
        if "geometry" not in d:
            hw = d.get("highway")
            hw = hw[0] if isinstance(hw, list) else hw
            roads.append([hw, [xy(g.nodes[u]["x"], g.nodes[u]["y"]), xy(g.nodes[v]["x"], g.nodes[v]["y"])]])

    print("yeşil alan, demiryolu…", flush=True)
    tags = {"leisure": ["park", "garden", "pitch", "playground"], "landuse": ["grass", "cemetery", "forest", "recreation_ground", "railway"],
            "natural": ["wood", "scrub", "water"], "amenity": ["grave_yard"], "railway": ["rail", "light_rail", "subway", "tram"]}
    f = osm._overpass(ox.features_from_polygon, poly, tags=tags)
    green, rails = [], []
    for _, r in f.iterrows():
        geom = r.geometry
        kind = next((str(r[k]) for k in ("leisure", "landuse", "natural", "amenity") if k in r and isinstance(r[k], str)), None)
        if geom.geom_type in ("Polygon", "MultiPolygon") and kind and kind != "railway":
            for p in polys(geom):
                if p.area * KX * KY < 150:
                    continue
                green.append([kind, ring(list(p.simplify(0.00002).exterior.coords))])
        elif geom.geom_type in ("LineString", "MultiLineString") and isinstance(r.get("railway"), str):
            tunnel = str(r.get("tunnel", "")) in ("yes", "building_passage")
            lines = [geom] if geom.geom_type == "LineString" else list(geom.geoms)
            for ln in lines:
                rails.append([r["railway"], int(tunnel), ring(list(ln.coords))])

    print("bina taban kotu…", flush=True)
    bj = json.loads((OUT / "buildings.geojson").read_text())
    tx = np.array(ter["h"]).reshape(ter["ny"], ter["nx"])
    base = []
    for ft in bj["features"]:
        c = shape(ft["geometry"]).representative_point()
        x, y = xy(c.x, c.y)
        i = min(max(int(round((x - ter["x0"]) / GRID_M)), 0), ter["nx"] - 1)
        j = min(max(int(round((y - ter["y0"]) / GRID_M)), 0), ter["ny"] - 1)
        base.append(round(float(tx[j, i]), 1))

    out = {"slug": SLUG, "origin": [LON0, LAT0], "kx": KX, "ky": KY, "boundary": boundary, "terrain": ter,
           "roads": roads, "green": green, "rails": rails, "base": base,
           "kaynak": {"yol, yeşil alan, demiryolu, sınır": "OpenStreetMap katkıcıları (ODbL)",
                      "arazi kotu": "Copernicus GLO-30 DEM (ESA), 5x5 minimum ve yumuşatma"}}
    (OUT / "ikiz3d.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"yazıldı: {len(roads)} yol, {len(green)} yeşil alan, {len(rails)} ray, {len(base)} bina, "
          f"arazi {ter['nx']}x{ter['ny']}", flush=True)
    yaz_dizin()


def yaz_dizin():
    """3B zemin verisi olan ilçelerin listesi (3B ikizdeki ilçe seçici okur): data/ikiz3d_ilceler.json"""
    idx = json.loads((ROOT / "data" / "index.json").read_text())
    ok = [i for i in idx if (ROOT / "data" / i["slug"] / "ikiz3d.json").exists()]
    (ROOT / "data" / "ikiz3d_ilceler.json").write_text(json.dumps(ok, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
