// kyouzai の確認スクリプト（jsdom）。ひな形 template.html から作った教材用。
//   写して regression-<フォルダ>.js にし、★授業ごと の所（CALC と EXPECT）だけ書きかえる。
//   node regression-<フォルダ>.js <本体>.html
// 見るもの：0 禁止事項  1 データ  2 計算の検証（独立に計算し直す）  3 通しで解く  4 先生用  5 保存  6 小テスト  7 エラー
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || 'template.html';
const html = fs.readFileSync(file, 'utf8');

/* ============ ★授業ごと ============ */
// コンデンサのしくみと公式（コンデンサのしくみ.html）。電気回路α
const EXPECT = { questions: 12, missions: 4 };
// 独立の計算（教科書の式から書く。教材の MODEL は使わない）
//   C = ε0 εr A / l（教科書 p.71 式(2)）（ε0 = 8.85×10^-12 F/m）、Q = CV、W = CV²/2、並列 C1+C2、直列 C1C2/(C1+C2)
const E0 = 8.85e-12;
const cap = (er, S, d) => er * E0 * S / d;
const mis = id => `FLOW.find(P=>P.id==="${id}").ok`;
const runSim = (w, name, set, sec, policy) => w.eval(`(()=>{const S=Object.assign(SIMS.${name}.init(),${JSON.stringify(set)});const pol=${policy || 'null'};for(let k=0;k<${Math.round(sec / 0.05)};k++){if(pol)pol(S);SIMS.${name}.step(S,0.05)}return S})()`);
// 線のシミュレーター：本数 = 12 × 面積 × 電池 ÷ すき間（初期 面積1・すき間2・電池1 → 6本）
const lines = (S, V, d) => 12 * S * V / d;
let combos12 = 0; for (let S = 1; S <= 3; S++) for (let d = 1; d <= 4; d++) for (let V = 1; V <= 3; V++) if (lines(S, V, d) === 12) combos12++;
// 数のシミュレーター：空気で 354 pF にできる組み合わせ
let combos354 = 0; for (let S = 100; S <= 400; S += 100) for (const d of [0.5, 1, 2, 4]) if (Math.abs(cap(1, S / 1e4, d / 1000) - 354e-12) < 0.05e-12) combos354++;
const qa = id => w => w.eval(`QI["${id}"].a`);
const CALC = [
  { name: 'C ＝ εS/d：空気・0.01m²・1mm ＝ 88.5pF（先生メモの最初の値）', actual: w => w.eval('MODEL.C(1,0.01,0.001)'), expect: 88.5e-12, tol: 1e-15 },
  { name: 'C：フィルム（比誘電率3）で3倍', actual: w => w.eval('MODEL.C(MODEL.film,0.01,0.001)/MODEL.C(1,0.01,0.001)'), expect: 3, tol: 1e-9 },
  { name: 'Q ＝ CV：88.5pF × 10V ＝ 885pC', actual: w => w.eval('MODEL.Q(MODEL.C(1,0.01,0.001),10)'), expect: cap(1, 0.01, 0.001) * 10, tol: 1e-18 },
  { name: 'W ＝ ½CV²：88.5pF・10V ＝ 4.425nJ', actual: w => w.eval('MODEL.W(88.5e-12,10)'), expect: 0.5 * 88.5e-12 * 100, tol: 1e-18 },
  { name: '線：最初は6本（先生メモ）', actual: w => { const S = w.eval('SIMS.lines.init()'); return w.eval(`MODEL.lines(${S.S},${S.V},${S.d})`); }, expect: lines(1, 1, 2), tol: 0 },
  { name: '線：面積2倍・電池2個・すき間半分で、それぞれ2倍', actual: w => w.eval('[MODEL.lines(2,1,2),MODEL.lines(1,2,2),MODEL.lines(1,1,1)].every(n=>n===12)?1:0'), expect: 1, tol: 0 },
  { name: '線：本数はいつも整数（描ける）', actual: w => w.eval('(()=>{for(let s=1;s<=3;s++)for(let d=1;d<=4;d++)for(let v=1;v<=3;v++)if(!Number.isInteger(MODEL.lines(s,v,d)))return 0;return 1})()'), expect: 1, tol: 0 },
  { name: '線：12本の組み合わせは6通り（先生メモ）・3つ以上ある', actual: () => combos12, expect: 6, tol: 0 },
  { name: '線：シミュレーターが12本の組み合わせを数える（同じものは1回）', actual: w => runSim(w, 'lines', { S: 2, d: 2, V: 1 }, 1).found.length, expect: 1, tol: 0 },
  { name: 'm1：3つで合格、2つで不合格', actual: w => (w.eval(mis('m1'))({ found: ['a', 'b', 'c'] }) && !w.eval(mis('m1'))({ found: ['a', 'b'] })) ? 1 : 0, expect: 1, tol: 0 },
  { name: 'm2：354pF は空気で2通り（先生メモ「やり方は2つ」）', actual: () => combos354, expect: 2, tol: 0 },
  { name: 'm2：400cm²・1mm・空気で合格', actual: w => w.eval(mis('m2'))({ S: 400, di: 1, V: 10, mat: 0 }) ? 1 : 0, expect: 1, tol: 0 },
  { name: 'm2：200cm²・0.5mm・空気で合格', actual: w => w.eval(mis('m2'))({ S: 200, di: 0, V: 3, mat: 0 }) ? 1 : 0, expect: 1, tol: 0 },
  { name: 'm2：最初の状態・フィルムでは不合格', actual: w => (w.eval(mis('m2'))(w.eval('SIMS.lab.init()')) || w.eval(mis('m2'))({ S: 400, di: 1, V: 10, mat: 1 })) ? 1 : 0, expect: 0, tol: 0 },
  { name: '充電：はずしている間、ためた電気は残る', actual: w => runSim(w, 'charge', {}, 6, 'S=>{S.mode=S.t<3?"batt":"off"}').Q, expect: 1, tol: 0.01 },
  { name: '放電：ランプにつなぐと 2秒でほぼ 0', actual: w => runSim(w, 'charge', {}, 7, 'S=>{S.mode=S.t<3?"batt":S.t<5?"off":"lamp"}').Q, expect: 0, tol: 0.01 },
  { name: 'K1：10µF × 12V ＝ 120µC', actual: qa('K1'), expect: 10e-6 * 12 * 1e6, tol: 1e-9 },
  { name: 'K2：60µC ÷ 5V ＝ 12µF', actual: qa('K2'), expect: 12, tol: 1e-9 },
  { name: 'K3：500µC ÷ 100µF ＝ 5V', actual: qa('K3'), expect: 5, tol: 1e-9 },
  { name: 'K5：面積3倍・すき間半分 ＝ 6倍', actual: qa('K5'), expect: cap(1, 3, 0.5) / cap(1, 1, 1), tol: 1e-9 },
  { name: 'K6：8.85e-12 × 0.02 ÷ 0.001 ＝ 177pF', actual: qa('K6'), expect: 177, tol: 1e-6 },
  { name: 'K7：½ × 100µF × 10² ＝ 5mJ', actual: qa('K7'), expect: 0.5 * 100e-6 * 100 * 1000, tol: 1e-9 },
  { name: 'K6 と数のシミュレーター（200cm²・1mm）が同じ 177.0pF', actual: w => w.eval('MODEL.C(1,200/1e4,MODEL.D[1]/1000)*1e12'), expect: 177, tol: 1e-6 },
  { name: 'K8：8.85e-12 × 2.2 × 0.01 ÷ 0.001 ＝ 194.7pF', actual: qa('K8'), expect: 8.85e-12 * 2.2 * 0.01 / 0.001 * 1e12, tol: 1e-6 },
  { name: 'K8：解説の「195 pF」でも正解の範囲', actual: w => Math.abs(195 - w.eval('QI.K8.a')) <= w.eval('QI.K8.tol') ? 1 : 0, expect: 1, tol: 0 },
  { name: 'K9：½ × 0.04C × 100V ＝ 2J', actual: qa('K9'), expect: 2, tol: 1e-9 },
  { name: '計算①の例：22µF × 5V ＝ 110µC（解き方ページ）', actual: w => /110 µC/.test(w.eval('PAGES.find(P=>/計算①/.test(P.title)).html')) ? w.eval('MODEL.Q(22e-6,5)*1e6') : -1, expect: 22 * 5, tol: 1e-9 },
  { name: '計算②の例：空気・20cm²・1mm ＝ 17.7pF（解き方ページ）', actual: w => /17\.7 pF/.test(w.eval('PAGES.find(P=>/計算②/.test(P.title)).html')) ? w.eval('MODEL.C(1,20e-4,1e-3)*1e12') : -1, expect: 8.85 * 2, tol: 1e-9 },
  { name: '計算③の例：½ × 10µF × 20² ＝ 2mJ（解き方ページ）', actual: w => /2 mJ/.test(w.eval('PAGES.find(P=>/計算③/.test(P.title)).html')) ? w.eval('MODEL.W(10e-6,20)*1e3') : -1, expect: 0.5 * 10e-6 * 400 * 1000, tol: 1e-9 },
  { name: '練習の問題は 12問すべて、どこかのページで出る', actual: w => w.eval('Q.filter(q=>FLOW.some(P=>P.qid===q.id||P.q===q.id)).length'), expect: 12, tol: 0 },
  { name: 'm0：電池2個でためる→はずす→ランプ で合格', actual: w => w.eval(mis('m0'))(runSim(w, 'charge', { n: 2 }, 8, 'S=>{S.mode=S.t<3?"batt":S.t<5?"off":"lamp"}')) ? 1 : 0, expect: 1, tol: 0 },
  { name: 'm0：電池1個のままでは不合格（2個でくらべていない）', actual: w => w.eval(mis('m0'))(runSim(w, 'charge', {}, 8, 'S=>{S.mode=S.t<3?"batt":S.t<5?"off":"lamp"}')) ? 1 : 0, expect: 0, tol: 0 },
  { name: 'm0：はずさずにランプへ切りかえると不合格', actual: w => w.eval(mis('m0'))(runSim(w, 'charge', { n: 2 }, 8, 'S=>{S.mode=S.t<3?"batt":"lamp"}')) ? 1 : 0, expect: 0, tol: 0 },
  { name: '充電：電池2個で、たまる量は2倍（Q は V に比例）', actual: w => runSim(w, 'charge', { n: 2, mode: 'batt' }, 5).Q / runSim(w, 'charge', { n: 1, mode: 'batt' }, 5).Q, expect: 2, tol: 1e-6 },
  { name: '充電：つり合うと流れが止まる（5秒後の流れ ≒ 0）', actual: w => Math.abs(runSim(w, 'charge', { n: 3, mode: 'batt' }, 5).I), expect: 0, tol: 0.01 },
  { name: 'タッチ：素手は読み取れる・手ぶくろは読み取れない', actual: w => w.eval('(MODEL.sense(0,0)>=MODEL.senseMin && MODEL.sense(0,1)<MODEL.senseMin)?1:0'), expect: 1, tol: 0 },
  { name: 'タッチ：指の真下の板がいちばん大きく変わる', actual: w => w.eval('(MODEL.sense(0,0)>MODEL.sense(1,0) && MODEL.sense(1,0)>MODEL.sense(2,0))?1:0'), expect: 1, tol: 0 },
  { name: 'タッチ：★は3つで、最初の指の場所とは別・画面の中', actual: w => w.eval('(()=>{const S=SIMS.touch.init();return TSTARS.length===3&&TSTARS.every(([x,y])=>x>=0&&x<4&&y>=0&&y<6&&!(x===S.fx&&y===S.fy))?1:0})()'), expect: 1, tol: 0 },
  { name: 'mt：★3つ＋手ぶくろで動かす で合格', actual: w => w.eval(`(()=>{const S=SIMS.touch.init();touchCheck(S);for(const [x,y] of TSTARS){S.fx=x;S.fy=y;touchCheck(S)}S.glove=1;touchCheck(S);S.fx=2;S.fy=2;touchCheck(S);return ${mis('mt')}(S)?1:0})()`), expect: 1, tol: 0 },
  { name: 'mt：手ぶくろをしたままでは★を取れない（不合格）', actual: w => w.eval(`(()=>{const S=SIMS.touch.init();S.glove=1;touchCheck(S);for(const [x,y] of TSTARS){S.fx=x;S.fy=y;touchCheck(S)}return ${mis('mt')}(S)?1:0})()`), expect: 0, tol: 0 },
  { name: 'mt：★を取っただけ（手ぶくろを試していない）では不合格', actual: w => w.eval(`(()=>{const S=SIMS.touch.init();touchCheck(S);for(const [x,y] of TSTARS){S.fx=x;S.fy=y;touchCheck(S)}return ${mis('mt')}(S)?1:0})()`), expect: 0, tol: 0 },
  // 図を指で直接さわる（ptr）。座標は図の中の位置（800×450）
  { name: 'さわる：左のスイッチをタップで電池につながり、もう一度で外れる', actual: w => w.eval('(()=>{const S=SIMS.charge.init(),P=SIMS.charge.ptr;P.down(S,230,90);const a=S.mode;P.down(S,230,90);return a==="batt"&&S.mode==="off"?1:0})()'), expect: 1, tol: 0 },
  { name: 'さわる：右のスイッチをタップでランプにつながる（電池は外れる）', actual: w => w.eval('(()=>{const S=SIMS.charge.init(),P=SIMS.charge.ptr;P.down(S,230,90);P.down(S,630,90);return S.mode==="lamp"?1:0})()'), expect: 1, tol: 0 },
  { name: 'さわる：予備の電池をタップで 1→2→3個、3個より増えない', actual: w => w.eval('(()=>{const S=SIMS.charge.init(),P=SIMS.charge.ptr;P.down(S,45,387);const a=S.n;P.down(S,45,387);P.down(S,45,387);return a*10+S.n})()'), expect: 23, tol: 0 },
  { name: 'さわる：つないだ電池をタップで外れる（1個より減らない）', actual: w => w.eval('(()=>{const S=SIMS.charge.init(),P=SIMS.charge.ptr;S.n=2;P.down(S,100,215);P.down(S,100,215);return S.n})()'), expect: 1, tol: 0 },
  { name: 'さわる：何もない所をタップしても変わらない', actual: w => w.eval('(()=>{const S=SIMS.charge.init(),P=SIMS.charge.ptr;P.down(S,400,300);return S.mode==="off"&&S.n===1?1:0})()'), expect: 1, tol: 0 },
  { name: 'さわる（線）：↔ を右へ引くと面積3倍、↕ を上へ引くと間隔1mm', actual: w => w.eval('(()=>{const S=SIMS.lines.init(),L=SIMS.lines,P=L.ptr;let G=L.geo(S);const a=P.down(S,G.gx,G.yT-5);P.move(S,740,G.yT,a);G=L.geo(S);const b=P.down(S,G.gx,G.yB+5);P.move(S,G.gx,250,b);return a==="A"&&b==="l"?S.S*10+S.d:-1})()'), expect: 31, tol: 0 },
  { name: 'さわる（線）：引っぱって12本にすると記録される', actual: w => w.eval('(()=>{const S=SIMS.lines.init(),L=SIMS.lines,P=L.ptr;const G=L.geo(S);const a=P.down(S,G.gx,G.yT-5);P.move(S,490+140+26,G.yT,a);return S.S===2&&S.found.length===1?1:0})()'), expect: 1, tol: 0 },
  { name: 'さわる（線）：予備の電池をタップで電池2個', actual: w => w.eval('(()=>{const S=SIMS.lines.init();SIMS.lines.ptr.down(S,175,427);return S.V})()'), expect: 2, tol: 0 },
  { name: 'さわる（数）：↔ で 100→400cm²、↕ で 1→0.5mm、板の間タップでフィルム', actual: w => w.eval('(()=>{const S=SIMS.lab.init(),L=SIMS.lab,P=L.ptr;let G=L.geo(S);const a=P.down(S,G.gx,210);P.move(S,200+170+22,210,a);G=L.geo(S);const b=P.down(S,G.cx,G.gy);P.move(S,G.cx,210+7.5+30,b);G=L.geo(S);P.down(S,G.cx,210);return S.S+MODEL.D[S.di]*10+S.mat*1000})()'), expect: 400 + 5 + 1000, tol: 1e-9 },
  { name: 'さわる（数）：指で作った形でも m2 に合格できる（400cm²・1mm・空気）', actual: w => w.eval(`(()=>{const S=SIMS.lab.init(),L=SIMS.lab,P=L.ptr;const G=L.geo(S);const a=P.down(S,G.gx,210);P.move(S,392,210,a);return ${mis('m2')}(S)?1:0})()`), expect: 1, tol: 0 },
  { name: 'さわる（タッチ）：画面をなぞると指が動き、画面の外は無視する', actual: w => w.eval('(()=>{const S=SIMS.touch.init(),P=SIMS.touch.ptr;const a=P.down(S,76+52*1+26,46+52*1+26);P.move(S,76+52*3+26,46+52*3+26);const b=P.down(S,600,200);return a==="finger"&&b===null&&S.fx===3&&S.fy===3&&S.got.length===2?1:0})()'), expect: 1, tol: 0 },
];
/* ============ ★ここまで ============ */

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ok  ' + name); }
  else { fail++; console.log('  NG  ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra).slice(0, 300) : '')); }
}
const errors = [];
// opt.hash：'#sensei' など。opt.store：localStorage に先に入れる {キー:文字列}。opt.noStorage：localStorage が使えない
function open(opt = {}) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/Not implemented: HTMLCanvasElement/.test(e.message)) errors.push(e.message); });
  vc.on('error', m => errors.push(String(m)));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/k/' + (opt.hash || ''), virtualConsole: vc,
    beforeParse(w) {
      if (opt.noStorage) Object.defineProperty(w, 'localStorage', { get() { throw new Error('SecurityError'); } });
      else for (const [k, s] of Object.entries(opt.store || {})) w.localStorage.setItem(k, s);
      // 実環境（Classroom のサンドボックス）では confirm が常に false。alert は使わない約束
      w.confirm = () => false; w.alert = () => { throw new Error('alert は使わない'); }; w.prompt = () => null;
    },
  });
  return dom.window;
}
const $ = (w, sel) => w.document.querySelector(sel);
const click = (w, sel) => { const e = $(w, sel); if (!e) throw new Error('ない: ' + sel); e.click(); };
const cur = w => w.eval('FLOW[st.p]');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 今の問題に答える（right：正しく／まちがえて）
function answer(w, q, right) {
  if (q.t === 'one') click(w, `#qbox .opt[data-k="${right ? 0 : 1}"]`);
  else if (q.t === 'multi') { const ks = right ? q.a : [...Array(q.o.length).keys()].filter(k => !q.a.includes(k)).slice(0, 1); ks.forEach(k => click(w, `#qbox .opt[data-k="${k}"]`)); click(w, '#qbox #go'); }
  else if (q.t === 'term') { const bank = w.eval('BANK'); const word = right ? q.a[0] : bank.find(x => !q.a.includes(x)); click(w, `#qbox .bank .opt[data-w="${word}"]`); }
  else if (q.t === 'num') { $(w, '#numIn').value = String(right ? q.a : q.a * 3 + 7); click(w, '#qbox #go'); }
  else if (q.t === 'w') { $(w, '#wIn').value = 'テストの答えを十文字以上書きます。'; click(w, '#qbox #go'); [...w.document.querySelectorAll('#qbox .btn')].find(b => b.textContent === (right ? 'できた' : 'できなかった')).click(); }
}
// 小テストを受ける（right：全部正しく／全部まちがえて）
async function takeTest(w, right, no = '0101') {
  if ($(w, '#no')) $(w, '#no').value = no; click(w, '#tgo');
  const set = w.eval('st.test.set');
  for (let k = 0; k < set.length; k++) {
    const q = w.eval(`QI["${set[k]}"]`);
    if (q.t === 'one') click(w, `#card .opt[data-k="${right ? 0 : 1}"]`);
    else if (q.t === 'multi') { (right ? q.a : [q.o.findIndex((_, i) => !q.a.includes(i))]).forEach(i => click(w, `#card .opt[data-k="${i}"]`)); }
    else if (q.t === 'term') { const word = right ? q.a[0] : w.eval('BANK').find(x => !q.a.includes(x)); click(w, `#card .bank .opt[data-w="${word}"]`); }
    else if (q.t === 'num') { const e = $(w, '#numIn'); e.value = String(right ? q.a : q.a + 1000); e.dispatchEvent(new w.Event('input')); }
    click(w, '#tnext');
  }
  click(w, '#send'); await sleep(1700);
  return set;
}

