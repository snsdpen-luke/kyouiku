/**
 * Classroom へ教材のリンクを「資料」として載せる受け口。
 * 剛さんの学校の Google アカウントの Apps Script に、このファイルの中身をそのまま貼る。手順は同じフォルダの README-Classroom.md。
 *
 * - 呼ぶのは AI（crocky）の手元の classroom.mjs だけ。合言葉（KEY）が合わなければ何もしない
 * - 載せられるのは kyouiku の教材の URL（https://snsdpen-luke.github.io/kyouiku/…）だけ。合言葉が漏れても、ほかの物は載らない
 * - 既定は「下書き」。生徒に出すのは、剛さんが Classroom で「投稿」を押したとき（publish:true のときだけ、すぐ出す）
 * - 同じ URL の資料がもうそのクラスにあれば、二重に載せない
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

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
