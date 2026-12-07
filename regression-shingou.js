// 押しボタン式信号機で総合練習（信号機で総合練習.html）の確認スクリプト（jsdom）
//   node regression-shingou.js 信号機で総合練習.html
// 予想の問題の正解が、本当の動きと合っているかを、教材のコードを使わない PLC で確かめる。
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '信号機で総合練習.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (info !== undefined ? '　→ ' + JSON.stringify(info).slice(0, 300) : '')); } };

// ここで書き直した回路（「;」で行、「/」は b接点、「(A|B)」は並列、「T0:20」はタイマ 2.0秒）
const LAD = '(X0|M0) T3/ > M0; M0 > T0:20; T0 > T1:20; T1 > T2:10; T2 > T3:50; T0/ > Y0; T0 T1/ > Y1; T1 > Y2; T2 Y0/ > Y3; Y3/ > Y4';
function parse(src) {
  return src.split(';').map(r => { const [l, o] = r.split('>').map(x => x.trim());
    const els = []; let s = l; const m = s.match(/^\(([^)]*)\)\s*/); if (m) { els.push({ par: m[1].split('|').map(t => [{ d: t, n: false }]) }); s = s.slice(m[0].length); }
    s.split(/\s+/).filter(Boolean).forEach(t => els.push({ d: t.replace('/', ''), n: t.endsWith('/') }));
    return { els, out: o.includes(':') ? { T: o.split(':')[0], k: +o.split(':')[1] } : o }; });
}
const ev = (els, I) => els.every(e => e.par ? e.par.some(b => ev(b, I)) : (e.n ? !I[e.d] : !!I[e.d]));
function sim(prog, pressScans, total) {
  const I = {}, acc = {}, tr = [];
  for (let s = 0; s < total; s++) {
    I.X0 = s < pressScans;
    for (const r of prog) { const on = ev(r.els, I); if (typeof r.out === 'string') I[r.out] = on; else { acc[r.out.T] = on ? (acc[r.out.T] || 0) + 1 : 0; I[r.out.T] = acc[r.out.T] * 0.05 >= r.out.k / 10 - 1e-9; } }
    tr.push({ ...I });
  }
  return tr;
}
const P = parse(LAD), at = sec => Math.round(sec / 0.05);
const tr = sim(P, 4, at(14));

(async () => {
  console.log('■0 禁止事項');
  ok('confirm / alert / prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html));
  ok('外のフォント・CDN を読まない', !/<link[^>]+href=["']https?:|@import|<script[^>]+src=/.test(html));
  ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /:root\{color-scheme:light/.test(html));
  ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));

  console.log('■1 回路が本当にこう動く（独立の PLC）');
  const before = sim(P, 0, 10)[9];
  ok('予想1：押す前は 車・青、歩行者・赤', before.Y0 && !before.Y1 && !before.Y2 && before.Y4 && !before.Y3);
  ok('予想2：押してすぐはなしても、受付 M0 は入ったまま（1秒後）', !tr[at(1)].X0 && tr[at(1)].M0);
  ok('予想3：押してから約2秒で黄（2.2秒で 黄、青は消えている）', tr[at(2.2)].Y1 && !tr[at(2.2)].Y0 && !tr[at(1.8)].Y1);
  ok('予想4：約4秒で車は赤、歩行者はまだ赤。約5秒で歩行者が青', tr[at(4.3)].Y2 && !tr[at(4.3)].Y3 && tr[at(4.3)].Y4 && tr[at(5.3)].Y3 && !tr[at(5.3)].Y4);
  ok('予想5：車の青と歩行者の青が同時につく瞬間がない', tr.every(I => !(I.Y0 && I.Y3)));
  ok('予想6：約10秒で受付が切れ、車が青にもどる（10.6秒）', tr[at(10.6)].Y0 && !tr[at(10.6)].M0 && !tr[at(10.6)].Y3 && tr[at(9.8)].Y3);
  const noT3 = sim(parse(LAD.replace('(X0|M0) T3/ > M0', '(X0|M0) > M0')), 4, at(30));
  ok('予想7：1行目の T3 の b接点がないと、30秒たっても歩行者は青・車は赤のまま', noT3[at(30) - 1].Y3 && noT3[at(30) - 1].Y2 && noT3[at(30) - 1].M0);

  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message));
  const open = url => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url, virtualConsole: vc, beforeParse(w) { w.confirm = () => false; } }).window;
  const w = open('https://example.org/shingou/');
  console.log('■2 教材の答えが、上の動きと同じ');
  const QS = w.eval('QS');
  ok('予想は7問・正解の番号が選択肢の中', QS.length === 7 && QS.every(q => q.a >= 0 && q.a < q.o.length && q.e && q.look));
  const keys = ['青', '入ったまま', '黄', 'まだ赤', 'インターロック', '車が青にもどる', '歩行者が青のまま'];
  ok('各問の正解の文が、確かめた動きを言っている', QS.every((q, i) => q.o[q.a].includes(keys[i])), QS.map(q => q.o[q.a]));
  // 「動かして確かめる」で早送りした場面が、正解の場面になっている
  const snap = g => { w.eval(`goto(${JSON.stringify(g)})`); return w.eval('({...S.I})'); };
  const s1 = snap('reset'), s2 = snap('press'), s3 = snap(2.2), s4 = snap(4.3), s5 = snap(5.5), s6 = snap(10.6);
  ok('確かめる：予想1〜6の場面が正しい', s1.Y0 && s2.M0 && s3.Y1 && s4.Y2 && !s4.Y3 && s5.Y3 && !s5.Y0 && s6.Y0 && !s6.M0, [s1.Y0, s2.M0, s3.Y1, s4.Y2, s5.Y3, s6.Y0]);
  console.log('■3 画面');
  const d = w.document;
  ok('ラダー図10行と信号の絵が出る', (d.getElementById('lad').innerHTML.match(/<text x="10"/g) || []).length === 10 && /車の信号/.test(d.getElementById('mach').textContent));
  d.querySelector('#q .ch button').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok('答えると解説と「動かして確かめる」が出て、次へ進める', !!d.querySelector('#q .ex') && !!d.getElementById('qGo') && !d.getElementById('qNext').disabled);
  console.log('■4 先生用の確認ページ（sensei.html）');
  const t = open('https://example.org/shingou/sensei.html');
  ok('一覧：予想7問の正解と解説、ラダー図', t.document.querySelectorAll('.row').length === 7 && /正解：/.test(t.document.body.textContent) && !!t.document.querySelector('svg'));
  ok('エラーなし', errs.length === 0, errs);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
