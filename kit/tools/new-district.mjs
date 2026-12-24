// 開新的一區：node kit/tools/new-district.mjs 新北市 板橋區 banqiao "板橋美食手帖" 枋橋
// 沒網路時可用已下載的檔案：--atlas towns-10t.json --osm osm.json
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs"; import { join, dirname } from "node:path"; import { fileURLToPath } from "node:url";
import { ATLAS_URL, townEdge, fetchOSM, makeMap, startConfig } from "./map.mjs";
const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i < 0 ? null : a.splice(i, 2)[1]; }, atlas = opt("--atlas"), osmFile = opt("--osm"), [city, district, slug, title, nick] = a;
if (!slug) { console.error('用法：node kit/tools/new-district.mjs 新北市 板橋區 banqiao "板橋美食手帖" 枋橋'); process.exit(1); }
const D = join(dirname(fileURLToPath(import.meta.url)), "../districts", slug); if (existsSync(D)) { console.error(`districts/${slug} 已經有了，換一個名字或先移走`); process.exit(1); }
const file = p => JSON.parse(readFileSync(p, "utf8")), edge = townEdge(atlas ? file(atlas) : await (await fetch(ATLAS_URL)).json(), city, district); console.log("區界好了，正在下載道路…");
const { map, config, stats } = makeMap(edge, osmFile ? file(osmFile) : await fetchOSM(edge)), c = startConfig({ city, district, slug, title, nick }, edge, config);
mkdirSync(D, { recursive: true }); const w = (f, s) => writeFileSync(join(D, f), s);
w("config.json", JSON.stringify(c, null, 1) + "\n"); w("edge.json", JSON.stringify(edge) + "\n"); w("map.txt", map); w("shops.json", "[]\n");
console.log("底圖：", stats, `\n設定在 kit/districts/${slug}/config.json，改好後執行 node kit/tools/build.mjs ${slug}`);
