// Classroom に載せる予約を classroom/queue.json に1件足す（合言葉の要らない道。クラウドの AI でも使える）。
// push すると、剛さんの学校アカウントの Apps Script（Classroom投稿.gs の pollQueue）が10分以内に読んで載せる。
//
//   node .claude/skills/koukai/queue.mjs add <科目> <フォルダ|URL> [--topic トピック] [--title 題] [--date 2026-12-09] [--desc 説明] [--publish]
//        例: node .claude/skills/koukai/queue.mjs add 電子計測制御 feedback2 --topic フィードバック制御
//        → Classroom の題は「12/9 フィードバック制御 第2回」（日付は --date、省くと今日。題を省くと README の表の名前）
//        科目は、Classroom のクラス名に入っている文字（その文字を含む受け持ちのクラス全部に載る）。
//        クラス名とちがう呼び方にしたいときは queue.json の "classes" に {"電気回路":["電気回路α"]} のように書く
//        トピックは同じ名前があればそこへ、なければ作る。--publish がなければ下書き
//   node .claude/skills/koukai/queue.mjs list      まだ残っている予約（古い物は消してよい。同じ URL は二重に載らない）
import fs from 'fs';
import path from 'path';

const Q = path.resolve('classroom/queue.json');
const BASE = 'https://snsdpen-luke.github.io/kyouiku/';
const die = m => { console.error(m); process.exit(1); };
const [cmd, ...a] = process.argv.slice(2);
const flag = n => { const i = a.indexOf(n); return i < 0 ? null : a[i + 1]; };
const pos = a.filter((x, i) => !x.startsWith('--') && !(i > 0 && a[i - 1].startsWith('--') && a[i - 1] !== '--publish'));
const q = JSON.parse(fs.readFileSync(Q, 'utf8'));

function titleFromReadme(folder) {
  try {
    const md = fs.readFileSync(path.resolve('README.md'), 'utf8');
    const re = new RegExp('^\\|\\s*([^|]+?)\\s*\\|\\s*<' + (BASE + folder + '/').replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '>', 'm');
    const m = md.match(re);
    return m ? m[1].replace(/\*\*/g, '') : null;
  } catch { return null; }
}
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

if (cmd === 'add') {
  const [cls, target] = pos;
  if (!cls || !target) die('使い方: add <科目> <フォルダ|URL> [--topic …] [--title …] [--date YYYY-MM-DD] [--publish]');
  const url = target.startsWith('http') ? target : BASE + target.replace(/^\/|\/$/g, '') + '/';
  if (!url.startsWith(BASE) || /[\s"<>#]/.test(url)) die('kyouiku の教材の URL だけ（先生用の #… は載せない）: ' + url);
  if (/\/(intro|sensei)\.html$/.test(url)) die('導入スライドと先生用のページは載せない: ' + url);
  const folder = url.slice(BASE.length).replace(/\/.*$/, '');
  const title = flag('--title') || titleFromReadme(folder);
  if (!title) die('題が決まらない（README の表にない）。--title で渡す');
  const date = flag('--date') || today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) die('--date は 2026-12-09 の形');
  const id = date + '-' + cls + '-' + folder;
  if (q.items.some(x => x.id === id)) die('もう予約にある: ' + id);
  const it = { id, date, class: cls, topic: flag('--topic') || '', title, url };
  if (flag('--desc')) it.desc = flag('--desc');
  if (a.includes('--publish')) it.publish = true;
  q.items.push(it);
  q.items = q.items.slice(-200);
  fs.writeFileSync(Q, JSON.stringify(q, null, 2) + '\n');
  const md = date.slice(5).replace(/^0/, '').replace('-0', '-').replace('-', '/');
  console.log(`ok 予約した: 「${md} ${title}」→ ${cls}${it.topic ? '／' + it.topic : ''}（${it.publish ? 'すぐ公開' : '下書き'}）。push すると10分以内に載る`);
} else if (cmd === 'list') {
  q.items.forEach(x => console.log([x.date, x.class, x.topic, x.title, x.url, x.publish ? '公開' : '下書き'].join(' | ')));
} else die('add か list');
