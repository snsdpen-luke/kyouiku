/**
 * 提出の受け口（共通）。kyouiku のどの教材の提出も、この1つで受ける（剛さんの判断 2026-12-01）。
 * スプレッドシートに付けた Apps Script に、このファイルの中身をそのまま貼る。手順は同じフォルダの README-提出の受け口.md。
 *
 * 受け取る形（教材から POST。ヘッダを付けない text/plain の JSON）：
 *   { k: "leaders",            教材の呼び名（英小文字・数字・-。シートの名前になる）
 *     t: "テックリーダー調べ",   教材の名前（「一覧」シートに出す。なくてもよい）
 *     v: "2026-12-01d",          教材の版
 *     id: "s…",                  提出ID（端末で作るでたらめな文字。同じIDの送り直しは同じ行に上書き）
 *     who: "2年1組 3番 山田",     生徒が書いた名前
 *     data: { "見出し": "中身", … } 1段だけの表。見出しが列になる。初めて来た見出しは右に列を足す }
 *
 * - 教材ごとにシートが自動でできる。列も自動で足される。教材を足すたびに .gs を直す必要はない
 * - 受け口の URL は公開ページに載るので、だれでも送れてしまう。形のおかしいもの・大きすぎるものは捨てる
 * - 読み出し（先生が教材の画面で集計するとき）は合言葉（KEY）が要る。KEY は setup のログにだけ出る。repo に書かない
 * - = + - @ で始まる文字は、式として動かないように先頭に ' を付けて入れる
 */
// スプレッドシートの ID（URL の /d/ と /edit のあいだ）。
// シートの「拡張機能 → Apps Script」から作ったなら空でよい。script.google.com で単独に作ったプロジェクトなら必ず入れる。
// ID は鍵ではないが、この repo には書かない（Apps Script の画面の中だけで入れる）
const SHEET_ID = '';
const LIST = '一覧';
const BASE = ['受付日時', '提出ID', '名前', '版', '提出回数'];
const MAX_KEYS = 100;      // data の見出しの数の上限
const MAX_LEN = 5000;      // 1つの中身の文字数の上限
const MAX_BODY = 200000;   // 1回の提出の大きさの上限（文字）
const K_OK = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** 最初に1回だけ実行する。合言葉を作り、「一覧」シートを作る。もう一度実行しても合言葉は変わらない */
function setup() {
  const pr = PropertiesService.getScriptProperties();
  let key = pr.getProperty('KEY');
  if (!key) { key = Utilities.getUuid().replace(/-/g, '').slice(0, 16); pr.setProperty('KEY', key); }
  const ss = book();
  const li = ss.getSheetByName(LIST) || ss.insertSheet(LIST, 0);
  if (li.getLastRow() < 1) {
    li.getRange(1, 1, 1, 4).setValues([['シート', '教材', '最後の受付', '提出の数']]).setFontWeight('bold');
    li.setFrozenRows(1);
  }
  Logger.log('合言葉（KEY）: ' + key + '　← 教材の画面で「スプレッドシートから読み込む」に使う。会話や repo には貼らない');
}

