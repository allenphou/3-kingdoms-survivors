// Latitude-longitude sketch of the three states around 230 CE.
// View is lon 100–123, lat 20.5–42.5. It is a classroom map, not a survey.

export const VB_W = 360;
export const VB_H = 440;
const PAD = 26;
const LON0 = 100;
const LON1 = 123;
const LAT0 = 20.5;
const LAT1 = 42.5;

export function project(lon, lat) {
  const x = PAD + ((lon - LON0) / (LON1 - LON0)) * (VB_W - 2 * PAD);
  const y = PAD + ((LAT1 - lat) / (LAT1 - LAT0)) * (VB_H - 2 * PAD);
  return [x, y];
}

// Shared Wei southern frontier: Qinling, then the Huai corridor, passing
// north of Jianye so Nanjing stays in Wu and Hefei stays in Wei.
const WEI_SOUTH = [
  [104.2, 33.9],
  [106.6, 33.45],
  [108.4, 33.15],
  [109.4, 32.55],
  [111.2, 32.05],
  [112.6, 31.7],
  [114.6, 31.55],
  [116.4, 31.48],
  [117.6, 31.42],
  [118.6, 32.22],
  [119.6, 32.55],
  [120.6, 32.85],
];

// East edge of Shu at the gorges. Yiling (111.4E) is east of this line.
const SHU_EAST = [
  [109.4, 32.55],
  [109.4, 31.2],
  [109.2, 29.6],
  [108.6, 28.0],
];

export const WEI = [
  ...WEI_SOUTH,
  [121.3, 33.55],
  [122.0, 35.5],
  [121.7, 37.5],
  [120.0, 38.15],
  [118.6, 37.35],
  [119.2, 39.45],
  [120.2, 40.45],
  [117.0, 41.55],
  [112.2, 41.35],
  [108.6, 40.35],
  [106.5, 38.15],
  [104.9, 36.15],
  [103.8, 34.55],
];

export const SHU = [
  [102.2, 27.6],
  [101.6, 29.8],
  [102.2, 31.6],
  [103.4, 32.8],
  ...WEI_SOUTH.slice(0, 4),
  ...SHU_EAST.slice(1),
  [106.6, 26.4],
  [104.0, 26.0],
];

export const WU = [
  ...WEI_SOUTH.slice(3).reverse(),
  ...SHU_EAST.slice(1),
  [108.2, 24.4],
  [109.5, 22.2],
  [112.5, 21.6],
  [116.0, 22.6],
  [119.0, 25.0],
  [120.8, 28.0],
  [121.5, 30.8],
];

export const LAND = [
  [101.2, 30.0],
  [101.5, 32.6],
  [102.8, 34.6],
  [104.6, 36.7],
  [106.9, 38.7],
  [109.0, 40.9],
  [112.8, 42.05],
  [117.4, 42.15],
  [120.8, 40.7],
  [122.4, 37.8],
  [122.3, 34.8],
  [121.6, 33.15],
  [122.15, 30.5],
  [121.3, 27.5],
  [119.3, 24.7],
  [116.5, 22.7],
  [113.3, 21.55],
  [110.2, 21.35],
  [107.9, 22.9],
  [105.5, 25.5],
  [102.9, 26.45],
  [101.5, 28.5],
];

// Han-era sense of the Yellow River: north of Baima, then northeast to the Bohai.
export const YELLOW = [
  [104.2, 36.3],
  [106.6, 37.4],
  [109.2, 37.0],
  [110.5, 35.4],
  [112.5, 35.0],
  [113.7, 35.15],
  [114.55, 35.95],
  [115.8, 36.5],
  [117.4, 37.5],
  [118.6, 38.4],
  [119.4, 38.9],
];

export const YANGTZE = [
  [104.2, 28.8],
  [106.5, 29.55],
  [108.4, 30.7],
  [111.0, 30.7],
  [111.42, 30.55],
  [112.8, 30.15],
  [113.63, 29.87],
  [114.35, 30.55],
  [116.3, 30.05],
  [118.2, 31.4],
  [118.78, 32.18],
  [120.4, 32.05],
  [121.5, 31.6],
];

export const HUAI = [
  [112.6, 32.35],
  [114.8, 32.7],
  [116.8, 33.0],
  [118.4, 33.25],
  [119.8, 33.55],
];

export const QINLING = [
  [104.8, 33.7],
  [106.8, 33.4],
  [108.6, 33.05],
  [110.4, 32.35],
];

export const BATTLES = [
  { id: "baima", lon: 114.55, lat: 35.62, playable: true, zh: "白马", en: "Baima", dx: 90, dy: -18 },
  { id: "guandu", lon: 114.03, lat: 34.84, playable: false, zh: "官渡", en: "Guandu", dx: -96, dy: -28 },
  { id: "chibi", lon: 113.63, lat: 29.87, playable: true, zh: "赤壁", en: "Chibi", dx: -22, dy: 52 },
  { id: "hefei", lon: 117.28, lat: 31.86, playable: false, zh: "合肥", en: "Hefei", dx: 58, dy: -6 },
  { id: "yiling", lon: 111.42, lat: 30.53, playable: false, zh: "夷陵", en: "Yiling", dx: -108, dy: -36 },
];

export const CAPITALS = [
  { id: "wei", lon: 112.45, lat: 34.62, zh: "洛阳", en: "Luoyang", dx: -36, dy: -14 },
  { id: "shu", lon: 104.07, lat: 30.67, zh: "成都", en: "Chengdu", dx: 8, dy: 16 },
  { id: "wu", lon: 118.78, lat: 32.06, zh: "建业", en: "Jianye", dx: 22, dy: 16 },
];

export const STATE_LABELS = [
  { id: "wei", lon: 113.5, lat: 40.5, zh: "曹魏", py: "Cáo Wèi", en: "Cao Wei" },
  { id: "shu", lon: 104.15, lat: 27.35, zh: "蜀汉", py: "Shǔ Hàn", en: "Shu Han" },
  { id: "wu", lon: 116.6, lat: 23.6, zh: "东吴", py: "Dōng Wú", en: "Eastern Wu" },
];

export function pointInPoly(lon, lat, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function regionsAt(lon, lat) {
  const hits = [];
  if (pointInPoly(lon, lat, WEI)) hits.push("wei");
  if (pointInPoly(lon, lat, SHU)) hits.push("shu");
  if (pointInPoly(lon, lat, WU)) hits.push("wu");
  return hits;
}

export function latOnLine(line, lon) {
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    const lo = Math.min(a[0], b[0]);
    const hi = Math.max(a[0], b[0]);
    if (lon < lo || lon > hi || a[0] === b[0]) continue;
    const t = (lon - a[0]) / (b[0] - a[0]);
    return a[1] + (b[1] - a[1]) * t;
  }
  return null;
}
