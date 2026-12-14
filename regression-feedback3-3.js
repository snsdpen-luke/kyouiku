// 現代制御の発展「人にはできない制御」（人にはできない制御.html）の確認スクリプト（jsdom）
//   node regression-feedback3-3.js 人にはできない制御.html
// 振り上げ（エネルギー制御→LQR の切りかえ）・二重倒立振子（LQR）・モデル予測制御を、教材のコードを使わずに計算し直し、
// 合格・不合格が動きと合うか、画面で最後まで進めるか、先生用ページ・提出の中身を見る。
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '人にはできない制御.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (info !== undefined ? '　→ ' + JSON.stringify(info).slice(0, 300) : '')); } };

// ---- ここで書き直した模型（教材とは別の書き方。行列は配列の配列）----
const mm = (X, Y) => X.map(r => Y[0].map((_, j) => r.reduce((s, v, k) => s + v * Y[k][j], 0))), tp = X => X[0].map((_, j) => X.map(r => r[j]));
function lqr(A, b, q, R) {   // 離散リッカチ方程式をくり返し解く。B は列ベクトル
  const B = b.map(v => [v]), n = A.length, Q = q.map((v, i) => q.map((_, j) => i === j ? v : 0)); let P = Q, K;
  for (let it = 0; it < 4000; it++) {
    const S = mm(mm(tp(B), P), B)[0][0] + R; K = mm(mm(tp(B), P), A)[0].map(v => v / S);
    const Acl = A.map((r, i) => r.map((v, j) => v - B[i][0] * K[j]));
    P = mm(mm(tp(Acl), P), Acl).map((r, i) => r.map((v, j) => v + Q[i][j] + K[i] * R * K[j]));
    P = P.map((r, i) => r.map((v, j) => (v + P[j][i]) / 2));
  }
  return K;
}
const sat = (v, m) => v > m ? m : v < -m ? -m : v, ang = a => Math.atan2(Math.sin(a), Math.cos(a));
// ① 振り上げ
const g = 9.8;
const K1 = lqr([[1, .02, 0, 0], [0, 1, 0, 0], [0, 0, 1, .02], [0, 0, g * .02, 1]], [0, .02, 0, -.02], [1, 1, 10, 1], 1);
function swing(c, o = {}) {   // c: null（振り上げだけ）| 切りかえ角度。o.T＝決まったリズム、o.pump＝棒を見て同じ強さ
  let x = 0, v = 0, th = Math.PI - 0.05, w = 0, u = 0, md = 'E', wall = null, best = 180, Em = -99;
  for (let k = 0; k < 2400; k++) {
    if (k % 4 === 0) {
      const e = ang(th);
      if (md === 'E' && typeof c === 'number' && Math.abs(e) < c * Math.PI / 180) md = 'L';
      if (o.T) u = sat(3 * Math.cos(2 * Math.PI * (k * .005) / o.T) - 0.5 * x - v, 10);
      else if (o.pump) u = sat(-3 * (w * Math.cos(th) >= 0 ? 1 : -1) - 0.5 * x - v, 10);
      else if (md === 'L') u = sat(-(K1[0] * x + K1[1] * v + K1[2] * e + K1[3] * w), 10);
      else { const E = 0.5 * w * w + g * (Math.cos(th) - 1); u = sat(sat(E * (w * Math.cos(th) >= 0 ? 1 : -1), 4) - 0.5 * x - v, 10); }
    }
    const al = g * Math.sin(th) - u * Math.cos(th);
    v += u * .005; x += v * .005; w += al * .005; th += w * .005;
    if (Math.abs(x) > 3) { wall = k * .005; break; }
    best = Math.min(best, Math.abs(ang(th)) * 180 / Math.PI); Em = Math.max(Em, 0.5 * w * w + g * (Math.cos(th) - 1));
  }
  const e = ang(th) * 180 / Math.PI;
  return { best, turns: Math.abs(th - (Math.PI - 0.05)) / (2 * Math.PI), epct: (Em + 2 * g) / (2 * g) * 100, wall, ok: typeof c === 'number' && wall === null && Math.abs(e) < 5 && Math.abs(x) < 0.3, e };
}
// ② 二重倒立振子（質点2つ・長さ0.6m・1kg）
function f2(t1, t2, w1, w2, a) {
  const l = 0.6, D = t1 - t2, c = Math.cos(D), s = Math.sin(D);
  const M = [[2 * l * l, l * l * c], [l * l * c, l * l]];
  const r = [-l * l * s * w2 * w2 + 2 * g * l * Math.sin(t1) - 2 * l * Math.cos(t1) * a, l * l * s * w1 * w1 + g * l * Math.sin(t2) - l * Math.cos(t2) * a];
  const d = M[0][0] * M[1][1] - M[0][1] * M[1][0];
  return [(M[1][1] * r[0] - M[0][1] * r[1]) / d, (M[0][0] * r[1] - M[1][0] * r[0]) / d];
}
const K2 = (() => { const h = 1e-6, T = .01, a = f2(h, 0, 0, 0, 0).map(v => v / h), b = f2(0, h, 0, 0, 0).map(v => v / h), c = f2(0, 0, 0, 0, h).map(v => v / h);
  return lqr([[1, T, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0], [0, 0, 1, T, 0, 0], [0, 0, a[0] * T, 1, b[0] * T, 0], [0, 0, 0, 0, 1, T], [0, 0, a[1] * T, 0, b[1] * T, 1]], [0, T, 0, c[0] * T, 0, c[1] * T], [1, 1, 10, 1, 10, 1], 1); })();
