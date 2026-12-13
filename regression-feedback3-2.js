// フィードバック制御 第3回 レベル2（倒立振子で現代制御2.html）の確認スクリプト（jsdom）
//   node regression-feedback3-2.js 倒立振子で現代制御2.html
// 倒立振子の動き・センサの雑音・オブザーバ（カルマンフィルタ）・最適制御を、教材のコードを使わずに計算し直し、
// 合格・不合格が動きと合うか、画面で最後まで進めるか、先生用ページ・提出の中身を見る。
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '倒立振子で現代制御2.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (info !== undefined ? '　→ ' + JSON.stringify(info).slice(0, 300) : '')); } };

// ---- ここで書き直した模型（教材とは別の書き方）----
const g = 9.8, l = 1.5, T = 0.05;
const mm = (X, Y) => X.map(rw => Y[0].map((_, j) => rw.reduce((s, v, k) => s + v * Y[k][j], 0))), tp = X => X[0].map((_, j) => X.map(rw => rw[j]));
const A = [[1, T, 0, 0], [0, 1, 0, 0], [0, 0, 1, T], [0, 0, g / l * T, 1]], Bc = [[0], [T], [0], [-T / l]];
function lqr(q, r) {
  const Q = [q, 1, 10, 1]; let P = Q.map((v, i) => Q.map((_, j) => i === j ? v : 0)), K;
  for (let it = 0; it < 4000; it++) {
    const S = mm(mm(tp(Bc), P), Bc)[0][0] + r; K = mm(mm(tp(Bc), P), A)[0].map(v => v / S);
    const Acl = A.map((rw, i) => rw.map((v, j) => v - Bc[i][0] * K[j]));
    P = mm(mm(tp(Acl), P), Acl).map((rw, i) => rw.map((v, j) => v + (i === j ? Q[i] : 0) + K[i] * r * K[j]));
    P = P.map((rw, i) => rw.map((v, j) => (v + P[j][i]) / 2));
  }
  return K;
}
// カルマンフィルタ：C は位置と角度を取り出す（2行×4列）。行列で書く
function kalman() {
  const C = [[1, 0, 0, 0], [0, 0, 1, 0]], W = [1e-6, 1e-4, 1e-6, 1e-3], V = [[0.02 ** 2, 0], [0, 0.01 ** 2]];
  let P = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => +(i === j))), L;
  for (let it = 0; it < 4000; it++) {
    const Pm = mm(mm(A, P), tp(A)).map((rw, i) => rw.map((v, j) => v + (i === j ? W[i] : 0)));
    const S = mm(mm(C, Pm), tp(C)).map((rw, i) => rw.map((v, j) => v + V[i][j])), d = S[0][0] * S[1][1] - S[0][1] * S[1][0];
    const Si = [[S[1][1] / d, -S[0][1] / d], [-S[1][0] / d, S[0][0] / d]];
    L = mm(mm(Pm, tp(C)), Si);
    const LC = mm(L, C); P = mm(LC.map((rw, i) => rw.map((v, j) => (i === j ? 1 : 0) - v)), Pm);
    P = P.map((rw, i) => rw.map((v, j) => (v + P[j][i]) / 2));
  }
  return L;
}
const LK = kalman();
function run(K, mode, pushes = [], x0 = -2, th0 = 5 * Math.PI / 180) {
  let seed = 1; const rnd = () => { seed = Number((BigInt(seed) * 1664525n + 1013904223n) % 4294967296n); return seed / 4294967296; };
  const gs = () => { let a = 0; for (let i = 0; i < 12; i++) a += rnd(); return a - 6; };
  let x = x0, v = 0, th = th0, w = 0, u = 0, up = 0, sum = 0, n = 0, fell = null, wall = null, px = null, pth = null, xh = [x0, 0, th0, 0]; const tr = [];
  for (let k = 0; k < 1500; k++) {
    const t = k / 100;
    for (const p of pushes) if (Math.round(p.t * 100) === k) w += p.dw;
    if (k % 5 === 0) {
      const mx = x + 0.02 * gs(), mt = th + 0.01 * gs(); let s;
      if (mode === 'true') s = [x, v, th, w];
      else if (mode === 'zero') s = [mx, 0, mt, 0];
      else if (mode === 'diff') { s = [mx, px === null ? 0 : (mx - px) / T, mt, pth === null ? 0 : (mt - pth) / T]; px = mx; pth = mt; }
      else { const pr = mm(A, xh.map(e => [e])).map((rw, i) => rw[0] + Bc[i][0] * u); const e = [mx - pr[0], mt - pr[2]]; xh = pr.map((p, i) => p + LK[i][0] * e[0] + LK[i][1] * e[1]); s = xh; }
      u = Math.max(-6, Math.min(6, -(K[0] * s[0] + K[1] * s[1] + K[2] * s[2] + K[3] * s[3])));
      if (k > 0) { sum += Math.abs(u - up); n++; } up = u;
    }
    if (k % 10 === 0) tr.push(th);
    const al = (g * Math.sin(th) - u * Math.cos(th)) / l;
    v += u / 100; x += v / 100; w += al / 100; th += w / 100;
    if (Math.abs(th) > 0.5) { fell = t; break; } if (Math.abs(x) > 4) { wall = t; break; }
  }
  if (fell == null && wall == null) tr.push(th);
  return { fell, wall, endX: x, gata: sum / n, maxTilt: Math.max(...tr.filter(a => Math.abs(a) < 0.5).map(Math.abs)) * 180 / Math.PI };
}
const PUSH = [{ t: 5, dw: 0.4 }, { t: 9, dw: -0.4 }];
const okS = r => r.fell == null && r.wall == null && r.gata <= 1.2 && Math.abs(r.endX) <= 0.2;
const okM = r => okS(r) && r.maxTilt <= 10;

