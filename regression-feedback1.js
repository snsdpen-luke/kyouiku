// フィードバック制御 第1回（ドローンでフィードバック1.html）の確認スクリプト（jsdom）
//   node regression-feedback1.js ドローンでフィードバック1.html
// 動きの模型を教材のコードを使わずに計算し直し、正解で合格・よくあるまちがいで不合格になるか、画面で最後まで進めるかを見る。
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || 'ドローンでフィードバック1.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (info !== undefined ? '　→ ' + JSON.stringify(info).slice(0, 300) : '')); } };

// ここで書き直した模型：a = 0.8(u − w − 突風) − 4v。一定の力なら、上がる速さは 0.2(u − w) に落ち着く
function fly(ctrl, w, dur, gust) {
  let h = 0, v = 0; const tr = [];
  for (let k = 0; k <= Math.round(dur * 10); k++) {
    const t = k / 10, u = ctrl(t, h); tr.push({ t, h });
    for (let i = 0; i < 10; i++) { const tt = t + i / 100, g = gust && tt >= gust[0] - 1e-9 && tt < gust[1] - 1e-9 ? gust[2] : 0;
      v += (0.8 * (u - w - g) - 4 * v) / 100; h += v / 100; if (h <= 0) { h = 0; if (v < 0) v = 0; } if (h > 30) { h = 30; v = 0; } }
  }
  return tr;
}
const CALC = {
  // 一定の力 16（重さ 10）で T 秒上がり、そのあとつり合う力 10：最後の高さは 0.2×6×T = 1.2T（惰性の分 = 速さ×0.25 秒も含めてちょうど）
  seqFinal: T => 1.2 * T,
};

