# 行政區美食手帖套件

把一個行政區做成復古手繪風的美食地圖，**主要用途是幫你決定今天晚餐吃什麼**：擲骰子、抽一張票券、按「帶我去」。

- 範例成品：[三重埔美食手帖](https://harvey112-ai.github.io/sanchongpu/)（整個行政區）、[六張犁美食手帖](https://harvey112-ai.github.io/liuzhangli/)（跨兩區的生活圈）
- 開新的一區（不用裝任何東西）：[產生器](https://harvey112-ai.github.io/sanchongpu/kit/)

每個行政區都是一個獨立的網頁檔，不用主機、不用資料庫。店家名單放在 Google 試算表，改試算表，網站就跟著改。

## 做一個新的區

1. 打開[產生器](https://harvey112-ai.github.io/sanchongpu/kit/)，選縣市和行政區，按「產生這一區」。
2. 看預覽，滿意就下載 `index.html`，這時已經是一個能用的空網站。
3. 照[換區步驟](docs/1_換區步驟.md)加店家、接試算表、上線。

要請 AI 幫忙的話，把[交給 AI 的說明](docs/7_交給AI的說明.md)貼給它。

## 說明文件

| 文件 | 什麼時候看 |
|---|---|
| [1 換區步驟](docs/1_換區步驟.md) | 要做另一個行政區 |
| [2 產品邏輯](docs/2_產品邏輯.md) | 想知道為什麼這樣設計、抽籤怎麼算 |
| [3 功能說明](docs/3_功能說明.md) | 每個畫面有什麼、會怎麼反應 |
| [4 設計規範](docs/4_設計規範.md) | 要改樣子、加圖標、調天色 |
| [5 店家資料與試算表](docs/5_店家資料與試算表.md) | 加店、寫標語、裝後台 |
| [6 踩過的坑](docs/6_踩過的坑.md) | 動程式之前先看 |
| [7 交給 AI 的說明](docs/7_交給AI的說明.md) | 請 AI 接手 |

## 資料夾

```
kit/
├─ index.html        產生器網頁
├─ districts/        每一區一個資料夾
│  └─ sanchong/      三重（範例）
│     ├─ config.json   名稱、家、車站、河名、裝飾的位置
│     ├─ shops.json    店家備份名單
│     ├─ map.txt       壓縮過的道路、公園、水面
│     └─ edge.json     區界
│  └─ liuzhangli/    六張犁（跨區、自訂分類）
├─ src/
│  ├─ page.html      網頁樣板（畫面、樣式、程式都在裡面）
│  ├─ backend.gs     Google 試算表後台
│  ├─ icons.svg      食物圖標、骰子、地圖花紋
│  ├─ icons/         手機桌面圖示
│  └─ vendor/        Leaflet 地圖程式
├─ tools/
│  ├─ map.mjs        區界＋道路資料 → 底圖
│  ├─ render.mjs     檢查資料、組合網頁
│  ├─ new-district.mjs  用指令開新區
│  └─ build.mjs      用指令組合成品
└─ docs/
```

## 用指令做（要先裝 Node 20 以上）

```bash
node kit/tools/new-district.mjs 新北市 板橋區 banqiao "板橋美食手帖" 枋橋
node kit/tools/build.mjs banqiao        # 成品在 kit/dist/banqiao/
```

更新三重：改 `districts/sanchong/`，執行 `node kit/tools/build.mjs sanchong .`，就會直接更新網站根目錄。

## 資料來源與授權

- 道路、公園、水面、車站：© [OpenStreetMap](https://www.openstreetmap.org/copyright) 貢獻者，ODbL 授權。**網頁右下角的出處不能拿掉。**
- 區界：內政部國土測繪中心開放資料，經 [taiwan-atlas](https://github.com/dkaoster/taiwan-atlas) 整理。
- 天氣：[Open-Meteo](https://open-meteo.com/)，免費版限非商業使用。
- 地圖程式：[Leaflet](https://leafletjs.com/)，授權見 `src/vendor/LICENSE-leaflet.txt`。
- 字型：從 fontsource 載入（WDXL Lubrifont TC、LXGW WenKai TC、Noto Sans TC，皆為 OFL 授權）。
- 這個套件本身還沒選授權條款。
