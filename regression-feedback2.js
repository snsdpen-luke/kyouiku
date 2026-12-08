// フィードバック制御 第2回（玉を浮かせろ.html・マイコンのプログラム版）の確認スクリプト（jsdom）
//   node regression-feedback2.js 玉を浮かせろ.html
// 玉の動きを教材のコードを使わずに計算し直し、正解で合格・よくあるまちがいで不合格になるか、画面で最後まで進めるかを見る。
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '玉を浮かせろ.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (info !== undefined ? '　→ ' + JSON.stringify(info).slice(0, 300) : '')); } };

// ここで書き直した模型：a = 650×(PWM/255)×(1−0.003y) − 300 − 2.5v。マイコンの loop は0.05秒ごと
function run(ctl) {
  let y = 0, v = 0, u = 0, sw = 0; const tr = [];
  for (let k = 0; k < 2000; k++) {
    const t = k / 100;
    if (k % 5 === 0) { const n = ctl(y); if (n !== u) sw++; u = n; }
    if (k % 10 === 0) tr.push({ t, y });
    const F = 650 * u / 255 * (1 - 0.003 * y);
    v += (F - 300 - 2.5 * v) / 100; y += v / 100;
    if (y <= 0) { y = 0; if (v < 0) v = 0; } if (y >= 100) { y = 100; if (v > 0) v = 0; }
  }
  tr.push({ t: 20, y });
  return { tr, sw };
}
const range = (r, t0) => { const ys = r.tr.filter(p => p.t >= t0 - 1e-9).map(p => p.y); return [Math.min(...ys), Math.max(...ys)]; };
const p1ok = f => { const r = run(y => y < f.tg ? f.on : f.off), [m, M] = range(r, 4); return Math.max(...r.tr.map(p => p.y)) >= 1 && m >= 40 && M <= 60; };
const p2ok = w => { const r = run(y => y < 45 ? 255 : y <= 55 ? w : 0), [m, M] = range(r, 8); return m >= 45 && M <= 55 && M - m <= 1; };

