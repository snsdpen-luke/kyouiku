// フィードバック制御 第2回（オンオフ制御で守れ.html）の確認スクリプト（jsdom）
//   node regression-feedback2.js オンオフ制御で守れ.html
// 温度の模型を教材のコードを使わずに計算し直し、正解で合格・よくあるまちがいで不合格になるか、画面で最後まで進めるかを見る。
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || 'オンオフ制御で守れ.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (info !== undefined ? '　→ ' + JSON.stringify(info).slice(0, 300) : '')); } };

// ここで書き直した模型（教材のコードを使わない）
const ICE = { start: -18, leak: 0.03, amb: 25, door: 2, doors: [[15, 17], [35, 37], [50, 52]], cool: 2.6, hi: -14, mr: 2 };
const SN = { start: -5, leak: 0.03, amb: 30, door: 2.5, doors: [[10, 12], [28, 30], [47, 49]], sun: [20, 40], sunR: 1.0, cool: 3.2, hi: -1, mr: 3 };
function run(m, ctl) {
  let T = m.start, on = false, ons = 0, melt = 0, minT = 99, maxT = -99;
  for (let k = 0; k < 1200; k++) {
    const t = k * 0.05;
    if (k % 2 === 0) { const n = ctl(T, on); if (n && !on) ons++; on = n; }
    const d = m.doors.some(([a, b]) => t >= a - 1e-9 && t < b - 1e-9), s = m.sun && t >= m.sun[0] - 1e-9 && t < m.sun[1] - 1e-9;
    T += (m.leak * (m.amb - T) + (d ? m.door : 0) + (s ? m.sunR : 0) - (on ? m.cool : 0)) * 0.05;
    if (T > m.hi) melt += (T - m.hi) * m.mr * 0.05;
    if (t + 0.05 > 3) { minT = Math.min(minT, T); maxT = Math.max(maxT, T); }
  }
  return { ons, melt, minT, maxT };
}
const hyst = (up, lo) => (T, on) => T > up ? true : T < lo ? false : on;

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
  const cmp = (P, rule, ind) => { const m = w.eval(`(()=>{const S=simulate(${P},${JSON.stringify(rule)});return {ons:S.ons,melt:S.melt,minT:S.minT,maxT:S.maxT};})()`);
    return m.ons === ind.ons && Math.abs(m.melt - Math.min(100, ind.melt)) < 1e-6 && Math.abs(m.minT - ind.minT) < 1e-6 && Math.abs(m.maxT - ind.maxT) < 1e-6 ? true : [m, ind]; };
  const one = run(ICE, T => T > -18);
  ok('組む1の正解：教材と独立の計算が同じ', cmp('ICE', { mode: 'one', above: '入', below: '切' }, one) === true, cmp('ICE', { mode: 'one', above: '入', below: '切' }, one));
  ok(`組む1の正解：とけない・冷やしすぎないが、入れた回数が 200回以上（${one.ons}回）`, one.melt === 0 && one.minT >= -23 && one.ons >= 200);
  const ON = [-20, -18, -16, -14, -12], OFF = [-26, -24, -22, -20, -18], okSet = [];
  let same = true;
  for (const on of ON) for (const off of OFF) if (off < on) {
    const r = run(ICE, hyst(on, off)); if (cmp('ICE', { mode: 'two', on, off }, r) !== true) same = false;
    if (r.melt === 0 && r.minT >= -23 && r.ons <= 10) okSet.push(`${on}/${off}`);
    ok(`組む2 ${on}/${off}：教材の判定が独立の計算と同じ`, w.eval(`judge("two",{mode:"two",on:${on},off:${off}}).ok`) === (r.melt === 0 && r.minT >= -23 && r.ons <= 10));
  }
  ok('組む2：どの組み合わせも教材と独立の計算が同じ動き', same);
  ok('組む2：合格は −18/−22・−16/−22・−16/−20 の3つ（先生用ページの記述どおり）', okSet.join() === '-18/-22,-16/-22,-16/-20', okSet);
  const wide = run(ICE, hyst(-12, -24));
  ok('組む3：広げすぎると入れた回数は減り（10回以下）、アイスがとけ、冷やしすぎ', wide.ons <= 10 && wide.melt > 0 && wide.minT < -23, wide);
  const SON = [-6, -4, -3, -2, -1, 0], SOFF = [-10, -8, -7, -6, -5, -4]; const three = [], any = [];
  for (const on of SON) for (const off of SOFF) if (off < on) {
    const r = run(SN, hyst(on, off)), st = r.melt > 0 ? 0 : 1 + (r.ons <= 10) + (r.minT >= -9);
    ok(`雪だるま ${on}/${off}：星 ${st}（教材と同じ）`, w.eval(`judge("snow",{mode:"two",on:${on},off:${off}}).st`) === st);
    if (st === 3) three.push(`${on}/${off}`); if (st > 0) any.push(1);
  }
  ok(`雪だるま：★3 が取れる組み合わせがある（${three.join(' ')}）が、全部ではない`, three.length >= 2 && any.length < 30);

  console.log('■2 判定（まちがい）');
  ok('組む1：逆（高い→切る）はとけて不合格', !w.eval('judge("one",{mode:"one",above:"切",below:"入"}).ok'));
  ok('組む1：両方入れるは冷やしすぎで不合格', /冷やしすぎ/.test(w.eval('judge("one",{mode:"one",above:"入",below:"入"}).why.join()')));
  ok('組む2：すきまがせまい（−18/−20）は回数オーバーで不合格', /回入れました/.test(w.eval('judge("two",{mode:"two",on:-18,off:-20}).why.join()')));

  console.log('■3 画面で最後まで進む');
  const d = w.document, click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })), q = () => d.getElementById('q').textContent;
  const pick = (k, v) => click(d.querySelector(`[data-k="${k}"][data-v="${v}"]`));
  ok('はじめは組む1', /組む 1 \/ 3/.test(q()));
  pick('above', '入'); pick('below', '切'); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('組む1：合格し、入れた回数の多さを指摘', !!d.querySelector('#q .res.ok') && /傷みます/.test(q()));
  click(d.getElementById('sNext'));
  pick('on', '-18'); pick('off', '-20'); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('組む2：−18/−20 は不合格', !!d.querySelector('#q .res.ng'));
  pick('on', '-16'); pick('off', '-20'); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('組む2：−16/−20 は合格・ヒステリシスの説明', !!d.querySelector('#q .res.ok') && /ヒステリシス/.test(q()));
  click(d.getElementById('sNext'));
  click(d.querySelector('[data-yo="1"]')); w.eval('finishNow()');
  ok('組む3：予想のあと結果と説明', /予想とちがいました/.test(q()) && !d.getElementById('sNext').disabled);
  click(d.getElementById('sNext'));
  pick('son', '0'); pick('soff', '-10'); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok('チャレンジ：0/−10 はとける', !!d.querySelector('#q .res.ng'));
  const [a, b] = three[0].split('/');
  pick('son', a); pick('soff', b); click(d.getElementById('sGo')); w.eval('finishNow()');
  ok(`チャレンジ：${three[0]} で★3`, /★★★/.test(q()) && /パーフェクト/.test(q()));
  click(d.getElementById('sNext'));
  for (let i = 0; i < 3; i++) { click(d.querySelector('[data-qa="0"]')); if (d.getElementById('qNext')) click(d.getElementById('qNext')); }
  ok('確かめ3問 → 第2回クリア', /第2回クリア/.test(q()) && /3 \/ 3/.test(q()));

  console.log('■4 先生用の確認ページ（sensei.html）');
  const t = open('https://example.org/feedback2/sensei.html'), tm = t.document.getElementById('main').textContent;
  ok('一覧：流れ・組む1〜3・チャレンジ・確かめの6つ', t.document.querySelectorAll('.row').length === 6, t.document.querySelectorAll('.row').length);
  ok('時間配分と正解が見える', /0〜7/.test(tm) && /40〜45/.test(tm) && /冷やすを入れる/.test(tm) && (tm.match(/合格/g) || []).length >= 4 && (tm.match(/正解：/g) || []).length >= 5);
  ok('エラーなし', errs.length === 0, errs);
  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
