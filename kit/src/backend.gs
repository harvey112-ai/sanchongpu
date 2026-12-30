/**
 * {{title}}：試算表後台
 * 「店家」分頁的內容會公開在網站上；「推薦」分頁只有自己看得到。
 * 營業時間寫法：11:00-14:00,17:00-21:00，公休寫「休」。
 * 網站上誰都可以加店、改店，馬上生效；每一次都記在「紀錄」分頁，改之前的整列也留著。
 * @OnlyCurrentDoc
 */
const SHOP_HEAD = ['代號','店名','分類','地址','緯度','經度','最低價','最高價','週日','週一','週二','週三','週四','週五','週六','介紹','電話','推薦人','顯示','Google代號','待確認','臨時'];
const RECO_HEAD = ['上架','時間','店名','分類','地址','緯度','經度','推薦理由','推薦人','處理結果'];
const LOG_HEAD = ['時間','動作','店名','改之前'];
const CATS = {{catList}};

function onOpen() {
  SpreadsheetApp.getUi().createMenu('美食手帖')
    .addItem('把勾選的推薦上架', 'publishChecked')
    .addItem('補上缺少的座標', 'fillCoords').addToUi();
}

/** 第一次使用請執行這個：建立兩個分頁並放入內建名單 */
function setup() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);   // 權限少勾一項就在這裡停下來重問，不然貼 Google 地圖連結會讀不到
  const ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName('店家')) {
    const sh = ss.insertSheet('店家');
    sh.getRange(1, 1, 1000, SHOP_HEAD.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, SHOP_HEAD.length).setValues([SHOP_HEAD]).setFontWeight('bold');
    const rows = SEED.map(s => [s.id, s.name, s.cat, s.addr, s.lat, s.lng, s.lo, s.hi].concat(s.week, [s.note, s.tel, s.by, '是', s.pid, s.check ? '是' : '', '']).map(String));
    if (rows.length) sh.getRange(2, 1, rows.length, SHOP_HEAD.length).setValues(rows);
    sh.getRange(2, 3, 999, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(CATS).build());
    sh.setFrozenRows(1); sh.setFrozenColumns(2);
    sh.setColumnWidth(2, 170); sh.setColumnWidth(4, 230); sh.setColumnWidths(9, 7, 150); sh.setColumnWidth(16, 300);
    sh.hideColumns(20, 1);
  }
  if (!ss.getSheetByName('推薦')) {
    const sh = ss.insertSheet('推薦');
    sh.getRange(1, 1, 1, RECO_HEAD.length).setValues([RECO_HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  const old = ss.getSheetByName('工作表1');
  if (old && old.getLastRow() === 0) ss.deleteSheet(old);
}

/** 網站讀取店家 */
function doGet() {
  return json({ ok: true, shops: rows_('店家').filter(r => r[1] && r[18] !== '否').map(toShop_) });
}

/** 網站送資料進來：讀連結 link、加店 add、改資料 update、臨時狀態 state */
function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.web) return json({ ok: true });           // 機器人會填這個隱藏欄位，直接略過
    if (d.act === 'link') return json(readLink_(d.url));
    if (!d.act) return json(lock_(() => recommend_(d)));   // 還沒更新的舊網頁：照舊放進「推薦」
    if (['add', 'update', 'state'].indexOf(d.act) < 0) return json({ ok: false });
    if (busy_()) return json({ ok: false, why: 'busy' });
    return json(lock_(() => d.act === 'add' ? add_(d.shop) : d.act === 'update' ? update_(d) : state_(d)));
  } catch (err) {
    return json({ ok: false });
  }
}
/** 一小時最多改 60 次，免得有人亂灌 */
function busy_() { const c = CacheService.getScriptCache(), k = 'h' + Math.floor(Date.now() / 36e5), n = Number(c.get(k) || 0); if (n >= 60) return true; c.put(k, String(n + 1), 3700); return false; }
const t_ = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n), num_ = v => (v !== '' && v != null && isFinite(v)) ? Number(v) : '';
function recommend_(d) {
  const sh = SpreadsheetApp.getActive().getSheetByName('推薦'), name = t_(d.name, 40), note = t_(d.note, 200);
  if (!name || !note || sh.getLastRow() > 1000) return { ok: false };
  sh.appendRow([false, new Date(), name, CATS.indexOf(d.cat) < 0 ? '其他' : d.cat, t_(d.addr, 80), num_(d.lat), num_(d.lng), note, t_(d.by, 20), ''].map(v => typeof v === 'string' ? safe(v) : v));
  sh.getRange(sh.getLastRow(), 1).insertCheckboxes();
  return { ok: true };
}

