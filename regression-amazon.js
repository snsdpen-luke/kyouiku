// kyouzai の確認スクリプト（jsdom）。ひな形 template.html から作った教材用。
//   写して regression-<フォルダ>.js にし、★授業ごと の所（CALC と EXPECT）だけ書きかえる。
//   node regression-<フォルダ>.js <本体>.html
// 見るもの：0 禁止事項  1 データ  2 計算の検証（独立に計算し直す）  3 通しで解く  4 先生用  5 保存  6 小テスト  7 エラー
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || 'template.html';
const html = fs.readFileSync(file, 'utf8');

/* ============ ★授業ごと ============ */
// 期待する数（問題を足したら直す）
const EXPECT = { questions: 23, missions: 2 };   // 2026-12-03b：物流の話を外し AWS とデータセンターだけに（A1 は使わないが計算の確かめのため残す）
// 計算の検証：決算の発表の数から、ここで別に計算し直す（教材の MODEL を使わない）
//   出典：Amazon.com Announces Fourth Quarter Results（2026-02-05）Full Year 2025：
//   net sales $716.9B、operating income $80.0B、AWS net sales $128.7B、AWS operating income $45.6B
//   国の予算：令和7年度一般会計予算 115兆5,415億円。為替は 1ドル＝150円
const salesCho = 716.9e9 * 150 / 1e12;                 // 約107.5兆円
// 都市の緯度・経度（理科年表・地理院の県庁所在地の値を小数2けたに丸めたもの）と、地方のおよその人口［百万人］
const C = { 札幌: [43.06, 141.35, 5], 仙台: [38.27, 140.87, 8], 東京: [35.68, 139.77, 44], 名古屋: [35.18, 136.91, 21], 大阪: [34.69, 135.50, 22], 広島: [34.39, 132.46, 7], 高松: [34.34, 134.05, 4], 福岡: [33.59, 130.40, 14] };
const rad = x => x * Math.PI / 180;
const gc = (a, b) => 6371 * Math.acos(Math.min(1, Math.sin(rad(a[0])) * Math.sin(rad(b[0])) + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]))));
const avgOf = ws => Object.values(C).reduce((t, c) => t + c[2] * Math.min(...ws.map(n => gc(c, C[n]))), 0) / 125;
const names = Object.keys(C); let passCount = 0;
for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) for (let c = b + 1; c < 8; c++) if (avgOf([names[a], names[b], names[c]]) <= 100) passCount++;
const CALC = [
  // Netflix の世界ゲーム：独立に計算（待ち時間 0.2 + 距離/120、見る人で重みづけ）
  // 作品を箱に入れるゲーム（2026-12-03q：8地域・16作品・割合は生徒に見せない）。割合の表は教材のコードを使わずに書き直して突き合わせる
  { name: '作品：割合の表が教材と同じ（8地域×16作品・各100%）', actual: w => { const L=[[8,5,3,25,20,4,2,5,1,0,0,1,18,5,0,3],[8,2,5,18,2,30,20,1,0,0,0,1,1,5,0,7],[7,3,2,18,4,6,25,22,1,2,1,1,0,4,0,4],[5,3,2,15,2,3,22,2,8,1,2,30,0,3,0,2],[6,4,2,14,1,2,18,1,10,3,33,1,0,4,0,1],[6,5,2,10,1,0,3,1,35,25,2,1,0,6,0,3],[12,35,20,12,1,0,3,1,0,0,0,0,0,6,3,7],[35,18,8,10,1,0,3,2,0,0,0,0,0,6,12,5]]; return L.every(r => r.length === 16 && r.reduce((a,b)=>a+b,0) === 100) && w.eval('JSON.stringify(MODEL.NF.like)') === JSON.stringify(L) && w.eval('MODEL.NF.works.length') === 16 ? 1 : 0; }, expect: 1, tol: 0 },
  { name: '作品：最もよい入れ方で平均66.25%', actual: w => w.eval('MODEL.nfAvg(' + JSON.stringify((()=>{const L=[[8,5,3,25,20,4,2,5,1,0,0,1,18,5,0,3],[8,2,5,18,2,30,20,1,0,0,0,1,1,5,0,7],[7,3,2,18,4,6,25,22,1,2,1,1,0,4,0,4],[5,3,2,15,2,3,22,2,8,1,2,30,0,3,0,2],[6,4,2,14,1,2,18,1,10,3,33,1,0,4,0,1],[6,5,2,10,1,0,3,1,35,25,2,1,0,6,0,3],[12,35,20,12,1,0,3,1,0,0,0,0,0,6,3,7],[35,18,8,10,1,0,3,2,0,0,0,0,0,6,12,5]];return L.map(r=>r.map((v,k)=>[v,k]).sort((a,b)=>b[0]-a[0]).slice(0,3).map(x=>x[1]));})()) + ')'), expect: (()=>{const L=[[8,5,3,25,20,4,2,5,1,0,0,1,18,5,0,3],[8,2,5,18,2,30,20,1,0,0,0,1,1,5,0,7],[7,3,2,18,4,6,25,22,1,2,1,1,0,4,0,4],[5,3,2,15,2,3,22,2,8,1,2,30,0,3,0,2],[6,4,2,14,1,2,18,1,10,3,33,1,0,4,0,1],[6,5,2,10,1,0,3,1,35,25,2,1,0,6,0,3],[12,35,20,12,1,0,3,1,0,0,0,0,0,6,3,7],[35,18,8,10,1,0,3,2,0,0,0,0,0,6,12,5]];return L.reduce((s,r)=>s+[...r].sort((a,b)=>b-a).slice(0,3).reduce((a,b)=>a+b,0),0)/100/8;})(), tol: 1e-9 },
  { name: '作品：最もよい入れ方で「配信してみる」と合格、押す前は不合格', actual: w => { const ok = w.eval('FLOW.find(P=>P.id==="m4").ok'); const box = (()=>{const L=[[8,5,3,25,20,4,2,5,1,0,0,1,18,5,0,3],[8,2,5,18,2,30,20,1,0,0,0,1,1,5,0,7],[7,3,2,18,4,6,25,22,1,2,1,1,0,4,0,4],[5,3,2,15,2,3,22,2,8,1,2,30,0,3,0,2],[6,4,2,14,1,2,18,1,10,3,33,1,0,4,0,1],[6,5,2,10,1,0,3,1,35,25,2,1,0,6,0,3],[12,35,20,12,1,0,3,1,0,0,0,0,0,6,3,7],[35,18,8,10,1,0,3,2,0,0,0,0,0,6,12,5]];return L.map(r=>r.map((v,k)=>[v,k]).sort((a,b)=>b[0]-a[0]).slice(0,3).map(x=>x[1]));})(); return ok({ box, shown: true }) && !ok({ box, shown: false }) ? 1 : 0; }, expect: 1, tol: 0 },
  { name: '作品：どの3作品を全部の箱に入れても合格しない', actual: w => { const ok = w.eval('FLOW.find(P=>P.id==="m4").ok'); for (let a = 0; a < 16; a++) for (let b = a + 1; b < 16; b++) for (let c = b + 1; c < 16; c++) { const t = [a, b, c]; if (ok({ box: Array(8).fill(t), shown: true })) return 0; } return 1; }, expect: 1, tol: 0 },
  { name: '作品：前の版の保存（5地域）でも、8地域の空の箱から始まる', actual: w => w.eval('(()=>{const S=Object.assign(SIMS.haishin.init(),{box:[[0],[1],[2],[3],[4]],sel:4});const d=document.createElement("div");SIMS.haishin.ctrls(d,S,null);return S.box.length===8&&S.box.every(a=>a.length===0)?1:0})()'), expect: 1, tol: 0 },
  { name: '作品：最初の状態は不合格', actual: w => w.eval('FLOW.find(P=>P.id==="m4").ok(SIMS.haishin.init())') ? 1 : 0, expect: 0, tol: 0 },
  // 買う・借りる（目安の金額）：独立に計算。1台1か月 = 150万/60 + 20万/20 + 0.5kW×24×30×1.5×20円 = 45,800円
  { name: '1台1か月の費用 45,800円', actual: w => w.eval('MODEL.ownMonth()'), expect: 1.5e6/60 + 2e5/20 + 0.5*24*30*1.5*20, tol: 1e-6 },
  { name: '借りる1週間 = 360台日 × 2,400円 = 86.4万円', actual: w => w.eval('MODEL.rentCost()'), expect: (20*5+200+60)*100*24, tol: 1e-6 },
  { name: '200台買う1週間 ≒ 213.7万円', actual: w => w.eval('MODEL.ownCost(200)'), expect: 200*7*(1.5e6/60 + 2e5/20 + 0.5*24*30*1.5*20)/30, tol: 1e-6 },
  { name: '20台だと止まる日は2日', actual: w => w.eval('MODEL.downDays(20)'), expect: 2, tol: 0 },
  { name: '190台でも止まる日は1日', actual: w => w.eval('MODEL.downDays(190)'), expect: 1, tol: 0 },
  { name: 'ミッション3：借りると合格', actual: w => w.eval('FLOW.find(P=>P.id==="m3").ok({n:20,rent:true})') ? 1 : 0, expect: 1, tol: 0 },
  { name: 'ミッション3：買うだけでは、どの台数でも合格できない', actual: w => { const ok = w.eval('FLOW.find(P=>P.id==="m3").ok'); for (let n = 10; n <= 200; n += 10) if (ok({ n, rent: false })) return 1; return 0; }, expect: 0, tol: 0 },
  { name: 'ミッション3：最初の状態は不合格', actual: w => w.eval('FLOW.find(P=>P.id==="m3").ok(SIMS.kariru.init())') ? 1 : 0, expect: 0, tol: 0 },
  { name: '表：人の費用ぬきで200台 1か月 ≒ 916万円', actual: w => Math.round(w.eval('MODEL.ownMonth()') * 200 / 1e4), expect: Math.round(45800*200/1e4), tol: 0 },
  { name: '売上（兆円）≒ 107.5', actual: w => w.eval('MODEL.cho(MODEL.sales)'), expect: salesCho, tol: 1e-9 },
  { name: 'A1：売上は国の予算の「ほぼ同じ」（0.8〜1.2倍）', actual: w => { const r = w.eval('MODEL.cho(MODEL.sales)/MODEL.budget'); return r > 0.8 && r < 1.2 ? 1 : 0; }, expect: 1, tol: 0 },
  { name: 'A1 の正解が「ほぼ同じくらい」', actual: w => w.eval('QI.A1.o[0]') === 'ほぼ同じくらい' ? 1 : 0, expect: 1, tol: 0 },
  { name: 'A1 解説の売上（億ドル）= 7169', actual: w => +/約(\d+)億ドル/.exec(w.eval('QI.A1.e'))[1], expect: 7169, tol: 0 },
  { name: 'A1 解説の円（兆円）= 108（四捨五入）', actual: w => +/約(\d+)兆円で/.exec(w.eval('QI.A1.e'))[1], expect: Math.round(salesCho), tol: 0 },
  { name: 'B1：AWS のもうけの割合 ≒ 0.57', actual: w => w.eval('MODEL.share(MODEL.awsOp,MODEL.op)'), expect: 45.6 / 80.0, tol: 1e-9 },
  { name: 'B1 の正解「約6割」が独立計算の四捨五入と同じ', actual: w => +/約(\d)割/.exec(w.eval('QI.B1.o[0]'))[1], expect: Math.round(45.6 / 80.0 * 10), tol: 0 },
  { name: 'B1 解説：売上での AWS は約2割', actual: w => +/売上では AWS は約(\d)割/.exec(w.eval('QI.B1.e'))[1], expect: Math.round(128.7 / 716.9 * 10), tol: 0 },
  { name: 'B1 解説：営業利益 800億ドル・AWS 456億ドル', actual: w => /約800億ドル/.test(w.eval('QI.B1.e')) && /約456億ドル/.test(w.eval('QI.B1.e')) ? 1 : 0, expect: 1, tol: 0 },
  // ミッション：最後まで見届けたら合格、途中では不合格
  // 倉庫：都市の間の直線距離を、球面三角法（余弦定理）で別に計算する（教材は haversine）。緯度・経度は教材と別に書く
  { name: '東京―大阪の直線距離 ≒ 403km（地理院の測地線 約400km と 2% 以内）', actual: w => w.eval('MODEL.km(MODEL.REG[2],MODEL.REG[4])'), expect: gc(C.東京, C.大阪), tol: 0.5 },
  { name: '東京―札幌の直線距離', actual: w => w.eval('MODEL.km(MODEL.REG[2],MODEL.REG[0])'), expect: gc(C.東京, C.札幌), tol: 0.5 },
  { name: '人口の合計が約1億2500万人', actual: w => w.eval('MODEL.REG.reduce((t,c)=>t+c[3],0)'), expect: 125, tol: 0 },
  { name: '東京だけの平均距離（最初の画面）', actual: w => w.eval('MODEL.avgKm([0,0,1,0,0,0,0,0])'), expect: avgOf(['東京']), tol: 0.5 },
  { name: '東京・大阪・福岡の平均距離', actual: w => w.eval('MODEL.avgKm([0,0,1,0,1,0,0,1])'), expect: avgOf(['東京', '大阪', '福岡']), tol: 0.5 },
  // 買う・借りる：手で数える。必要な台数 20,20,20,20,20,100,30 → 合計230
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
      if (opt.sensei) w.sessionStorage.setItem('amazon-sensei-on', '1');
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
    const { Q, TERMS, PAGES, SECS, SIMS, CH, BANK, TEST, FLOW } = w.eval('({Q,TERMS,PAGES,SECS,SIMS,CH,BANK,TEST:typeof TEST==="undefined"?null:TEST,FLOW})');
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
    for (const c of CALC) { let a; try { a = c.actual(w); } catch (e) { a = 'エラー: ' + e.message; } ok(c.name, typeof a === 'number' && Math.abs(a - c.expect) <= c.tol, { 教材: a, 独立計算: c.expect }); }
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
    const qp = w.eval('FLOW.findIndex(P=>P.kind==="drill"&&QI[P.qid].t!=="w")');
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

  console.log('■ 4 先生用（隠しモード）');
  {
    ok('#sensei だけでは先生用にならない', open({ hash: '#sensei' }).document.getElementById('sbar').hidden);
    const w = open({ sensei: true });
    ok('先生用の帯が出る', !$(w, '#sbar').hidden);
    ok('保存の箱が生徒と別', w.eval('KEY') !== open().eval('KEY') && /sensei/.test(w.eval('KEY')));
    const qp = w.eval('FLOW.findIndex(P=>P.kind==="drill"&&QI[P.qid].t!=="w")');
    if (qp >= 0) { w.eval(`st.p=${qp};render()`); ok('答えなくても次へ進める', !$(w, '#next').disabled); ok('正解の印が見える', !!$(w, '.sensei-ans')); }
    ok('ページへ飛ぶ選択肢が全ページ分ある', w.document.querySelectorAll('#sJump option').length === w.eval('FLOW.length'));
    const s = open(); ok('生徒の画面には先生用の帯が出ない', $(s, '#sbar').hidden && !$(s, '.sensei-ans'));
    s.document.dispatchEvent(new s.KeyboardEvent('keydown', { key: 'n' }));
    ok('生徒は N キーを押しても先生用メモが出ない', $(s, '#note').hidden);
    ok('先生用は最初からメモが出る', !$(w, '#note').hidden);
    ok('暗証番号はコードに書かずハッシュだけ', /^[0-9a-f]{64}$/.test(w.eval('SENSEI_HASH')));
  }

  console.log('■ 5 保存');
  {
    const w = open(); const qp = w.eval('FLOW.findIndex(P=>P.kind==="drill"&&QI[P.qid].t!=="w")');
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
    { const P0 = cur(w4); if (P0.q) answer(w4, w4.eval(`QI["${P0.q}"]`), true); }  // 最初のページに問題がある教材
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
      const w = open({ sensei: true }); toTest(w); await takeTest(w, true, '9999');
      ok('先生用は何度でも受け直せる', [...w.document.querySelectorAll('#card .btn')].some(b => /もう一度/.test(b.textContent)));
    }
  }

  console.log('■ 7 エラー');
  ok('スクリプトのエラーがない', !errors.length, errors.slice(0, 5));

  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
