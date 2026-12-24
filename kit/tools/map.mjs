// 行政區界＋OpenStreetMap 原始資料 → 這個網站用的精簡底圖。純函式，瀏覽器和 Node 都能用。
// 道路分級：0 快速道路 1 主要道路 2 次要道路 3 街道 5 公園 6 水面

const A64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const LAT = 110900;
const lngM = lat => 111320 * Math.cos(lat * Math.PI / 180);

export const ATLAS_URL = "https://cdn.jsdelivr.net/npm/taiwan-atlas/towns-10t.json";
export const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

/* ---------- 區界（taiwan-atlas 的 TopoJSON） ---------- */
export const townList = topo => topo.objects.towns.geometries.map(g => ({ city: g.properties.COUNTYNAME, district: g.properties.TOWNNAME }));

export function townEdge(topo, city, district) {
  city = city.replace("臺", "台");
  const g = topo.objects.towns.geometries.find(g => g.properties.COUNTYNAME === city && g.properties.TOWNNAME === district);
  if (!g) throw new Error(`找不到「${city}${district}」，請寫全名，例如「台北市」「中山區」`);
  const { scale: [kx, ky], translate: [dx, dy] } = topo.transform;
  const arc = i => { let x = 0, y = 0; const p = topo.arcs[i < 0 ? ~i : i].map(([a, b]) => [(y += b) * ky + dy, (x += a) * kx + dx]); return i < 0 ? p.reverse() : p; };
  const ring = r => r.flatMap((i, n) => arc(i).slice(n ? 1 : 0));
  const rings = g.type === "Polygon" ? [ring(g.arcs[0])] : g.arcs.map(p => ring(p[0]));
  const big = rings.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0];   // 有離島時只取最大的一塊
  const e = simplify(big, 12).map(p => p.map(v => +v.toFixed(5)));
  return same(e[0], e[e.length - 1]) ? e.slice(0, -1) : e;
}

