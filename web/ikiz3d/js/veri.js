// Veri: simülasyon çıktılarını (data/<bölge>/) okur, yerel metre koordinatına çevirir.
// Hiçbir rakam burada uydurulmaz; her şey summary.json ve GeoJSON dosyalarından gelir.

export const SLUG = new URLSearchParams(location.search).get('bolge') || 'bayrampasa';
const BASE = `../../data/${SLUG}/`;
export const Z0 = 20;          // sahnede y=0 bu kota (m) denk gelir
export const PIPE_DEPTH = 7;   // boruların zeminden derinliği (görsel; gerçekte ~1,5 m)

const get = (f) => fetch(BASE + f).then((r) => { if (!r.ok) throw new Error(f + ' okunamadı'); return r.json(); });

export async function load(progress = () => {}) {
  progress('Zemin ve arazi kotu');
  const zemin = await get('ikiz3d.json');
  progress('Simülasyon özeti');
  const [summary, quake, leak] = await Promise.all([get('summary.json'), get('quake.json').catch(() => null), get('leak.json').catch(() => null)]);
  progress('Binalar');
  const [buildings, pipes, nodes, prvs, inlets, dmas] = await Promise.all([
    get('buildings.geojson'), get('pipes.geojson'), get('nodes.geojson'),
    get('prvs.geojson'), get('inlets.geojson'), get('dmas.geojson')]);
  const D = { zemin, summary, quake, leak, buildings, pipes, nodes, prvs, inlets, dmas };
  setup(D);
  return D;
}

let LON0, LAT0, KX, KY, T;
export function setup(D) {
  [LON0, LAT0] = D.zemin.origin; KX = D.zemin.kx; KY = D.zemin.ky; T = D.zemin.terrain;
  T.hArr = Float32Array.from(T.h);
  T.w = (T.nx - 1) * T.d; T.hgt = (T.ny - 1) * T.d;
}

// boylam/enlem -> yerel metre (x doğu, y kuzey)
export const ll2xy = (lon, lat) => [(lon - LON0) * KX, (lat - LAT0) * KY];
// yerel metre -> sahne (three: x doğu, z güney, y yukarı)
export const terrain = () => T;

export function heightAt(x, y) {
  const fx = Math.min(Math.max((x - T.x0) / T.d, 0), T.nx - 1.001);
  const fy = Math.min(Math.max((y - T.y0) / T.d, 0), T.ny - 1.001);
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const h = T.hArr, n = T.nx;
  const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

// saat (0–24, ondalıklı) için 24 elemanlı dizide doğrusal ara değer
export function at(arr, hour) {
  if (!arr) return 0;
  const h = ((hour % 24) + 24) % 24, i = Math.floor(h), f = h - i;
  return arr[i] * (1 - f) + arr[(i + 1) % 24] * f;
}

// Türkçe ilçe adı ekleri (ünlü uyumu): ek('Bayrampaşa', 'in') → Bayrampaşa'nın, ek('Fatih', 'de') → Fatih'te
export function ek(ad, tur) {
  const low = ad.toLocaleLowerCase('tr'), v = [...low].reverse().find((c) => 'aeıioöuü'.includes(c)) || 'a';
  const son = low.at(-1), sesli = 'aeıioöuü'.includes(son), sert = 'çfhkpsşt'.includes(son);
  if (tur === 'in') { const u = { a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' }[v]; return `${ad}'${sesli ? 'n' : ''}${u}n`; }
  if (tur === 'de') { const u = 'aıou'.includes(v) ? 'a' : 'e'; return `${ad}'${sert ? 't' : 'd'}${u}`; }
  return ad;
}