(async () => {
  console.log('■0 禁止事項');
  ok('confirm / alert / prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html));
  ok('外のフォント・CDN を読まない', !/<link[^>]+href=["']https?:|@import|<script[^>]+src=/.test(html));
  ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /:root\{color-scheme:light/.test(html));
  ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));

  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message));
  const open = url => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url, virtualConsole: vc }).window;
  const w = open('https://example.org/feedback1/');

  console.log('■1 動きの模型（独立の計算とくらべる）');
  for (const T of [2, 3, 4, 5, 6]) {
    const mine = w.eval(`judgeSeq(${T}).h`), ind = fly(t => t < T - 1e-9 ? 16 : 10, 10, 10);
    ok(`シーケンス ${T}秒：最後の高さ ${CALC.seqFinal(T).toFixed(1)}m（教材 ${mine.toFixed(2)}・独立 ${ind[ind.length - 1].h.toFixed(2)}）`, Math.abs(mine - CALC.seqFinal(T)) < 0.05 && Math.abs(ind[ind.length - 1].h - mine) < 0.02);
  }
  ok('シーケンスで合格するのは 4秒だけ', [2, 3, 4, 5, 6].filter(T => w.eval(`judgeSeq(${T}).ok`)).join() === '4');
  const heavy = fly(t => t < 4 ? 16 : 10, 13, 12);
  ok('重い荷物：5m に届かず（最高 2.4m くらい）、そのあと地面までもどる', Math.max(...heavy.map(x => x.h)) < 3 && heavy[heavy.length - 1].h < 0.01);
  const yo = w.eval('YOSOU');
  ok('予想の正解は「届かず、下がっていく」', /届かず/.test(yo.o[yo.a]) && /下がって/.test(yo.o[yo.a]));
  const fb = fly((t, h) => h < 5 ? 18 : 6, 13, 16, [9, 11, 4]);
  const after = fb.filter(x => x.t >= 7);
  ok('フィードバック（独立）：7秒以降、突風があっても 4.4〜5.6m', after.every(x => x.h >= 4.4 && x.h <= 5.6), [Math.min(...after.map(x => x.h)), Math.max(...after.map(x => x.h))]);
  const mineFb = w.eval('simulate({mode:"fb",slots:ANS,rule:RULE_ANS,w:13,gust:GUST,target:5},16)');
  ok('フィードバック：教材と独立の計算が同じ動き', mineFb.length === fb.length && mineFb.every((x, k) => Math.abs(x.h - fb[k].h) < 1e-6));

  console.log('■2 判定は動作で（正解で合格・よくあるまちがいで不合格）');
  const J = (sl, ru) => w.eval(`judgeFb(${JSON.stringify(sl)}, ${JSON.stringify(ru)})`);
  const A = { u: 'prop', p: 'drone', s: 'sensor' }, RA = { lo: '強', hi: '弱' };
  ok('正解の組み方で合格', J(A, RA).ok);
  const bad = [
    [{ ...A, s: 'timer' }, RA, 'up', '検出部にタイマ（高さが分からない）→ 空へ'],
    [{ ...A, s: 'box' }, RA, 'up', '検出部に荷物 → 空へ'],
    [{ ...A, u: 'timer' }, RA, 'ground', '操作部にタイマ → 上がれない'],
    [{ ...A, p: 'box' }, RA, 'ground', '制御対象に荷物 → 上がれない'],
    [{ u: 'sensor', p: 'drone', s: 'prop' }, RA, 'ground', 'プロペラとセンサを入れかえ → 上がれない'],
    [A, { lo: '弱', hi: '強' }, 'ground', '逆（低い→弱）→ 上がれない'],
    [A, { lo: '強', hi: '強' }, 'up', '両方 強 → 空へ'],
    [A, { lo: '弱', hi: '弱' }, 'ground', '両方 弱 → 上がれない'],
  ];
  bad.forEach(([sl, ru, why, nm]) => { const r = J(sl, ru); ok(`${nm}：不合格・理由が出る`, !r.ok && r.why === why && r.msg.length > 10, r.why); });

  console.log('■3 ゲーム：アイスを守れ（独立の計算）');
  const iceSim = pressOn => { let T = -18, melt = 0; for (let k = 0; k < 600; k++) { const t = k * 0.05, d = [[7, 9], [15, 17], [22, 24]].some(([a, b]) => t >= a - 1e-9 && t < b - 1e-9), on = pressOn(t, T);
    T += (0.03 * (25 - T) + (d ? 3 : 0) - (on ? 2.6 : 0)) * 0.05; if (T > -14) melt = Math.min(100, melt + (T + 14) * 2 * 0.05); } return { T, melt }; };
  ok('何もしないと、アイスは全部とける', iceSim(() => false).melt >= 100);
  ok('温度を見て −18℃ より上なら冷やす（人のフィードバック）と、とけない', iceSim((t, T) => T > -18).melt === 0);
  ok('ずっと冷やしっぱなしだと、−22℃ より冷えすぎる', iceSim(() => true).T < -22);
  const g = w.eval('(()=>{const S=iceNew(); for(let k=0;k<600;k++){ S.on = S.T > -18; iceStep(S);} return S;})()');
  ok('教材の計算でも、人のフィードバックで守れる（とけ 0%・ちょうどよい時間 90% 以上）', g.melt === 0 && g.good / 30 > 0.9, g);

  console.log('■4 画面で最後まで進む');
  const d = w.document, click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const q = () => d.getElementById('q').textContent;
  const finish = () => w.eval('(()=>{ if (STAGES[stage-1].k==="ice"){ while(IR.t < 30-1e-9) iceStep(IR); stop(); const f=runEnd.f; runEnd=null; f(); } else { while(R.t < runEnd.dur-1e-9) step(R); stop(); const f=runEnd.f; runEnd=null; f(); } })()');
  ok('はじめはゲーム「アイスを守れ」', /ゲーム/.test(q()) && /アイスを守れ/.test(q()) && !d.getElementById('sNext').disabled === false);
  click(d.getElementById('iceGo'));
  ok('スタートすると「冷やす」ボタンが出る', !!d.getElementById('iceBtn'));
  click(d.getElementById('iceBtn')); ok('押すと冷やす（オン）になる', w.eval('IR.on') === true);
  finish();
  ok('30秒で終わり、フィードバックの説明と「次へ」', /フィードバック制御/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  ok('組む1：シーケンス', /組む 1 \/ 4/.test(q()));
  click(d.querySelector('[data-sec="3"]')); click(d.getElementById('sGo')); finish();
  ok('3秒 → 不合格（低い）', !!d.querySelector('#q .res.ng') && /低い/.test(q()));
  click(d.querySelector('[data-sec="4"]')); click(d.getElementById('sGo')); finish();
  ok('4秒 → 合格', !!d.querySelector('#q .res.ok'));
  click(d.getElementById('sNext'));
  click(d.querySelector('[data-yo="1"]')); finish();
  ok('組む2：予想を選ぶと飛んで、外乱の説明', /外乱/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  ok('組む3：？が3つ', d.querySelectorAll('#loop g.slot').length === 3);
  for (const [id, p] of Object.entries(A)) { click(d.querySelector(`#loop g.slot[data-slot="${id}"]`)); click(d.querySelector(`[data-part="${p}"]`)); }
  click(d.getElementById('sGo')); finish();
  ok('組む3：正解を置くと合格', !!d.querySelector('#q .res.ok'), q().slice(0, 200));
  click(d.getElementById('sNext'));
  click(d.querySelector('[data-rule="lo"][data-v="弱"]')); click(d.querySelector('[data-rule="hi"][data-v="強"]')); click(d.getElementById('sGo')); finish();
  ok('組む4：逆にすると不合格', !!d.querySelector('#q .res.ng'));
  click(d.querySelector('[data-rule="lo"][data-v="強"]')); click(d.querySelector('[data-rule="hi"][data-v="弱"]')); click(d.getElementById('sGo')); finish();
  ok('組む4：低い→強・高い→弱で合格', !!d.querySelector('#q .res.ok'));
  click(d.getElementById('sNext'));
  for (let i = 0; i < 3; i++) { click(d.querySelector('[data-qa="0"]')); if (d.getElementById('qNext')) click(d.getElementById('qNext')); }
  ok('確かめ3問 → 第1回クリア・3/3', /第1回クリア/.test(q()) && /3 \/ 3/.test(q()));
  ok('自由に飛ばすボタンが出る', !!d.querySelector('[data-f="start"]'));
  click(d.querySelector('[data-f="start"]')); for (let i = 0; i < 120; i++) w.eval('tick()');
  click(d.querySelector('[data-f="up"]')); for (let i = 0; i < 120; i++) w.eval('tick()');
  ok('自由に飛ばす：ねらいを 6m にすると 6m 付近へ', Math.abs(w.eval('R.h') - 6) < 0.6, w.eval('R.h'));
  click(d.querySelector('[data-f="end"]'));

  console.log('■5 先生用の確認ページ（sensei.html）');
  const t = open('https://example.org/feedback1/sensei.html'), tm = t.document.getElementById('main').textContent;
  ok('一覧：ゲーム・組む1〜4・確かめ・まとめの7つ', t.document.querySelectorAll('.row').length === 8, t.document.querySelectorAll('.row').length);
  ok('正解が全部見える（4秒・予想・3つの部品・強弱・確かめ3問）', /上昇（強）4秒/.test(tm) && /届かず/.test(tm) && /プロペラ/.test(tm) && /高度センサ/.test(tm) && /プロペラ 強/.test(tm) && (tm.match(/正解：/g) || []).length >= 7);
  ok('エラーなし', errs.length === 0, errs);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