function dbl(K) {
  let s = [-1, 0, 3 * Math.PI / 180, 0, -2 * Math.PI / 180, 0], u = 0;
  for (let k = 0; k < 5000; k++) {
    if (k % 5 === 0) u = sat(-K.reduce((a, kk, i) => a + kk * s[i], 0), 20);
    const [a1, a2] = f2(s[2], s[4], s[3], s[5], u);
    s[1] += u * .002; s[0] += s[1] * .002; s[3] += a1 * .002; s[5] += a2 * .002; s[2] += s[3] * .002; s[4] += s[5] * .002;
    if (Math.abs(s[2]) > .6 || Math.abs(s[4]) > .6) return { fell: k * .002, ok: false };
    if (Math.abs(s[0]) > 3) return { wall: k * .002, ok: false };
  }
  return { ok: Math.abs(s[0]) < 0.3, x: s[0] };
}
// ③ モデル予測制御
const OB = [[35, 0], [35, 3], [65, -3], [65, 0], [95, 3], [120, -3], [120, 3], [150, 0], [150, 3]];
const bad = (x, y) => Math.abs(y) > 3.6 || OB.some(([ox, oy]) => Math.abs(x - ox) < 2.75 && Math.abs(y - oy) < 2.4);
const law = (tg, y, vy) => sat(20 * (tg - y) - 9 * vy, 10);
function car(H) {
  const n = Math.max(1, Math.round(H / .05)), h = Math.ceil(n / 2), L = [-3, -1.5, 0, 1.5, 3];
  let x = 0, y = 0, vy = 0, tg = 0;
  for (let k = 0; x < 175; k++) {
    if (k % 2 === 0) { let bc = Infinity;
      for (const a of L) for (const b of L) { let X = x, Y = y, V = vy, c = 0;
        for (let i = 0; i < n; i++) { const u = law(i < h ? a : b, Y, V); V += u * .05; Y += V * .05; X += .5; if (bad(X, Y)) c += 1e4; c += .02 * Y * Y * .05 + .001 * u * u * .05; }
        c += .05 * V * V; if (c < bc) { bc = c; tg = a; } } }
    const u = law(tg, y, vy); vy += u * .05; y += vy * .05; x += .5;
    if (bad(x, y)) return { crash: x, ok: false };
  }
  return { ok: true };
}