(async () => {
  console.log('■0 禁止事項');
  ok('confirm / alert / prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html));
  ok('外のフォント・CDN を読まない', !/<link[^>]+href=["']https?:|@import|<script[^>]+src=/.test(html));
  ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /:root\{color-scheme:light/.test(html));
  ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));
  ok('通信は共通の受け口だけ・シートは feedback3-2', (html.match(/https:\/\/script\.google\.com\/macros\/s\/[^"]+/g) || []).length === 1 && /SUBMIT_K = "feedback3-2"/.test(html));
  ok('保存の名前は feedback3-2-test-v1（レベル1と別）', /TKEY = "feedback3-2-test-v1"/.test(html));

  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message));
  const wins = [];
  const open = url => { const x = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url, virtualConsole: vc }).window; wins.push(x); return x; };
  const w = open('https://example.org/feedback3-2/');

  console.log('■1 強さとオブザーバ（独立の計算とくらべる）');
  for (const [q, r] of [[10, 1], [1, 0.1], [100, 10]]) { const a = w.eval(`lqr(${q},${r})`), b = lqr(q, r); ok(`LQR q ${q}・r ${r} が同じ`, a.every((v, i) => Math.abs(v - b[i]) < 1e-3), [a, b]); }
  const Lm = w.eval('LOBS');
  ok('オブザーバの直しの強さ L（4×2）が同じ', Lm.every((rw, i) => rw.every((v, j) => Math.abs(v - LK[i][j]) < 1e-4)), [Lm, LK]);

  console.log('■2 センサが足りない（独立の計算とくらべる）');
  const K10 = lqr(10, 1), sens = {};
  for (const m of ['zero', 'diff', 'obs']) {
    const a = run(K10, m), b = w.eval(`judgeSensor("${m}")`); sens[m] = a;
    ok(`${m}：結果が同じ（独立：倒れ ${a.fell}・がたがた ${a.gata.toFixed(2)}・台車 ${a.endX.toFixed(2)}）`, (a.fell == null) === (b.fell == null) && (a.wall == null) === (b.wall == null) && Math.abs(a.gata - b.gata) < 1e-3 && okS(a) === b.ok, b);
  }
  ok('0 にすると倒れる', sens.zero.fell != null);
  ok('差分は立つが、がたがたが合格の4倍以上', sens.diff.fell == null && sens.diff.gata > 4.8);
  ok('オブザーバだけ合格（余裕：がたがた 1.0 以下）', okS(sens.obs) && !okS(sens.diff) && !okS(sens.zero) && sens.obs.gata < 1.0);
  const tr = run(K10, 'true');
  ok('理想のセンサ（雑音なし）なら がたがたはほぼ 0', tr.gata < 0.05, tr);

  console.log('■3 設計ミッション 24通り（独立の計算とくらべる）');
  let same = true; const mp = [];
  for (const m of ['diff', 'obs']) for (const q of [0.1, 1, 10, 100]) for (const r of [0.1, 1, 10]) {
    const a = run(lqr(q, r), m, PUSH), b = w.eval(`judgeMission("${m}",${q},${r})`);
    if (okM(a) !== b.ok || Math.abs(a.maxTilt - b.maxTilt) > 1e-3) { same = false; console.log('    ちがう', m, q, r, a, b); }
    if (okM(a)) mp.push(m + '/' + q + '/' + r);
  }
  ok('24通り：教材と独立の判定が同じ', same);
  ok(`合格はオブザーバだけ・2つ以上・はじめ（差分 q1 r1）は不合格（${mp.join(', ')}）`, mp.length >= 2 && mp.every(k => k.startsWith('obs')) && !mp.includes('diff/1/1'), mp);
  // ぎりぎりの判定がないか（合格・不合格が数字のわずかな差で決まっていないか）
  let edge = [];
  for (const q of [0.1, 1, 10, 100]) for (const r of [0.1, 1, 10]) { const a = run(lqr(q, r), 'obs', PUSH); const up = a.fell == null && a.wall == null, lo = up && a.gata <= 1.1 && a.maxTilt <= 9.7 && Math.abs(a.endX) <= 0.18, hi = up && a.gata <= 1.3 && a.maxTilt <= 10.3 && Math.abs(a.endX) <= 0.22; if (lo !== hi) edge.push(q + '/' + r); }
  ok('ぎりぎりで決まる組み合わせがない', edge.length === 0, edge);
  const pg1 = run(K10, 'true', [{ t: 2, dw: 0.4 }, { t: 5, dw: -0.4 }, { t: 8, dw: 0.4 }], 0, 0);
  ok('ゲーム：3回つついても立ち直る', pg1.fell == null && pg1.wall == null, pg1);

  console.log('■4 画面で最後まで進む');
  const d = w.document, click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })), q = () => d.getElementById('q').textContent;
  const goRun = () => { click(d.getElementById('sGo')); w.eval('finishNow()'); };
  ok('はじめはつつくゲーム', /ゲーム/.test(q()) && !!d.getElementById('pushGo') && d.getElementById('sNext').disabled);
  click(d.getElementById('pushGo'));
  ok('スタートで つつくボタン2つ', !!d.getElementById('pL') && !!d.getElementById('pR'));
  for (const [t, id] of [[0.6, 'pR'], [3, 'pL'], [6, 'pR']]) { w.eval(`while (S.t < ${t}) step(S)`); d.getElementById(id).dispatchEvent(new w.Event('pointerdown', { bubbles: true, cancelable: true })); }
  w.eval('finishNow()');
  ok('3回つついて立ち直る・考えよう・次へ', /3回つついても、立ち直りました/.test(q()) && /考えよう/.test(q()) && !d.getElementById('sNext').disabled, q().slice(0, 200));
  click(d.querySelector('[data-pq="0"]'));
  ok('考えようの答え', /正解です/.test(q()));
  click(d.getElementById('sNext'));
  ok('2 センサ：3つの求め方・まだ次へ行けない', d.querySelectorAll('[data-sm]').length === 3 && d.getElementById('sNext').disabled);
  goRun();
  ok('2 0 にする → 倒れる', !!d.querySelector('#q .res.ng') && /倒れた/.test(q()));
  click(d.querySelector('[data-sm="diff"]')); goRun();
  ok('2 差分 → がたがたで不合格', !!d.querySelector('#q .res.ng') && /がたがた/.test(q()));
  click(d.querySelector('[data-sm="obs"]')); goRun();
  ok('2 オブザーバ → 合格・表に3行・考えよう', !!d.querySelector('#q .res.ok') && d.querySelectorAll('.ktab tr').length === 4 && /考えよう/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.querySelector('[data-dq="1"]'));
  ok('2 考えようでまちがえると正解を出す', /正解は「/.test(q()));
  click(d.getElementById('sNext'));
  ok('3 オブザーバ：図・表・カーナビの問・次へ行ける', !!d.querySelector('svg.flow') && /カルマンフィルタ/.test(q()) && /カーナビ/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.querySelector('[data-oq="0"]'));
  click(d.getElementById('sNext'));
  ok('4 ミッション：はじめは差分・q1・r1・ボタン9つ', d.querySelectorAll('[data-ms]').length === 9 && !!d.querySelector('[data-ms="m:diff"].sel') && d.getElementById('sNext').disabled);
  goRun();
  ok('4 差分 q1 r1 → がたがたで不合格', !!d.querySelector('#q .res.ng') && /がたがた/.test(q()));
  click(d.querySelector('[data-ms="m:obs"]')); click(d.querySelector('[data-ms="q:100"]')); click(d.querySelector('[data-ms="r:0.1"]')); goRun();
  ok('4 オブザーバ q100 r0.1 → 倒れる', !!d.querySelector('#q .res.ng') && /倒れた/.test(q()));
  click(d.querySelector('[data-ms="q:10"]')); click(d.querySelector('[data-ms="r:10"]')); goRun();
  ok('4 オブザーバ q10 r10 → 合格・次へ', !!d.querySelector('#q .res.ok') && !d.getElementById('sNext').disabled && d.querySelectorAll('.ktab tr').length === 4);
  click(d.getElementById('sNext'));
  ok('5 現場：5つの手順・マイコンの loop・考えよう', d.querySelectorAll('.step5 div').length === 5 && /void loop/.test(q()) && /考えよう/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.querySelector('[data-rq="0"]'));
  click(d.getElementById('sNext'));
  ok('6 確認テスト：出席番号から', /出席番号/.test(q()) && !!d.getElementById('tStart'));
  d.getElementById('tno').value = '０３０４'; click(d.getElementById('tStart'));
  const TCa = w.eval('TC.map(q=>q.a)');
  ok('6 選択8問・記述3問、正解がア〜エに散らばる', d.querySelectorAll('[data-ta]').length === 32 && d.querySelectorAll('[data-tw]').length === 3 && new Set(TCa).size === 4);
  ok('6 選択肢の正解がいちばん長いことが多すぎない', (() => { const Q = w.eval('TC'); return Q.filter(x => x.o[x.a].length === Math.max(...x.o.map(o => o.length))).length <= 5; })());
  let posted = null; w.fetch = async (u, o) => { posted = JSON.parse(o.body); return { json: async () => ({ ok: true }) }; };
  TCa.forEach((a, i) => click(d.querySelector(`[data-ta="${i}:${i === 7 ? (a + 1) % 4 : a}"]`)));
  const ta = d.querySelector('[data-tw="0"]'); ta.value = '差分は雑音を割る'; ta.dispatchEvent(new w.Event('input'));
  click(d.getElementById('tSubmit'));
  await new Promise(r => setTimeout(r, 50));
  ok('6 提出：受け口へ feedback3-2・0304・選択28点・記述が入る', posted && posted.k === 'feedback3-2' && posted.who === '0304' && posted.data['選択の点'] === '28 / 32' && posted.data['記述1'] === '差分は雑音を割る' && /^× /.test(posted.data['選択8']) && /レベル2/.test(posted.t), posted);
  ok('6 提出後：送信しました・模範解答3つ', /先生に送信しました/.test(q()) && (q().match(/模範解答/g) || []).length === 3);

  console.log('■5 先生用の確認ページ（sensei.html）');
  const t = open('https://example.org/feedback3-2/sensei.html'), tm = t.document.getElementById('main').textContent;
  ok('一覧：流れ・ゲーム・センサ・ミッション・考えよう4つ・テスト＝9つ', t.document.querySelectorAll('.row').length === 9, t.document.querySelectorAll('.row').length);
  ok('時間配分・結果の表・正解と採点の観点', /30〜45/.test(tm) && t.document.querySelectorAll('.row table').length === 3 && (tm.match(/正解：/g) || []).length === 12 && (tm.match(/採点の観点：/g) || []).length === 3);
  ok('先生用のミッション表の合格の数が、独立の計算と同じ', (tm.match(/合格/g) || []).length >= mp.length + 1 && (t.document.querySelectorAll('.row')[3].innerHTML.match(/class="ans">合格/g) || []).length === mp.length);
  ok('エラーなし', errs.length === 0, errs);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  wins.forEach(x => x.close());
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
