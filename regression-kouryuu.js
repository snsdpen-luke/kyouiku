// 交流の基本（kouryuu/）の確認スクリプト（jsdom）
//   node regression-kouryuu.js 交流の基本.html
// 見るもの：0 禁止事項  1 計算を教材のコードを使わずにやり直して突き合わせる  2 画面の数（デモ）
//           3 確認テストの答え  4 計算練習（正しい数で○・まちがいで×、全種類・全部の数）  5 生徒だけで最後まで  6 先生用  7 エラー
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
ok('テスト1：交流＝向きと大きさが周期的に変わる', ans('ck1', 0).startsWith('向きと大きさ'));
ok('テスト1：最大＝直角に横切る', ans('ck1', 1).includes('直角'));
ok('テスト1：交流の理由＝変圧器', ans('ck1', 2).includes('変圧器'));
ok('テスト2：100Hz の T＝0.01秒', ans('ck2', 0) === (1 / 100) + ' 秒');
ok('テスト2：20ms の f＝50Hz', ans('ck2', 1) === Math.round(1 / 0.02) + ' Hz');
ok('テスト2：60Hz の ω＝約377', ans('ck2', 2) === '約 ' + Math.round(CALC.w60) + ' rad/s');
ok('テスト2：180°＝π', ans('ck2', 3) === 'π rad');
ok('テスト3：Vm＝最大値', ans('ck3', 0) === '最大値');
ok('テスト3：100V の最大値 約141', ans('ck3', 1) === '約 ' + Math.round(CALC.vm100) + ' V');
ok('テスト3：200V の実効値 約141', ans('ck3', 2) === '約 ' + Math.round(CALC.rms200) + ' V');
ok('テスト3：100 sin 314t の f 約50', ans('ck3', 3) === '約 ' + Math.round(CALC.f314) + ' Hz');
ok('テスト3：表示は実効値', ans('ck3', 4) === '実効値');
{ const all = [...QS.ck1, ...QS.ck2, ...QS.ck3];
  ok('どの問いも選択肢4つ・重なりなし', all.every(q => q.c.length === 4 && new Set(q.c).size === 4));
  const first = ['ck1', 'ck2', 'ck3'].flatMap(k => [...d.getElementById(k + 'List').querySelectorAll('.card')].map((c, i) => [...c.querySelectorAll('.ch button')].findIndex(b => +b.dataset.i === QS[k][i].a)));
  ok('画面で正解の位置が散らばる（1か所に3割以下ではない偏りなし）', new Set(first).size >= 3, first); }
{ const card = d.getElementById('ck2List').querySelector('.card');
  const wrong = [...card.querySelectorAll('.ch button')].find(b => +b.dataset.i !== QS.ck2[0].a); wrong.click();
  ok('選ぶとすぐ×と正解・解説が出る', card.classList.contains('done') && card.querySelector('.ex').textContent.includes('× 正解は') && card.querySelector('.ex').textContent.includes('0.01'));
  const c2 = d.getElementById('ck2List').querySelectorAll('.card')[1]; c2.querySelector(`.ch button[data-i="${QS.ck2[1].a}"]`).click();
  ok('正解を選ぶと○、点数が数えられる', c2.querySelector('.ex').textContent.includes('○ 正解') && d.getElementById('ck2Score').textContent === '正解 1 / 4'); }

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
  ok('まとめに今日の結果が出る（データから数える）', /確認テスト 1 \/ 12/.test(d.getElementById('endScore').textContent) && /計算練習 \d \/ 8/.test(d.getElementById('endScore').textContent), d.getElementById('endScore').textContent); }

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
  const n = d2.querySelectorAll('.slide').length;
  ok('生徒用は22枚・先生用ページなし', n === 22 && !d2.getElementById('spage'));
  let k = 0; while (!d2.getElementById('next').disabled && k < 40) { d2.getElementById('next').click(); k++; }
  ok('「次へ」だけで最後のページまで進める', k === n - 1 && d2.querySelectorAll('.slide')[n - 1].classList.contains('on'));
  ok('右上の段階（21枚）と「次：」（21枚）', d2.querySelectorAll('.story').length === 21 && d2.querySelectorAll('.nextq').length === 21);
  ok('ノートの問題（類題6・6、応用4）が出ていて、答えは最初かくれている', d2.querySelectorAll('#r1List .nbc').length === 6 && d2.querySelectorAll('#r2List .nbc').length === 6 && d2.querySelectorAll('#ouList .nbc').length === 4 && [...d2.querySelectorAll('.nbc')].every(c => !c.classList.contains('show')));
  { const c = d2.querySelector('#r1List .nbc'); c.click(); ok('ノートの問題をタップすると答えと途中式', c.classList.contains('show') && c.querySelector('.sol').textContent.includes('答え')); c.click(); }
  { const r = d2.getElementById('rei1'), b = d2.querySelector('[data-rei="rei1"]');
    ok('例題は最初は1行も出ていない', r.querySelectorAll('.ln.on').length === 0);
    b.click(); b.click(); ok('例題：押すたびに1行ずつ', r.querySelectorAll('.ln.on').length === 2);
    for (let i = 0; i < 9; i++) b.click(); ok('例題：全部出ると「全部出ました」', r.querySelectorAll('.ln.on').length === r.querySelectorAll('.ln').length && b.textContent === '全部出ました');
    d2.querySelector('[data-rei0="rei1"]').click(); ok('例題：はじめから', r.querySelectorAll('.ln.on').length === 0); }
  ok('どのページにも番号が順に振ってある', [...d2.querySelectorAll('.slide .no')].map(x => +x.textContent).join() === Array.from({ length: 21 }, (_, i) => i + 2).join());
  ok('答えのカードは最初かくれている', [...d2.querySelectorAll('[data-q]')].every(q => !q.classList.contains('show')));
  ok('専門用語にふりがな（周波数・実効値）', /しゅうはすう/.test(d2.body.innerHTML) && /じっこうち/.test(d2.body.innerHTML));
  ok('版の表示', /版 \d{4}-\d{2}-\d{2}[a-z]/.test(d2.getElementById('ver').textContent));
  // 右上の版を3回で番号の入力欄
  const v = d2.getElementById('ver'); v.click(); v.click(); v.click();
  ok('版を3回押すと番号の入力欄が出る', d2.getElementById('veil').classList.contains('on') && !!d2.getElementById('pinIn')); }