/* ---------- 店家 ---------- */
const HOUR = /^([0-2]\d:[0-5]\d-[0-2]\d:[0-5]\d)(,[0-2]\d:[0-5]\d-[0-2]\d:[0-5]\d)*$/;
function week_(w) { return Array.isArray(w) && w.length === 7 && w.every(x => x === '' || x === '休' || HOUR.test(x)) ? w : null; }
/** 檢查送來的店家，不合格就回傳 null */
function clean_(s) {
  if (!s) return null;
  const w = week_(s.week), lat = num_(s.lat), lng = num_(s.lng), lo = num_(s.lo), hi = num_(s.hi);
  const o = { name: t_(s.name, 40), cat: s.cat, addr: t_(s.addr, 80), lat: lat, lng: lng, lo: lo, hi: hi, week: w, note: t_(s.note, 200), tel: t_(s.tel, 30) };
  const ok = o.name && CATS.indexOf(o.cat) >= 0 && w && lat > 20 && lat < 27 && lng > 117 && lng < 124 && (lo === '' || lo >= 0 && lo <= 20000) && (hi === '' || hi >= lo && hi <= 20000);
  return ok ? o : null;
}
function add_(s) {
  const c = clean_(s); if (!c) return { ok: false, why: 'bad' };
  const rows = rows_('店家'); if (rows.some(r => r[1] === c.name && r[18] !== '否')) return { ok: false, why: 'dup' };
  let id = autoId(c.name); while (rows.some(r => idOf_(r) === id)) id += 'x';
  const row = [id, c.name, c.cat, c.addr, c.lat, c.lng, c.lo, c.hi].concat(c.week, [c.note, c.tel, '', '是', '', '', '']);
  const sh = sheet_('店家', SHOP_HEAD); sh.appendRow(row.map(v => safe(String(v))));
  log_('加店', c.name, '');
  return { ok: true, shop: toShop_(row.map(String)) };
}
function update_(d) {
  const c = clean_(d.shop); if (!c) return { ok: false, why: 'bad' };
  return edit_(d.id, '改資料', r => { [c.name, c.cat, c.addr, c.lat, c.lng, c.lo, c.hi].concat(c.week, [c.note, c.tel]).forEach((v, i) => r[1 + i] = v); r[20] = ''; });
}
/** today 今天沒開、pause 先暫停、open 恢復、gone 已歇業、back 復原歇業 */
function state_(d) {
  const T = { today: '今天沒開', pause: '先暫停', open: '恢復營業', gone: '已歇業', back: '放回地圖' };
  if (!Object.prototype.hasOwnProperty.call(T, d.to)) return { ok: false };
  return edit_(d.id, T[d.to], r => {
    if (d.to === 'gone' || d.to === 'back') r[18] = d.to === 'gone' ? '否' : '是';
    else r[21] = d.to === 'today' ? Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd') : d.to === 'pause' ? '暫停' : '';
  });
}
function edit_(id, what, change) {
  const sh = sheet_('店家', SHOP_HEAD), i = rows_('店家').findIndex(r => r[1] && idOf_(r) === id); if (!id || i < 0) return { ok: false, why: 'gone' };
  const cell = sh.getRange(i + 2, 1, 1, SHOP_HEAD.length), r = cell.getDisplayValues()[0]; r[0] = idOf_(r); log_(what, r[1], JSON.stringify(r)); change(r);
  cell.setNumberFormat('@').setValues([r.map(v => safe(String(v)))]);
  return { ok: true, shop: toShop_(r.map(String)), hidden: r[18] === '否' };
}
function toShop_(r) {
  return { id: idOf_(r), name: r[1], cat: r[2], addr: r[3], lat: r[4], lng: r[5], lo: r[6], hi: r[7], week: r.slice(8, 15), note: r[15], tel: r[16], by: r[17], pid: r[19], check: r[20] ? 1 : 0, off: r[21] || '' };
}
/** 留底：誰改錯了，把「改之前」那一格的內容貼回去就好 */
function log_(what, name, before) {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName('紀錄');
  if (!sh) { sh = ss.insertSheet('紀錄'); sh.getRange(1, 1, 1, 4).setValues([LOG_HEAD]).setFontWeight('bold'); sh.setFrozenRows(1); }
  sh.appendRow([new Date(), what, safe(name), before]);
}
function idOf_(r) { return r[0] || autoId(r[1]); }
function rows_(n) { return SpreadsheetApp.getActive().getSheetByName(n).getDataRange().getDisplayValues().slice(1); }
/** 拿分頁；以後多了欄位，會自動把標題補在最右邊 */
function sheet_(n, head) {
  const sh = SpreadsheetApp.getActive().getSheetByName(n), have = sh.getLastColumn();
  if (have < head.length) sh.getRange(1, have + 1, 1, head.length - have).setValues([head.slice(have)]).setFontWeight('bold');
  return sh;
}
function lock_(f) { const k = LockService.getScriptLock(); k.waitLock(8000); try { return f(); } finally { k.releaseLock(); } }

