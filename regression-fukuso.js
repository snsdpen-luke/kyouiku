// 複素数で交流を計算する（fukuso/）の確認スクリプト（jsdom）
//   node regression-fukuso.js 複素数で交流を計算.html
// 見るもの：0 禁止事項  1 計算を教材のコードを使わずにやり直して突き合わせる  2 画面の数（デモ）
//           3 確認テストの答え  4 計算練習（正しい数で○・まちがいで×、全種類・全部の数）  5 生徒だけで最後まで  6 先生用  7 エラー
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '複素数で交流を計算.html';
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
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/fukuso/', virtualConsole: vc,
    beforeParse(w) {
      w.confirm = () => false; w.alert = () => { throw new Error('alert は使わない'); }; w.prompt = () => null;
      w.matchMedia = () => ({ matches: false, addEventListener() {} });
      if (opt.sensei) w.sessionStorage.setItem('fukuso-sensei-on', '1');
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
const D = Math.PI / 180;
// 回路：100V、R 30Ω、X_L 40Ω
const Z = Math.sqrt(30 * 30 + 40 * 40), I = 100 / Z;
ok('回路：|Z|＝50Ω・I＝2A・V_R＝60V・V_L＝80V・θ≒53.1°', Z === 50 && I === 2 && 30 * I === 60 && 40 * I === 80 && near(Math.atan(40 / 30) / D, 53.13, 0.01));
ok('L＝X_L/2πf≒127mH（先生用の数）', near(40 / (2 * Math.PI * 50) * 1000, 127.3, 0.1) && /約127mH/.test(html));
ok('03：最大値 60√2≒85・80√2≒113・100√2≒141', Math.round(60 * Math.SQRT2) === 85 && Math.round(80 * Math.SQRT2) === 113 && Math.round(100 * Math.SQRT2) === 141);
ok('05：ずれ 0°→140、90°→100、180°→20', near(Math.hypot(60 + 80, 0), 140, 1e-9) && near(Math.hypot(60, 80), 100, 1e-9) && near(Math.abs(60 - 80), 20, 1e-9));
ok('例題1：|3＋j4|＝5・角度 53.1°・|6−j8|＝10・10∠30°＝8.66＋j5', Math.hypot(3, 4) === 5 && near(Math.atan2(4, 3) / D, 53.1, 0.05) && Math.hypot(6, 8) === 10 && near(10 * Math.cos(30 * D), 8.66, 0.005) && near(10 * Math.sin(30 * D), 5, 1e-9));
// 掛け算 (3+j4)(1+j2) = 3+j6+j4+j²8 = −5+j10
ok('12①：(3＋j4)(1＋j2)＝−5＋j10', 3 * 1 - 4 * 2 === -5 && 3 * 2 + 4 * 1 === 10 && /−5＋j10/.test(html));
// 10/(3+j4) = 10(3−j4)/25 = 1.2 − j1.6
ok('12④：10÷(3＋j4)＝1.2−j1.6', near(10 * 3 / 25, 1.2, 1e-12) && near(-10 * 4 / 25, -1.6, 1e-12) && /1\.2−j1\.6/.test(html));
ok('テスト3：まちがいの選択肢 1.43＝100÷70、3.33＝100÷30、2.5＝100÷40', near(100 / 70, 1.43, 0.005) && near(100 / 30, 3.33, 0.005) && 100 / 40 === 2.5);
const w = open();
const { M, CIR } = w.__M;
ok('教材の計算が一致（大きさ・角度・極→直交・足し算・掛け算・割り算・矢印の和）',
  M.abs(3, 4) === 5 && near(M.arg(3, 4), Math.atan2(4, 3) / D, 1e-9) && near(M.re(10, 30), 10 * Math.cos(30 * D), 1e-12) && near(M.im(10, 30), 5, 1e-12)
  && M.mul(3, 4, 1, 2).join() === '-5,10' && near(M.div(10, 0, 3, 4)[0], 1.2, 1e-12) && near(M.div(10, 0, 3, 4)[1], -1.6, 1e-12)
  && near(M.sumLen(60, 80, 90), 100, 1e-9) && near(M.sumLen(60, 80, 0), 140, 1e-9) && near(M.sumLen(60, 80, 180), 20, 1e-9));
ok('教材の回路の数が一致', CIR.Z === 50 && CIR.I === 2 && CIR.VR === 60 && CIR.VL === 80 && near(CIR.th, 53.13, 0.01));

console.log('2 画面の数');
const d = w.document;
ok('01：全体のテスターは 100V', w.__hook.reveal().includes('100 V') && d.querySelector('#hook').textContent.includes('100 V'));
{ const t = w.__wav3(0); ok('03：0° では v_R 0・v_L 113・合計 113、最大値 141', t.includes('vR 0 V') && t.includes('113 V（v と同じ）') && t.includes('141 V'), t); }
{ const t = w.__wav3(90); ok('03：90° では v_R 85・v_L 0', t.includes('vR 85 V') && t.includes('vL 0 V'), t); }
{ const t = w.__rot(0); ok('04：0° で v_R の高さ 0・v_L 113・差はいつも 90°', t.includes('vR の高さ 0 V') && t.includes('vL の高さ 113 V') && t.includes('90°'), t); }
ok('05：0°→140・90°→100・180°→20', w.__add(0).includes('140 V') && w.__add(180).includes('20 V') && w.__add(90).includes('100 V'));
ok('05：表に3つとも入る', d.getElementById('add0').textContent === '140 V' && d.getElementById('add90').textContent === '100 V' && d.getElementById('add180').textContent === '20 V');
{ const t = w.__j(2); ok('07：× j を2回 → −1（j²）', t.includes('いまの数：−1') && t.includes('j² ＝ −1'), t); }
{ const t = w.__j(2); ok('07：さらに2回 → 1（4回で1周）', t.includes('いまの数：1'), t); }
{ const t = w.__j(-1); ok('07：× (−j) → −j', t.includes('いまの数：−j'), t); }
{ const t = w.__plane(3, 4); ok('08：3＋j4 → 大きさ 5・53.1°・5∠53.1°', t.includes('3 ＋ j4') && t.includes('＝5') && t.includes('53.1°') && t.includes('5∠53.1°'), t); }
{ const t = w.__plane(4, -3); ok('08：4−j3 → 角度は負（−36.9°）', t.includes('4 − j3') && t.includes('−36.9°'), t); }
{ const t = w.__plane(-2, 0); ok('08：−2 → 180°', t.includes('180°'), t); }
{ const t = w.__csum([3, 1], [1, 3], 1); ok('11：(3＋j1)＋(1＋j3)＝4＋j4', t.includes('＝ 4 ＋ j4'), t); }
{ const t = w.__csum([3, 1], [-2, 1], -1); ok('11：(3＋j1)−(−2＋j1)＝5', /＝ 5$/.test(t.trim()), t); }
{ const t = w.__elem(0); ok('13：R は同じ向き・60V', t.includes('同じ向き') && t.includes('60 V'), t); }
{ const t = w.__elem(1); ok('13：L は 90° 進む・j80V', t.includes('90° 進む') && t.includes('j80 V'), t); }
{ const t = w.__elem(2); ok('13：C は 90° 遅れる・−j80V', t.includes('90° 遅れる') && t.includes('−j80 V'), t); }
{ const t = w.__z(40, 1); ok('14：X_L 40 → 30＋j40・50Ω・2A・60V・80V・53.1° 遅れ', t.includes('30 ＋ j40') && t.includes('50 Ω') && t.includes('2 A') && t.includes('60 V') && t.includes('80 V') && t.includes('53.1° 遅れる'), t); }
{ const t = w.__z(40, -1); ok('14：C にすると 30−j40・進む', t.includes('30 − j40') && t.includes('進む'), t); }
{ const t = w.__z(0, 1); ok('14：X＝0 → R だけ・3.33A', t.includes('3.33 A') && t.includes('ずれなし'), t); }
{ const t = w.__z(80, 1); const z = Math.hypot(30, 80); ok('14：X_L 80 → |Z|≒85.4・I≒1.17A', t.includes(z.toFixed(1) + ' Ω') && t.includes((100 / z).toFixed(2) + ' A'), t); }

console.log('3 確認テストの答え');
const QS = w.__QS;
const ans = (k, i) => QS[k][i].c[QS[k][i].a];
ok('テスト1：30V と 40V（90°）→ 50V', ans('ck1', 0) === Math.hypot(30, 40) + ' V');
ok('テスト1：長さ＝大きさ', ans('ck1', 1).startsWith('大きさ'));
ok('テスト1：同じ速さで回る', ans('ck1', 2).startsWith('同じ速さ'));
ok('テスト2：j²＝−1', ans('ck2', 0) === '−1');
ok('テスト2：|8＋j6|＝10', ans('ck2', 1) === String(Math.hypot(8, 6)));
ok('テスト2：× j は 90° 左回り', ans('ck2', 2).startsWith('90° 左回り'));
ok('テスト2：20∠90°＝j20', ans('ck2', 3) === 'j20' && near(20 * Math.cos(90 * D), 0, 1e-12));
ok('テスト3：足し算 4＋j4', ans('ck3', 0) === '4＋j4');
ok('テスト3：掛け算 20∠90°', ans('ck3', 1) === '20∠90°');
ok('テスト3：コイル V＝jX_L I', ans('ck3', 2) === 'V＝jX_L I');
ok('テスト3：コンデンサは遅れる', ans('ck3', 3).startsWith('90° 遅れる'));
ok('テスト3：|6＋j8|＝10Ω', ans('ck3', 4) === Math.hypot(6, 8) + ' Ω');
ok('テスト3：I＝2A', ans('ck3', 5) === 100 / Math.hypot(30, 40) + ' A');
{ const all = [...QS.ck1, ...QS.ck2, ...QS.ck3];
  ok('どの問いも選択肢4つ・重なりなし・合計13問', all.length === 13 && all.every(q => q.c.length === 4 && new Set(q.c).size === 4));
  const first = ['ck1', 'ck2', 'ck3'].flatMap(k => [...d.getElementById(k + 'List').querySelectorAll('.card')].map((c, i) => [...c.querySelectorAll('.ch button')].findIndex(b => +b.dataset.i === QS[k][i].a)));
  ok('画面で正解の位置が散らばる', new Set(first).size >= 3, first); }
{ const card = d.getElementById('ck2List').querySelector('.card');
  const wrong = [...card.querySelectorAll('.ch button')].find(b => +b.dataset.i !== QS.ck2[0].a); wrong.click();
  ok('選ぶとすぐ×と正解・解説が出る', card.classList.contains('done') && card.querySelector('.ex').textContent.includes('× 正解は') && card.querySelector('.ex').textContent.includes('180°'));
  const c2 = d.getElementById('ck2List').querySelectorAll('.card')[1]; c2.querySelector(`.ch button[data-i="${QS.ck2[1].a}"]`).click();
  ok('正解を選ぶと○、点数が数えられる', c2.querySelector('.ex').textContent.includes('○ 正解') && d.getElementById('ck2Score').textContent === '正解 1 / 4'); }

console.log('4 計算練習');
{ const dr = w.__drill;
  const indep = (k, v) => [
    () => Math.hypot(v[0], v[1]), () => Math.atan2(v[1], v[0]) / D, () => v[0] * Math.cos(v[1] * D), () => v[0] * Math.sin(v[1] * D),
    () => Math.hypot(v[0] + v[2], v[1] + v[3]), () => v[0] * v[2] - v[1] * v[3], () => Math.hypot(v[0], v[1]), () => v[0] / Math.hypot(v[1], v[2])][k]();
  let allOk = true; const bad = [];
  dr.DR.forEach((t, k) => t.vals.forEach((v, j) => { dr.st[k].vi = j; dr.go(k);
    const a = indep(k, v), p = dr.P();
    if (!near(p.a, a, Math.abs(a) * 1e-9 + 1e-9)) { allOk = false; bad.push([k, j, p.a, a]); }
    const r1 = dr.answer(+a.toPrecision(3)); const r2 = dr.answer(+(a * 1.1 + 1).toPrecision(3));
    if (!r1.includes('○ 正解') || !r2.includes('× もう一度')) { allOk = false; bad.push([k, j, r1.slice(0, 30), r2.slice(0, 30)]); }
    if (/NaN|undefined|－|\+-/.test(p.q + p.how)) { allOk = false; bad.push([k, j, 'text', p.how]); }
  }));
  ok('8種類×6通りの答えが独立計算と一致し、3けたで○・1割ずれで×、文にまちがいの記号なし', allOk, bad);
  dr.go(0); d.getElementById('drIn').value = ''; d.getElementById('drCheck').click();
  ok('空のまま答え合わせ → 数を入れるように言う', d.getElementById('drRes').textContent.includes('数を入れて'));
  dr.st.forEach(s => { s.vi = 0; }); dr.go(0); d.getElementById('drIn').value = '５'; d.getElementById('drCheck').click();
  ok('全角の数でも答え合わせできる（|3＋j4|＝５）', d.getElementById('drRes').textContent.includes('○ 正解'));
  dr.st[5].vi = 0; dr.go(5); d.getElementById('drIn').value = '−5'; d.getElementById('drCheck').click();
  ok('マイナスの答え（−5）も入れられる', d.getElementById('drRes').textContent.includes('○ 正解'));
  ok('まとめに今日の結果が出る（データから数える）', /確認テスト 1 \/ 13/.test(d.getElementById('endScore').textContent) && /計算練習 \d \/ 8/.test(d.getElementById('endScore').textContent), d.getElementById('endScore').textContent); }

console.log('5 生徒だけで最初から最後まで');
{ const w2 = open(), d2 = w2.document;
  const n = d2.querySelectorAll('.slide').length;
  ok('生徒用は18枚・先生用ページなし', n === 18 && !d2.getElementById('spage'));
  let k = 0; while (!d2.getElementById('next').disabled && k < 40) { d2.getElementById('next').click(); k++; }
  ok('「次へ」だけで最後のページまで進める', k === n - 1 && d2.querySelectorAll('.slide')[n - 1].classList.contains('on'));
  ok('右上の段階（17枚）と「次：」（17枚）', d2.querySelectorAll('.story').length === 17 && d2.querySelectorAll('.nextq').length === 17);
  ok('答えのカードは最初かくれている', [...d2.querySelectorAll('[data-q]')].every(q => !q.classList.contains('show')));
  ok('05 の表は最初「？」', d2.getElementById('add0').textContent === '？' && d2.getElementById('add180').textContent === '？');
  ok('01 の全体は最初「？」', d2.querySelector('#hook').textContent.includes('？ V'));
  ok('専門用語にふりがな（複素数・虚数単位）', /ふくそすう/.test(d2.body.innerHTML) && /きょすうたんい/.test(d2.body.innerHTML));
  ok('版の表示', /版 \d{4}-\d{2}-\d{2}[a-z]/.test(d2.getElementById('ver').textContent));
  const v = d2.getElementById('ver'); v.click(); v.click(); v.click();
  ok('版を3回押すと番号の入力欄が出る', d2.getElementById('veil').classList.contains('on') && !!d2.getElementById('pinIn')); }

console.log('6 先生用');
{ const w3 = open({ sensei: true }), d3 = w3.document;
  ok('先生用ページがあり、19枚', !!d3.getElementById('spage') && d3.querySelectorAll('.slide').length === 19);
  ok('確認テストの答えの表（13問）と計算練習の答えの表（8問）', d3.querySelectorAll('#spWork tr').length === 14 && d3.querySelectorAll('#spDrill tr').length === 9);
  ok('タップの答えが最初から出ている', [...d3.querySelectorAll('[data-q]')].every(q => q.classList.contains('show')));
  ok('テストに正解の印', d3.querySelectorAll('.sansw').length === 13);
  ok('計算練習に答えが出ている', d3.getElementById('drRes').textContent.includes('先生用：答え'));
  ok('05 の表と 01 の答えが最初から出ている', d3.getElementById('add0').textContent === '140 V' && d3.getElementById('add180').textContent === '20 V');
  const sel = d3.getElementById('sJump'); sel.value = '17'; sel.dispatchEvent(new w3.Event('change'));
  ok('どのページへもすぐ飛べる', d3.querySelectorAll('.slide')[17].classList.contains('on')); }

console.log('7 エラー');
setTimeout(() => {
  ok('スクリプトのエラーなし', errors.length === 0, errors);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
}, 200);
