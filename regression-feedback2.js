// フィードバック制御 第2回（玉を浮かせろ.html）の確認スクリプト（jsdom）
//   node regression-feedback2.js 玉を浮かせろ.html
// 玉の動きを教材のコードを使わずに計算し直し、正解で合格・よくあるまちがいで不合格になるか、画面で最後まで進めるかを見る。
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '玉を浮かせろ.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (info !== undefined ? '　→ ' + JSON.stringify(info).slice(0, 300) : '')); } };

// ここで書き直した模型：a = F − 300 − 2.5v、F は 強 650(1−0.003y)・弱 353(1−0.003y)。PLC は0.05秒ごと
function run(ctl) {
  let y = 0, v = 0, u = 0, sw = 0; const tr = [];
  for (let k = 0; k < 2000; k++) {
    const t = k / 100;
    if (k % 5 === 0) { const n = ctl(y); if (n !== u) sw++; u = n; }
    if (k % 10 === 0) tr.push({ t, y });
    const F = u === 2 ? 650 * (1 - 0.003 * y) : u === 1 ? 353 * (1 - 0.003 * y) : 0;
    v += (F - 300 - 2.5 * v) / 100; y += v / 100;
    if (y <= 0) { y = 0; if (v < 0) v = 0; } if (y >= 100) { y = 100; if (v > 0) v = 0; }
  }
  tr.push({ t: 20, y });
  return { tr, sw };
}
const range = (r, t0) => { const ys = r.tr.filter(p => p.t >= t0 - 1e-9).map(p => p.y); return [Math.min(...ys), Math.max(...ys)]; };