console.log('6 先生用');
{ const w3 = open({ sensei: true }), d3 = w3.document;
  ok('先生用ページがあり、23枚', !!d3.getElementById('spage') && d3.querySelectorAll('.slide').length === 23);
  ok('先生用：ノートの問題の答えの表（例題2＋16問）・例題は全部の行が出ている・ノートの答えも出ている', d3.querySelectorAll('#spNote tr').length === 19 && d3.querySelectorAll('.rei .ln:not(.on)').length === 0 && [...d3.querySelectorAll('.nbc')].every(c => c.classList.contains('show')));
  ok('確認テストの答えの表（12問）と計算練習の答えの表（8問）', d3.querySelectorAll('#spWork tr').length === 13 && d3.querySelectorAll('#spDrill tr').length === 9);
  ok('タップの答えが最初から出ている', [...d3.querySelectorAll('[data-q]')].every(q => q.classList.contains('show')));
  ok('テストに正解の印', d3.querySelectorAll('.sansw').length === 12);
  ok('計算練習に答えが出ている', d3.getElementById('drRes').textContent.includes('先生用：答え'));
  const sel = d3.getElementById('sJump'); sel.value = '21'; sel.dispatchEvent(new w3.Event('change'));
  ok('どのページへもすぐ飛べる', d3.querySelectorAll('.slide')[21].classList.contains('on')); }

console.log('7 エラー');
setTimeout(() => {
  ok('スクリプトのエラーなし', errors.length === 0, errors);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
}, 200);
