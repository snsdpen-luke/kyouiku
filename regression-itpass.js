// ITパスポート模擬問題 テクノロジ系 100問（ITパスポート風テクノロジ100.html）の確認スクリプト（jsdom）
//   node regression-itpass.js ITパスポート風テクノロジ100.html
// 見るもの：1 データ（数・重複・正解の位置・長さの偏り・解説）  2 計算問題の答えを、教材のコードを使わずに計算し直す
//           3 生徒用を通しで解く（○×・保存・まちがえた問題だけ・解き直し）  4 先生用（sensei.html）の一覧と並べかえ
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || 'ITパスポート風テクノロジ100.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (info !== undefined ? '　→ ' + JSON.stringify(info).slice(0, 300) : '')); } };

function open(path, store) {
  const vc = new VirtualConsole(); const errs = [];
  vc.on('jsdomError', e => errs.push(String(e.message || e)));
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://snsdpen-luke.github.io/kyouiku/itpass/' + path, virtualConsole: vc,
    beforeParse(w) {
      const m = store || {};
      Object.defineProperty(w, 'localStorage', { value: { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } } });
      w.confirm = () => false; w.HTMLElement.prototype.scrollIntoView = function () {};
    } });
  return { w: dom.window, d: dom.window.document, errs, store: store };
}