/** 不照行政區界時：用店家的位置圈出範圍，往外留 pad 公尺，邊角磨圓 */
export function shopEdge(points, pad = 280) {
  const lat0 = points[0][0], K = [LAT, lngM(lat0)], P = points.map(([a, b]) => [b * K[1], a * K[0]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = l => { const h = []; for (const p of l) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } return h.slice(0, -1); };
  const hull = [...half(P), ...half([...P].reverse())], out = [];
  hull.forEach((p, i) => { const a = hull[(i + hull.length - 1) % hull.length], b = hull[(i + 1) % hull.length]; let s = Math.atan2(-(p[0] - a[0]), p[1] - a[1]), e = Math.atan2(-(b[0] - p[0]), b[1] - p[1]); while (e < s) e += 2 * Math.PI;
    for (let k = 0, n = Math.max(1, Math.ceil((e - s) / .3)); k <= n; k++) { const t = s + (e - s) * k / n; out.push([+((p[1] + pad * Math.sin(t)) / K[0]).toFixed(5), +((p[0] + pad * Math.cos(t)) / K[1]).toFixed(5)]); } });
  return out;
}

/** 新的一區的起始設定 */
export function startConfig({ city, district, slug, title, nick }, edge, made) {
  const area = district.length > 2 ? district.replace(/[區鄉鎮市]$/, "") : district, off = p => Math.hypot(p[0] - made.center[0], (p[1] - made.center[1]) * .9),
    near = Object.values(made.stations).map(p => [+(p[0] + .0013).toFixed(5), p[1]]).filter(p => inside(p, edge)).sort((a, b) => off(a) - off(b));
  return { title: title || `${area}美食手帖`, nick: nick || area, area, city: city.replace("臺", "台"), district, slug, url: "", api: "", home: near[0] || (inside(made.center, edge) ? made.center : made.temple), homeNote: "先放在車站附近，請改成你自己的出發點", ...made };
}

/* ---------- 向 OpenStreetMap 要資料 ---------- */
/** lanes：連有名字的巷弄一起抓，範圍小的時候才需要 */
export function overpassQuery(edge, lanes = false, pad = lanes ? .004 : .012) {
  const b = box(edge), f = v => v.toFixed(4);
  return `[out:json][timeout:120][bbox:${f(b[0] - pad)},${f(b[1] - pad)},${f(b[2] + pad)},${f(b[3] + pad)}];
(way[highway~"^(motorway|trunk|primary|secondary|tertiary)$"];way[highway~"^(residential|unclassified${lanes ? "|service|living_street" : ""})$"][name];
way[leisure=park][name];relation[leisure=park][name];way[natural=water];relation[natural=water];way[waterway=river][name];
node[railway=station][name];);out geom;`;
}
export async function fetchOSM(edge, lanes) {
  let last;
  for (const u of OVERPASS) try {
    const r = await fetch(u, { method: "POST", body: new URLSearchParams({ data: overpassQuery(edge, lanes) }), headers: typeof window === "undefined" ? { "User-Agent": "district-food-map-kit" } : {} });
    if (r.ok) return await r.json(); last = r.status;
  } catch (e) { last = e.message; }
  throw new Error(`OpenStreetMap 現在忙線中（${last}），等一兩分鐘再試`);
}

/* ---------- 整理成底圖 ---------- */
/** street：街道至少要多長（公尺）才畫。範圍小的時候調短，巷子才會出現 */
export function makeMap(edge, osm, { street = 260, streets = 160 } = {}) {
  const [s, w, n, e] = box(edge), pad = .012, F = [s - pad, w - pad, n + pad, e + pad];
  const center = [(s + n) / 2, (w + e) / 2].map(v => +v.toFixed(4)), origin = center.map(v => +v.toFixed(2)), K = [LAT, lngM(center[0])];
  const D = (a, b) => Math.hypot((a[0] - b[0]) * K[0], (a[1] - b[1]) * K[1]), len = l => l.reduce((t, p, i) => i ? t + D(p, l[i - 1]) : 0, 0);
  const inTown = p => inside(p, edge), nearEdge = (p, m = 150) => { for (let i = 0; i < edge.length; i++) if (segDist(p, edge[i], edge[(i + 1) % edge.length], K) < m) return true; return false; };
  const ll = g => g.filter(Boolean).map(p => [p.lat, p.lon]), clean = t => String(t || "").replace(/[,;\n`\\$]/g, " ").trim();
  const out = [], els = osm.elements || [];

  /* 水面 */
  const water = [];
  for (const x of els) if (x.tags?.natural === "water" && x.tags.water !== "pool")
    for (const r of rings(x, ll)) { const c = clip(r, F); if (c.length > 3 && Math.abs(area(c)) * K[0] * K[1] > 4e4) water.push({ n: clean(x.tags.name), l: simplify([...c, c[0]], 8, K).slice(0, -1) }); }
  water.sort((a, b) => Math.abs(area(b.l)) - Math.abs(area(a.l)));
  const wet = p => water.some(r => inside(p, r.l));

  /* 道路：同名同級的路接起來；分隔島兩側只留一條；切到區內、水上和邊界旁 */
  const CLASS = { motorway: 0, trunk: 0, primary: 1, secondary: 2, tertiary: 2, residential: 3, unclassified: 3, service: 3, living_street: 3 }, by = new Map();
  for (const x of els) { const c = CLASS[x.tags?.highway]; if (c === undefined || !x.geometry || x.tags.tunnel === "yes") continue;
    const nm = clean(x.tags.name || x.tags.ref); if (/機車道|公車專用|自行車|匝道|便道|地下道|停車場/.test(nm)) continue;   // 不是給人認路用的
    const k = c + nm; if (!by.has(k)) by.set(k, { c, n: nm, ways: [] }); by.get(k).ways.push(ll(x.geometry)); }
  const roads = [];
  for (const { c, n, ways } of by.values()) {
    const kept = [];
    for (const chain of join(ways).sort((a, b) => len(b) - len(a))) for (const run of runs(dense(chain, 40, D), p => (inTown(p) || nearEdge(p) || wet(p)) && !(n && kept.some(l => lineDist(p, l, K) < 38)))) {
      if (len(run) < (c === 3 ? street : Math.min(130, street))) continue; kept.push(simplify(run, c === 3 ? 7 : 5, K)); }
    if (kept.length) roads.push({ c, n, l: kept, m: kept.reduce((t, l) => t + len(l), 0) });
  }
  if (!roads.some(r => r.c === 1)) for (const r of roads.filter(r => r.c === 2 && r.n).sort((a, b) => b.m - a.m).slice(0, 3)) r.c = 1;   // 範圍裡沒有主要道路，就把最長的幾條升上來
  const big = roads.filter(r => r.c < 3 && (r.n || r.c < 2)).sort((a, b) => a.c - b.c || b.m - a.m), small = roads.filter(r => r.c === 3).sort((a, b) => b.m - a.m).slice(0, streets);
  /* 公園 */
  const parks = [];
  for (const x of els) if (x.tags?.leisure === "park") for (const r of rings(x, ll)) if (r.length > 3 && Math.abs(area(r)) * K[0] * K[1] > 4000 && inTown(mid(r))) parks.push({ n: clean(x.tags.name), l: simplify([...r, r[0]], 5, K).slice(0, -1) });
  parks.sort((a, b) => Math.abs(area(b.l)) - Math.abs(area(a.l)));

  for (const r of [...big, ...small]) out.push(r.c + [r.n, ...r.l.map(l => pack(l, origin))].join(","));
  for (const p of parks.slice(0, 60)) out.push("5" + p.n + "," + pack(p.l, origin));
  for (const r of water.slice(0, 40)) out.push("6" + r.n + "," + pack(r.l, origin));

  /* 捷運和火車站 */
  const stations = {};
  for (const x of els) if (x.type === "node" && x.tags?.railway === "station") { const p = [x.lat, x.lon]; if (inTown(p) || nearEdge(p)) { const nm = clean(x.tags["name:zh"] || x.tags.name).replace(/^捷運/, "").replace(/車站$|站$/, "") + "站"; stations[nm] ||= p.map(v => +v.toFixed(5)); } }

  /* 自動找空曠的地方放河名、倒影、小船和廟，之後都能在設定檔改 */
  const spot = (ok, gap, avoid) => { let best = null, score = 0; for (let i = 1; i < 60; i++) for (let j = 1; j < 60; j++) { const p = [s - .004 + (n - s + .008) * i / 60, w - .004 + (e - w + .008) * j / 60]; if (!ok(p)) continue; const v = Math.min(gap(p), 260, ...avoid.map(q => D(p, q) / 5)); if (v > score) { score = v; best = p; } } return score > 70 ? best.map(v => +v.toFixed(5)) : null; };
  const open = p => wet(p) && (inTown(p) || nearEdge(p, 700)), shore = p => Math.min(...water.map(r => lineDist(p, [...r.l, r.l[0]], K))), taken = [];
  const put = (ok, gap) => { const p = spot(ok, gap, taken); if (p) taken.push(p); return p; };
  const river = water.length ? put(open, shore) : null, boat = river && put(open, shore), moon = boat && put(open, shore);
  const owner = river && water.find(r => inside(river, r.l));
  const lineName = () => { let b = "", d = 1e9; for (const x of els) if (x.tags?.waterway === "river" && x.geometry) { const v = lineDist(river, ll(x.geometry), K); if (v < d) { d = v; b = clean(x.tags.name); } } return d < 1500 ? b : ""; };
  const name = river && (owner.n || lineName());
  const temple = put(p => inTown(p) && !wet(p), p => Math.min(...big.flatMap(r => r.l.map(l => lineDist(p, l, K))), lineDist(p, [...edge, edge[0]], K)));

  return { map: out.join("\n") + "\n",
    config: { center, origin, minRiverPoints: 0, stations, rivers: name ? [{ name, at: river }] : [], moon, boat, temple, bridge: null },
    stats: { 快速道路: big.filter(r => r.c === 0).length, 主要道路: big.filter(r => r.c === 1).length, 次要道路: big.filter(r => r.c === 2).length, 街道: small.length, 公園: Math.min(parks.length, 60), 水面: Math.min(water.length, 40), 車站: Object.keys(stations).length } };
}

/* ---------- 幾何小工具 ---------- */
export const inside = ([y, x], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][0] > y) !== (r[j][0] > y) && x < (r[j][1] - r[i][1]) * (y - r[i][0]) / (r[j][0] - r[i][0]) + r[i][1]) c = !c; return c; };
const same = (a, b) => a[0] === b[0] && a[1] === b[1], mid = l => [l.reduce((t, p) => t + p[0], 0) / l.length, l.reduce((t, p) => t + p[1], 0) / l.length];
const area = r => { let t = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) t += (r[j][1] - r[i][1]) * (r[j][0] + r[i][0]) / 2; return t; };
const box = l => { const b = [90, 180, -90, -180]; for (const [y, x] of l) { b[0] = Math.min(b[0], y); b[1] = Math.min(b[1], x); b[2] = Math.max(b[2], y); b[3] = Math.max(b[3], x); } return b; };
function segDist(p, a, b, K) { const ax = (a[1] - p[1]) * K[1], ay = (a[0] - p[0]) * K[0], dx = (b[1] - a[1]) * K[1], dy = (b[0] - a[0]) * K[0], q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / q)) : 0; return Math.hypot(ax + dx * t, ay + dy * t); }
const lineDist = (p, l, K) => { let d = 1e9; for (let i = 1; i < l.length; i++) d = Math.min(d, segDist(p, l[i - 1], l[i], K)); return d; };
function simplify(l, tol, K = [LAT, lngM(l[0][0])]) { /* 去掉不影響形狀的點 */
  if (l.length < 3) return l; const keep = new Uint8Array(l.length), st = [[0, l.length - 1]]; keep[0] = keep[l.length - 1] = 1;
  if (same(l[0], l[l.length - 1])) { let k = 0, d = -1; l.forEach((p, i) => { const v = Math.hypot((p[0] - l[0][0]) * K[0], (p[1] - l[0][1]) * K[1]); if (v > d) { d = v; k = i; } }); keep[k] = 1; st.splice(0, 1, [0, k], [k, l.length - 1]); }
  while (st.length) { const [a, b] = st.pop(); let k = 0, d = tol; for (let i = a + 1; i < b; i++) { const v = segDist(l[i], l[a], l[b], K); if (v > d) { d = v; k = i; } } if (k) { keep[k] = 1; st.push([a, k], [k, b]); } }
  return l.filter((_, i) => keep[i]); }
function dense(l, step, D) { const o = [l[0]]; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], n = Math.ceil(D(a, b) / step) || 1; for (let k = 1; k <= n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return o; }
function runs(l, ok) { const o = []; let c = []; for (const p of l) if (ok(p)) c.push(p); else { if (c.length > 1) o.push(c); c = []; } if (c.length > 1) o.push(c); return o; }
function join(ways) { /* 頭尾相接的路段接成一條；有岔路時選最直的 */
  const left = ways.filter(w => w.length > 1).map(w => [...w]), out = [], dir = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
  while (left.length) { let c = left.pop();
    for (let side = 0; side < 2; side++) { for (;;) { const e = c[c.length - 1], h = dir(c[c.length - 2], e); let best = -1, turn = 1.6, flip = false;
        left.forEach((w, i) => { for (const f of [false, true]) { const [a, b] = f ? [w[w.length - 1], w[w.length - 2]] : [w[0], w[1]]; if (!same(a, e)) continue; const d = Math.abs(Math.atan2(Math.sin(dir(a, b) - h), Math.cos(dir(a, b) - h))); if (d < turn) { turn = d; best = i; flip = f; } } });
        if (best < 0) break; const w = left.splice(best, 1)[0]; if (flip) w.reverse(); c = c.concat(w.slice(1)); }
      c.reverse(); }
    out.push(c); }
  return out; }
function rings(x, ll) { if (x.type === "way") return x.geometry ? [ll(x.geometry)].map(r => same(r[0], r[r.length - 1]) ? r.slice(0, -1) : r) : [];
  const parts = (x.members || []).filter(m => m.type === "way" && m.role !== "inner" && m.geometry).map(m => ll(m.geometry)).filter(l => l.length > 1), o = [];
  while (parts.length) { let c = parts.pop(), go = true; while (go && !same(c[0], c[c.length - 1])) { go = false; for (let i = 0; i < parts.length; i++) { const w = parts[i], e = c[c.length - 1]; if (same(w[0], e) || same(w[w.length - 1], e)) { if (!same(w[0], e)) w.reverse(); c = c.concat(w.slice(1)); parts.splice(i, 1); go = true; break; } } } if (same(c[0], c[c.length - 1])) o.push(c.slice(0, -1)); }
  return o; }
function clip(r, [s, w, n, e]) { /* 把水面切在底圖範圍內 */
  for (const [i, v, sg] of [[0, s, 1], [0, n, -1], [1, w, 1], [1, e, -1]]) { const ok = p => (p[i] - v) * sg >= 0, o = []; r.forEach((p, k) => { const q = r[(k + r.length - 1) % r.length]; if (ok(p) !== ok(q)) { const t = (v - q[i]) / (p[i] - q[i]); o.push([q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t]); } if (ok(p)) o.push(p); }); r = o; if (!r.length) break; }
  return r; }
export function pack(l, [oy, ox]) { let py = 0, px = 0, o = ""; const put = v => { let n = v < 0 ? -2 * v - 1 : 2 * v; do { const d = n & 31; n >>>= 5; o += A64[d | (n ? 32 : 0)]; } while (n); };
  for (const [a, b] of l) { const y = Math.round((a - oy) / 2e-5), x = Math.round((b - ox) / 2e-5); put(y - py); put(x - px); py = y; px = x; } return o; }
export function unpack(s, [oy, ox]) { let i = 0, y = 0, x = 0; const out = [], v = () => { let n = 0, k = 0, c; do { c = A64.indexOf(s[i++]); n += (c & 31) << k; k += 5; } while (c > 31); return n & 1 ? -(n + 1) / 2 : n / 2; }; while (i < s.length) { y += v(); x += v(); out.push([oy + y * 2e-5, ox + x * 2e-5]); } return out; }
