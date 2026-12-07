// 押しボタン式信号機で総合練習（信号機で総合練習.html）の確認スクリプト（jsdom）
//   node regression-shingou.js 信号機で総合練習.html
// 4段階で組む。正解で組めば合格し、よくあるまちがいで不合格になるかを、教材のコードを使わない PLC と画面の操作で確かめる。
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '信号機で総合練習.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (info !== undefined ? '　→ ' + JSON.stringify(info).slice(0, 300) : '')); } };

// ここで書き直したできあがりの回路（「;」で行、「/」は b接点、「(A|B)」は並列、「T0:20」はタイマ 2.0秒）
const LAD = '(X0|M0) T2/ > M0; M0 > T0:20; T0 > T1:20; T1 > T2:50; T0/ > Y0; T0 T1/ > Y1; T1 > Y2; T1 > Y3; Y3/ > Y4';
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
const at = sec => Math.round(sec / 0.05) - 1;
const tr = sim(parse(LAD), 4, at(14) + 1);

(async () => {
  console.log('■0 禁止事項');
  ok('confirm / alert / prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html));
  ok('外のフォント・CDN を読まない', !/<link[^>]+href=["']https?:|@import|<script[^>]+src=/.test(html));
  ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /:root\{color-scheme:light/.test(html));
  ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));

  console.log('■1 できあがりの回路が、ゴールのとおりに動く（独立の PLC）');
  const before = sim(parse(LAD), 0, 20)[19];
  ok('押す前：車・青、歩行者・赤、M0 は切れている', before.Y0 && !before.Y1 && !before.Y2 && before.Y4 && !before.Y3 && !before.M0);
  ok('組む1：押してすぐはなしてもM0 は入ったまま', !tr[at(1)].X0 && tr[at(1)].M0);
  ok('組む2：2秒で黄、さらに2秒で赤。色は1つずつ', tr[at(1.9)].Y0 && tr[at(2.1)].Y1 && !tr[at(2.1)].Y0 && tr[at(4.1)].Y2 && !tr[at(4.1)].Y1 && tr.every(I => (+!!I.Y0) + (+!!I.Y1) + (+!!I.Y2) === 1));
  ok('組む3：車が赤の間だけ歩行者が青（それ以外は歩行者・赤）', tr.every(I => !!I.Y3 === !!I.Y2 && !!I.Y4 === !I.Y3));
  ok('車の青と歩行者の青が同時につかない', tr.every(I => !(I.Y0 && I.Y3)));
  ok('組む4：歩行者が青になって5秒で全部もどり、車が青', tr[at(8.9)].Y3 && tr[at(9.2)].Y0 && !tr[at(9.2)].M0 && !tr[at(9.2)].Y3);

  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message));
  const open = url => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url, virtualConsole: vc, beforeParse(w) { w.confirm = () => false; } }).window;
  const w = open('https://example.org/shingou/');
  console.log('■2 教材の正解 ＝ 上の回路');
  const ANS = w.eval('ANS');
  ok('空欄の正解：X0 a・M0 a・T2 b・T0 b・T0 a・T1 a・T1 a・Y3 b', JSON.stringify(ANS) === JSON.stringify({ a1: { d: 'X0', n: false }, a2: { d: 'M0', n: false }, d1: { d: 'T2', n: true }, b1: { d: 'T0', n: true }, b2: { d: 'T0', n: false }, b3: { d: 'T1', n: false }, c1: { d: 'T1', n: false }, c2: { d: 'Y3', n: true } }), ANS);
  const mine = w.eval('trace(ANS, 4, 14, true)');
  ok('教材の PLC で動かした正解の回路が、独立の PLC と同じ動き', mine.every((I, k) => ['M0', 'Y0', 'Y1', 'Y2', 'Y3', 'Y4'].every(c => !!I[c] === !!tr[k][c])));
  console.log('■3 判定は動作で（正解で合格・よくあるまちがいで不合格）');
  const j = (fill, up) => w.eval(`judge(${JSON.stringify(fill)}, ${up})`);
  const A = (...ks) => Object.fromEntries(ks.map(k => [k, ANS[k]]));
  ok('各段階、正解なら合格', [1, 2, 3, 4].every(s => j(ANS, s).ok));
  const bad = [
    [1, { ...A('a1'), a2: { d: 'X0', n: false } }, '自己保持なし（X0 を2つ）'],
    [1, { ...A('a2'), a1: { d: 'X0', n: true } }, 'X0 を b接点'],
    [2, { ...A('a1', 'a2', 'b2', 'b3'), b1: { d: 'T0', n: false } }, '青に T0 の a接点'],
    [2, { ...A('a1', 'a2', 'b1', 'b3'), b2: { d: 'M0', n: false } }, '黄に M0'],
    [2, { ...A('a1', 'a2', 'b1', 'b2'), b3: { d: 'T0', n: false } }, '赤に T0'],
    [3, { ...A('a1', 'a2', 'b1', 'b2', 'b3', 'c2'), c1: { d: 'Y0', n: true } }, '歩行者の青に Y0 の b接点（黄の間も青になる）'],
    [3, { ...A('a1', 'a2', 'b1', 'b2', 'b3', 'c1'), c2: { d: 'Y3', n: false } }, '歩行者の赤に Y3 の a接点'],
    [4, { ...ANS, d1: { d: 'T2', n: false } }, 'M0 の行に T2 の a接点'],
    [4, { ...ANS, d1: { d: 'T1', n: true } }, 'M0 の行に T1 の b接点（4秒で切れる）'],
  ];
  bad.forEach(([s, f, nm]) => { const r = j(f, s); ok(`組む${s}：${nm} は不合格で、理由が出る`, !r.ok && /はずなのに/.test(r.msg), r); });

  console.log('■4 画面で組む');
  const d = w.document, click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok('はじめは組む1・ラダー1行・？が2つ', /組む 1 \/ 4/.test(d.getElementById('q').textContent) && d.querySelectorAll('#lad g.slot').length === 2);
  const pick = (dv, n) => click([...d.querySelectorAll('#q .parts button')].find(b => b.dataset.d === dv && b.dataset.n === (n ? '1' : '0')));
  const finish = () => { w.eval('const _r=runEnd; if(_r){ stop(); runEnd=null; _r.f(); }'); };
  for (const s of [1, 2, 3, 4]) {
    const slots = w.eval(`SLOTS.filter(x=>x.st===${s}).map(x=>x.slot)`);
    for (const id of slots) { click(d.querySelector(`#lad g.slot[data-slot="${id}"]`)); pick(ANS[id].d, ANS[id].n); }
    click(d.getElementById('sGo')); finish();
    ok(`組む${s}：画面で正解を置いて「動かして確かめる」→ 合格`, !!d.querySelector('#q .res.ok'), d.getElementById('q').textContent.slice(0, 200));
    if (s < 4) click(d.getElementById('sNext'));
  }
  ok('最後に「信号機の完成です！」とラダー9行', /信号機の完成です/.test(d.getElementById('q').textContent) && (d.getElementById('lad').innerHTML.match(/<text x="10"/g) || []).length === 9);
  const w2 = open('https://example.org/shingou/'), d2 = w2.document;
  w2.eval('F.a1={d:"X0",n:false}; F.a2={d:"X0",n:false}; drawStage()'); d2.getElementById('sGo').dispatchEvent(new w2.MouseEvent('click', { bubbles: true }));
  w2.eval('const _r=runEnd; stop(); runEnd=null; _r.f();');
  ok('まちがった回路は不合格の表示（理由つき）', !!d2.querySelector('#q .res.ng') && /はずなのに/.test(d2.getElementById('q').textContent));

  console.log('■5 先生用の確認ページ（sensei.html）');
  const t = open('https://example.org/shingou/sensei.html');
  ok('一覧：4段階・空欄8つの正解・できあがりの回路', t.document.querySelectorAll('.row').length === 4 && (t.document.getElementById('main').textContent.match(/の行の？/g) || []).length === 8 && !!t.document.querySelector('svg'));
  ok('エラーなし', errs.length === 0, errs);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