// ---- 計算し直した値 ----
const SW = { t1: swing(null, { T: 1 }), t2: swing(null, { T: 2 }), t3: swing(null, { T: 3 }), pump: swing(null, { pump: 1 }), swing: swing(null), s90: swing(90), s60: swing(60), s30: swing(30), s20: swing(20), s5: swing(5) };
const DPK = { low: [0, 0, -40, -8, 0, 0], ang: [0, 0, K2[2], K2[3], K2[4], K2[5]], full: K2 };
const DP = Object.fromEntries(Object.entries(DPK).map(([k, K]) => [k, dbl(K)]));
const CAR = Object.fromEntries([0.3, 1, 2, 3].map(h => [h, car(h)]));
console.log('切りかえ', Object.entries(SW).map(([k, j]) => k + ':' + (j.ok ? '合格' : '×')).join(' '));
console.log('二重', Object.entries(DP).map(([k, j]) => k + ':' + (j.ok ? '合格' : '×')).join(' '), '強さ', K2.map(v => v.toFixed(1)).join(','));
console.log('MPC', Object.entries(CAR).map(([k, j]) => k + ':' + (j.ok ? '合格' : '×' + (j.crash || '').toString().slice(0, 5))).join(' '));
ok('ねらい：切りかえは 20° と 30° だけが合格', Object.entries(SW).filter(([k, j]) => j.ok).map(([k]) => k).join() === 's30,s20');
ok('ねらい：90°・60° は はしにぶつかる、5° は立たない', SW.s90.wall != null && SW.s60.wall != null && SW.s5.wall == null && !SW.s5.ok);
ok('ねらい：ステップ1 決まったリズムはどれも真上（30°以内）まで上がらず、2秒がいちばん上がる', SW.t1.best > 30 && SW.t2.best > 30 && SW.t3.best > 30 && SW.t2.best < SW.t1.best && SW.t2.best < SW.t3.best, [SW.t1.best, SW.t2.best, SW.t3.best]);
ok('ねらい：ステップ2 棒を見て押すと真上をこえて5回転以上・エネルギー300%以上', SW.pump.turns > 5 && SW.pump.epct > 300 && SW.pump.wall == null, SW.pump);
ok('ねらい：ステップ3 エネルギーを測ると 90〜110% にそろい、10°以内まで近づくが、12秒後は立っていない', SW.swing.epct > 90 && SW.swing.epct < 110 && SW.swing.best < 10 && Math.abs(SW.swing.e) > 30 && SW.swing.turns < 1, SW.swing);
ok('ねらい：二重倒立振子は6つ全部だけ合格。下だけ＝倒れる、角度4つ＝はしにぶつかる', DP.full.ok && DP.low.fell != null && DP.ang.wall != null);
ok('ねらい：下の角度と上の角度の強さは符号が逆', Math.sign(K2[2]) !== Math.sign(K2[4]));
ok('ねらい：見通し 0.3秒は1つ目、1秒は2つ目でぶつかる、2・3秒は合格', !CAR[0.3].ok && CAR[0.3].crash < 40 && !CAR[1].ok && CAR[1].crash > 50 && CAR[1].crash < 70 && CAR[2].ok && CAR[3].ok);