console.log('1 データ');
const A = open('');
const Q = A.w.eval('Q'), RAW = A.w.eval('RAW'), BUNYA = A.w.eval('BUNYA');
ok('エラーなく開く', A.errs.length === 0, A.errs);
ok('100問', Q.length === 100, Q.length);
const want = { k1: 10, k2: 7, k3: 10, k4: 10, k5: 5, k6: 9, k7: 12, k8: 24, k9: 13 };
const cnt = {}; Q.forEach(q => cnt[q.b] = (cnt[q.b] || 0) + 1);
ok('分野ごとの数（セキュリティが最多＝本番の傾向）', JSON.stringify(cnt) === JSON.stringify(want), cnt);
ok('分野名がすべてある', Q.every(q => BUNYA.some(b => b[0] === q.b)));
const nd = [1, 2, 3].map(n => Q.filter(q => q.n === n).length);
ok('難しさ ★1〜★3 がどれも15問以上', nd.every(v => v >= 15), nd);
ok('問い方は4種類のどれか', Q.every(q => ['用語', '意味', '計算', '活用'].includes(q.t)));
ok('どの問題も4択で、選択肢が重ならない', RAW.every(r => r[4].length === 4 && new Set(r[4]).size === 4));
ok('問題文が重ならない', new Set(Q.map(q => q.q)).size === 100);
ok('正解の文が重ならない', new Set(RAW.map(r => r[4][0])).size === 100, RAW.map(r => r[4][0]).filter((x, i, a) => a.indexOf(x) !== i));
const pos = [0, 1, 2, 3].map(p => Q.filter(q => q.ans === p).length);
ok('正解の位置がア〜エで25問ずつ', pos.every(v => v === 25), pos);
let run = false; for (let i = 2; i < 100; i++) if (Q[i].ans === Q[i - 1].ans && Q[i].ans === Q[i - 2].ans) run = true;
ok('同じ位置の正解が3回続かない', !run);
ok('画面の正解が、データの先頭の文と同じ', Q.every((q, i) => q.c[q.ans] === RAW[i][4][0]));
const longest = RAW.filter(r => { const L = r[4].map(s => s.length); return L[0] > Math.max(L[1], L[2], L[3]); }).length;
ok('正解だけがいちばん長い問題が4割未満（' + longest + '問）', longest < 40, longest);
ok('解説がです・ます調で、。で終わる', Q.every(q => /[。）]$/.test(q.ex) && /(です|ます)/.test(q.ex)), Q.filter(q => !/[。）]$/.test(q.ex) || !/(です|ます)/.test(q.ex)).map(q => q.id));
ok('解説が長すぎない（220字以内）', Q.every(q => q.ex.length <= 220), Q.filter(q => q.ex.length > 220).map(q => q.id + ':' + q.ex.length));
ok('問題文がです・ます調（〜ですか。）', Q.every(q => /(ですか|ますか)。/.test(q.q)), Q.filter(q => !/(ですか|ますか)。/.test(q.q)).map(q => q.id));
ok('ITパスポートの過去問の文を写していない（「どれか。」の言い回しがない）', Q.every(q => !/どれか。/.test(q.q)));
ok('外のフォント・通信がない', !/(src|href)=["']https?:|@import|url\(\s*["']?https?:|fetch\(|XMLHttpRequest|sendBeacon/.test(html));

console.log('2 計算問題を計算し直す');
const byQ = s => { const r = RAW.find(r => r[3].includes(s)); if (!r) throw new Error('見つからない: ' + s); return r[4][0]; };
ok('2進 1011', byQ('2進数の 1011') === String(parseInt('1011', 2)));
ok('25 → 2進', byQ('10進数の 25') === (25).toString(2));
ok('16進 2F', byQ('16進数の 2F') === String(parseInt('2F', 16)));
ok('8ビット', byQ('8ビットで表せる') === 2 ** 8 + '通り');
const nand = []; for (const a of [0, 1]) for (const b of [0, 1]) if (!(1 - (a & b))) nand.push([a, b]);
ok('NAND が0になるのは A=1,B=1 だけ', nand.length === 1 && nand[0][0] === 1 && nand[0][1] === 1 && byQ('NOT（A AND B）').startsWith('A＝1 かつ B＝1'));
let s7 = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b === 7) s7++;
ok('サイコロ合計7', s7 / 36 === 1 / 6 && byQ('合計が 7') === '1/6');
ok('不良率2%で2個良品', Math.abs(0.98 * 0.98 - 0.9604) < 1e-12 && byQ('2個とも良品') === '0.9604');
const pts = [2, 3, 3, 4, 13]; const mean = pts.reduce((a, b) => a + b) / 5; const med = [...pts].sort((a, b) => a - b)[2];
ok('平均値・中央値', byQ('平均値と中央値') === '平均値 ' + mean + '点、中央値 ' + med + '点');
let x = 1; while (!(x > 20)) x *= 2;
ok('2倍のくり返し', byQ('x を 2倍する') === String(x));
ok('二分探索 1000件', Math.ceil(Math.log2(1001)) === 10 && byQ('二分探索') === '10回');
let a = 3, b = 5; a = a + b; b = a - b; a = a - b;
ok('a,b の入れかえ', byQ('a と b の値') === 'a＝' + a + '、b＝' + b);
ok('2GHz・4クロック', 2e9 / 4 === 5e8 && byQ('1命令の実行に平均 4クロック') === '5億命令');
ok('直列の稼働率', Math.abs(0.9 * 0.9 - 0.81) < 1e-12 && byQ('直列につなぎます') === '0.81');
ok('並列の稼働率', Math.abs(1 - 0.1 * 0.1 - 0.99) < 1e-12 && byQ('並列につなぎます') === '0.99');
ok('MTBF/MTTR', 900 / (900 + 100) === 0.9 && byQ('MTBF') === '0.9');
const rel = ['/home', 'sato']; rel.pop(); const path = '/' + ['home', 'tanaka', 'a.txt'].join('/');
ok('相対パス', byQ('../tanaka/a.txt') === path);
ok('画像のデータ量', 1000 * 800 * 24 / 8 === 2.4e6 && byQ('1画素を 24ビット') === '2.4M バイト');
ok('IPv4 のアドレス数', Math.round(2 ** 32 / 1e8) === 43 && byQ('理論上、全部でおよそ何個') === '約43億個');
ok('通信時間', 500 * 8 / (100 * 0.8) === 50 && byQ('伝送効率') === '50秒');
ok('パスワードの組み合わせ', Math.round(36 ** 4 / 1e4) === 168 && Math.round(26 ** 4 / 1e4) === 46 && byQ('4文字のパスワード') === '約168万通り');
const tbl = [['ペン', 120], ['ノート', 200], ['消しゴム', 80], ['定規', 150]].filter(r => r[1] >= 150).map(r => r[0]).join('、');
ok('SQL の結果', byQ('SQL 文を実行') === tbl);
ok('1920×1080 の画素数（解説の「約207万」）', Math.round(1920 * 1080 / 1e4) === 207);

console.log('3 生徒用を通しで解く');
const st = {};
let S = open('', st);
const card = () => S.d.querySelector('#card');
ok('最初は問1', card().querySelector('.qno').textContent === '問1');
ok('4つの選択肢', card().querySelectorAll('.ch[data-p]').length === 4);
ok('先生用の文字が生徒画面にない', !/先生/.test(S.d.querySelector('header').textContent + S.d.querySelector('#app').textContent));
// 問1 は正解、問2 はまちがい
const q1 = Q[0], q2 = Q[1];
card().querySelectorAll('.ch')[q1.ans].click();
ok('正解すると ○ と解説', /○ 正解/.test(card().textContent) && card().textContent.includes(q1.ex));
ok('進み具合 1 / 正答率 100%', S.d.querySelector('#done').textContent === '1' && S.d.querySelector('#rate').textContent === '100%');
S.d.querySelector('#next').click();
card().querySelectorAll('.ch')[(q2.ans + 1) % 4].click();
ok('まちがえると × と正解の記号', /× ざんねん/.test(card().textContent) && card().textContent.includes('正解は ' + 'アイウエ'[q2.ans]));
ok('まちがえた選択肢に印・正解に印', card().querySelector('.ch.wrong') && card().querySelectorAll('.ch')[q2.ans].classList.contains('right'));
ok('番号の表に○×の色', S.d.querySelector('#grid button[data-i="0"]').classList.contains('ok') && S.d.querySelector('#grid button[data-i="1"]').classList.contains('ng'));
const saved = JSON.parse(st['itpass-tech-v1']);
ok('端末に保存される', saved[1].ok === true && saved[2].ok === false, saved);
// 再読み込み
S = open('', st);
ok('開き直しても進み具合が残る', S.d.querySelector('#done').textContent === '2' && S.d.querySelector('#rate').textContent === '50%');
// まちがえた問題だけ
S.d.querySelector('[data-k="m"][data-v="ng"]').click();
ok('まちがえた問題だけ → 問2 が1問', S.d.querySelectorAll('#grid button').length === 1 && card().querySelector('.qno').textContent === '問2');
ok('解き直しは選べる状態で出る', card().querySelectorAll('.ch[data-p]').length === 4);
card().querySelectorAll('.ch')[q2.ans].click();
ok('解き直して正解すると記録が○に', JSON.parse(st['itpass-tech-v1'])[2].ok === true && JSON.parse(st['itpass-tech-v1'])[2].k === 2);
S.d.querySelector('[data-k="m"][data-v="ng"]').click();
ok('まちがいがなくなると知らせる', /まちがえた問題はありません/.test(S.d.body.textContent));
// 分野でしぼる
S.d.querySelector('[data-k="m"][data-v="all"]').click();
S.d.querySelector('[data-k="b"][data-v="k8"]').click();
ok('セキュリティでしぼると24問', S.d.querySelectorAll('#grid button').length === 24);
ok('しぼった最初の問題はセキュリティ', Q.find(q => 'qno' && ('問' + q.id) === card().querySelector('.qno').textContent).b === 'k8');
S.d.querySelector('[data-k="m"][data-v="mada"]').click();
S.d.querySelector('[data-k="b"][data-v="k1"]').click();
ok('まだ解いていない（基礎理論）は 10−2＝8問', S.d.querySelectorAll('#grid button').length === 8);
// もう一度解く
S.d.querySelector('[data-k="m"][data-v="all"]').click();
card().querySelectorAll('.ch')[Q[0].ans].click;
S.d.querySelector('#grid button[data-i="0"]').click();
S.d.querySelector('#retry').click();
ok('「もう一度解く」で選べる状態にもどる', card().querySelectorAll('.ch[data-p]').length === 4);
// 全部解いて採点
const st2 = {}; S = open('', st2);
for (let i = 0; i < 100; i++) { const q = Q[i]; card().querySelectorAll('.ch')[i < 80 ? q.ans : (q.ans + 1) % 4].click(); if (i < 99) S.d.querySelector('#next').click(); }
ok('100問解くと 100 / 正答率 80%', S.d.querySelector('#done').textContent === '100' && S.d.querySelector('#rate').textContent === '80%');
ok('最後の問題で「ここが最後」', /ここが最後の問題です/.test(card().textContent));
// 記録を消す（自前の確認）
S.d.querySelector('#reset').click();
ok('消す前に自前の確認が出る（confirm を使わない）', S.d.querySelector('#modal').style.display === 'flex');
[...S.d.querySelectorAll('#mbtns button')].find(b => b.textContent === '消す').click();
ok('記録が消える', S.d.querySelector('#done').textContent === '0');
// localStorage が使えなくても動く
{
  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(String(e.message || e)));
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://snsdpen-luke.github.io/kyouiku/itpass/', virtualConsole: vc,
    beforeParse(w) { Object.defineProperty(w, 'localStorage', { get() { throw new Error('blocked'); } }); w.HTMLElement.prototype.scrollIntoView = function () {}; } });
  const d = dom.window.document; d.querySelectorAll('#card .ch')[Q[0].ans].click();
  ok('保存できない端末でも解ける', errs.length === 0 && /○ 正解/.test(d.querySelector('#card').textContent), errs);
}

