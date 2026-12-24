/**
 * {{title}}：試算表後台
 * 「店家」分頁的內容會公開在網站上；「推薦」分頁只有自己看得到。
 * 營業時間寫法：11:00-14:00,17:00-21:00，公休寫「休」。
 * @OnlyCurrentDoc
 */
const SHOP_HEAD = ['代號','店名','分類','地址','緯度','經度','最低價','最高價','週日','週一','週二','週三','週四','週五','週六','介紹','電話','推薦人','顯示','Google代號','待確認'];
const RECO_HEAD = ['上架','時間','店名','分類','地址','緯度','經度','推薦理由','推薦人','處理結果'];
const CATS = ['飯食','麵食','火鍋','異國味','小吃','甜點冰品','早午餐','其他'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('美食手帖')
    .addItem('把勾選的推薦上架', 'publishChecked')
    .addItem('補上缺少的座標', 'fillCoords').addToUi();
}

/** 第一次使用請執行這個：建立兩個分頁並放入內建名單 */
function setup() {
  const ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName('店家')) {
    const sh = ss.insertSheet('店家');
    sh.getRange(1, 1, 1000, SHOP_HEAD.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, SHOP_HEAD.length).setValues([SHOP_HEAD]).setFontWeight('bold');
    const rows = SEED.map(s => [s.id, s.name, s.cat, s.addr, s.lat, s.lng, s.lo, s.hi].concat(s.week, [s.note, s.tel, s.by, '是', s.pid, s.check ? '是' : '']).map(String));
    if (rows.length) sh.getRange(2, 1, rows.length, SHOP_HEAD.length).setValues(rows);
    sh.getRange(2, 3, 999, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(CATS).build());
    sh.setFrozenRows(1); sh.setFrozenColumns(2);
    sh.setColumnWidth(2, 170); sh.setColumnWidth(4, 230); sh.setColumnWidths(9, 7, 150); sh.setColumnWidth(16, 300);
    sh.hideColumns(20, 2);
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
  const rows = SpreadsheetApp.getActive().getSheetByName('店家').getDataRange().getDisplayValues().slice(1);
  const shops = rows.filter(r => r[1] && r[18] !== '否').map(r => ({
    id: r[0] || autoId(r[1]), name: r[1], cat: r[2], addr: r[3], lat: r[4], lng: r[5], lo: r[6], hi: r[7],
    week: r.slice(8, 15), note: r[15], tel: r[16], by: r[17], pid: r[19], check: r[20] ? 1 : 0
  }));
  return json({ ok: true, shops: shops });
}

/** 朋友送出推薦 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.web) return json({ ok: true });           // 機器人會填這個隱藏欄位，直接略過
    const t = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
    const name = t(d.name, 40), note = t(d.note, 200);
    if (!name || !note) return json({ ok: false });
    const num = v => (v !== '' && v != null && isFinite(v)) ? Number(v) : '';
    lock.waitLock(8000);
    const sh = SpreadsheetApp.getActive().getSheetByName('推薦');
    if (sh.getLastRow() > 1000) return json({ ok: false });
    sh.appendRow([false, new Date(), safe(name), CATS.indexOf(d.cat) < 0 ? '其他' : d.cat, safe(t(d.addr, 80)), num(d.lat), num(d.lng), safe(note), safe(t(d.by, 20)), '']);
    sh.getRange(sh.getLastRow(), 1).insertCheckboxes();
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false });
  } finally {
    lock.releaseLock();
  }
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
    shop.appendRow([id, r[2], r[3], r[4], r[5], r[6], '', '', '', '', '', '', '', '', '', r[7], '', r[8], '是', '', ''].map(v => safe(String(v))));
    reco.getRange(i + 1, 10).setValue('已上架');
    n++;
  }
  const miss = n ? fillCoords(true) : 0;
  SpreadsheetApp.getUi().alert(n ? `已上架 ${n} 間。` + (miss ? `有 ${miss} 間找不到座標，請在「店家」分頁手動填。` : '') + '\n記得到「店家」分頁補營業時間和價位。' : '沒有勾選新的推薦。');
}

/** 選單：用地址補座標，回傳仍缺座標的數量 */
function fillCoords(quiet) {
  const sh = SpreadsheetApp.getActive().getSheetByName('店家'), rows = sh.getDataRange().getDisplayValues();
  let miss = 0, done = 0;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[1] || (r[4] && r[5])) continue;
    const addr = r[3] ? (r[3].indexOf('{{district}}') < 0 ? '{{city}}{{district}}' + r[3] : r[3]) : '';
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
