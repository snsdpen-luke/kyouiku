/**
 * Classroom へ教材のリンクを「資料」として載せる受け口。
 * 剛さんの学校の Google アカウントの Apps Script に、このファイルの中身をそのまま貼る。手順は同じフォルダの README-Classroom.md。
 *
 * - 呼ぶのは AI（crocky）の手元の classroom.mjs だけ。合言葉（KEY）が合わなければ何もしない
 * - 載せられるのは kyouiku の教材の URL（https://snsdpen-luke.github.io/kyouiku/…）だけ。合言葉が漏れても、ほかの物は載らない
 * - 既定は「下書き」。生徒に出すのは、剛さんが Classroom で「投稿」を押したとき（publish:true のときだけ、すぐ出す）
 * - 同じ URL の資料がもうそのクラスにあれば、二重に載せない
 * - 予約の列（pollQueue）：AI が repo の classroom/queue.json に1行足して push すると、10分ごとにここが読んで
 *   「日付＋題」で、そのクラスのトピックに載せる。合言葉は要らない（queue.json を書けるのは repo の持ち主だけ）。手順は README-Classroom.md の「予約の列」
 * - 提出物のリンク集め（action: works / collect）：課題に出されたファイルのリンクを、剛さんの Drive の
 *   スプレッドシート「Classroom 提出リンク集」に書く。生徒の氏名はそのシートにだけ書き、返事（AI に届く物）には
 *   数とシートの URL しか入れない
 */
const ALLOWED = 'https://snsdpen-luke.github.io/kyouiku/';

/** 最初に1回だけ実行する。合言葉を作って、実行ログに出す（控えて classroom.mjs の setup に渡す）。 */
function setup() {
  const p = PropertiesService.getScriptProperties();
  let key = p.getProperty('KEY');
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    p.setProperty('KEY', key);
  }
  // Classroom を1回呼んで、権限の確認を出させる
  const n = (Classroom.Courses.list({ teacherId: 'me', courseStates: ['ACTIVE'] }).courses || []).length;
  // 提出物のリンク集めに使う権限も、ここでまとめて確認を出させる（中身は読まない）
  if (false) { Classroom.Courses.CourseWork.StudentSubmissions.list('0', '0'); Classroom.Courses.Students.list('0'); SpreadsheetApp.create('x'); }
  Logger.log('合言葉（KEY）: ' + key);
  Logger.log('受け持っているクラス: ' + n);
}

/** 合言葉を作り直す（漏れたかもしれないとき）。作り直したら classroom.mjs の setup もやり直す。 */
function resetKey() {
  PropertiesService.getScriptProperties().deleteProperty('KEY');
  setup();
}

function doGet() {
  return out({ ok: true, msg: 'Classroom 投稿の受け口です（POST で使う）' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, err: 'JSON ではない' }); }
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!key || typeof req.key !== 'string' || req.key !== key) return out({ ok: false, err: '合言葉がちがう' });
  try {
    if (req.action === 'courses') return out({ ok: true, courses: courses() });
    if (req.action === 'post') return out(post(req));
    if (req.action === 'works') return out({ ok: true, works: works(String(req.courseId || '')) });
    if (req.action === 'collect') return out(collect(req));
    return out({ ok: false, err: '知らない action: ' + req.action });
  } catch (err) {
    return out({ ok: false, err: String(err && err.message || err) });
  }
}

function courses() {
  const list = [];
  let token;
  do {
    const r = Classroom.Courses.list({ teacherId: 'me', courseStates: ['ACTIVE'], pageToken: token });
    (r.courses || []).forEach(c => list.push({ id: c.id, name: c.name, section: c.section || '' }));
    token = r.nextPageToken;
  } while (token);
  return list;
}