(async () => {
  console.log('■0 禁止事項');
  ok('confirm / alert / prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html));
  ok('外のフォント・CDN を読まない', !/<link[^>]+href=["']https?:|@import|<script[^>]+src=/.test(html));
  ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /:root\{color-scheme:light/.test(html));
  ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));

  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message));
  const open = url => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url, virtualConsole: vc }).window;
  const w = open('https://example.org/feedback2/');

  console.log('■1 模型（独立の計算とくらべる）');
  const one = run(y => y < 50 ? 2 : 0), [a1, b1] = range(one, 4);
  ok(`二位置：浮いて 40〜60cm に入る（${a1.toFixed(1)}〜${b1.toFixed(1)}）が、ゆれが 5cm 以上残る`, a1 >= 40 && b1 <= 60 && b1 - a1 >= 5);
  ok(`二位置：風の切りかえが 20回以上（${one.sw}回）`, one.sw >= 20);
  const mine1 = w.eval('(()=>{const S=simulate(PROG1(ANS1));return S.out.map(p=>p.y);})()');
  ok('二位置：教材と独立の計算が同じ動き', mine1.length === one.tr.length && mine1.every((y, k) => Math.abs(y - one.tr[k].y) < 1e-6));
  const three = run(y => y < 45 ? 2 : (y >= 45 && y <= 55) ? 1 : 0), [a3, b3] = range(three, 8);
  ok(`三位置：8秒後から 47〜53cm・ふれ 2cm 以下（${a3.toFixed(1)}〜${b3.toFixed(1)}）`, a3 >= 47 && b3 <= 53 && b3 - a3 <= 2);
  const mine3 = w.eval('(()=>{const S=simulate(PROG3(ANS3));return S.out.map(p=>p.y);})()');
  ok('三位置：教材と独立の計算が同じ動き', mine3.length === three.tr.length && mine3.every((y, k) => Math.abs(y - three.tr[k].y) < 1e-6));
  ok('弱い風は 50cm でちょうど重さとつり合う（353×0.85 ≒ 300）', Math.abs(353 * (1 - 0.003 * 50) - 300) < 0.5);

  console.log('■2 判定は動作で');
  const J = (k, f) => w.eval(`judge(${JSON.stringify(k)}, ${JSON.stringify(f)}).ok`);
  ok('組む1：[< D0 K50] で合格', J('one', { a: 'lt50' }));
  for (const id of ['gt50', 'X0', 'T0']) ok(`組む1：${id} は不合格`, !J('one', { a: id }));
  ok('組む2：≧45 と ≦55 で合格（左右逆でも合格）', J('three', { b: 'ge45', c: 'le55' }) && J('three', { b: 'le55', c: 'ge45' }));
  const opts = ['ge45', 'le55', 'lt45', 'gt55', 'le45'], passSet = [];
  for (const b of opts) for (const c of opts) if (b !== c) {
    const cb = { ge45: y => y >= 45, le55: y => y <= 55, lt45: y => y < 45, gt55: y => y > 55, le45: y => y <= 45 };
    const r = run(y => y < 45 ? 2 : (cb[b](y) && cb[c](y)) ? 1 : 0), [m, M] = range(r, 8), indOk = m >= 47 && M <= 53 && M - m <= 2;
    if (J('three', { b, c }) !== indOk) ok(`組む2 ${b}+${c}：教材と独立の判定が同じ`, false, [m, M]);
    if (indOk) passSet.push([b, c].sort().join('+'));
  }
  ok('組む2：合格は ≧45 と ≦55 の組だけ（別解なし）', [...new Set(passSet)].join() === 'ge45+le55', passSet);

  console.log('■3 画面で最後まで進む');
  const d = w.document, click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })), q = () => d.getElementById('q').textContent;
  ok('はじめはゲーム', /ゲーム/.test(q()) && !!d.getElementById('handGo'));
  click(d.getElementById('handGo'));
  ok('スタートすると「押している間だけ 風」ボタン', !!d.getElementById('blow'));
  w.eval('pressing = true; for(let i=0;i<300;i++) step(S); pressing = false;');
  ok('押している間は玉が上がる', w.eval('S.y') > 20);
  w.eval('finishNow()');
  ok('20秒で終わり、ゾーンの％とフィードバックの説明', /ゾーンの中にいた時間/.test(q()) && /はかる/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  ok('組む1：ラダーに？が1つ', d.querySelectorAll('#lad g.slot').length === 1);
  click(d.querySelector('[data-slot="a"][data-id="gt50"]')); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('組む1：[> D0 K50] は不合格（浮かない）', !!d.querySelector('#q .res.ng') && /浮きません/.test(q()));
  click(d.querySelector('[data-slot="a"][data-id="lt50"]')); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('組む1：[< D0 K50] は合格・二位置動作の説明', !!d.querySelector('#q .res.ok') && /二位置動作/.test(q()));
  click(d.getElementById('sNext'));
  ok('組む2：ラダーに？が2つ', d.querySelectorAll('#lad g.slot').length === 2);
  click(d.querySelector('[data-slot="b"][data-id="ge45"]')); click(d.querySelector('[data-slot="c"][data-id="gt55"]')); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('組む2：≧45 と >55 は不合格', !!d.querySelector('#q .res.ng'));
  click(d.querySelector('[data-slot="c"][data-id="le55"]')); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('組む2：≧45 と ≦55 で合格・三位置動作', !!d.querySelector('#q .res.ok') && /三位置動作/.test(q()));
  click(d.getElementById('sNext'));
  ok('本物：PLC・温度調節器・マイコンの3つ', /温度調節器/.test(q()) && /マイコン/.test(q()) && /比較命令/.test(q()));
  click(d.querySelector('[data-rq="0"]'));
  ok('本物の問：答えると説明と次へ', /正解です/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  for (let i = 0; i < 3; i++) { click(d.querySelector('[data-qa="0"]')); if (d.getElementById('qNext')) click(d.getElementById('qNext')); }
  ok('確かめ3問 → 第2回クリア', /第2回クリア/.test(q()) && /3 \/ 3/.test(q()));

  console.log('■4 先生用の確認ページ（sensei.html）');
  const t = open('https://example.org/feedback2/sensei.html'), tm = t.document.getElementById('main').textContent;
  ok('一覧：流れ・ゲーム・組む1・組む2・本物・確かめの6つ', t.document.querySelectorAll('.row').length === 6, t.document.querySelectorAll('.row').length);
  ok('時間配分・正解・ラダー図が見える', /0〜6/.test(tm) && /40〜45/.test(tm) && /< D0 K50/.test(tm) && /≧ D0 K45/.test(tm) && t.document.querySelectorAll('.row svg').length >= 2 && (tm.match(/正解：/g) || []).length >= 6);
  ok('エラーなし', errs.length === 0, errs);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
