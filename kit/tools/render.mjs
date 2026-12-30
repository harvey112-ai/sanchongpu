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

/* 票券背後的風景：有捷運設定的區畫高架電車，其他畫河邊的鐵橋 */
const SCENE = {
  bridge: `<g fill="none" stroke="#2B4238" stroke-width="3" stroke-linejoin="round"><path d="M-400 710H800" stroke-width="7"/><path d="M-400 686H800" stroke-width="2"/><path d="M-160 686Q-95 570-30 686M-30 686Q35 570 100 686M100 686Q165 570 230 686M230 686Q295 570 360 686M360 686Q425 570 490 686" stroke-width="5"/><path d="M35 686V628M165 686V628M295 686V628M-5 686V650M75 686V650M125 686V650M205 686V650M255 686V650M335 686V650M-5 650 35 686 75 650M125 650 165 686 205 650M255 650 295 686 335 650"/><path d="M100 710v40M230 710v40M360 710v40" stroke-width="12"/></g><path d="M-240 748q24-12 48 0t48 0 48 0 48 0 48 0 48 0 48 0 48 0 48 0 48 0 48 0 48 0 48 0 48 0 48 0 48 0 48 0 48 0V900H-240z" fill="#2B4238"/>`,
  metro: `<g stroke="#2B4238" stroke-width="4" stroke-linejoin="round"><path d="M-400 740V690Q-250 560-120 640Q-30 520 70 610Q150 540 240 640Q330 570 420 630Q560 560 800 690V740z" fill="#E08A4A"/><path d="M-400 760V720Q-200 640-60 700Q60 620 190 706Q300 650 420 700Q600 650 800 720V760z" fill="#8DAA6A"/><g class="metro"><g transform="translate(20 640)"><path d="M4 0h92q4 0 4 4v34H0V4q0-4 4-4z" fill="#FAFAF3"/><path d="M0 22h100v9H0z" fill="#C8402A" stroke-width="2.4"/><path d="M10 7h16v11H10zM34 7h16v11H34zM58 7h16v11H58z" fill="#2B4238" stroke="none"/></g><g transform="translate(124 640)"><path d="M4 0h92q4 0 4 4v34H0V4q0-4 4-4z" fill="#FAFAF3"/><path d="M0 22h100v9H0z" fill="#C8402A" stroke-width="2.4"/><path d="M10 7h16v11H10zM34 7h16v11H34zM58 7h16v11H58z" fill="#2B4238" stroke="none"/></g><g transform="translate(228 640)"><path d="M4 0h88q12 4 14 20v18H0V4q0-4 4-4z" fill="#FAFAF3"/><path d="M0 22h104v9H0z" fill="#C8402A" stroke-width="2.4"/><path d="M10 7h16v11H10zM34 7h16v11H34zM58 7h16v11H58z" fill="#2B4238" stroke="none"/><path d="M84 7h7q6 3 8 11H84z" fill="#2B4238" stroke="none"/></g></g><path d="M-400 680H800V700H-400z" fill="#FAFAF3"/><path d="M-400 690H800" stroke-width="2"/><path d="M20 700h44l-10 14v90H30v-90zM175 700h44l-10 14v90h-24v-90zM330 700h44l-10 14v90h-24v-90zM-135 700h44l-10 14v90h-24v-90zM485 700h44l-10 14v90h-24v-90z" fill="#FAFAF3"/></g><path d="M-400 900V760Q-300 744-200 760T0 760T200 760T400 760T600 760T800 760V900z" fill="#2B4238"/>` };

const js = v => JSON.stringify(v ?? null).replace(/</g, "\\u003c"), html = v => String(v ?? "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);
const swap = (t, m) => { for (const [k, v] of m) t = t.split(k).join(v); return t; };
const words = c => ["title", "nick", "area", "city", "district", "url", "api"].map(k => [`{{${k}}}`, html(c[k])]);

export function renderPage(c, { page, icons, leafletJs, leafletCss, map, edge, shops }) {
  const [la, ln] = c.center, r5 = v => +v.toFixed(2), rows = "[\n" + shops.map(s => js(s)).join(",\n") + "\n]";
  return swap(page, [...words(c), ["{{cats}}", js(pickOf(catsOf(c), 0))], ["{{tints}}", js(pickOf(catsOf(c), 1))], ["{{pickHint}}", catsOf(c)["甜點冰品"] ? "都不選就是全部正餐，甜點要自己點" : "都不選就是全部一起抽"],
    ["{{addrCut}}", `/^(?:${areas(c).map(rx).join("|")})/`], ["{{homeName}}", html(c.homeName || "家")], ["{{homeSize}}", (c.homeName || "家").length > 1 ? 17 : 20], ["{{homeSize2}}", (c.homeName || "家").length > 1 ? 9.5 : "14.500"], ["{{storeKey}}", c.storeKey || c.slug], ["{{homeNote}}", String(c.homeNote || "").replace(/\*\//g, "")], ["{{home}}", js(c.home)], ["{{center}}", js(c.center)], ["{{stations}}", js(c.stations || {})], ["{{rivers}}", js(c.rivers || [])],
    ["{{flow}}", js(c.flow || [5, -6])], ["{{moon}}", js(c.moon)], ["{{boat}}", js(c.boat)], ["{{temple}}", js(c.temple)], ["{{hill}}", js(c.hill)], ["{{train}}", js(c.train)], ["{{slack}}", c.slack || 0], ["{{scene}}", SCENE[c.train ? "metro" : "bridge"]], ["{{bridge}}", js(c.bridge)], ["{{oLat}}", c.origin[0]], ["{{oLng}}", c.origin[1]], ["{{minRiverPoints}}", c.minRiverPoints || 0],
    ["{{mLat}}", 110900], ["{{mLng}}", Math.round(111332 * Math.cos(la * Math.PI / 180) / 50) * 50], ["{{cLat}}", la], ["{{cLng}}", ln], ["{{wLat}}", la.toFixed(2)], ["{{wLng}}", ln.toFixed(2)],
    ["{{frame}}", js([[r5(la - .2), r5(ln - .2)], [r5(la + .2), r5(ln - .2)], [r5(la + .2), r5(ln + .2)], [r5(la - .2), r5(ln + .2)]])],
    ["__LCSS__", leafletCss], ["__DEFS__", icons], ["__BASE__", map.trim()], ["__EDGE__", js(edge)], ["__DATA__", rows], ["__LJS__", leafletJs]]);
}
export const renderBackend = (c, src, shops) => swap(src, [["{{title}}", c.title], ["{{city}}", c.city], ["{{district}}", c.district], ["{{addrPre}}", areas(c)[0]], ["{{catList}}", JSON.stringify([...Object.keys(catsOf(c)), "其他"]).replace(/"/g, "'")], ["{{shops}}", JSON.stringify(shops, null, 1)]]);
export const renderManifest = c => JSON.stringify({ name: c.title, short_name: c.nick, description: `選不出來就擲骰子，抽一張${c.nick}晚餐券。`, lang: "zh-Hant-TW", id: `/${c.slug}/`, start_url: "./", scope: "./", display: "standalone", background_color: "#FAFAF3", theme_color: "#E8F2E1", ...(c.api ? { share_target: { action: "./", method: "GET", params: { title: "title", text: "text", url: "url" } } } : {}),
  icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png" }, { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] }, null, 1);
