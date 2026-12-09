// フィードバック制御 第2回（玉を浮かせろ.html。題材はロボットアーム）の確認スクリプト（jsdom）
//   node regression-feedback2.js 玉を浮かせろ.html（ロボットアーム版）
// 玉の動きを教材のコードを使わずに計算し直し、正解で合格・よくあるまちがいで不合格になるか、画面で最後まで進めるかを見る。
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '玉を浮かせろ.html（ロボットアーム版）';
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
// 組む1：検出部が距離センサ以外なら玉と関係ない数（温度25・明るさ30）、操作部が送風機以外なら風なし
const b1ok = f => { const r = run(y => { const h = f.sen === 'dist' ? y : f.sen === 'temp' ? 25 : 30, e = f.sg === '-' ? 50 - h : 50 + h; return f.act === 'fan' && e > 0 ? 255 : 0; }), [m, M] = range(r, 4); return m >= 40 && M <= 60; };
// 組む2：PID（P8・I6・D3、0.05秒ごと、0〜255 に切る）
const pidRun = B => { let sum = 0, pe = null; return run(y => { const e = 50 - y; sum += e * 0.05; const de = pe == null ? 0 : (e - pe) / 0.05; pe = e; return Math.max(0, Math.min(255, Math.round((B.P ? 8 * e : 0) + (B.I ? 6 * sum : 0) + (B.D ? 3 * de : 0)))); }); };
const b2ok = B => { const r = pidRun(B), [m, M] = range(r, 8); return m >= 49 && M <= 51 && Math.max(...r.tr.map(p => p.y)) <= 55; };