(async () => {
  console.log('■ 0 禁止事項（ソースを読む）');
  {
    const code = html.replace(/<!--[\s\S]*?-->/g, '');
    ok('外からファイルを読まない（http の src / href / @import / url()）', !/(src|href)\s*=\s*["']?https?:|@import|url\(\s*["']?https?:/i.test(code), (code.match(/(src|href)\s*=\s*["']?https?:[^"' >]*/gi) || []).slice(0, 5));
    ok('Google Fonts を使わない', !/fonts\.(googleapis|gstatic)\.com/.test(code));
    ok('外への通信がない（fetch / XMLHttpRequest / sendBeacon / WebSocket）', !/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(code));
    ok('confirm / alert / prompt を使わない', !/\b(confirm|alert|prompt)\(/.test(code.replace(/\.(confirm|alert|prompt)\b/g, '')));
    ok('ライトモード固定（meta と CSS の両方、ダークの切りかえなし）', /<meta name="color-scheme" content="light">/.test(code) && /color-scheme:\s*light/.test(code) && !/prefers-color-scheme:\s*dark/.test(code));
    ok('版の表示 VER が YYYY-MM-DD＋英小文字', /const VER = "\d{4}-\d{2}-\d{2}[a-z]+"/.test(code));
    ok('ファイルが 300KB 以下（重いと Chromebook で遅い）', Buffer.byteLength(html) <= 300 * 1024, Math.round(Buffer.byteLength(html) / 1024) + 'KB');
    ok('viewport の指定がある', /name="viewport"/.test(code));
  }

  console.log('■ 1 データ');
  {
    const w = open();
    const { Q, TERMS, PAGES, SECS, SIMS, CH, BANK, TEST, FLOW } = w.eval('({Q,TERMS,PAGES,SECS,SIMS,CH,BANK,TEST,FLOW})');
    const T = ['one', 'multi', 'term', 'num', 'w'];
    ok(`問題が ${EXPECT.questions} 問`, Q.length === EXPECT.questions, Q.length);
    ok('id に重複がない', new Set(Q.map(q => q.id)).size === Q.length);
    ok('種類はどれも one / multi / term / num / w', Q.every(q => T.includes(q.t)), Q.filter(q => !T.includes(q.t)).map(q => q.id));
    ok('どの問題も分野 ch がある', Q.every(q => CH[q.ch]), Q.filter(q => !CH[q.ch]).map(q => q.id));
    const dup = Q.map(q => q.q).filter((s, i, a) => a.indexOf(s) !== i);
    ok('問題文に重複がない', !dup.length, dup);
    const ch = Q.filter(q => q.t === 'one' || q.t === 'multi');
    ok('選択肢は 3〜6 つ', ch.every(q => q.o.length >= 3 && q.o.length <= 6), ch.filter(q => q.o.length < 3 || q.o.length > 6).map(q => q.id));
    ok('同じ問題の中に同じ選択肢がない', ch.every(q => new Set(q.o).size === q.o.length), ch.filter(q => new Set(q.o).size !== q.o.length).map(q => q.id));
    ok('すべて選ぶ：正解は2つ以上・全部ではない・範囲内', Q.filter(q => q.t === 'multi').every(q => q.a.length >= 2 && q.a.length < q.o.length && q.a.every(k => k >= 0 && k < q.o.length)));
    const longest = Q.filter(q => q.t === 'one' && q.o.length > 2).filter(q => q.o[0].length > Math.max(...q.o.slice(1).map(s => s.length)));
    const oneN = Q.filter(q => q.t === 'one').length;
    ok('「正解だけが一番長い」問題が 35% 以下（長さで当てられない）', !oneN || longest.length / oneN <= 0.35, longest.map(q => q.id));
    ok('選ぶ問題・数の問題には解説 e がある', Q.filter(q => q.t !== 'w').every(q => q.e && q.e.length >= 5), Q.filter(q => q.t !== 'w' && !(q.e && q.e.length >= 5)).map(q => q.id));
    ok('語群の問題：正解が語群にある', Q.filter(q => q.t === 'term').every(q => BANK.includes(q.a[0])));
    ok('語群の問題：問題文に答えの言葉が入っていない', Q.filter(q => q.t === 'term').every(q => !q.a.some(a => q.q.includes(a))), Q.filter(q => q.t === 'term' && q.a.some(a => q.q.includes(a))).map(q => q.id));
    ok('語群に重複がない', new Set(BANK).size === BANK.length);
    ok('数の問題：正解は有限の数、誤差は 0 以上', Q.filter(q => q.t === 'num').every(q => Number.isFinite(q.a) && (q.tol == null || q.tol >= 0)));
    ok('記述の問題：模範解答と観点2つ', Q.filter(q => q.t === 'w').every(q => q.m && q.k && q.k.length === 2));
    ok('問題の用語 term は用語欄にある', Q.every(q => !q.term || TERMS[q.term]), Q.filter(q => q.term && !TERMS[q.term]).map(q => q.term));
    ok('ページの章 sec は SECS にある', PAGES.every(P => SECS.includes(P.sec)), PAGES.filter(P => !SECS.includes(P.sec)).map(P => P.sec));
    ok('ページの用語は用語欄にある', PAGES.every(P => (P.terms || []).every(t => TERMS[t])), PAGES.flatMap(P => (P.terms || []).filter(t => !TERMS[t])));
    ok('ページの問題 q は問題にある', PAGES.every(P => !P.q || Q.some(q => q.id === P.q)));
    ok('ページのシミュレーターは SIMS にある', PAGES.every(P => !P.sim || SIMS[P.sim]));
    const ms = PAGES.filter(P => P.kind === 'sim');
    ok(`ミッションが ${EXPECT.missions} つ・id が重複なし・合格条件あり`, ms.length === EXPECT.missions && new Set(ms.map(P => P.id)).size === ms.length && ms.every(P => P.id && typeof P.ok === 'function'), ms.length);
    if (PAGES.some(P => P.kind === 'test'))
      ok('小テスト：分野ごとに出せる問題が足りる', Object.entries(TEST.plan).every(([c, n]) => Q.filter(q => q.ch === c && TEST.types.includes(q.t)).length >= n));
    ok('ページの並びが組み立てられる（FLOW）', FLOW.length >= PAGES.length);
    const words = Object.keys(TERMS).filter(t => !html.replace(/const TERMS[\s\S]*?\};/, '').includes(t));
    ok('用語欄の言葉は、どこかのページか問題で使っている', !words.length, words);
  }

  console.log('■ 2 計算の検証（独立に計算し直した値と突き合わせる）');
  {
    const w = open();
    for (const c of CALC) { let a; try { a = c.actual(w); } catch (e) { a = 'エラー: ' + e.message; } if (c.str !== undefined) ok(c.name, a === c.str && a !== '', { 教材: a, 独立計算: c.str }); else ok(c.name, typeof a === 'number' && Math.abs(a - c.expect) <= c.tol, { 教材: a, 独立計算: c.expect }); }
  }

  console.log('■ 3 通しで解く');
  for (const right of [true, false]) {
    const w = open();
    let guard = 0;
    while (guard++ < 500) {
      const P = cur(w);
      const qid = P.kind === 'drill' ? P.qid : P.q;
      if (qid && w.eval(`st.ans["${qid}"]`) === undefined) answer(w, w.eval(`QI["${qid}"]`), right);
      if (P.kind === 'test') await takeTest(w, right);
      if (P.kind === 'end') break;
      ok(`「次へ」が押せる（${P.sec}：${P.title || ''}${P.sub ? ' ' + P.sub : ''}）`, !$(w, '#next').disabled);
      click(w, '#next');
    }
    const n = w.eval('scoreBy().n');
    ok(right ? '全問正解：まとめの点が満点' : '全問不正解：まとめの点が 0', $(w, '#endScore').textContent === (right ? `${n} / ${n}` : `0 / ${n}`), $(w, '#endScore').textContent);
    if (w.eval('MISSIONS.length')) ok('まとめのミッション数の分母が、ミッションの数と同じ', $(w, '#endMis').textContent.endsWith('/ ' + w.eval('MISSIONS.length')));
    if (w.eval('st.test')) ok(right ? '小テスト：全問正解で満点' : '小テスト：全問不正解で 0 点', w.eval('st.test.score') === (right ? w.eval('st.test.set.length') : 0), w.eval('st.test.score'));
  }
  {
    const w = open();
    const qp = w.eval('FLOW.findIndex(P=>P.kind==="drill")');
    if (qp >= 0) {
      w.eval(`st.p=${qp};render()`);
      ok('答える前は「次へ」が押せない', $(w, '#next').disabled);
      answer(w, cur(w).qid && w.eval(`QI["${cur(w).qid}"]`), false);
      ok('まちがえても「次へ」が押せる（正解と解説が出る）', !$(w, '#next').disabled && /正解は|ちがいます/.test($(w, '#qbox').textContent));
    }
    const terms = Object.keys(w.eval('TERMS'));
    ok('右の用語欄が出る', !!$(w, '#gloss h2'));
    void terms;
  }

  console.log('■ 4 先生用（#sensei）');
  {
    const w = open({ hash: '#sensei' });
    ok('先生用の帯が出る', !$(w, '#sbar').hidden);
    ok('保存の箱が生徒と別', w.eval('KEY') !== open().eval('KEY') && /sensei/.test(w.eval('KEY')));
    const qp = w.eval('FLOW.findIndex(P=>P.kind==="drill")');
    if (qp >= 0) { w.eval(`st.p=${qp};render()`); ok('答えなくても次へ進める', !$(w, '#next').disabled); ok('正解の印が見える', !!$(w, '.sensei-ans')); }
    ok('ページへ飛ぶ選択肢が全ページ分ある', w.document.querySelectorAll('#sJump option').length === w.eval('FLOW.length'));
    const s = open(); ok('生徒の画面には先生用の帯が出ない', $(s, '#sbar').hidden && !$(s, '.sensei-ans'));
    s.document.dispatchEvent(new s.KeyboardEvent('keydown', { key: 'n' }));
    ok('N キーで先生用メモが出る', !$(s, '#note').hidden);
  }

  console.log('■ 5 保存');
  {
    const w = open(); const qp = w.eval('FLOW.findIndex(P=>P.kind==="drill")');
    w.eval(`st.p=${Math.max(qp, 1)};save();render()`);
    if (qp >= 0) answer(w, w.eval(`QI["${cur(w).qid}"]`), true);
    const key = w.eval('KEY'), saved = w.localStorage.getItem(key);
    const w2 = open({ store: { [key]: saved } });
    ok('開き直すと同じページから', w2.eval('st.p') === w.eval('st.p'));
    if (qp >= 0) ok('答えが残っている', JSON.stringify(w2.eval('st.ans')) === JSON.stringify(w.eval('st.ans')));
    const w3 = open({ store: { [key]: '{こわれた' } });
    ok('こわれた記録でも最初から動く', w3.eval('st.p') === 0 && !!$(w3, '#card h2'));
    const w4 = open({ noStorage: true });
    ok('localStorage が使えなくても動く', !!$(w4, '#card h2'));
    if (cur(w4).q) answer(w4, w4.eval(`QI["${cur(w4).q}"]`), false); // 1ページ目は予想の問題
    click(w4, '#next'); ok('localStorage が使えなくても次へ進める', w4.eval('st.p') === 1);
  }

  if (open().eval('FLOW.some(P=>P.kind==="test")')) {
    console.log('■ 6 小テスト');
    const toTest = w => { w.eval('st.p=FLOW.findIndex(P=>P.kind==="test");render()'); };
    {
      const w = open(); toTest(w);
      ok('受ける前は「次へ」が押せない', $(w, '#next').disabled);
      if (w.eval('TEST.no !== false')) {
        $(w, '#no').value = '12'; click(w, '#tgo'); ok('出席番号が4けたでないと始まらない', !w.eval('st.test') && /4けた/.test($(w, '#nomsg').textContent));
        $(w, '#no').value = '０１０２'; click(w, '#tgo'); ok('全角の数字でも始まる', w.eval('st.test && st.test.no') === '0102');
      } else { ok('出席番号を使わない設定：番号の欄がない', !$(w, '#no')); click(w, '#tgo'); ok('出席番号なしで始まる', !!w.eval('st.test')); }
      ok('受けている間は「前へ・次へ」を隠す', $(w, '#foot').hidden);
      const plan = w.eval('TEST.plan'), set = w.eval('st.test.set');
      ok('分野ごとの数どおりに出る', Object.entries(plan).every(([c, n]) => set.filter(id => w.eval(`QI["${id}"].ch`) === c).length === n) && new Set(set).size === set.length);
      ok('時間が表示される', /のこり \d+:\d\d/.test($(w, '#timer').textContent));
      w.eval('st.test.i=st.test.set.length;render()');
      click(w, '#send'); ok('未回答があると1回目の「提出する」では出さない', !w.eval('st.test.sent') && !!$(w, '.warn'));
      click(w, '.jump .btn[data-k="0"]'); ok('番号を押すとその問題へ', w.eval('st.test.i') === 0);
      w.eval('st.test.i=st.test.set.length;st.test.warn=true;render()'); click(w, '#send'); await sleep(1700);
      ok('2回目の「提出する」で提出', !!w.eval('st.test.sent'));
      const key = w.eval('KEY'); const w2 = open({ store: { [key]: w.localStorage.getItem(key) } }); toTest(w2);
      ok('提出後に開き直しても、結果のまま（受け直せない）', !!$(w2, '.rv') && !$(w2, '#tgo') && ![...w2.document.querySelectorAll('#card .btn')].some(b => /もう一度/.test(b.textContent)));
    }
    {
      const w = open(); toTest(w); if ($(w, '#no')) $(w, '#no').value = '0103'; click(w, '#tgo');
      const key = w.eval('KEY'); w.eval('st.test.dl=Date.now()-1000;save()');
      const w2 = open({ store: { [key]: w.localStorage.getItem(key) } }); toTest(w2); await sleep(50);
      ok('開き直したとき時間切れなら、その場で採点', !!w2.eval('st.test.sent') && w2.eval('st.test.timeUp') === true);
    }
    {
      const w = open({ hash: '#sensei' }); toTest(w); await takeTest(w, true, '9999');
      ok('先生用は何度でも受け直せる', [...w.document.querySelectorAll('#card .btn')].some(b => /もう一度/.test(b.textContent)));
    }
  }

  console.log('■ 7 エラー');
  ok('スクリプトのエラーがない', !errors.length, errors.slice(0, 5));

  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