function post(req) {
  const courseId = String(req.courseId || '');
  const url = String(req.url || '');
  const title = String(req.title || '').slice(0, 200);
  if (!courseId || !title) return { ok: false, err: 'courseId と title が要る' };
  if (url.indexOf(ALLOWED) !== 0 || /[\s"<>]/.test(url)) return { ok: false, err: 'kyouiku の教材の URL だけ載せられる: ' + url };

  // 同じ URL がもう載っていれば、載せない（下書きも見る）
  let token;
  do {
    const r = Classroom.Courses.CourseWorkMaterials.list(courseId, { courseWorkMaterialStates: ['PUBLISHED', 'DRAFT'], pageToken: token });
    const hit = (r.courseWorkMaterial || []).find(m => (m.materials || []).some(x => x.link && x.link.url === url));
    if (hit) return { ok: true, dup: true, state: hit.state, link: hit.alternateLink, title: hit.title };
    token = r.nextPageToken;
  } while (token);

  const m = Classroom.Courses.CourseWorkMaterials.create({
    title: title,
    description: String(req.description || '').slice(0, 2000),
    materials: [{ link: { url: url } }],
    state: req.publish === true ? 'PUBLISHED' : 'DRAFT',
    topicId: req.topicId ? String(req.topicId) : undefined,
  }, courseId);
  return { ok: true, dup: false, state: m.state, link: m.alternateLink, title: m.title };
}

/** 全ページを取る */
function all(call, key) {
  let list = [], token;
  do { const r = call(token); list = list.concat(r[key] || []); token = r.nextPageToken; } while (token);
  return list;
}

/** クラスの課題の一覧（題・状態・期限だけ。生徒の物は入らない） */
function works(courseId) {
  if (!courseId) throw new Error('courseId が要る');
  return all(t => Classroom.Courses.CourseWork.list(courseId, { courseWorkStates: ['PUBLISHED', 'DRAFT'], pageToken: t }), 'courseWork')
    .map(w => ({ id: w.id, title: w.title, state: w.state, created: w.creationTime,
      due: w.dueDate ? [w.dueDate.year, w.dueDate.month, w.dueDate.day].join('-') : '' }));
}

/** 課題に出されたファイルのリンクを、Drive のスプレッドシートに書く。返すのは数と URL だけ */
function collect(req) {
  const courseId = String(req.courseId || ''), workId = String(req.courseWorkId || '');
  if (!courseId || !workId) return { ok: false, err: 'courseId と courseWorkId が要る' };
  const course = Classroom.Courses.get(courseId);
  const work = Classroom.Courses.CourseWork.get(courseId, workId);

  const name = {};
  all(t => Classroom.Courses.Students.list(courseId, { pageToken: t }), 'students')
    .forEach(s => { name[s.userId] = s.profile && s.profile.name ? s.profile.name.fullName : s.userId; });

  const label = { NEW: '未着手', CREATED: '未提出', TURNED_IN: '提出済み', RETURNED: '返却済み', RECLAIMED_BY_STUDENT: '提出取り消し' };
  const rows = [];
  let turnedIn = 0, withFile = 0;
  const subs = all(t => Classroom.Courses.CourseWork.StudentSubmissions.list(courseId, workId, { pageToken: t }), 'studentSubmissions');
  subs.forEach(s => {
    if (s.state === 'TURNED_IN' || s.state === 'RETURNED') turnedIn++;
    const files = ((s.assignmentSubmission || {}).attachments || []).filter(a => a.driveFile).map(a => a.driveFile);
    if (files.length) withFile++;
    const base = [name[s.userId] || s.userId, label[s.state] || s.state, s.late ? '遅れ' : '',
      s.updateTime ? Utilities.formatDate(new Date(s.updateTime), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm') : ''];
    if (!files.length) rows.push(base.concat(['', '']));
    files.forEach(f => rows.push(base.concat([f.title || '', f.alternateLink || ''])));
  });
  // 名簿（番号と氏名）があれば、番号の列を足して番号順に並べる。名簿はクラスごとにこの Apps Script の中にだけ覚える
  const p = PropertiesService.getScriptProperties();
  const rkey = 'ROSTER_' + courseId;
  if (Array.isArray(req.roster) && req.roster.length) p.setProperty(rkey, JSON.stringify(req.roster.map(r => [String(r[0]), String(r[1])])));
  const roster = JSON.parse(p.getProperty(rkey) || '[]');
  const norm = x => String(x).replace(/[\s\u3000]/g, '');
  const num = {};
  roster.forEach(r => { num[norm(r[1])] = r[0]; });
  let unmatched = 0;
  rows.forEach(r => { const n = num[norm(r[0])]; if (roster.length && !n) unmatched++; r.unshift(n || ''); });
  rows.sort((a, b) => (a[0] && b[0]) ? String(a[0]).localeCompare(String(b[0]), 'ja', { numeric: true })
    : a[0] ? -1 : b[0] ? 1 : String(a[1]).localeCompare(String(b[1]), 'ja'));

  let ss = null;
  const sid = p.getProperty('SHEET_ID');
  if (sid) { try { ss = SpreadsheetApp.openById(sid); } catch (e) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create('Classroom 提出リンク集'); p.setProperty('SHEET_ID', ss.getId()); }

  const tab = (course.name + '｜' + work.title).replace(/[\[\]\*\?\/\\:]/g, ' ').slice(0, 90);
  const sh = ss.getSheetByName(tab) || ss.insertSheet(tab);
  sh.clear();
  sh.getRange(1, 1, 1, 7).setValues([['番号', '氏名', '状態', '遅れ', '更新日時', 'ファイル名', 'リンク']]).setFontWeight('bold');
  if (rows.length) sh.getRange(2, 1, rows.length, 7).setValues(rows);
  sh.setFrozenRows(1);
  sh.autoResizeColumns(1, 6);
  const first = ss.getSheetByName('シート1') || ss.getSheetByName('Sheet1');
  if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) ss.deleteSheet(first);

  return { ok: true, course: course.name, work: work.title, students: subs.length, turnedIn: turnedIn,
    withFile: withFile, rows: rows.length, roster: roster.length, unmatched: unmatched, sheet: tab, url: ss.getUrl() + '#gid=' + sh.getSheetId() };
}

// ===================== 予約の列（queue.json → Classroom） =====================
// クラウドの AI（ターミナルの合言葉を持たない）でも Classroom に載せられるようにする。
// AI は repo の classroom/queue.json に1件足して push するだけ。ここが10分ごとに公開ページの queue.json を読み、
// まだ載せていない件を「12/9 題」の形で、そのクラス（名前に「class」の文字が入るクラス全部）のトピックに載せる。
// 載せた記録は剛さんの Drive のスプレッドシート「Classroom 投稿の記録」に1行ずつ書く。
const QUEUE_URL = ALLOWED + 'classroom/queue.json';

/** 最初に1回だけ実行する。10分ごとに pollQueue を動かす時計を付け、クラスとトピックの一覧を記録のシートに書く。 */
function setupQueue() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'pollQueue').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('pollQueue').timeBased().everyMinutes(10).create();
  const ss = logBook();
  const sh = ss.getSheetByName('クラス一覧') || ss.insertSheet('クラス一覧');
  sh.clear();
  const rows = courses().map(c => [c.name, c.section, all(t => Classroom.Courses.Topics.list(c.id, { pageToken: t }), 'topic').map(x => x.name).join(' ／ ')]);
  sh.getRange(1, 1, 1, 3).setValues([['クラス名', 'セクション', 'トピック']]).setFontWeight('bold');
  if (rows.length) sh.getRange(2, 1, rows.length, 3).setValues(rows);
  sh.autoResizeColumns(1, 3);
  pollQueue();
  Logger.log('10分ごとの見回りを付けた。記録のシート: ' + ss.getUrl());
}

/** 見回りを止める */
function stopQueue() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'pollQueue').forEach(t => ScriptApp.deleteTrigger(t));
  Logger.log('見回りを止めた');
}