// ---- 教材を開く ----
function open(url) {
  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message)); vc.on('error', e => errs.push(String(e)));
  const dom = new JSDOM(html, { runScripts: 'dangerously', url, virtualConsole: vc, pretendToBeVisual: true });
  return { w: dom.window, d: dom.window.document, errs, dom };
}
const { w, d, errs } = open('https://example.org/kyouiku/feedback3-3/');
const E = s => w.eval(s);
ok('読みこみでエラーなし', errs.length === 0, errs);
ok('版の表示', /版 \d{4}-\d{2}-\d{2}[a-z]/.test(d.getElementById('ver').textContent));
ok('confirm/alert/prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html));
ok('外から読みこまない', !/(src|href)=["']https?:/.test(html) && !/@import|fonts\.googleapis/.test(html));
ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /color-scheme:light/.test(html));
// 教材の判定と、計算し直した判定をくらべる
for (const k of Object.keys(SW)) { const j = E(`judgeSW("${k}")`); ok(`振り上げ ${k} の判定・いちばん近づいた角度・エネルギーが一致`, j.ok === SW[k].ok && (j.wall == null) === (SW[k].wall == null) && Math.abs(j.best - SW[k].best) < 1 && (j.wall != null || Math.abs(j.epct - SW[k].epct) < 2) && Math.abs(j.turns - SW[k].turns) < 0.1, [j, SW[k]]); }
for (const k of Object.keys(DP)) { const j = E(`judgeDP("${k}")`); ok(`二重倒立振子 ${k} の判定が一致`, j.ok === DP[k].ok && (j.fell == null) === (DP[k].fell == null), [j, DP[k]]); }
const K2p = E('K2'); ok('二重倒立振子の6つの強さが一致', K2p.every((v, i) => Math.abs(v - K2[i]) < 1e-3 * Math.max(1, Math.abs(v))), [K2p, K2]);
for (const h of [0.3, 1, 2, 3]) { const j = E(`judgeCar(${h})`); ok(`見通し ${h}秒 の判定が一致`, j.ok === CAR[h].ok && (j.ok || Math.abs(j.crash - CAR[h].crash) < 1), [j, CAR[h]]); }
// ぎりぎりの判定がないか（合格の作戦は余裕をもって止まる）
ok('切りかえ 20°・30° は 1° 以内でぴたっと止まる', Math.abs(SW.s20.e) < 1 && Math.abs(SW.s30.e) < 1);

// ---- 画面で最後まで進む ----
const click = sel => { const b = d.querySelector(sel); if (!b) throw new Error('ない: ' + sel); b.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
const runNow = () => E('while (S.t < S.end - 1e-9) STEP[S.kind](S); finish();');
const nextOn = () => !d.getElementById('sNext').disabled;
try {
  ok('はじめに：提出が必要と書いてあり、すぐ次へ進める', /提出が必要/.test(d.getElementById('q').textContent) && nextOn() && !!d.querySelector('header .must'));
  click('#sNext');
  ok('ゲーム：やる前は次へ押せない', !nextOn());
  click('#gameGo'); ok('ゲーム中は ← → ボタン', !!d.getElementById('hL'));
  E('S.hold = 1'); runNow(); ok('ゲームのあと：考えように答えるまで次へ進めない', !nextOn());
  ok('考えよう1 が出る', d.querySelectorAll('[data-q1]').length === 3);
  click('[data-q1="0"]'); ok('考えようの解説が出て次へ', !!d.querySelector('.res.ok, .res.ng') && nextOn());
  click('#sNext');
  ok('ステップ1：道のりの表示（4つ）', d.querySelectorAll('.road div').length === 4 && d.querySelectorAll('.road .on').length === 1);
  click('[data-t1="t1"]'); click('#sGo'); ok('動かしている間は動かすを押せない', d.getElementById('sGo').disabled); runNow(); ok('ステップ1：1つだけでは次へ進めない', !nextOn());
  click('[data-t1="t2"]'); click('#sGo'); runNow(); ok('ステップ1：2つためすと次へ', nextOn() && d.querySelectorAll('.ktab tr').length === 3);
  click('#sNext'); ok('ステップ2：動かす前は次へ進めない', !nextOn()); click('#sGo'); runNow(); ok('ステップ2：回転したと出て次へ', nextOn() && /回転/.test(d.getElementById('q').textContent));
  click('#sNext'); click('#sGo'); runNow(); ok('ステップ3：考えようが出る', !nextOn() && d.querySelectorAll('[data-qe]').length === 3); click('[data-qe="0"]'); ok('ステップ3：答えると次へ', nextOn());
  click('#sNext');
  click('[data-ss="s90"]'); click('#sGo'); runNow();
  ok('90° は不合格で次へ進めない', !nextOn() && /ぶつかった/.test(d.getElementById('q').textContent));
  click('[data-ss="s20"]'); click('#sGo'); runNow(); ok('20° は合格', /ゴール/.test(d.getElementById('q').textContent)); click('[data-q2="0"]'); ok('ステップ4：答えると次へ', nextOn());
  ok('表に2行', d.querySelectorAll('.ktab tr').length === 3);
  click('#sNext');
  ok('二重：②③ははじめ選べない', d.querySelector('[data-gs="ang"]').disabled && d.querySelector('[data-gs="full"]').disabled);
  click('#sGo'); runNow(); ok('下の棒だけは不合格', !nextOn());
  click('[data-gs="ang"]'); click('#sGo'); runNow(); ok('角度4つは不合格', !nextOn());
  click('[data-gs="full"]'); click('#sGo'); runNow(); ok('6つ全部は合格', /ゴール/.test(d.getElementById('q').textContent));
  click('#pokeGo'); ok('つつくボタン', !!d.getElementById('pR')); E('poke(1)'); runNow(); ok('つついても立つ（1回）', /立ち直りました/.test(d.getElementById('q').textContent)); click('[data-q3="0"]');
  click('#sNext');
  ok('MPC：1秒ははじめ選べない', d.querySelector('[data-hs="1"]').disabled);
  click('#sGo'); runNow(); ok('見通し0.3秒は不合格', !nextOn());
  click('[data-hs="1"]'); click('#sGo'); runNow(); ok('見通し1秒は不合格', !nextOn());
  click('[data-hs="2"]'); click('#sGo'); runNow(); ok('見通し2秒は合格', /ゴール/.test(d.getElementById('q').textContent));
  ok('ためした未来25通りを描く', E('S.plan.paths.length') === 25);
  click('[data-q4="0"]'); click('#sNext'); click('[data-q5="0"]'); ok('現場のページ：答えると次へ', nextOn());
  click('#sNext'); ok('テストの最初の画面：提出物と書いてある', !!d.getElementById('tno') && /今日の提出物/.test(d.getElementById('q').textContent));
  d.getElementById('tno').value = '０１０１'; click('#tStart');
  const TC = E('TC'), TW = E('TW');
  ok('選択8問・記述3問・50点', TC.length === 8 && TW.length === 3 && TC.length * 4 + TW.reduce((s, x) => s + x.pt, 0) === 50);
  ok('正解の位置がばらける', new Set(TC.map(q => q.a)).size >= 3, TC.map(q => q.a));
  ok('考えようの正解の位置がばらける', new Set(E('[GAMEQ, ENQ, SWQ, DPQ, MPCQ, REALQ].map(q => q.a)')).size >= 3);
  TC.forEach((Q, i) => click(`[data-ta="${i}:${Q.a}"]`));
  const data = E('tData()'); ok('提出の中身：出席番号・満点', data['出席番号'] === '0101' && data['選択の点'] === '32 / 32', data);
  ok('提出先のシート名', E('SUBMIT_K') === 'feedback3-3');
} catch (e) { ok('画面の操作', false, e.message); }

// ---- 先生用 ----
const T = open('https://example.org/kyouiku/feedback3-3/sensei.html');
const tx = T.d.querySelector('main').textContent;
ok('先生用：エラーなし', T.errs.length === 0, T.errs);
ok('先生用：合格の数（切りかえ2・二重1・見通し2）', (tx.match(/合格/g) || []).length >= 5);
ok('先生用：選択8問の正解と記述3問の模範解答・採点の観点', (tx.match(/正解：/g) || []).length >= 14 && (tx.match(/模範解答：/g) || []).length === 3 && (tx.match(/採点の観点/g) || []).length === 3);
ok('先生用：自習用の案内と時間の目安', /自習用です/.test(tx) && /時間の目安/.test(tx) && /提出の確かめ方/.test(tx));
const F = open('https://example.org/kyouiku/feedback3-3/#sensei'); F.w.eval('go(2)'); ok('#sensei：答えずに次へ進める', !F.d.getElementById('sNext').disabled);

console.log(`\n合格 ${pass} / 不合格 ${fail}`);
process.exit(fail ? 1 : 0);
