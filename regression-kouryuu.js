// 交流の基本（kouryuu/）の確認スクリプト（jsdom）
//   node regression-kouryuu.js 交流の基本.html
// 見るもの：0 禁止事項  1 計算を教材のコードを使わずにやり直して突き合わせる  2 画面の数（デモ）
//           3 確認テストの答え  4 計算練習（正しい数で○・まちがいで×、全種類・全部の数）  5 生徒だけで最後まで  6 先生用
//           8 後半（複素数）の計算・デモ・テスト・計算練習・ノートの問題  7 エラー
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '交流の基本.html';
const html = fs.readFileSync(file, 'utf8');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ok  ' + name); }
  else { fail++; console.log('  NG  ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra).slice(0, 300) : '')); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const errors = [];
function open(opt = {}) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/kouryuu/', virtualConsole: vc,
    beforeParse(w) {
      w.confirm = () => false; w.alert = () => { throw new Error('alert は使わない'); }; w.prompt = () => null;
      w.matchMedia = () => ({ matches: false, addEventListener() {} });
      if (opt.sensei) w.sessionStorage.setItem('kouryuu-sensei-on', '1');
    },
  });
  return dom.window;
}

console.log('0 禁止事項');
ok('confirm/alert/prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html));
ok('外から読まない（http の src・link・@import なし）', !/<(script|link|img)[^>]+(src|href)=["']https?:/i.test(html) && !/@import/.test(html));
ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /color-scheme:light/.test(html));
ok('暗証番号そのものは書かず、ハッシュだけ', /SENSEI_HASH="[0-9a-f]{64}"/.test(html));
ok('sensei.html への入口がない', !/sensei\.html/.test(html));
ok('300KB 以下', Buffer.byteLength(html) < 300 * 1024);

console.log('1 計算（教材のコードを使わずに計算し直す）');
const TP = 2 * Math.PI, R2 = Math.sqrt(2);
const CALC = {
  vm100: 100 * R2,            // コンセント 100V の最大値
  vpp100: 200 * R2,
  va100: 2 * 100 * R2 / Math.PI,
  T50: 1 / 50, T60: 1 / 60, w50: TP * 50, w60: TP * 60,
  f377: 377 / TP, f314: 314 / TP, rms141: 141 / R2, rms200: 200 / R2, avg200: 400 / Math.PI,
  P: (100 * R2) ** 2 / 2 / 100, // 100Ω の電球の交流の平均電力
};
ok('コンセント 100V の最大値 約141V・ピークピーク 約283V・平均値 約90V（画面の文）', Math.round(CALC.vm100) === 141 && Math.round(CALC.vpp100) === 283 && Math.round(CALC.va100) === 90 && /約 141V/.test(html) && /約 283V/.test(html) && /約 90V/.test(html));
ok('50Hz：T＝0.02s・ω≒314（画面の文）', near(CALC.T50, 0.02, 1e-12) && Math.round(CALC.w50) === 314 && /100π ≒ <b>314<\/b>/.test(html));
ok('60Hz：T≒16.7ms・ω≒377（例題・テスト）', near(CALC.T60 * 1000, 16.7, 0.05) && Math.round(CALC.w60) === 377 && /16\.7ms/.test(html) && /約 377 rad\/s/.test(html));
ok('例題1：4ms → 250Hz、377 rad/s → 約60Hz', near(1 / 0.004, 250, 1e-9) && Math.round(CALC.f377) === 60);
ok('例題2：141 sin 314t → 実効値 約100V（99.7）・f 約50Hz（49.97）', near(CALC.rms141, 99.7, 0.05) && near(CALC.f314, 49.97, 0.01) && /141 \/ 1\.414 ≒ <b>100 V<\/b>（99\.7）/.test(html));
ok('例題2⑥：314×0.005≒1.57 rad＝90°', near(314 * 0.005, 1.57, 1e-9) && near(Math.PI / 2, 1.5708, 1e-4));
ok('テスト3：200V の実効値 約141・平均値 約127（まちがいの選択肢）', Math.round(CALC.rms200) === 141 && Math.round(CALC.avg200) === 127);
ok('テスト2：まちがい 188＝π×60、9.5＝60÷2π', Math.round(Math.PI * 60) === 188 && near(60 / TP, 9.55, 0.01));
ok('13枚目：100Ω の電球で交流の平均 100W ＝ 直流 100V の電力', near(CALC.P, 100, 1e-9) && near(100 * 100 / 100, 100, 1e-9));
const w = open();
const { M, HOME } = w.__M;
ok('教材の計算が一致（T・ω・実効値・最大値・平均値・電力）', near(M.T(60), CALC.T60, 1e-12) && near(M.w(50), CALC.w50, 1e-9) && near(M.Vm(100), CALC.vm100, 1e-9) && near(M.Vrms(200), CALC.rms200, 1e-9) && near(M.Vavg(200), CALC.avg200, 1e-9) && near(M.Pac(HOME.Vm, HOME.R), CALC.P, 1e-9));
ok('教材の瞬時値が一致（v＝141 sin 314t、t＝5ms）', near(M.v(141, 50, 0.005), 141, 1e-9) && near(M.v(100, 50, 0.0025), 100 * Math.sin(TP * 50 * 0.0025), 1e-9));

console.log('2 画面の数');
const d = w.document;
w.__hook.set('dc'); ok('01：乾電池は 1.5V', w.__hook.txt.includes('1.5 V'));
w.__hook.set('ac'); ok('01：コンセントは＋−を行き来', w.__hook.txt.includes('行ったり来たり'));
w.__gen.set(90); ok('04：θ＝90° で最大', d.getElementById('genTxt').textContent.includes('最大'));
w.__gen.set(180); ok('04：θ＝180° で 0', d.getElementById('genTxt').textContent.includes('0（磁力線と平行'), d.getElementById('genTxt').textContent);
w.__gen.set(270); ok('04：θ＝270° で 最大・向きは−', /最大/.test(d.getElementById('genTxt').textContent) && /−（マイナス）/.test(d.getElementById('genTxt').textContent));
{ const t = w.__wave(50); ok('07：50Hz → T＝0.02 s・20 ms・0.1 秒に 5 個', t.includes('0.02 s') && t.includes('20 ms') && t.includes('5 個'), t); }
{ const t = w.__wave(60); ok('07：60Hz → 0.0167 s・16.7 ms・6 個', t.includes('0.0167 s') && t.includes('16.7 ms') && t.includes('6 個'), t); }
{ const t = w.__omega(180); ok('08：180° ＝ π rad（3.14）', t.includes('π rad') && t.includes('3.14'), t); }
{ const t = w.__omega(90); ok('08：90° ＝ π/2 rad', t.includes('π/2 rad'), t); }
{ const t = w.__inst.set(5, 141, 50); ok('11：t＝5ms → 90°・v＝141V', t.includes('90°') && t.includes('141 V') && t.includes('314'), t); }
{ const t = w.__inst.set(10, 141, 50); ok('11：t＝10ms → v＝0V', /＝0 V/.test(t), t); }
{ const t = w.__inst.set(15, 141, 50); ok('11：t＝15ms → v＝−141V', t.includes('-141 V'), t); }
{ const t = w.__inst.set(5, 141, 60); ok('11：60Hz で ω≒377', t.includes('377'), t); }
{ const t = w.__phase(45); ok('12：＋45° は進み・π/4', t.includes('進んで') && t.includes('π/4'), t); }
{ const t = w.__phase(-90); ok('12：−90° は遅れ・π/2', t.includes('遅れて') && t.includes('π/2'), t); }
{ const t = w.__phase(0); ok('12：0° は同相', t.includes('同相'), t); }
{ const t = w.__rms(100); ok('13：直流 100V で同じ明るさ（実効値）', t.includes('同じ明るさ') && t.includes('100 W'), t); }
{ const t = w.__rms(141); ok('13：直流 141V は明るすぎる（199W）', t.includes('直流のほうが明るい') && t.includes('199 W'), t); }
{ const t = w.__rms(70); ok('13：直流 70V は暗い', t.includes('直流のほうが暗い'), t); }

console.log('3 確認テストの答え');
const QS = w.__QS;
const ans = (k, i) => QS[k][i].c[QS[k][i].a];
ok('確認テスト1（7問）：20ms の f＝50Hz', ans('ck3', 0) === Math.round(1 / 0.02) + ' Hz');
ok('確認テスト1：60Hz の ω＝約377', ans('ck3', 1) === '約 ' + Math.round(CALC.w60) + ' rad/s');
ok('確認テスト1：Vm＝最大値', ans('ck3', 2) === '最大値');
ok('確認テスト1：100V の最大値 約141', ans('ck3', 3) === '約 ' + Math.round(CALC.vm100) + ' V');
ok('確認テスト1：200V の実効値 約141', ans('ck3', 4) === '約 ' + Math.round(CALC.rms200) + ' V');
ok('確認テスト1：100 sin 314t の f 約50', ans('ck3', 5) === '約 ' + Math.round(CALC.f314) + ' Hz');
ok('確認テスト1：表示は実効値', ans('ck3', 6) === '実効値');
ok('使わないテスト（ck1・ck2）は残っていない', !QS.ck1 && !QS.ck2 && QS.ck3.length === 7 && !d.getElementById('ck1List') && !d.getElementById('ck2List'));
{ const all = [...QS.ck3];
  ok('どの問いも選択肢4つ・重なりなし', all.every(q => q.c.length === 4 && new Set(q.c).size === 4));
  const first = ['ck3'].flatMap(k => [...d.getElementById(k + 'List').querySelectorAll('.card')].map((c, i) => [...c.querySelectorAll('.ch button')].findIndex(b => +b.dataset.i === QS[k][i].a)));
  ok('画面で正解の位置が散らばる', new Set(first).size >= 3, first); }
{ const card = d.getElementById('ck3List').querySelector('.card');
  const wrong = [...card.querySelectorAll('.ch button')].find(b => +b.dataset.i !== QS.ck3[0].a); wrong.click();
  ok('選ぶとすぐ×と正解・解説が出る', card.classList.contains('done') && card.querySelector('.ex').textContent.includes('× 正解は') && card.querySelector('.ex').textContent.includes('0.02'));
  const c2 = d.getElementById('ck3List').querySelectorAll('.card')[1]; c2.querySelector(`.ch button[data-i="${QS.ck3[1].a}"]`).click();
  ok('正解を選ぶと○、点数が数えられる', c2.querySelector('.ex').textContent.includes('○ 正解') && d.getElementById('ck3Score').textContent === '正解 1 / 7'); }

console.log('4 計算練習');
{ const dr = w.__drill;
  // 教材のコードを使わずに答えを出す
  const indep = (k, v) => [
    () => 1000 / v, () => 1000 / v, () => TP * v, () => v / TP, () => v / R2, () => v * R2, () => 2 * v / Math.PI,
    () => v[0] * Math.sin(TP * 50 * v[1] / 1000)][k]();
  let allOk = true, bad = [];
  dr.DR.forEach((t, k) => t.vals.forEach((v, j) => { dr.st[k].vi = j; dr.go(k);
    const a = indep(k, v), p = dr.P();
    if (!near(p.a, a, Math.abs(a) * 1e-9 + 1e-9)) { allOk = false; bad.push([k, j, p.a, a]); }
    const r1 = dr.answer(+a.toPrecision(3)); const r2 = dr.answer(+(a * 1.1 + 1).toPrecision(3));
    if (!r1.includes('○ 正解') || !r2.includes('× もう一度')) { allOk = false; bad.push([k, j, r1.slice(0, 30), r2.slice(0, 30)]); }
  }));
  ok('8種類×6通りの答えが独立計算と一致し、3けたで○・1割ずれで×', allOk, bad);
  ok('瞬時値の問題：t＝15ms（270°）は −141V', near(141 * Math.sin(TP * 50 * 0.015), -141, 1e-9));
  dr.go(0); d.getElementById('drIn').value = ''; d.getElementById('drCheck').click();
  ok('空のまま答え合わせ → 数を入れるように言う', d.getElementById('drRes').textContent.includes('数を入れて'));
  dr.st.forEach(s => { s.vi = 0; }); dr.go(0); const p = dr.P(); d.getElementById('drIn').value = '２０'; d.getElementById('drCheck').click();
  ok('全角の数でも答え合わせできる', d.getElementById('drRes').textContent.includes('○ 正解') && near(p.a, 20, 1e-9));
  ok('まとめに前半の結果が出る（データから数える）', /前半（交流）：確認テスト 1 \/ 7/.test(d.getElementById('endScore').textContent) && /計算練習 \d \/ 8/.test(d.getElementById('endScore').textContent), d.getElementById('endScore').textContent); }

console.log('4b ノートの問題（教材のコードを使わずに答えを出す）');
{ const NB = w.__NB;
  const exp = { r1: [0.02, 1, 100, 400, TP * 100, 628 / TP], r2: [100 / R2, 200 * R2, 2 * 100 * R2 / Math.PI, 377 / TP, 100 * Math.sin(Math.PI / 4), 50 / R2], ou: [TP * 50, 120 * Math.PI / TP, 90, 100 * 100 / 50] };
  const shown = { r1: ['0.02 s', '1 ms', '100 Hz', '400 Hz', '628', '100 Hz'], r2: ['70.7', '283', '90', '60 Hz', '70.7', '35.4'], ou: ['141 sin 314t', '60 Hz', 'π/2', '200 W'] };
  const r = v => Math.abs(v) >= 100 ? Math.round(v) : +v.toPrecision(3);
  Object.keys(exp).forEach(k => exp[k].forEach((v, i) => {
    ok(`${k}-${i + 1}：答え ${r(v)}（画面「${shown[k][i]}」）`, near(NB[k][i].v, v, Math.abs(v) * 1e-9 + 1e-9) && NB[k][i].a.includes(shown[k][i]), [NB[k][i].v, NB[k][i].a]); }));
  ok('応用1：141 と 314 は 100√2 と 2π50 の四捨五入', Math.round(100 * R2) === 141 && Math.round(TP * 50) === 314);
  ok('応用2：16.7 ms', near(1000 / 60, 16.7, 0.05));
  ok('例題1：60Hz → 0.0167 s・377 rad/s（画面）', /T ≒ <b>0\.0167 s<\/b>/.test(html) && /ω ≒ <b>377 rad\/s<\/b>/.test(html) && near(TP * 60, 377, 0.5));
  ok('例題2：314/(2×3.14)＝50、141/1.414≒99.7', near(314 / 6.28, 50, 1e-9) && near(141 / 1.414, 99.7, 0.05)); }

console.log('5 生徒だけで最初から最後まで');
{ const w2 = open(), d2 = w2.document;
  const sl = [...d2.querySelectorAll('.slide')], n = sl.length;
  ok('生徒用は35枚（授業30枚＋宿題5枚）・先生用ページなし・回の切りかえなし', n === 35 && !d2.getElementById('spage') && !d2.getElementById('parts'));
  ok('ページ番号は 1 / 35 から', d2.getElementById('pg').textContent === '1 / 35');
  let k = 0; while (!d2.getElementById('next').disabled && k < 60) { d2.getElementById('next').click(); k++; }
  ok('「次へ」だけで最後のページまで進める', k === n - 1 && sl[n - 1].classList.contains('on') && d2.getElementById('pg').textContent === '35 / 35');
  const h = i => sl[i - 1].querySelector('h2').textContent;
  ok('並び：01 問い1 → 16 確認テスト1 → 17 問い2 → 29 確認テスト2 → 30 まとめ → 31〜35 宿題', h(1).includes('100V') && h(16).startsWith('確認テスト1') && h(17).includes('140V') && h(29).startsWith('確認テスト2') && h(30).startsWith('まとめ') && [31, 32, 33, 34, 35].every(i => h(i).includes('宿題')), [1, 16, 17, 29, 30, 31].map(h));
  ok('右上の段階（29枚＋宿題5枚）と「次：」（30枚）', d2.querySelectorAll('.story').length === 34 && d2.querySelectorAll('.nextq').length === 30);
  ok('右上の章：05 は ③、20 は ④ 複素数、25 は ⑤、30 は ⑥', sl[4].querySelector('.story .now').textContent === '③ 速さと大きさ' && sl[19].querySelector('.story .now').textContent === '④ 複素数' && sl[24].querySelector('.story .now').textContent === '⑤ 回路で使う' && sl[29].querySelector('.story .now').textContent === '⑥ 答え');
  ok('ノートの問題（類題6・6・6、応用4・4、練習6）が出ていて、答えは最初かくれている', ['r1', 'r2', 'f2', 'f1'].every(x => d2.querySelectorAll('#' + x + 'List .nbc').length === 6) && d2.querySelectorAll('#ouList .nbc').length === 4 && d2.querySelectorAll('#f3List .nbc').length === 4 && [...d2.querySelectorAll('.nbc')].every(c => !c.classList.contains('show')));
  { const c = d2.querySelector('#r1List .nbc'); c.click(); ok('ノートの問題をタップすると答えと途中式', c.classList.contains('show') && c.querySelector('.sol').textContent.includes('答え')); c.click(); }
  { const r = d2.getElementById('rei1'), b = d2.querySelector('[data-rei="rei1"]');
    ok('例題は最初は1行も出ていない（4つとも）', d2.querySelectorAll('.rei .ln.on').length === 0 && d2.querySelectorAll('.rei').length === 4);
    b.click(); b.click(); ok('例題：押すたびに1行ずつ', r.querySelectorAll('.ln.on').length === 2);
    for (let i = 0; i < 9; i++) b.click(); ok('例題：全部出ると「全部出ました」', r.querySelectorAll('.ln.on').length === r.querySelectorAll('.ln').length && b.textContent === '全部出ました');
    d2.querySelector('[data-rei0="rei1"]').click(); ok('例題：はじめから', r.querySelectorAll('.ln.on').length === 0); }
  ok('どのページにも番号が順に振ってある（02〜35）', [...d2.querySelectorAll('.slide .no')].map(x => +x.textContent).join() === Array.from({ length: 34 }, (_, i) => i + 2).join());
  ok('例題・類題の名前が通し番号（例題1〜4・類題1〜3）', ['例題1', '例題2', '例題3', '例題4', '類題1', '類題2', '類題3'].every(x => sl.filter(s => s.querySelector('h2').textContent.startsWith(x)).length === 1));
  ok('答えのカードは最初かくれている', [...d2.querySelectorAll('[data-q]')].every(q => !q.classList.contains('show')));
  ok('専門用語にふりがな（周波数・実効値）', /しゅうはすう/.test(d2.body.innerHTML) && /じっこうち/.test(d2.body.innerHTML));
  ok('版の表示', /版 \d{4}-\d{2}-\d{2}[a-z]/.test(d2.getElementById('ver').textContent));
  const v = d2.getElementById('ver'); v.click(); v.click(); v.click();
  ok('版を3回押すと番号の入力欄が出る', d2.getElementById('veil').classList.contains('on') && !!d2.getElementById('pinIn')); }

console.log('6 先生用');
{ const w3 = open({ sensei: true }), d3 = w3.document;
  ok('先生用ページがあり、36枚', !!d3.getElementById('spage') && d3.querySelectorAll('.slide').length === 36);
  ok('先生用：流れの表は 01〜30＋宿題・合計49分（50分に入る）', /合計 49分/.test(d3.getElementById('spage').innerHTML) && d3.querySelectorAll('#spage table')[0].querySelectorAll('tr').length === 32);
  { const mins = [...d3.querySelectorAll('#spage table')[0].querySelectorAll('tr')].slice(1).map(r => +r.children[1].textContent || 0); ok('流れの表の分を足すと49分', mins.reduce((a, b) => a + b, 0) === 49, mins); }
  ok('先生用：ノートの問題の答えの表（例題2＋16問、例題2＋16問）・例題は全部の行が出ている・ノートの答えも出ている', d3.querySelectorAll('#spNote tr').length === 19 && d3.querySelectorAll('#spNote2 tr').length === 19 && d3.querySelectorAll('.rei .ln:not(.on)').length === 0 && [...d3.querySelectorAll('.nbc')].every(c => c.classList.contains('show')));
  ok('確認テストの答えの表（7問・5問）と計算練習の答えの表（8問・8問）', d3.querySelectorAll('#spWork tr').length === 8 && d3.querySelectorAll('#spWork2 tr').length === 6 && d3.querySelectorAll('#spDrill tr').length === 9 && d3.querySelectorAll('#spDrill2 tr').length === 9);
  ok('先生用ページに「第2回」が残っていない', !/第2回|第1回/.test(d3.getElementById('spage').textContent));
  ok('タップの答えが最初から出ている', [...d3.querySelectorAll('[data-q]')].every(q => q.classList.contains('show')));
  ok('テストに正解の印（7＋5問）', d3.querySelectorAll('.sansw').length === 12);
  ok('計算練習に答えが出ている（2つとも）', d3.getElementById('drRes').textContent.includes('先生用：答え') && d3.getElementById('dr2Res').textContent.includes('先生用：答え'));
  ok('後半の表の答えが最初から出ている', d3.getElementById('add0').textContent === '140 V' && d3.querySelector('#fhook').textContent.includes('100 V'));
  const sel = d3.getElementById('sJump'); sel.value = '27'; sel.dispatchEvent(new w3.Event('change'));
  ok('どのページへもすぐ飛べる・名前に番号', d3.querySelectorAll('.slide')[27].classList.contains('on') && sel.options[27].textContent.startsWith('27. 例題4') && d3.getElementById('pg').textContent === '27 / 35', sel.options[27].textContent); }

console.log('8 後半：複素数で交流を計算する（もと regression-fukuso.js。教材のコードを使わずに計算し直す）');
{ const D = Math.PI / 180;
  const Z = Math.sqrt(30 * 30 + 40 * 40), I = 100 / Z;
  ok('回路：|Z|＝50Ω・I＝2A・V_R＝60V・V_L＝80V・θ≒53.1°', Z === 50 && I === 2 && 30 * I === 60 && 40 * I === 80 && near(Math.atan(40 / 30) / D, 53.13, 0.01));
  ok('L＝X_L/2πf≒127mH（先生用の数）', near(40 / (2 * Math.PI * 50) * 1000, 127.3, 0.1) && /約127mH/.test(html));
  ok('掛け算のページはない（50分に入れるため）', !/−5＋j10/.test(html));
  ok('例題1：4＋j3 → 5∠36.9°、20∠60° → 10＋j17.3', Math.hypot(4, 3) === 5 && (Math.atan2(3, 4) / D).toFixed(1) === '36.9' && near(20 * Math.cos(60 * D), 10, 1e-9) && (20 * Math.sin(60 * D)).toFixed(1) === '17.3' && /5∠36\.9°/.test(html) && /10＋j17\.3/.test(html));
  const w = open(), d = w.document, F = w.__F;
  const { M, CIR } = F.M;
  ok('教材の計算が一致（大きさ・角度・極→直交・足し算・掛け算・割り算・矢印の和）',
    M.abs(3, 4) === 5 && near(M.arg(3, 4), Math.atan2(4, 3) / D, 1e-9) && near(M.re(10, 30), 10 * Math.cos(30 * D), 1e-12) && near(M.im(10, 30), 5, 1e-12)
    && M.mul(3, 4, 1, 2).join() === '-5,10' && near(M.div(10, 0, 3, 4)[0], 1.2, 1e-12) && near(M.div(10, 0, 3, 4)[1], -1.6, 1e-12)
    && near(M.sumLen(60, 80, 90), 100, 1e-9) && near(M.sumLen(60, 80, 0), 140, 1e-9) && near(M.sumLen(60, 80, 180), 20, 1e-9));
  ok('教材の回路の数が一致', CIR.Z === 50 && CIR.I === 2 && CIR.VR === 60 && CIR.VL === 80 && near(CIR.th, 53.13, 0.01));
  ok('01：全体のテスターは最初「？」→ タップで 100V', d.querySelector('#fhook').textContent.includes('？ V') && F.hook.reveal().includes('100 V'));
  { const t = F.rot(0); ok('04：差はいつも 90°', t.includes('vL の高さ 113 V') && t.includes('90°'), t); }
  ok('05：0°→140・90°→100・180°→20', F.add(0).includes('140 V') && F.add(180).includes('20 V') && F.add(90).includes('100 V'));
  { const t = F.j(2); ok('07：× j を2回 → −1', t.includes('いまの数：−1') && t.includes('j² ＝ −1'), t); }
  { const t = F.plane(3, 4); ok('08：3＋j4 → 5∠53.1°', t.includes('5∠53.1°'), t); }
  { const t = F.elem(2); ok('15：C は 90° 遅れる・−j80V', t.includes('90° 遅れる') && t.includes('−j80 V'), t); }
  { const t = F.z(40, 1); ok('16：X_L 40 → 30＋j40・50Ω・2A', t.includes('30 ＋ j40') && t.includes('50 Ω') && t.includes('2 A') && t.includes('53.1° 遅れる'), t); }
  // 確認テスト
  const QS = F.QS, ans = (k, i) => QS[k][i].c[QS[k][i].a];
  ok('確認テスト2（5問）：4＋j4・V＝jX_L I・遅れる・10Ω・2A', QS.ck6.length === 5 && ans('ck6', 0) === '4＋j4' && ans('ck6', 1) === 'V＝jX_L I' && ans('ck6', 2).startsWith('90° 遅れる') && ans('ck6', 3) === Math.hypot(6, 8) + ' Ω' && ans('ck6', 4) === 100 / Math.hypot(30, 40) + ' A');
  ok('使わないテスト（ck4・ck5）は残っていない', !QS.ck4 && !QS.ck5 && QS.ck6.every(q => q.c.length === 4 && new Set(q.c).size === 4));
  { const card = d.getElementById('ck6List').querySelector('.card');
    const wrong = [...card.querySelectorAll('.ch button')].find(b => +b.dataset.i !== QS.ck6[0].a); wrong.click();
    ok('確認テスト2：選ぶとすぐ×と正解', card.classList.contains('done') && card.querySelector('.ex').textContent.includes('× 正解は'));
    const c2 = d.getElementById('ck6List').querySelectorAll('.card')[1]; c2.querySelector(`.ch button[data-i="${QS.ck6[1].a}"]`).click();
    ok('確認テスト2の点数は確認テスト2の欄に（確認テスト1は変わらない）', d.getElementById('ck6Score').textContent === '正解 1 / 5' && d.getElementById('ck3Score').textContent === '正解 0 / 7'); }
  // 計算練習
  { const dr = F.drill;
    const indep = (k, v) => [
      () => Math.hypot(v[0], v[1]), () => Math.atan2(v[1], v[0]) / D, () => v[0] * Math.cos(v[1] * D), () => v[0] * Math.sin(v[1] * D),
      () => Math.hypot(v[0] + v[2], v[1] + v[3]), () => v[0] * v[2] - v[1] * v[3], () => Math.hypot(v[0], v[1]), () => v[0] / Math.hypot(v[1], v[2])][k]();
    let allOk = true; const bad = [];
    dr.DR.forEach((t, k) => t.vals.forEach((v, j) => { dr.st[k].vi = j; dr.go(k);
      const a = indep(k, v), p = dr.P();
      if (!near(p.a, a, Math.abs(a) * 1e-9 + 1e-9)) { allOk = false; bad.push([k, j, p.a, a]); }
      const r1 = dr.answer(+a.toPrecision(3)), r2 = dr.answer(+(a * 1.1 + 1).toPrecision(3));
      if (!r1.includes('○ 正解') || !r2.includes('× もう一度')) { allOk = false; bad.push([k, j]); }
    }));
    ok('第2回の計算練習：8種類×6通りが独立計算と一致し、○×も正しい', allOk, bad);
    dr.st.forEach(s => { s.vi = 0; s.res = null; }); dr.go(0); d.getElementById('dr2In').value = '５'; d.getElementById('dr2Check').click();
    ok('計算練習2は計算練習2の欄で答え合わせ（全角も可）', d.getElementById('dr2Res').textContent.includes('○ 正解') && d.getElementById('drRes').textContent.includes('電卓'));
    ok('まとめに後半の結果', /後半（複素数）：確認テスト 1 \/ 5/.test(d.getElementById('endScore2').textContent) && /計算練習 1 \/ 8/.test(d.getElementById('endScore2').textContent), d.getElementById('endScore2').textContent);
    ok('前半の結果は前半の数のまま', /前半（交流）：確認テスト 0 \/ 7/.test(d.getElementById('endScore').textContent), d.getElementById('endScore').textContent); }
  // ノートの問題（教材のコードを使わずに）
  { const NB = F.NB, h = Math.hypot, at = (a, b) => Math.atan2(b, a) / D;
    const exp = { f1: [[5, 53.13], [10, -53.13], [13], [8.660, 5], [0, 5], [-1]], f2: [[10], [10], [50], [50], [6, 2], [200 / Math.hypot(60, 80)]],
      f3: [[36.87], [h(31.4, 2 * Math.PI * 50 * 0.1)], [2, -53.13], [10]] };
    let good = true; const bad = [];
    for (const k of ['f1', 'f2', 'f3']) NB[k].forEach((q, i) => { const e = exp[k][i];
      if (!near(q.v, e[0], 0.01)) { good = false; bad.push([k, i, q.v, e[0]]); }
      if (e.length > 1 && !near(q.v2, e[1], 0.01)) { good = false; bad.push([k, i, 'v2', q.v2, e[1]]); } });
    ok('ノートの問題（類題1・類題2・応用 16問）の答えが独立計算と一致', good && NB.f1.length === 6 && NB.f2.length === 6 && NB.f3.length === 4, bad);
    ok('答えの文字が数と合う（5∠53.1°・−53.1°・13・8.66＋j5・6＋j2・2A・44.4・2∠−53.1°）',
      NB.f1[0].a.includes('53.1') && NB.f1[1].a.includes('−53.1') && NB.f1[2].a === '13' && NB.f1[3].a === '8.66＋j5' && NB.f2[4].a === '6＋j2' && NB.f2[5].a === '100 Ω、2 A' && Math.hypot(60, 80) === 100
      && NB.f3[1].a.includes(h(31.4, 31.4).toFixed(1)) && NB.f3[2].a.includes('2∠−53.1°') && near(Math.atan2(6, 8) / D, 36.87, 0.01));
    ok('後半のノートの問題が画面に出ていて、答えは最初かくれている', d.querySelectorAll('#f1List .nbc').length === 6 && d.querySelectorAll('#f2List .nbc').length === 6 && d.querySelectorAll('#f3List .nbc').length === 4 && [...d.querySelectorAll('#f1List .nbc')].every(c => !c.classList.contains('show')));
    const r = d.getElementById('rei4'), b = d.querySelector('[data-rei="rei4"]');
    b.click(); ok('後半の例題も押すたびに1行ずつ', r.querySelectorAll('.ln.on').length === 1 && d.getElementById('rei1').querySelectorAll('.ln.on').length === 0); }
  ok('後半の専門用語にふりがな（複素数・虚数単位・インピーダンス）', /ふくそすう/.test(d.body.innerHTML) && /きょすうたんい/.test(d.body.innerHTML) && d.querySelectorAll('.slide[data-part="2"] .term').length > 5);
  ok('後半の見た目の決まりが前半に入っていない（.g2 の文字の大きさは第2回だけ）', /\.slide\[data-part="2"\] \.g2 \.q \.d/.test(html) && !/\n\.g2 \.q \.d\{font-size:30px/.test(html));
}


console.log('9 用語の説明（タップで窓）');
{ const w4 = open(), d4 = w4.document, G = w4.__gloss.GLOSS, g = d4.getElementById('gloss');
  const tb = html.slice(html.indexOf('const TERMS=['), html.indexOf('];', html.indexOf('const TERMS=['))); const terms = [...tb.matchAll(/\['([^']+)',/g)].map(m => m[1]);
  ok('TERMS の用語すべてに説明がある（30語）', Object.keys(G).length >= 30 && terms.every(k => G[k]), terms.filter(k => !G[k]));
  ok('説明の出てくる所は 1〜35 枚目', Object.values(G).every(q => q.p.every(n => n >= 1 && n <= 35)));
  ok('最初は窓がとじている', g.hidden);
  const t = d4.querySelector('.slide .term[data-w="実効値"]'); t.click();
  ok('用語をタップすると説明の窓が出る（ひとことで・たとえ・式）', !g.hidden && g.textContent.includes('実効値') && g.textContent.includes('ひとことで') && g.textContent.includes('0.707'));
  g.querySelector('.x').click(); ok('× でとじる', g.hidden);
  d4.getElementById('glossBtn').click(); ok('「用語」で一覧（30語）', !g.hidden && g.querySelectorAll('.gl button').length === Object.keys(G).length);
  g.querySelector('.gl button[data-w="インピーダンス"]').click(); ok('一覧から選ぶと説明（窓はとじない）', !g.hidden && g.textContent.includes('Z＝R＋j'));
  g.querySelector('.pg[data-n="25"]').click(); ok('「25枚目へ」でそのページへ飛び、窓はとじる', d4.getElementById('pg').textContent === '25 / 35' && g.hidden);
  ok('表や整理の中の用語もタップできる（07 の 周期）', !!d4.querySelectorAll('.slide')[6].querySelector('.cmp .term[data-w="周期"]'));
  d4.querySelector('.slide .term[data-w="直流"]').click(); d4.querySelector('.slide h2').click(); ok('ほかの所をタップすると窓がとじる', g.hidden); }
{ const w5 = open({ sensei: true }), d5 = w5.document; d5.getElementById('glossBtn').click(); d5.querySelector('#gloss .gl button[data-w="周期"]').click(); d5.querySelector('#gloss .pg[data-n="5"]').click();
  ok('先生用でも「05枚目へ」で 05 へ飛ぶ', d5.getElementById('pg').textContent === '5 / 35'); }

{ const w6 = open(), d6 = w6.document, M = w6.__more, sl = [...d6.querySelectorAll('.slide')];
  const want = [4,5,6,10,11,12,18,19,20,21,24,25];
  ok('「くわしく」は 12 ページ（04・06・10・11・12・18・20・24・25 ほか）', want.every(n => sl[n-1].querySelector('.more')) && d6.querySelectorAll('.more').length === want.length);
  sl[11].querySelector('.more').click(); const g6 = d6.getElementById('gloss');
  ok('「くわしく」を押すと補足の窓（12 枚目：√2 のわけ）', !g6.hidden && g6.textContent.includes('√2') && g6.textContent.includes('実効値'));
  g6.querySelector('.x').click(); ok('補足の窓も × でとじる', g6.hidden);
  ok('補足にまちがえやすい点（赤）がある', Object.values(M).filter(m => m[1].includes('class="red"')).length >= 10); }
{ const w7 = open(), d7 = w7.document, S = w7.__STEPS, N1 = w7.__NB, N2 = w7.__F.NB, g7 = d7.getElementById('gloss');
  const all = [...['r1','r2','ou'].map(k => [k, N1[k]]), ...['f1','f2','f3'].map(k => [k, N2[k]])];
  ok('類題・応用・練習 32 問すべてに4行の途中式', all.every(([k, L]) => S[k] && S[k].length === L.length && S[k].every(w => w.length === 4)) && all.reduce((a, [, L]) => a + L.length, 0) === 32);
  const num = x => (x.replace(/<[^>]+>/g, '').match(/−?\d+(\.\d+)?/g) || []);
  const bad = all.flatMap(([k, L]) => L.map((q, i) => [k + (i + 1), num(q.a)[0], num(S[k][i][3])]).filter(([, a, w]) => a && !w.includes(a)));
  ok('途中式の④の数が、答えの数と同じ', bad.length === 0, bad);
  const c = d7.querySelector('.nbc[data-k="f2"][data-i="5"]'); c.click();
  ok('類題をタップすると、答えと途中式の窓（4行）', c.classList.contains('show') && !g7.hidden && g7.querySelectorAll('.st4 li').length === 4 && g7.textContent.includes('√10000'));
  c.click(); ok('もう一度タップすると答えも窓もとじる', !c.classList.contains('show') && g7.hidden); }
{ const d8 = open().document, sl = [...d8.querySelectorAll('.slide')];
  ok('整理ページに ✗／○ の赤い強調（07・13・26）', [7,13,26].every(n => sl[n-1].querySelector('.okng .ng') && sl[n-1].querySelector('.okng .okm'))); }
console.log('7 エラー');
setTimeout(() => {
  ok('スクリプトのエラーなし', errors.length === 0, errors);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
}, 200);