/** queue.json を読み、まだの件を載せる（時計から10分ごとに呼ばれる。手で実行してもよい） */
function pollQueue() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const res = UrlFetchApp.fetch(QUEUE_URL + '?t=' + Date.now(), { muteHttpExceptions: true, headers: { 'Cache-Control': 'no-cache' } });
    if (res.getResponseCode() !== 200) { Logger.log('queue.json が読めない: ' + res.getResponseCode()); return; }
    const q = JSON.parse(res.getContentText());
    const p = PropertiesService.getScriptProperties();
    const done = JSON.parse(p.getProperty('QUEUE_DONE') || '[]');
    const fail = JSON.parse(p.getProperty('QUEUE_FAIL') || '{}');
    const items = (q.items || []).filter(it => it && it.id && done.indexOf(String(it.id)) < 0);
    if (!items.length) return;
    const list = courses();
    items.forEach(it => {
      const id = String(it.id);
      const title = titleOf(it);
      const targets = matchCourses(list, String(it['class'] || ''), q.classes || {});
      let ok = targets.length > 0;
      if (!targets.length) logRow([it['class'], it.topic || '', title, 'クラスが見つからない', String(it['class'] || '')]);
      targets.forEach(c => {
        try {
          const topicId = it.topic ? topicIdFor(c.id, String(it.topic)) : '';
          const r = post({ courseId: c.id, url: String(it.url || ''), title: title, description: it.desc || '', publish: it.publish === true, topicId: topicId });
          if (!r.ok) { ok = false; logRow([c.name, it.topic || '', title, 'だめ', r.err]); return; }
          logRow([c.name, it.topic || '', title, r.dup ? 'もうあった' : (r.state === 'PUBLISHED' ? '公開' : '下書き'), r.link]);
        } catch (e) {
          ok = false;
          logRow([c.name, it.topic || '', title, 'だめ', String(e && e.message || e)]);
        }
      });
      if (ok) { done.push(id); delete fail[id]; }
      else if ((fail[id] = (fail[id] || 0) + 1) >= 3) { done.push(id); delete fail[id]; logRow([it['class'], it.topic || '', title, '3回だめなのでやめた', '']); }
    });
    p.setProperty('QUEUE_DONE', JSON.stringify(done.slice(-500)));
    p.setProperty('QUEUE_FAIL', JSON.stringify(fail));
  } finally {
    lock.releaseLock();
  }
}