/* ---------- Google 地圖的分享連結 ---------- */
/** 只跟著 Google 地圖自己的網址走，從網址上的字讀店名和位置，不抓網頁內容 */
function readLink_(text) {
  let u = (String(text || '').match(/https:\/\/[^\s"'<>]+/) || [''])[0];
  for (let i = 0; i < 5; i++) {
    if (/^https:\/\/consent\.google\.[a-z.]+\//.test(u)) { const c = u.match(/[?&]continue=([^&]+)/); u = c ? decodeURIComponent(c[1]) : ''; }
    if (/^https:\/\/(www\.|maps\.)?google\.(com|com\.tw)\/maps/.test(u) || /^https:\/\/maps\.google\.(com|com\.tw)\//.test(u)) return parseLink_(u);
    if (!/^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//.test(u)) break;
    const h = UrlFetchApp.fetch(u, { followRedirects: false, muteHttpExceptions: true }).getHeaders(); u = String(h.Location || h.location || '');
  }
  return { ok: false };
}
function parseLink_(u) {
  const un = v => { try { return decodeURIComponent(String(v).replace(/\+/g, ' ')).trim(); } catch (e) { return ''; } }, o = { ok: true, name: '', addr: '', lat: '', lng: '', near: 0 };
  const place = u.match(/\/maps\/place\/([^\/?@]+)/), q = u.match(/[?&]q=([^&]+)/), pin = u.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/), mid = u.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  let s = un(place ? place[1] : q ? q[1] : '');
  const num = s.match(/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/); if (num) { o.lat = +num[1]; o.lng = +num[2]; s = ''; }
  const m = s.normalize('NFKC').match(/^(?:台灣|臺灣)?\s*\d{0,6}\s*((?:[^\s\d]{1,3}[市縣])[^\s\d]{1,4}[區鄉鎮市].+?號(?:之\d+)?(?:\s*(?:B?\d+|[一二三四五六七八九十]+)\s*[樓F](?:之\d+)?)?)[\s,，]*(.*)$/);
  if (m) { o.addr = m[1].trim(); o.name = m[2].trim(); } else o.name = s;
  if (pin) { o.lat = +pin[1]; o.lng = +pin[2]; } else if (mid && o.lat === '') { o.lat = +mid[1]; o.lng = +mid[2]; o.near = 1; }
  return o.name || o.lat !== '' ? o : { ok: false };
}

/** 選單：把「推薦」分頁勾選的店搬到「店家」 */
function publishChecked() {
  const ss = SpreadsheetApp.getActive(), reco = ss.getSheetByName('推薦'), shop = ss.getSheetByName('店家');
  const rows = reco.getDataRange().getValues();
  let n = 0;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r[0] !== true || r[9]) continue;
    const id = autoId(r[2]);
    shop.appendRow([id, r[2], r[3], r[4], r[5], r[6], '', '', '', '', '', '', '', '', '', r[7], '', r[8], '是', '', '', ''].map(v => safe(String(v))));
    reco.getRange(i + 1, 10).setValue('已上架');
    n++;
  }
  const miss = n ? fillCoords(true) : 0;
  SpreadsheetApp.getUi().alert(n ? `已上架 ${n} 間。` + (miss ? `有 ${miss} 間找不到座標，請在「店家」分頁手動填。` : '') + '\n記得補上營業時間和價位。' : '沒有勾選新的推薦。');
}

/** 選單：用地址補座標，回傳仍缺座標的數量 */
function fillCoords(quiet) {
  const sh = SpreadsheetApp.getActive().getSheetByName('店家'), rows = sh.getDataRange().getDisplayValues();
  let miss = 0, done = 0;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[1] || (r[4] && r[5])) continue;
    const addr = r[3] ? (r[3].indexOf('{{city}}') < 0 ? '{{addrPre}}' + r[3] : r[3]) : '';
    const g = addr ? Maps.newGeocoder().setRegion('tw').setLanguage('zh-TW').geocode(addr) : { status: 'NONE' };
    if (g.status === 'OK') {
      const p = g.results[0].geometry.location;
      sh.getRange(i + 1, 5, 1, 2).setValues([[p.lat.toFixed(5), p.lng.toFixed(5)]]); done++;
    } else miss++;
  }
  if (quiet !== true) SpreadsheetApp.getUi().alert(`補了 ${done} 間，還有 ${miss} 間要手動填。`);
  return miss;
}

/** 沒填代號時，用店名算出固定的代號，分享連結才不會變 */
function autoId(name) {
  let h = 7;
  for (const c of String(name)) h = (h * 31 + c.codePointAt(0)) % 4294967291;
  return 'n' + h.toString(36);
}

/** 避免文字被當成公式執行 */
function safe(v) { return /^[=+\-@]/.test(v) ? "'" + v : v; }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

const SEED = {{shops}};