(async () => {
  console.log('■0 禁止事項');
  ok('confirm / alert / prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html));
  ok('外のフォント・CDN を読まない', !/<link[^>]+href=["']https?:|@import|<script[^>]+src=/.test(html));
  ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /:root\{color-scheme:light/.test(html));
  ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));
  ok('ラダー図の段階が残っていない', !/D0 K50|比較接点/.test(html));
  ok('前の版のプログラム空欄・弱い風の調整が残っていない', !/prog1|prog2|data-w=/.test(html));

  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message));
  const open = url => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url, virtualConsole: vc }).window;
  const w = open('https://example.org/feedback2/');

  console.log('■1 模型（独立の計算とくらべる）');
  ok('つり合いの PWM は 138（300×255÷(650×0.85) = 138.5）', w.eval('HOVER') === 138 && Math.abs(300 * 255 / (650 * 0.85) - 138.46) < 0.01);
  const one = run(y => y < 50 ? 255 : 0), [a1, b1] = range(one, 4);
  ok(`オン・オフ：浮いて 40〜60cm に入る（${a1.toFixed(1)}〜${b1.toFixed(1)}）が、ゆれが 5cm 以上残る`, a1 >= 40 && b1 <= 60 && b1 - a1 >= 5);
  ok(`オン・オフ：風の切りかえが 20回以上（${one.sw}回）`, one.sw >= 20);
  const mine1 = w.eval('(()=>{const S=simulate(loop1(ANS1));return S.out.map(p=>p.y);})()');
  ok('オン・オフ：教材と独立の計算が同じ動き', mine1.length === one.tr.length && mine1.every((y, k) => Math.abs(y - one.tr[k].y) < 1e-6));
  const rP = pidRun({ P: 1 }), rPI = pidRun({ P: 1, I: 1 }), rPID = pidRun({ P: 1, I: 1, D: 1 });
  ok(`P だけ：50 に届かず止まる（定常偏差。おわり ${rP.tr.at(-1).y.toFixed(1)}cm）`, rP.tr.at(-1).y < 40 && range(rP, 8)[1] - range(rP, 8)[0] < 0.5);
  ok(`P＋I：50 に届くが 55 をこえて行き過ぎる（いちばん高い ${Math.max(...rPI.tr.map(p => p.y)).toFixed(1)}cm）`, Math.abs(rPI.tr.at(-1).y - 50) < 1 && Math.max(...rPI.tr.map(p => p.y)) > 55);
  ok(`P＋I＋D：行き過ぎ 55 以下ですっと 50（いちばん高い ${Math.max(...rPID.tr.map(p => p.y)).toFixed(1)}cm）`, Math.abs(rPID.tr.at(-1).y - 50) < 0.5 && Math.max(...rPID.tr.map(p => p.y)) <= 55);
  const mine3 = w.eval('(()=>{const S=simulate(loop2({P:true,I:true,D:true}));return S.out.map(p=>p.y);})()');
  ok('PID：教材と独立の計算が同じ動き', mine3.length === rPID.tr.length && mine3.every((y, k) => Math.abs(y - rPID.tr[k].y) < 1e-6));

  console.log('■2 判定は動作で');
  const set1 = []; let same1 = true;
  for (const sg of ['-', '+']) for (const act of ['fan', 'heater', 'led']) for (const sen of ['dist', 'temp', 'light']) {
    const f = { sg, act, sen }, ind = b1ok(f); if (w.eval(`judge1(${JSON.stringify(f)}).ok`) !== ind) same1 = false; if (ind) set1.push(`${sg}${act}${sen}`);
  }
  ok('組む1：18通りすべて教材と独立の判定が同じ', same1);
  ok('組む1：合格は − ・送風機・距離センサだけ（別解なし）', set1.join() === '-fandist', set1);
  const set2 = []; let same2 = true;
  for (let m = 0; m < 8; m++) { const B = { P: !!(m & 1), I: !!(m & 2), D: !!(m & 4) }, ind = b2ok(B); if (w.eval(`judge2(${JSON.stringify(B)}).ok`) !== ind) same2 = false; if (ind) set2.push(m); }
  ok('組む2：8通りすべて教材と独立の判定が同じ', same2);
  ok('組む2：合格は P＋I＋D だけ', set2.join() === '7', set2);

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
  ok('6 ブロック線図の見方：箱・矢印・丸・もどる線と、たどる7段', /ブロック線図/.test(q()) && /もどる線/.test(q()) && /1 \/ 7/.test(q()) && !d.getElementById('sNext').disabled);
  for (let i = 0; i < 6; i++) click(d.getElementById('trNext'));
  ok('6 たどると最後はフィードバック', /7 \/ 7/.test(q()) && /フィードバック/.test(d.querySelector('#q .res').textContent));
  click(d.getElementById('sNext'));
  ok('6 組む1：ブロック線図に？が3つ', d.querySelectorAll('[data-sl]').length === 3 && !!d.querySelector('svg.dia'));
  click(d.getElementById('sGo'));
  ok('6 ？が残ると動かせない', /3 こ残って/.test(q()));
  const pick = (k, v) => { click(d.querySelector(`[data-sl="${k}"]`)); click(d.querySelector(`[data-o="${v}"]`)); };
  pick('sg', '+'); pick('act', 'fan'); pick('sen', 'dist'); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('6 符号＋は不合格（いちばん上までふり上がる）', !!d.querySelector('#q .res.ng') && /ふり上がった/.test(q()));
  pick('sg', '-'); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('6 −・送風機・距離センサで合格・二位置動作の説明', !!d.querySelector('#q .res.ok') && /二位置動作/.test(q()));
  click(d.getElementById('sNext'));
  const goRun = () => { click(d.getElementById('sGo')); w.eval('finishNow()'); }, kpick = v => click(d.querySelector(`[data-k="${v}"]`));
  ok('8 P：式と Kp のボタン', /Kp × ずれ/.test(q()) && d.querySelectorAll('[data-k]').length === 4 && d.getElementById('sNext').disabled);
  for (const v of [4, 8]) { kpick(v); goRun(); }
  ok('8 P：2つでは まだ次へ行けない・表に2列', d.getElementById('sNext').disabled && d.querySelectorAll('.ktab tr:first-child td').length === 2);
  kpick(30); goRun();
  const ind30 = pidRun({ P: 30 }).tr.at(-1).y;
  ok(`8 P：3つで表ができ、Kp30 でも 50 に届かない（独立の計算 ${ind30.toFixed(1)}°）・考えよう`, !d.getElementById('sNext').disabled && /考えよう/.test(q()) && ind30 < 49);
  click(d.querySelector('[data-kq="0"]'));
  ok('8 P：考えようの答えで定常偏差の説明', /定常偏差/.test(q()));
  click(d.getElementById('sNext'));
  kpick(1); goRun();
  ok('9 I：Ki 1 は届かず不合格', !!d.querySelector('#q .res.ng') && /届いていません/.test(q()));
  kpick(12); goRun();
  ok('9 I：Ki 12 は行き過ぎて不合格', !!d.querySelector('#q .res.ng') && /大きすぎ/.test(q()));
  kpick(3); goRun();
  ok('9 I：Ki 3 で合格', !!d.querySelector('#q .res.ok') && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  kpick(0); goRun();
  ok('10 D：Kd 0 は行き過ぎて不合格', !!d.querySelector('#q .res.ng'));
  kpick(10); goRun();
  ok('10 D：Kd 10 も不合格（大きすぎ）', !!d.querySelector('#q .res.ng') && /大きすぎ/.test(q()));
  kpick(3); goRun();
  const ind3 = pidRun({ P: 1, I: 1, D: 1 }), [m3, M3] = range(ind3, 8);
  ok(`10 D：Kd 3 で合格（独立の計算 いちばん高い ${Math.max(...ind3.tr.map(p => p.y)).toFixed(1)}°・${m3.toFixed(1)}〜${M3.toFixed(1)}°）`, !!d.querySelector('#q .res.ok') && Math.max(...ind3.tr.map(p => p.y)) <= 55 && m3 >= 49 && M3 <= 51);
  click(d.querySelector('[data-kq="0"]'));
  ok('10 D：考えようで PID のまとめ', /PID 制御/.test(q()));
  click(d.getElementById('sNext'));
  ok('8 現場の作り方：3つ', /温度調節器/.test(q()) && /PID/.test(q()) && /マイコン/.test(q()));
  click(d.querySelector('[data-rq="1"]'));
  ok('8 まちがえても正解と説明が出て次へ', /正解は/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  ok('12 確認テスト：出席番号から', /出席番号/.test(q()) && !!d.getElementById('tStart'));
  d.getElementById('tno').value = '12'; click(d.getElementById('tStart'));
  ok('12 4けたでないと始まらない', /4けた/.test(d.getElementById('tmsg').textContent));
  d.getElementById('tno').value = '０１０２'; click(d.getElementById('tStart'));
  const TCa = w.eval('TC.map(q=>q.a)');
  ok('12 選択9問・記述3問、正解がア〜エに散らばる', d.querySelectorAll('[data-ta]').length === 36 && d.querySelectorAll('[data-tw]').length === 3 && new Set(TCa).size >= 3);
  let posted = null; w.fetch = async (u, o) => { posted = JSON.parse(o.body); return { json: async () => ({ ok: true }) }; };
  TCa.forEach((a, i) => { if (i < 8) click(d.querySelector(`[data-ta="${i}:${a}"]`)); });
  click(d.querySelector('[data-ta="8:' + ((TCa[8] + 1) % 4) + '"]'));
  const ta = d.querySelector('[data-tw="1"]'); ta.value = 'P はいまのずれ'; ta.dispatchEvent(new w.Event('input'));
  click(d.getElementById('tSubmit'));
  await new Promise(r => setTimeout(r, 50));
  ok('12 提出：受け口へ feedback2・出席番号0102・選択32点・記述が入る', posted && posted.k === 'feedback2' && posted.who === '0102' && posted.data['選択の点'] === '32 / 36' && posted.data['記述2'] === 'P はいまのずれ' && /^× /.test(posted.data['選択9']), posted);
  ok('12 提出後：送信しました・模範解答・選択は押せない', /先生に送信しました/.test(q()) && (q().match(/模範解答/g) || []).length === 3 && d.querySelector('[data-ta]').disabled);

  console.log('■4 先生用の確認ページ（sensei.html）');
  const t = open('https://example.org/feedback2/sensei.html'), tm = t.document.getElementById('main').textContent;
  ok('一覧：流れ・ゲーム・スライド・組む1・P/I/D・現場・確認テストの7つ', t.document.querySelectorAll('.row').length === 7, t.document.querySelectorAll('.row').length);
  ok('時間配分・正解のブロック線図・P/PI/PID の結果が見える', /0〜2/.test(tm) && /30〜45/.test(tm) && t.document.querySelectorAll('.row svg.dia').length >= 1 && /Kp × ずれ/.test(tm) && /定常偏差/.test(tm) && t.document.querySelectorAll('.row table').length === 4 && (tm.match(/正解：/g) || []).length >= 10 && (tm.match(/採点の観点/g) || []).length >= 3);
  ok('エラーなし', errs.length === 0, errs);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
