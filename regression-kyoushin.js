// RLC 回路と共振（kyoushin/）の確認スクリプト（jsdom）
//   node regression-kyoushin.js RLC回路と共振.html
// 見るもの：0 禁止事項  1 計算を教材のコードを使わずにやり直して突き合わせる  2 選局ミッション（合う C で受信・ずれた C で受信しない）
//           3 ワークの答え  4 生徒だけで最初から最後まで進める  5 先生用  6 エラー
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || 'RLC回路と共振.html';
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
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/kyoushin/', virtualConsole: vc,
    beforeParse(w) {
      w.confirm = () => false; w.alert = () => { throw new Error('alert は使わない'); }; w.prompt = () => null;
      w.matchMedia = () => ({ matches: false, addEventListener() {} });
      if (opt.sensei) w.sessionStorage.setItem('kyoushin-sensei-on', '1');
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
const TP = 2 * Math.PI;
const CALC = {
  // 05：L＝0.1H、10V
  xl50: TP * 50 * 0.1, xl400: TP * 400 * 0.1, il50: 10 / (TP * 50 * 0.1),
  // 06：C＝10µF
  xc50: 1 / (TP * 50 * 10e-6), xc400: 1 / (TP * 400 * 10e-6), ic400: 10 / (1 / (TP * 400 * 10e-6)),
  // 07・11：f0
  f0: 1 / (TP * Math.sqrt(0.1 * 10e-6)),
  // 10：R＝10Ω、f＝160Hz の電流、50Hz の電流
  i160: 10 / Math.hypot(10, TP * 160 * 0.1 - 1 / (TP * 160 * 10e-6)),
  i50: 10 / Math.hypot(10, TP * 50 * 0.1 - 1 / (TP * 50 * 10e-6)),
  // 13：L＝200µH
  cA: 1 / ((TP * 600e3) ** 2 * 200e-6) * 1e12, cB: 1 / ((TP * 900e3) ** 2 * 200e-6) * 1e12, cC: 1 / ((TP * 1200e3) ** 2 * 200e-6) * 1e12,
};
ok('X_L（50Hz）＝31.4Ω', near(CALC.xl50, 31.42, 0.01), CALC.xl50);
ok('X_C（50Hz）＝318.3Ω', near(CALC.xc50, 318.3, 0.1), CALC.xc50);
ok('f0 ＝ 約159Hz（先生用・画面の文）', near(CALC.f0, 159.15, 0.01) && /約 ?159Hz/.test(html));
ok('共振で X_L＝X_C＝100Ω（先生用の文）', near(TP * CALC.f0 * 0.1, 100, 0.01) && /100Ω/.test(html));
ok('ラジオに合う C：A 約352・B 約156・C 約88 pF（先生用の文）', Math.round(CALC.cA) === 352 && Math.round(CALC.cB) === 156 && Math.round(CALC.cC) === 88 && /約352pF/.test(html) && /約156pF/.test(html) && /約88pF/.test(html), [CALC.cA, CALC.cB, CALC.cC]);
ok('10枚目：約160Hz で 約1A（R＝10Ω）', near(CALC.i160, 1, 0.01), CALC.i160);
const w = open();
const { M, DEMO, RADIO, loud } = w.__M;
ok('教材の X_L・X_C が一致', near(M.XL(50, DEMO.L), CALC.xl50, 1e-9) && near(M.XC(400, DEMO.C), CALC.xc400, 1e-9));
ok('教材の f0 が一致', near(M.f0(DEMO.L, DEMO.C), CALC.f0, 1e-9));
ok('教材の Z が一致', near(DEMO.V / M.Z(10, 160, DEMO.L, DEMO.C), CALC.i160, 1e-9) && near(DEMO.V / M.Z(10, 50, DEMO.L, DEMO.C), CALC.i50, 1e-9));

console.log('2 画面の数');
const d = w.document;
w.__go(4); w.__xl(400);
ok('05：400Hz で じゃま 251.3Ω と表示', d.getElementById('xlTxt').textContent.includes(CALC.xl400.toFixed(1)), d.getElementById('xlTxt').textContent);
w.__xc(400);
ok('06：400Hz で 電流 ' + CALC.ic400.toFixed(3) + 'A と表示', d.getElementById('xcTxt').textContent.includes(CALC.ic400.toFixed(3)), d.getElementById('xcTxt').textContent);
{ const ci = w.__capIn;
  ci.setPh(Math.PI / 2); const a = ci.state().plus; ci.setPh(-Math.PI / 2); const b = ci.state().plus;
  ok('06：コンデンサの中の＋と−が満タンで4つずつ・半周期で入れかわる', a === '++++|−−−−' && b === '−−−−|++++', a + ' / ' + b);
  ci.setPh(Math.PI / 4); const s1 = d.getElementById('capInner').textContent; ci.setPh(3 * Math.PI / 4); const s2 = d.getElementById('capInner').textContent;
  ok('06：充電中・放電中の表示', s1.includes('充電中') && s2.includes('放電中'));
  w.__xc(400); const r4 = ci.state().rate; w.__xc(50); const r05 = ci.state().rate; w.__xc(400);
  ok('06：周波数が高いほど速く出し入れする', r4 > r05 * 7, r05 + ' → ' + r4); }
ok('10：最初は 50Hz・電流 ' + CALC.i50.toFixed(2) + 'A', d.getElementById('resTxt').textContent.includes('50Hz') && d.getElementById('resTxt').textContent.includes(CALC.i50.toFixed(2) + ' A'), d.getElementById('resTxt').textContent);
w.__res.setF(160);
ok('10：160Hz で 約1.00A', d.getElementById('resTxt').textContent.includes('160Hz') && d.getElementById('resTxt').textContent.includes(CALC.i160.toFixed(2) + ' A'), d.getElementById('resTxt').textContent);

console.log('3 選局ミッション（動作で判定）');
const T = w.__tune;
const ld0 = c => (20 / Math.hypot(20, TP * 600e3 * 200e-6 - 1 / (TP * 600e3 * c * 1e-12))).toFixed(2);
const stName = ['A局', 'B局', 'C局'];
ok('最初（250pF）はどの局も受信しない', RADIO.ST.every(s => loud(250, s.f) < RADIO.OK) && T.done.size === 0);
// A 局へ（350 にしてから微調整の ＋2 ボタン）
T.C = 330; ok('330pF では A局は受信しない（' + ld0(330) + '）', !T.done.has(0)); T.C = 350;
d.querySelector('#tuneBtns [data-d="2"]').click();
ok('微調整 ＋2 で 352pF にすると A局だけ受信', T.C === 352 && T.done.has(0) && !T.done.has(1) && !T.done.has(2), [T.C, [...T.done]]);
ok('A局 ✓ と表示', d.getElementById('tc0').textContent.includes('✓'));
// 独立の計算で、合う C は受信・10pF ずれると受信しない
const ld = (Cpf, f) => 20 / Math.hypot(20, TP * f * 200e-6 - 1 / (TP * f * Cpf * 1e-12));
[[352, 600e3], [156, 900e3], [88, 1200e3]].forEach(([c, f], k) => {
  ok(stName[k] + '：' + c + 'pF で受信（' + ld(c, f).toFixed(2) + '）', ld(c, f) >= 0.8 && near(loud(c, f), ld(c, f), 1e-9));
  ok(stName[k] + '：' + (c + 10) + 'pF では受信しない（' + ld(c + 10, f).toFixed(2) + '）', ld(c + 10, f) < 0.8);
});
ok('どの C でも、2局を同時に受信しない', (() => { for (let c = 40; c <= 500; c += 2) if (RADIO.ST.filter(s => loud(c, s.f) >= RADIO.OK).length > 1) return false; return true; })());
T.C = 156; T.C = 88;
ok('3局そろうと「3局とも受信」', T.done.size === 3 && d.getElementById('tuneTxt').textContent.includes('3局とも'));
// 01：ダイヤルの位置で局が聞こえる・間は雑音
const heard = [];
for (let k = 0; k < 7; k++) { w.__hook.set(k); heard.push(d.getElementById('hookTxt').textContent); }
ok('01：ダイヤルで A・B・C が聞こえ、間は雑音', ['A局', 'B局', 'C局'].every(n => heard.some(h => h.includes(n))) && heard.filter(h => h.includes('雑音')).length >= 2, heard);

w.__res.setR(50);
ok('10：R＝50Ω で共振の電流 0.2A', d.getElementById('resTxt').textContent.includes('0.20 A') && d.getElementById('resTxt').textContent.includes('R 50Ω'));
w.__volt(M.f0(DEMO.L, DEMO.C));
ok('08：ちょうどで「たすと 0」', d.getElementById('voltTxt').textContent.includes('0。完全に打ち消し'));
w.__volt(250);
ok('08：250Hz で L のほうが大きい', d.getElementById('voltTxt').textContent.includes('L（青）のほうが大きい'));
w.__wave(60);
ok('04：60Hz の周期 0.0167 秒・0.05 秒で 3 回', d.getElementById('waveTxt').textContent.includes('0.0167') && d.getElementById('waveTxt').textContent.includes('3 回'));
ok('ボタンでなく絵をさわる（黄色い丸がある）', d.querySelectorAll('svg circle[fill="#f2c200"]').length >= 6);

console.log('4 ワーク');
const Q = w.__WORK;
ok('全17問（確認テスト 2・3・3、ワーク 9）', Q.length === 17 && w.__QS.ck1.length === 2 && w.__QS.ck2.length === 3 && w.__QS.ck3.length === 3 && w.__QS.wk.length === 9, Q.length);
ok('正解の位置が全部同じではない（画面で並べ直さない教材なので、偏りを見る）', new Set(Q.map(q => q.a)).size >= 2);
const qa = t => Q.find(q => q.t.includes(t));
ok('50Hz の周期＝0.02 秒', qa('周期は').c[qa('周期は').a] === '0.02 秒' && near(1 / 50, 0.02, 1e-12));
ok('f を2倍 → X_L 2倍、X_C 半分', qa('X_L は？').c[qa('X_L は？').a] === '2倍' && qa('X_C は？').c[qa('X_C は？').a] === '半分');
ok('L を大きく → f0 は低く（計算でも）', qa('L を大きく').c[qa('L を大きく').a] === '低くなる' && M.f0(0.2, 10e-6) < M.f0(0.1, 10e-6));
ok('高い局は C を小さく（計算でも）', qa('高い周波数の局').c[qa('高い周波数の局').a] === '小さくする' && CALC.cC < CALC.cA);
const cards = [...d.querySelectorAll('#wkList .card')];
cards.forEach((c, i) => c.querySelectorAll('.ch button')[w.__QS.wk[i].a].click());
ok('ワーク全部正解すると「正解 9 / 9」と全問正解', d.getElementById('wkScore').textContent === '正解 9 / 9' && d.getElementById('wkAll').textContent.includes('全問正解'));
['ck1', 'ck2', 'ck3'].forEach(k => {
  const cs = [...d.querySelectorAll('#' + k + 'List .card')];
  cs[0].querySelectorAll('.ch button')[(w.__QS[k][0].a + 1) % 4].click();
  cs.slice(1).forEach((c, i) => c.querySelectorAll('.ch button')[w.__QS[k][i + 1].a].click());
  ok(k + '：1問まちがえると × と正解、点が出る', cs[0].querySelector('.ex').textContent.includes('× 正解は') && d.getElementById(k + 'Score').textContent === `正解 ${cs.length - 1} / ${cs.length}`);
});
ok('確認テストは 05・09・14枚目', [4, 8, 13].every(i => d.querySelectorAll('.slide')[i].querySelector('.ckList')));
d.getElementById('wkAgain').click();
cards[0].querySelectorAll('.ch button')[(w.__QS.wk[0].a + 1) % 4].click();
ok('まちがえると × と正解が出る', cards[0].querySelector('.ex').textContent.includes('× 正解は'));

console.log('5 生徒が最初から最後まで');
const slides = [...d.querySelectorAll('.slide')];
ok('生徒用は18枚・先生用ページなし', slides.length === 18 && !d.getElementById('spage'), slides.length);
w.__go(0);
for (let k = 0; k < 20; k++) d.getElementById('next').click();
ok('次へで最後まで進める', d.getElementById('pg').textContent === '18 / 18');
ok('タップの答えは最初かくれている', !d.querySelector('[data-q]').classList.contains('show'));
ok('右上の版の表示', /^版 \d{4}-\d{2}-\d{2}[a-z]$/.test(d.getElementById('ver').textContent));
let n3 = 0; for (let k = 0; k < 3; k++) d.getElementById('ver').click(); n3 = d.getElementById('veil').classList.contains('on');
ok('版の表示を3回押すと番号の入力欄', n3 && !!d.getElementById('pinIn'));

const S = w.__STORY;
ok('流れ：段階の表示と「次：」が15枚ぶん', S.ST.length === 18 && S.NX.length === 18);
ok('流れ：章は①から⑤へ、もどらずに進む', S.ST.filter(x => x >= 0).every((x, i, a) => i === 0 || x >= a[i - 1]) && S.ST[0] === 0 && S.ST[15] === 4);
ok('流れ：段階の表示13枚・「次：」13枚', d.querySelectorAll('.story').length === 16 && d.querySelectorAll('.nextq').length === 16);
ok('流れ：まとめで最初の問いに答える', slides[17].textContent.includes('どうやって1つの局を選ぶ') && slides[17].textContent.includes('答え'));
ok('流れ：前回の発電機・回生ブレーキからつなぐ', slides[2].textContent.includes('回生ブレーキ') && slides[2].textContent.includes('交流'));
console.log('6 先生用');
const ws = open({ sensei: true }), ds = ws.document;
const ss = [...ds.querySelectorAll('.slide')];
ok('先生用ページがあり、19枚', !!ds.getElementById('spage') && ss.length === 19);
ok('確認テストとワークの答えの表（17行）', ds.querySelectorAll('#spWork tr').length === 18);
ok('タップの答えが最初から出ている', [...ds.querySelectorAll('[data-q]')].every(q => q.classList.contains('show')));
ok('ページへ飛べる（選択肢19）', ds.querySelectorAll('#sJump option').length === 19);
ok('確認テストとワークに正解の印（17）', ds.querySelectorAll('.sansw').length === 17);
ok('先生用ページに流れ・ねらい・まちがい・板書', ['ねらい', '流れと時間', 'よくあるまちがい', '板書の例'].every(t => ds.getElementById('spage').textContent.includes(t)));

console.log('7 エラー');
ok('スクリプトのエラーなし', errors.length === 0, errors);

console.log(`\n合格 ${pass} / 不合格 ${fail}`);
process.exit(fail ? 1 : 0);