console.log('4 先生用（sensei.html）');
const T = open('sensei.html', {});
ok('先生用はエラーなく開く', T.errs.length === 0, T.errs);
ok('100問の一覧', T.d.querySelectorAll('.t-card').length === 100);
ok('どのカードにも正解の記号と解説', [...T.d.querySelectorAll('.t-card')].every((c, i) => c.querySelector('.t-ans').textContent.includes('アイウエ'[Q[i].ans]) && c.querySelector('.t-ex').textContent === Q[i].ex));
ok('正解の選択肢に印が1つずつ', [...T.d.querySelectorAll('.t-card')].every(c => c.querySelectorAll('.ch.right').length === 1));
ok('分野と難しさの表（合計100）', /合計/.test(T.d.body.textContent) && T.d.querySelector('table.st').textContent.includes('100'));
ok('本物の試験の傾向のまとめがある', /本物の試験の出題傾向/.test(T.d.body.textContent) && /438/.test(T.d.body.textContent));
const sel = (id, v) => { const e = T.d.querySelector(id); e.value = v; e.dispatchEvent(new T.w.Event('change')); };
sel('#s-sort', 'nd');
const firstN = [...T.d.querySelectorAll('.t-card .qhead')].map(h => (h.textContent.match(/★/g) || []).length);
ok('難しい順に並ぶ', firstN.every((v, i, a) => i === 0 || a[i - 1] >= v), firstN.slice(0, 5));
sel('#s-sort', 'id'); sel('#s-b', 'k7');
ok('分野でしぼれる（ネットワーク12問）', T.d.querySelectorAll('.t-card').length === 12);
sel('#s-b', 'all'); sel('#s-n', '3');
ok('難しさでしぼれる', T.d.querySelectorAll('.t-card').length === nd[2]);
sel('#s-n', 'all');
const pk = T.d.querySelectorAll('[data-pick]'); pk[4].checked = true; pk[4].dispatchEvent(new T.w.Event('change'));
T.d.querySelectorAll('[data-pick]')[9].checked = true; T.d.querySelectorAll('[data-pick]')[9].dispatchEvent(new T.w.Event('change'));
const cb = T.d.querySelector('#s-pick'); cb.checked = true; cb.dispatchEvent(new T.w.Event('change'));
ok('期末の候補だけ表示（2問）', T.d.querySelectorAll('.t-card').length === 2);
ok('候補は先生の端末に保存', JSON.parse(T.store['itpass-tech-sensei-v1'])['5'] === true);
const hd = T.d.querySelector('#s-hide'); hd.checked = true; hd.dispatchEvent(new T.w.Event('change'));
ok('答えをかくすと body に hide-ans', T.d.body.classList.contains('hide-ans'));

console.log('合格 ' + pass + ' / 不合格 ' + fail);
process.exit(fail ? 1 : 0);
