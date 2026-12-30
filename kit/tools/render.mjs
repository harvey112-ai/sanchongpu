// 設定＋底圖＋店家 → 成品。純函式，瀏覽器和 Node 都能用。
import { inside } from "./map.mjs";
/** 預設分類：名稱、圖標、底色。設定檔有 cats 就用設定檔的 */
export const CATS = { 飯食: ["rice", "#FFE08F"], 麵食: ["noodle", "#BFE7F0"], 火鍋: ["pot", "#F9BFA9"], 異國味: ["globe", "#C8E2AB"], 小吃: ["bun", "#DCCFEA"], 甜點冰品: ["ice", "#FBCBD7"], 早午餐: ["toast", "#E6D3AE"] };
const catsOf = c => c.cats || CATS, pickOf = (o, i) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v[i]])), rx = t => t.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const areas = c => c.areas || [c.city + c.district];

/** 檢查設定和店家，回傳看得懂的問題清單 */
export function check(c, edge, shops) {
  const bad = [], hour = /^([0-2]?\d:[0-5]\d-[0-2]?\d:[0-5]\d)(,[0-2]?\d:[0-5]\d-[0-2]?\d:[0-5]\d)*$/, ids = new Set();
  for (const k of ["title", "nick", "area", "city", "district", "slug"]) if (!c[k]) bad.push(`設定少了 ${k}`);
  if (!inside(c.home, edge)) bad.push("「家」的位置不在行政區裡");
  for (const s of shops) { const n = s.name || s.id || "（沒有店名）";
    if (!s.id || ids.has(s.id)) bad.push(`${n}：代號空白或重複`); ids.add(s.id);
    if (["pick", "ticket", "menu", "list", "book", "recommend", "add", "edit"].includes(s.id)) bad.push(`${n}：代號 ${s.id} 是網站保留字`);
    if (!catsOf(c)[s.cat]) bad.push(`${n}：沒有「${s.cat}」這個分類`);
    if (!inside([+s.lat, +s.lng], edge)) bad.push(`${n}：座標不在${c.district}裡`);
    if (!Array.isArray(s.week) || s.week.length !== 7) bad.push(`${n}：營業時間要有七天，從星期日開始`);
    else s.week.forEach((h, i) => { if (h && h !== "休" && !hour.test(h)) bad.push(`${n}：星期${"日一二三四五六"[i]}的時間「${h}」看不懂`); });
    if (+s.hi < +s.lo) bad.push(`${n}：最高價比最低價還低`); }
  return bad;
}

const js = v => JSON.stringify(v ?? null).replace(/</g, "\\u003c"), html = v => String(v ?? "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);
const swap = (t, m) => { for (const [k, v] of m) t = t.split(k).join(v); return t; };
const words = c => ["title", "nick", "area", "city", "district", "url", "api"].map(k => [`{{${k}}}`, html(c[k])]);

export function renderPage(c, { page, icons, leafletJs, leafletCss, map, edge, shops }) {
  const [la, ln] = c.center, r5 = v => +v.toFixed(2), rows = "[\n" + shops.map(s => js(s)).join(",\n") + "\n]";
  return swap(page, [...words(c), ["{{cats}}", js(pickOf(catsOf(c), 0))], ["{{tints}}", js(pickOf(catsOf(c), 1))], ["{{pickHint}}", catsOf(c)["甜點冰品"] ? "都不選就是全部正餐，甜點要自己點" : "都不選就是全部一起抽"],
    ["{{addrCut}}", `/^(?:${areas(c).map(rx).join("|")})/`], ["{{homeName}}", html(c.homeName || "家")], ["{{homeSize}}", (c.homeName || "家").length > 1 ? 17 : 20], ["{{homeSize2}}", (c.homeName || "家").length > 1 ? 9.5 : "14.500"], ["{{storeKey}}", c.storeKey || c.slug], ["{{homeNote}}", String(c.homeNote || "").replace(/\*\//g, "")], ["{{home}}", js(c.home)], ["{{center}}", js(c.center)], ["{{stations}}", js(c.stations || {})], ["{{rivers}}", js(c.rivers || [])],
    ["{{flow}}", js(c.flow || [5, -6])], ["{{moon}}", js(c.moon)], ["{{boat}}", js(c.boat)], ["{{temple}}", js(c.temple)], ["{{hill}}", js(c.hill)], ["{{train}}", js(c.train)], ["{{slack}}", c.slack || 0], ["{{bridge}}", js(c.bridge)], ["{{oLat}}", c.origin[0]], ["{{oLng}}", c.origin[1]], ["{{minRiverPoints}}", c.minRiverPoints || 0],
    ["{{mLat}}", 110900], ["{{mLng}}", Math.round(111332 * Math.cos(la * Math.PI / 180) / 50) * 50], ["{{cLat}}", la], ["{{cLng}}", ln], ["{{wLat}}", la.toFixed(2)], ["{{wLng}}", ln.toFixed(2)],
    ["{{frame}}", js([[r5(la - .2), r5(ln - .2)], [r5(la + .2), r5(ln - .2)], [r5(la + .2), r5(ln + .2)], [r5(la - .2), r5(ln + .2)]])],
    ["__LCSS__", leafletCss], ["__DEFS__", icons], ["__BASE__", map.trim()], ["__EDGE__", js(edge)], ["__DATA__", rows], ["__LJS__", leafletJs]]);
}
export const renderBackend = (c, src, shops) => swap(src, [["{{title}}", c.title], ["{{city}}", c.city], ["{{district}}", c.district], ["{{addrPre}}", areas(c)[0]], ["{{catList}}", JSON.stringify([...Object.keys(catsOf(c)), "其他"]).replace(/"/g, "'")], ["{{shops}}", JSON.stringify(shops, null, 1)]]);
export const renderManifest = c => JSON.stringify({ name: c.title, short_name: c.nick, description: `選不出來就擲骰子，抽一張${c.nick}晚餐券。`, lang: "zh-Hant-TW", id: `/${c.slug}/`, start_url: "./", scope: "./", display: "standalone", background_color: "#FAFAF3", theme_color: "#E8F2E1", ...(c.api ? { share_target: { action: "./", method: "GET", params: { title: "title", text: "text", url: "url" } } } : {}),
  icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png" }, { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] }, null, 1);
