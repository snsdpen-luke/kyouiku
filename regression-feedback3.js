// フィードバック制御 第3回（倒立振子で現代制御.html）の確認スクリプト（jsdom）
//   node regression-feedback3.js 倒立振子で現代制御.html
// 倒立振子の動きと最適制御の強さを、教材のコードを使わずに計算し直し、合格・不合格が動きと合うか、画面で最後まで進めるかを見る。
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '倒立振子で現代制御.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (info !== undefined ? '　→ ' + JSON.stringify(info).slice(0, 300) : '')); } };

// ここで書き直した模型：x''=u、θ''=(g sinθ − u cosθ)/l、u は ±6 で切る。はじめ x=−2、θ=5°
const g = 9.8, l = 1.5;
function run(K) {
  let x = -2, v = 0, th = 5 * Math.PI / 180, w = 0, u = 0, fell = null, wall = null; const tr = [];
  for (let k = 0; k < 1500; k++) {
    const t = k / 100;
    if (k % 5 === 0) u = Math.max(-6, Math.min(6, -(K[0] * x + K[1] * v + K[2] * th + K[3] * w)));
    if (k % 10 === 0) tr.push({ t, x, th });
    const al = (g * Math.sin(th) - u * Math.cos(th)) / l;
    v += u / 100; x += v / 100; w += al / 100; th += w / 100;
    if (Math.abs(th) > 0.5) { fell = t; break; } if (Math.abs(x) > 4) { wall = t; break; }
  }
  let done = null;
  if (fell == null && wall == null) { tr.push({ t: 15, x, th }); for (let i = tr.length - 1; i >= 0; i--) { if (Math.abs(tr[i].x) < 0.1 && Math.abs(tr[i].th) < 0.02) done = tr[i].t; else break; } if (done >= 15) done = null; }
  return { fell, wall, done, maxTilt: Math.max(...tr.map(p => Math.abs(p.th))) * 180 / Math.PI };
}
// 最適制御の強さ：連続時間のリカッチ方程式ではなく、離散（T=0.05）を、ここではふつうの形＋対称化＋たくさんくり返しで解く（教材とは別の書き方）
function lqr(q, r) {
  const T = 0.05, a = g / l, A = [[1, T, 0, 0], [0, 1, 0, 0], [0, 0, 1, T], [0, 0, a * T, 1]], B = [0, T, 0, -T / l], Q = [q, 1, 10, 1];
  const mm = (X, Y) => X.map(rw => Y[0].map((_, j) => rw.reduce((s, v, k) => s + v * Y[k][j], 0))), tp = X => X[0].map((_, j) => X.map(rw => rw[j]));
  let P = Q.map((v, i) => Q.map((_, j) => i === j ? v : 0)), K;
  for (let it = 0; it < 4000; it++) {
    const Bc = B.map(b => [b]), S = mm(mm(tp(Bc), P), Bc)[0][0] + r;
    K = mm(mm(tp(Bc), P), A)[0].map(v => v / S);
    const Acl = A.map((rw, i) => rw.map((v, j) => v - B[i] * K[j]));
    P = mm(mm(tp(Acl), P), Acl).map((rw, i) => rw.map((v, j) => v + (i === j ? Q[i] : 0) + K[i] * r * K[j]));
    P = P.map((rw, i) => rw.map((v, j) => (v + P[j][i]) / 2));
  }
  return K;
}