/** 「2026-12-09」と「フィードバック制御 第2回」→「12/9 フィードバック制御 第2回」 */
function titleOf(it) {
  const m = String(it.date || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const d = m ? (+m[2]) + '/' + (+m[3]) : Utilities.formatDate(new Date(), 'Asia/Tokyo', 'M/d');
  return (d + ' ' + String(it.title || '')).trim().slice(0, 200);
}

/** 「電子計測制御」→ 名前かセクションにその文字が入る受け持ちのクラス全部。queue.json の classes で言いかえられる */
function matchCourses(list, cls, aliases) {
  if (!cls) return [];
  const words = Array.isArray(aliases[cls]) ? aliases[cls] : [cls];
  const norm = x => String(x).replace(/[\s　]/g, '');
  return list.filter(c => words.some(w => c.id === String(w) || norm(c.name + c.section).indexOf(norm(w)) >= 0));
}

/** トピックの id。同じ名前（空白は無視）がなければ作る */
function topicIdFor(courseId, name) {
  const norm = x => String(x).replace(/[\s　]/g, '');
  const hit = all(t => Classroom.Courses.Topics.list(courseId, { pageToken: t }), 'topic').find(x => norm(x.name) === norm(name));
  if (hit) return hit.topicId;
  return Classroom.Courses.Topics.create({ name: name }, courseId).topicId;
}

function logBook() {
  const p = PropertiesService.getScriptProperties();
  const sid = p.getProperty('LOG_SHEET_ID');
  if (sid) { try { return SpreadsheetApp.openById(sid); } catch (e) { /* 消されていたら作り直す */ } }
  const ss = SpreadsheetApp.create('Classroom 投稿の記録');
  p.setProperty('LOG_SHEET_ID', ss.getId());
  const sh = ss.getSheets()[0].setName('記録');
  sh.getRange(1, 1, 1, 6).setValues([['日時', 'クラス', 'トピック', '題', '結果', 'リンク・理由']]).setFontWeight('bold');
  sh.setFrozenRows(1);
  return ss;
}

function logRow(r) {
  const ss = logBook();
  const sh = ss.getSheetByName('記録') || ss.insertSheet('記録');
  sh.appendRow([Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm')].concat(r.map(x => String(x == null ? '' : x))));
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