(async () => {
  console.log('■0 禁止事項');
  ok('confirm / alert / prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html));
  ok('外のフォント・CDN を読まない', !/<link[^>]+href=["']https?:|@import|<script[^>]+src=/.test(html));
  ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /:root\{color-scheme:light/.test(html));
  ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));
  ok('ラダー図の段階が残っていない', !/D0 K50|比較接点/.test(html));

  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message));
  const open = url => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url, virtualConsole: vc }).window;
  const w = open('https://example.org/feedback2/');

  console.log('■1 模型（独立の計算とくらべる）');
  ok('つり合いの PWM は 138（300×255÷(650×0.85) = 138.5）', w.eval('HOVER') === 138 && Math.abs(300 * 255 / (650 * 0.85) - 138.46) < 0.01);
  const one = run(y => y < 50 ? 255 : 0), [a1, b1] = range(one, 4);
  ok(`オン・オフ：浮いて 40〜60cm に入る（${a1.toFixed(1)}〜${b1.toFixed(1)}）が、ゆれが 5cm 以上残る`, a1 >= 40 && b1 <= 60 && b1 - a1 >= 5);
  ok(`オン・オフ：風の切りかえが 20回以上（${one.sw}回）`, one.sw >= 20);
  const mine1 = w.eval('(()=>{const S=simulate(prog1(ANS1));return S.out.map(p=>p.y);})()');
  ok('オン・オフ：教材と独立の計算が同じ動き', mine1.length === one.tr.length && mine1.every((y, k) => Math.abs(y - one.tr[k].y) < 1e-6));
  const three = run(y => y < 45 ? 255 : y <= 55 ? 139 : 0), [a3, b3] = range(three, 8);
  ok(`3段（弱139）：8秒後から 45〜55cm・ふれ 1cm 以下（${a3.toFixed(1)}〜${b3.toFixed(1)}）`, a3 >= 45 && b3 <= 55 && b3 - a3 <= 1);
  const mine3 = w.eval('(()=>{const S=simulate(prog2(139));return S.out.map(p=>p.y);})()');
  ok('3段：教材と独立の計算が同じ動き', mine3.length === three.tr.length && mine3.every((y, k) => Math.abs(y - three.tr[k].y) < 1e-6));

  console.log('■2 判定は動作で');
  const OPT = { tg: [30, 50, 70], on: [0, 128, 255], off: [0, 128, 255] }, set1 = [];
  let same1 = true;
  for (const tg of OPT.tg) for (const on of OPT.on) for (const off of OPT.off) {
    const f = { tg, on, off }, mine = w.eval(`judge1(${JSON.stringify(f)}).ok`), ind = p1ok(f);
    if (mine !== ind) same1 = false; if (ind) set1.push(`${tg}/${on}/${off}`);
  }
  ok('プログラム1：27通りすべて教材と独立の判定が同じ', same1);
  ok('プログラム1：正解 50/255/0 は合格', set1.includes('50/255/0'), set1);
  ok('プログラム1：目標30・70 はどれも不合格', set1.every(s => s.startsWith('50/')), set1);
  ok('プログラム1：低いときに 0 や 128 は不合格（浮かない・上がらない）', set1.every(s => s.split('/')[1] === '255'), set1);
  const set2 = []; let same2 = true;
  for (let x = 0; x <= 255; x++) { const ind = p2ok(x); if (w.eval(`judge2(${x}).ok`) !== ind) same2 = false; if (ind) set2.push(x); }
  ok('調整：0〜255 すべて教材と独立の判定が同じ', same2);
  ok(`調整：合格は 139 をふくむ数個のつながった範囲（${set2.join(',')}）`, set2.includes(139) && set2.length >= 2 && set2.length <= 8 && set2[set2.length - 1] - set2[0] === set2.length - 1, set2);
  ok('調整：はじめの 200 は不合格', !set2.includes(200));
  ok('調整：200 は「下げる」、100 は「上げる」のヒント', /下げて/.test(w.eval('judge2(200).msg')) && /上げて/.test(w.eval('judge2(100).msg')));

  console.log('■3 画面で最後まで進む');
  const d = w.document, click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })), q = () => d.getElementById('q').textContent;
  ok('はじめはゲーム', /ゲーム/.test(q()) && !!d.getElementById('handGo'));
  click(d.getElementById('handGo'));
  ok('スタートすると「押している間だけ 風」ボタン', !!d.getElementById('blow'));
  w.eval('pressing = true; for(let i=0;i<300;i++) step(S); pressing = false;');
  ok('押している間は玉が上がる', w.eval('S.y') > 20);
  w.eval('finishNow()');
  ok('20秒で終わり、ゾーンの％', /ゾーンの中にいた時間/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  ok('2 現場：マイコン・温度調節器・PLC', /マイコン/.test(q()) && /温度調節器/.test(q()) && /PLC/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  ok('3 5ステップ：仕様→センサ→動かす部品→プログラム→調整', /仕様[\s\S]*センサ[\s\S]*動かす部品[\s\S]*プログラム[\s\S]*調整/.test(q()));
  click(d.getElementById('sNext'));
  ok('4 部品：えらぶまで次へは押せない', d.getElementById('sNext').disabled);
  click(d.querySelector('[data-ps="s"][data-v="temp"]')); click(d.querySelector('[data-ps="a"][data-v="fan"]'));
  ok('4 部品：えらぶと正解（距離センサ・送風機）と PWM の説明', !!d.querySelector('[data-v="dist"].ok') && /PWM/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  ok('5 loop：読む・くらべる・出す', /読む/.test(q()) && /くらべる/.test(q()) && /出す/.test(q()));
  click(d.getElementById('sNext'));
  ok('6 プログラム1：空欄3つ', d.querySelectorAll('[data-bl]').length === 3);
  click(d.getElementById('sGo'));
  ok('6 空欄が残ると書きこめない', /3 こ残って/.test(q()));
  const pick = (k, v) => { click(d.querySelector(`[data-bl="${k}"]`)); click(d.querySelector(`[data-o="${v}"]`)); };
  pick('tg', 70); pick('on', 255); pick('off', 0); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('6 目標70 は不合格（上がりすぎ）', !!d.querySelector('#q .res.ng'));
  pick('tg', 50); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('6 50/255/0 で合格・オン・オフ制御の説明', !!d.querySelector('#q .res.ok') && /二位置動作/.test(q()));
  click(d.getElementById('sNext'));
  ok('7 調整：はじめは 200', d.getElementById('wv').textContent === '200');
  click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('7 200 は不合格・下げるヒント', !!d.querySelector('#q .res.ng') && /下げて/.test(q()));
  for (let i = 0; i < 6; i++) click(d.querySelector('[data-w="-10"]'));
  click(d.querySelector('[data-w="-1"]'));
  ok('7 ボタンで 139 にできる', d.getElementById('wv').textContent === '139');
  click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('7 139 で合格・三位置動作と調整（チューニング）', !!d.querySelector('#q .res.ok') && /三位置動作/.test(q()) && /チューニング/.test(q()));
  click(d.getElementById('sNext'));
  ok('8 現場の作り方：3つ', /温度調節器/.test(q()) && /PID/.test(q()) && /マイコン/.test(q()));
  click(d.querySelector('[data-rq="1"]'));
  ok('8 まちがえても正解と説明が出て次へ', /正解は/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  for (let i = 0; i < 3; i++) { click(d.querySelector('[data-qa="0"]')); if (d.getElementById('qNext')) click(d.getElementById('qNext')); }
  ok('9 確かめ3問 → 第2回クリア', /第2回クリア/.test(q()) && /3 \/ 3/.test(q()));

  console.log('■4 先生用の確認ページ（sensei.html）');
  const t = open('https://example.org/feedback2/sensei.html'), tm = t.document.getElementById('main').textContent;
  ok('一覧：流れ・ゲーム・スライド・プログラム1・調整・現場・確かめの7つ', t.document.querySelectorAll('.row').length === 7, t.document.querySelectorAll('.row').length);
  ok('時間配分・正解のコード・調整の合格の数が見える', /0〜5/.test(tm) && /41〜45/.test(tm) && /fan\(255\)/.test(tm) && tm.includes(set2.join('・')) && (tm.match(/正解：/g) || []).length >= 5);
  ok('エラーなし', errs.length === 0, errs);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