/** 合言葉を作り直す（漏れたとき） */
function resetKey() {
  PropertiesService.getScriptProperties().deleteProperty('KEY');
  setup();
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || '';
    if (!raw || raw.length > MAX_BODY) return out({ ok: false, error: '大きすぎるか、空です' });
    const b = JSON.parse(raw);
    const k = String(b.k || '');
    if (!K_OK.test(k) || k === LIST) return out({ ok: false, error: '教材の呼び名がおかしい' });
    const id = String(b.id || '').slice(0, 40);
    if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) return out({ ok: false, error: '提出IDがおかしい' });
    const data = b.data && typeof b.data === 'object' && !Array.isArray(b.data) ? b.data : null;
    if (!data) return out({ ok: false, error: '中身がない' });
    const keys = Object.keys(data).slice(0, MAX_KEYS).map(h => clip(h, 80)).filter(h => h && BASE.indexOf(h) < 0);
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const ss = book();
      const sh = ss.getSheetByName(k) || makeSheet(ss, k);
      // 見出しをそろえる（初めての見出しは右に足す）
      let head = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), BASE.length)).getValues()[0].map(String);
      const add = keys.filter(h => head.indexOf(h) < 0);
      if (add.length) {
        sh.getRange(1, head.length + 1, 1, add.length).setValues([add]).setFontWeight('bold');
        head = head.concat(add);
      }
      // 同じ提出IDの行があれば上書き
      const last = sh.getLastRow();
      let row = 0, count = 1;
      if (last > 1) {
        const ids = sh.getRange(2, 2, last - 1, 1).getValues();
        for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === id) { row = i + 2; break; }
        if (row) count = (Number(sh.getRange(row, 5).getValue()) || 1) + 1;
      }
      const vals = head.map((h, i) => {
        if (i === 0) return new Date();
        if (i === 1) return id;
        if (i === 2) return safe(clip(b.who, 80));
        if (i === 3) return safe(clip(b.v, 40));
        if (i === 4) return count;
        return Object.prototype.hasOwnProperty.call(data, h) ? safe(clip(data[h], MAX_LEN)) : '';
      });
      if (!row) row = last + 1;
      sh.getRange(row, 1, 1, vals.length).setValues([vals]);
      list(ss, k, clip(b.t, 60), sh.getLastRow() - 1);
    } finally { lock.releaseLock(); }
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: '受け付けられませんでした' });
  }
}

/**
 * GET
 *   ?k=leaders&check=提出ID      その提出IDが入っているか（合言葉なし。true/false だけ返す）
 *   ?k=leaders&key=合言葉         そのシートの全部の行（先生用。名前も入る）
 *   なにもなし                     動いているかの確かめ
 *   cb=関数名 をつけると JSONP で返す
 */
function doGet(e) {
  const p = (e && e.parameter) || {};
  const k = String(p.k || '');
  let o;
  if (!k) o = { ok: true, msg: 'kyouiku 提出の受け口です' };
  else if (!K_OK.test(k)) o = { ok: false, error: '教材の呼び名がおかしい' };
  else {
    const sh = book().getSheetByName(k);
    if (p.check) {
      let found = false;
      if (sh && sh.getLastRow() > 1) found = sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues().some(r => String(r[0]) === String(p.check));
      o = { ok: true, found: found };
    } else if (p.key) {
      const key = PropertiesService.getScriptProperties().getProperty('KEY');
      if (!key || String(p.key) !== key) o = { ok: false, error: '合言葉がちがいます' };
      else if (!sh || sh.getLastRow() < 2) o = { ok: true, rows: [] };
      else {
        const v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
        const head = v[0].map(String);
        o = { ok: true, rows: v.slice(1).map(r => { const x = {}; head.forEach((h, i) => { x[h] = r[i] instanceof Date ? r[i].toISOString() : r[i]; }); return x; }) };
      }
    } else o = { ok: false, error: 'check か key が要ります' };
  }
  if (p.cb && /^[A-Za-z_$][\w$]{0,60}$/.test(p.cb)) {
    return ContentService.createTextOutput(p.cb + '(' + JSON.stringify(o) + ')').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return out(o);
}

function makeSheet(ss, k) {
  const sh = ss.insertSheet(k);
  sh.getRange(1, 1, 1, BASE.length).setValues([BASE]).setFontWeight('bold');
  sh.setFrozenRows(1);
  return sh;
}

function list(ss, k, t, n) {
  const li = ss.getSheetByName(LIST) || ss.insertSheet(LIST, 0);
  if (li.getLastRow() < 1) li.getRange(1, 1, 1, 4).setValues([['シート', '教材', '最後の受付', '提出の数']]).setFontWeight('bold');
  const last = li.getLastRow();
  let row = 0;
  if (last > 1) {
    const ks = li.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < ks.length; i++) if (String(ks[i][0]) === k) { row = i + 2; break; }
  }
  if (!row) row = last + 1;
  li.getRange(row, 1, 1, 4).setValues([[k, t || li.getRange(row, 2).getValue() || '', new Date(), n]]);
}

// book() は下に置く（Apps Script の「実行する関数」の先頭が setup になるように）
function book() { return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet(); }
function clip(s, n) { return String(s == null ? '' : s).slice(0, n); }
function safe(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
