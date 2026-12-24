// 組合成品：node kit/tools/build.mjs <區的資料夾名> [輸出資料夾]
import { readFileSync as rd, writeFileSync as wr, mkdirSync, copyFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path"; import { fileURLToPath } from "node:url";
import { check, renderPage, renderBackend, renderManifest } from "./render.mjs";
const K = join(dirname(fileURLToPath(import.meta.url)), ".."), [name, to] = process.argv.slice(2), D = join(K, "districts", name || "");
if (!name || !existsSync(join(D, "config.json"))) { console.error("用法：node kit/tools/build.mjs <資料夾名>\n現有的區：" + readdirSync(join(K, "districts")).join("、")); process.exit(1); }
const txt = p => rd(p, "utf8"), J = p => JSON.parse(txt(p)), c = J(join(D, "config.json")), edge = J(join(D, "edge.json")), shops = J(join(D, "shops.json")), out = resolve(to || join(K, "dist", name));
const bad = check(c, edge, shops); if (bad.length) { console.error("先修好這些再組合：\n- " + bad.join("\n- ")); process.exit(1); }
mkdirSync(out, { recursive: true });
wr(join(out, "index.html"), renderPage(c, { page: txt(join(K, "src/page.html")), icons: txt(join(K, "src/icons.svg")), leafletJs: txt(join(K, "src/vendor/leaflet.js")), leafletCss: txt(join(K, "src/vendor/leaflet.css")), map: txt(join(D, "map.txt")), edge, shops }));
wr(join(out, "後台_AppsScript.txt"), renderBackend(c, txt(join(K, "src/backend.gs")), shops)); wr(join(out, "manifest.webmanifest"), renderManifest(c)); wr(join(out, ".nojekyll"), "");
for (const f of readdirSync(join(K, "src/icons")).filter(f => f.endsWith(".png"))) copyFileSync(join(K, "src/icons", f), join(out, f));
console.log(`完成：${c.title}，${shops.length} 間店 → ${out}`);