(async () => {
  console.log('■0 禁止事項');
  ok('confirm / alert / prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html));
  ok('外のフォント・CDN を読まない', !/<link[^>]+href=["']https?:|@import|<script[^>]+src=/.test(html));
  ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /:root\{color-scheme:light/.test(html));
  ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));
  ok('通信は共通の受け口だけ', (html.match(/https:\/\/script\.google\.com\/macros\/s\/[^"]+/g) || []).length === 1 && /SUBMIT_K = "feedback3"/.test(html));

  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message));
  const open = url => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url, virtualConsole: vc }).window;
  const w = open('https://example.org/feedback3/');

  console.log('■1 最適制御の強さ（独立の計算とくらべる）');
  for (const [q, r] of [[1, 1], [10, 1], [100, 10]]) {
    const mine = w.eval(`lqr(${q},${r})`), ind = lqr(q, r);
    ok(`q ${q}・r ${r}：強さが同じ（${ind.map(v => v.toFixed(2)).join(', ')}）`, mine.every((v, i) => Math.abs(v - ind[i]) < 1e-3), mine);
  }
  const K1 = lqr(1, 1);
  ok('台車の位置の強さ k1 は負（もどすために先に逆へ動く）', K1[0] < 0);

  console.log('■2 動き（独立の計算とくらべる）');
  const cl = run([0, 0, K1[2], K1[3]]);
  ok(`古典制御（角度だけ）：棒は立つが、15秒以内にはしにぶつかる（${cl.wall}秒）`, cl.fell == null && cl.wall != null && cl.wall < 15);
  const full = run(K1);
  ok(`4つ全部：6秒以内に立て直し完了（${full.done}秒）`, full.done != null && full.done <= 6);
  let same = true; const passSet = [];
  for (let m = 0; m < 16; m++) {
    const key = [0, 1, 2, 3].map(i => (m >> i) & 1 ? '1' : '0').join(''), K = K1.map((v, i) => key[i] === '1' ? v : 0), r = run(K), ind = r.done != null && r.done <= 6;
    const mj = w.eval(`judgeSF("${key}")`);
    if (mj.ok !== ind || (mj.fell == null) !== (r.fell == null) || (mj.wall == null) !== (r.wall == null)) { same = false; console.log('    ちがう', key, mj, r); }
    if (ind) passSet.push(key);
  }
  ok('状態フィードバック16通り：教材と独立の判定が同じ', same);
  ok('合格は4つ全部のときだけ', passSet.join() === '1111', passSet);
  const lqPass = []; let sameL = true;
  for (const q of [0.1, 1, 10, 100]) for (const r of [0.1, 1, 10]) {
    const x = run(lqr(q, r)), ind = x.done != null && x.done <= 3.8 && x.maxTilt <= 7 && x.fell == null && x.wall == null;
    if (w.eval(`judgeLQ(${q},${r}).ok`) !== ind) { sameL = false; console.log('    ちがう', q, r, x); }
    if (ind) lqPass.push(q + '/' + r);
  }
  ok('最適制御12通り：教材と独立の判定が同じ', sameL);
  ok(`合格は2つ以上・はじめの q1/r1 は不合格（${lqPass.join(', ')}）`, lqPass.length >= 2 && !lqPass.includes('1/1'), lqPass);

  console.log('■3 画面で最後まで進む');
  const d = w.document, click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })), q = () => d.getElementById('q').textContent;
  const goRun = () => { click(d.getElementById('sGo')); w.eval('finishNow()'); };
  ok('はじめは手で立てるゲーム', /ゲーム/.test(q()) && !!d.getElementById('handGo'));
  click(d.getElementById('handGo'));
  ok('スタートで ← → ボタン', !!d.getElementById('hL') && !!d.getElementById('hR'));
  w.eval('finishNow()');
  ok('何もしないと倒れて終わる・次へ', /倒れました/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  ok('2 古典制御：まだ次へ行けない', d.getElementById('sNext').disabled);
  goRun();
  ok('2 古典制御：棒は立つが台車がはしへ・考えよう', /はしにぶつかりました/.test(q()) && /考えよう/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.querySelector('[data-cq="0"]'));
  ok('2 考えようの答え', /正解です/.test(q()));
  click(d.getElementById('sNext'));
  ok('3 状態：4つの状態と古典・現代の表', /状態方程式/.test(q()) && d.querySelectorAll('.st4 div').length === 4);
  click(d.getElementById('sNext'));
  ok('4 状態フィードバック：はじめは角度・角速度だけ', d.querySelectorAll('[data-sf].on').length === 2 && d.getElementById('sNext').disabled);
  goRun();
  ok('4 角度・角速度だけは不合格（はしへ）', !!d.querySelector('#q .res.ng') && /はし/.test(q()));
  click(d.querySelector('[data-sf="0"]')); goRun();
  ok('4 位置を足しても不合格', !!d.querySelector('#q .res.ng'));
  click(d.querySelector('[data-sf="1"]')); goRun();
  ok('4 4つ全部で合格・表に3行', !!d.querySelector('#q .res.ok') && /状態フィードバック/.test(q()) && d.querySelectorAll('.ktab tr').length === 4);
  click(d.getElementById('sNext'));
  ok('5 最適制御：q と r のボタン・計算した強さ', d.querySelectorAll('[data-lq]').length === 7 && /計算した強さ/.test(q()));
  goRun();
  ok('5 q1・r1 は不合格（時間がかかる）', !!d.querySelector('#q .res.ng'));
  click(d.querySelector('[data-lq="q:100"]')); click(d.querySelector('[data-lq="r:0.1"]')); goRun();
  ok('5 q100・r0.1 は急ぎすぎで失敗', !!d.querySelector('#q .res.ng') && /急ぎすぎ/.test(q()));
  const [pq, pr] = lqPass[0].split('/');
  click(d.querySelector(`[data-lq="q:${pq}"]`)); click(d.querySelector(`[data-lq="r:${pr}"]`)); goRun();
  ok(`5 q${pq}・r${pr} で合格`, !!d.querySelector('#q .res.ok') && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  ok('6 現場：二輪・ロケット・オブザーバの問', /ロケット/.test(q()) && /セグウェイ/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.querySelector('[data-rq="0"]'));
  click(d.getElementById('sNext'));
  ok('7 確認テスト：出席番号から', /出席番号/.test(q()) && !!d.getElementById('tStart'));
  d.getElementById('tno').value = '0203'; click(d.getElementById('tStart'));
  const TCa = w.eval('TC.map(q=>q.a)');
  ok('7 選択8問・記述3問、正解がア〜エに散らばる', d.querySelectorAll('[data-ta]').length === 32 && d.querySelectorAll('[data-tw]').length === 3 && new Set(TCa).size >= 3);
  let posted = null; w.fetch = async (u, o) => { posted = JSON.parse(o.body); return { json: async () => ({ ok: true }) }; };
  TCa.forEach((a, i) => click(d.querySelector(`[data-ta="${i}:${i === 7 ? (a + 1) % 4 : a}"]`)));
  const ta = d.querySelector('[data-tw="0"]'); ta.value = '古典はずれ1つ'; ta.dispatchEvent(new w.Event('input'));
  click(d.getElementById('tSubmit'));
  await new Promise(r => setTimeout(r, 50));
  ok('7 提出：受け口へ feedback3・0203・選択28点・記述が入る', posted && posted.k === 'feedback3' && posted.who === '0203' && posted.data['選択の点'] === '28 / 32' && posted.data['記述1'] === '古典はずれ1つ' && /^× /.test(posted.data['選択8']), posted);
  ok('7 提出後：送信しました・模範解答3つ', /先生に送信しました/.test(q()) && (q().match(/模範解答/g) || []).length === 3);

  console.log('■4 先生用の確認ページ（sensei.html）');
  const t = open('https://example.org/feedback3/sensei.html'), tm = t.document.getElementById('main').textContent;
  ok('一覧：流れ・ゲーム・古典・状態FB・最適・現場・テストの7つ', t.document.querySelectorAll('.row').length === 7);
  ok('時間配分・合格の表・正解と採点の観点', /30〜45/.test(tm) && t.document.querySelectorAll('.row table').length === 3 && (tm.match(/正解：/g) || []).length >= 10 && (tm.match(/採点の観点：/g) || []).length === 3);
  ok('エラーなし', errs.length === 0, errs);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
