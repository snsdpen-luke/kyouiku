// kyouzai の確認スクリプト（jsdom）。ひな形 template.html から作った教材用。
//   写して regression-<フォルダ>.js にし、★授業ごと の所（CALC と EXPECT）だけ書きかえる。
//   node regression-<フォルダ>.js <本体>.html
// 見るもの：0 禁止事項  1 データ  2 計算の検証（独立に計算し直す）  3 通しで解く  4 先生用  5 保存  6 小テスト  7 エラー
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || 'template.html';
const html = fs.readFileSync(file, 'utf8');

/* ============ ★授業ごと ============ */
// コンデンサの接続（コンデンサの接続.html）。電気回路α・コンデンサ2回目
const EXPECT = { questions: 30, missions: 4 };
// 独立の計算（教科書の式から書く。教材の MODEL は使わない）
//   Q = CV、C = ε0 εr A / l（ε0 = 8.85×10^-12 F/m）
//   並列：電圧が同じ → Q = Q1 + Q2。直列：電荷が同じ → V = V1 + V2
const E0 = 8.85e-12;
const cap = (er, A, l) => er * E0 * A / l;
// 並列・直列を、合成の公式を使わずに「電圧が同じ／電荷が同じ」から解く
function solve(mode, C1, C2, V) {
  if (mode === 'par') { const Q1 = C1 * V, Q2 = C2 * V; return { C: (Q1 + Q2) / V, V1: V, V2: V, Q1, Q2, Q: Q1 + Q2 }; }
  const Q = V / (1 / C1 + 1 / C2);            // V = Q/C1 + Q/C2
  return { C: Q / V, V1: Q / C1, V2: Q / C2, Q1: Q, Q2: Q, Q };
}
const CSET = [2, 3, 6], VSET = [6, 12];
const mis = id => `FLOW.find(P=>P.id==="${id}").ok`;
const runSim = (w, name, set, sec, policy) => w.eval(`(()=>{const S=Object.assign(SIMS.${name}.init(),${JSON.stringify(set)});const pol=${policy || 'null'};for(let k=0;k<${Math.round(sec / 0.05)};k++){if(pol)pol(S,k*0.05);SIMS.${name}.step(S,0.05)}return S})()`);
const qa = id => w => w.eval(`QI["${id}"].a`);
// 教材の MODEL.all と、独立の solve を、選べる全部の組み合わせ（2つなぎ方×3×3×2電圧）で突き合わせ、ずれの最大を返す
const allDiff = w => { let m = 0; for (const mode of ['par', 'ser']) for (const a of CSET) for (const b of CSET) for (const V of VSET) { const T = w.eval(`MODEL.all("${mode}",${a},${b},${V})`), E = solve(mode, a, b, V); for (const k of ['C', 'V1', 'V2', 'Q1', 'Q2', 'Q']) m = Math.max(m, Math.abs(T[k] - E[k])); } return m; };
// 画面に出る数（小数1けた）が、丸めなしで正しいか：全部の組み合わせで、10倍すると整数になる
let notRound = 0; for (const mode of ['par', 'ser']) for (const a of CSET) for (const b of CSET) for (const V of VSET) { const E = solve(mode, a, b, V); for (const k of ['C', 'V1', 'V2', 'Q']) if (Math.abs(E[k] * 10 - Math.round(E[k] * 10)) > 1e-9) notRound++; }
const CALC = [
  { name: 'シミュレーターで選べる値が、確認スクリプトの表と同じ（2・3・6 µF、6 V × 2個まで）', actual: w => w.eval('MODEL.CS.join()+"/"+MODEL.VB+"/"+MODEL.NB') === '2,3,6/6/2' ? 1 : 0, expect: 1, tol: 0 },
  { name: '並列・直列：全部の組み合わせ（36通り）で、教材の数が独立計算と同じ', actual: allDiff, expect: 0, tol: 1e-9 },
  { name: '画面の数（小数1けた）は、どの組み合わせでも丸めずに出せる', actual: () => notRound, expect: 0, tol: 0 },
  { name: '直列：V1 ＋ V2 ＝ 電池の電圧（3µF と 6µF・12V）', actual: w => { const T = w.eval('MODEL.all("ser",3,6,12)'); return T.V1 + T.V2; }, expect: 12, tol: 1e-9 },
  { name: '並列 3µF＋6µF ＝ 9µF、直列 3µF・6µF ＝ 2µF（ミッションの値）', actual: w => w.eval('MODEL.par(3,6)*10+MODEL.ser(3,6)'), expect: solve('par', 3, 6, 6).C * 10 + solve('ser', 3, 6, 6).C, tol: 1e-9 },
  { name: '並列で 9µF になるのは 3 と 6 の組だけ・直列で 2µF になるのも 3 と 6 の組だけ', actual: () => { let p = 0, s = 0; for (const a of CSET) for (const b of CSET) { if (Math.abs(solve('par', a, b, 6).C - 9) < 1e-9) p++; if (Math.abs(solve('ser', a, b, 6).C - 2) < 1e-9) s++; } return p * 10 + s; }, expect: 22, tol: 0 },
  // 先生メモの数
  { name: 'メモ：並列の最初は 3µF＋3µF ＝ 6µF', actual: w => { const S = w.eval('SIMS.heiretsu.init()'); return w.eval(`MODEL.all("${S.mode}",MODEL.CS[${S.i1}],MODEL.CS[${S.i2}],6).C`); }, expect: solve('par', 3, 3, 6).C, tol: 1e-9 },
  { name: 'メモ：直列の最初は 3µF・3µF ＝ 1.5µF', actual: w => { const S = w.eval('SIMS.chokuretsu.init()'); return w.eval(`MODEL.all("${S.mode}",MODEL.CS[${S.i1}],MODEL.CS[${S.i2}],6).C`); }, expect: 1.5, tol: 1e-9 },
  { name: 'メモ：直列 3µF・6µF・6V で 3µF に 4V、6µF に 2V', actual: w => { const T = w.eval('MODEL.all("ser",3,6,6)'); return T.V1 * 10 + T.V2; }, expect: 42, tol: 1e-9 },
  { name: 'メモ：くらべる（3µF・6µF・6V）並列 54µC、直列 12µC、4.5倍', actual: w => { const S = w.eval('SIMS.kuraberu.init()'); const a = w.eval(`MODEL.all("par",MODEL.CS[${S.i1}],MODEL.CS[${S.i2}],6).Q`), b = w.eval(`MODEL.all("ser",MODEL.CS[${S.i1}],MODEL.CS[${S.i2}],6).Q`); return a === 54 && b === 12 ? a / b : -1; }, expect: solve('par', 3, 6, 6).Q / solve('ser', 3, 6, 6).Q, tol: 1e-9 },
  // シミュレーターの動き
  { name: '並列：3秒でたまり切り、表の電荷が C×V になる（3µF・3µF・6V → 18µC ずつ）', actual: w => { const S = runSim(w, 'heiretsu', {}, 3); return S.q1 * 100 + S.q2; }, expect: 18 * 100 + 18, tol: 1e-9 },
  { name: '直列：3秒でたまり切り、2個の電荷が同じ（3µF・6µF・12V → 24µC）', actual: w => { const S = runSim(w, 'chokuretsu', { i2: 2, n: 2 }, 3); return S.q1 === S.q2 ? S.q1 : -1; }, expect: solve('ser', 3, 6, 12).Q, tol: 1e-9 },
  { name: 'p1：9µF にしてから電池2個で合格', actual: w => w.eval(mis('p1'))(runSim(w, 'heiretsu', {}, 6, '(S,t)=>{if(t>=1)S.i2=2;if(t>=3)S.n=2}')) ? 1 : 0, expect: 1, tol: 0 },
  { name: 'p1：9µF にしただけ（電池1個のまま）では不合格', actual: w => w.eval(mis('p1'))(runSim(w, 'heiretsu', { i2: 2 }, 4)) ? 1 : 0, expect: 0, tol: 0 },
  { name: 'p1：電池2個にしただけ（9µF にしていない）では不合格', actual: w => w.eval(mis('p1'))(runSim(w, 'heiretsu', { n: 2 }, 4)) ? 1 : 0, expect: 0, tol: 0 },
  { name: 'p1：最初の状態では不合格', actual: w => w.eval(mis('p1'))(runSim(w, 'heiretsu', {}, 4)) ? 1 : 0, expect: 0, tol: 0 },
  { name: 's1：3µF と 6µF の直列（2µF）で合格', actual: w => w.eval(mis('s1'))(runSim(w, 'chokuretsu', { i1: 2, i2: 1 }, 3)) ? 1 : 0, expect: 1, tol: 0 },
  { name: 's1：最初（1.5µF）・6µF 2個（3µF）では不合格', actual: w => (w.eval(mis('s1'))(runSim(w, 'chokuretsu', {}, 3)) || w.eval(mis('s1'))(runSim(w, 'chokuretsu', { i1: 2, i2: 2 }, 3))) ? 1 : 0, expect: 0, tol: 0 },
  { name: 'k1：並列と直列の両方をためすと合格', actual: w => w.eval(mis('k1'))(runSim(w, 'kuraberu', {}, 6, '(S,t)=>{if(t>=3)S.mode="ser"}')) ? 1 : 0, expect: 1, tol: 0 },
  { name: 'k1：並列のままでは不合格', actual: w => w.eval(mis('k1'))(runSim(w, 'kuraberu', {}, 6)) ? 1 : 0, expect: 0, tol: 0 },
  // 図を指で直接さわる（ptr）。座標は図の中の位置（800×450）
  { name: 'さわる：並列の C1 をタップで 3→6→2→3 µF', actual: w => w.eval('(()=>{const S=SIMS.heiretsu.init(),P=SIMS.heiretsu.ptr,r=[];for(let k=0;k<3;k++){P.down(S,215,176);r.push(MODEL.CS[S.i1])}return r.join("")})()') === '623' ? 1 : 0, expect: 1, tol: 0 },
  { name: 'さわる：並列の C2 をタップしても C1 は変わらない', actual: w => w.eval('(()=>{const S=SIMS.heiretsu.init(),P=SIMS.heiretsu.ptr;P.down(S,375,176);return S.i1*10+S.i2})()'), expect: 12, tol: 0 },
  { name: 'さわる：直列の上のコンデンサが C1、下が C2', actual: w => w.eval('(()=>{const S=SIMS.chokuretsu.init(),P=SIMS.chokuretsu.ptr;P.down(S,270,118);const a=S.i1*10+S.i2;P.down(S,270,234);return a*100+S.i1*10+S.i2})()'), expect: 2122, tol: 0 },
  { name: 'さわる：予備の電池をタップで2個、2個より増えない。つないだ電池をタップで1個、1個より減らない', actual: w => w.eval('(()=>{const S=SIMS.heiretsu.init(),P=SIMS.heiretsu.ptr;P.down(S,45,387);const a=S.n;P.down(S,45,387);const b=S.n;P.down(S,70,176);const c=S.n;P.down(S,70,176);return a*1000+b*100+c*10+S.n})()'), expect: 2211, tol: 0 },
  { name: 'さわる：何もない所をタップしても変わらない', actual: w => w.eval('(()=>{const S=SIMS.kuraberu.init(),P=SIMS.kuraberu.ptr;P.down(S,645,160);P.down(S,300,400);return S.mode==="par"&&S.i1===1&&S.i2===2&&S.n===1?1:0})()'), expect: 1, tol: 0 },
  // 静電エネルギー（W = QV/2 を、1個ずつ出して足す。合成の公式は使わない）
  { name: 'エネルギー：全部の組み合わせで、W1＋W2 ＝ ½×合成×V²（教材の MODEL.W と合成）', actual: w => { let m = 0; for (const mode of ['par', 'ser']) for (const a of CSET) for (const b of CSET) for (const V of VSET) { const E = solve(mode, a, b, V), sum = E.Q1 * E.V1 / 2 + E.Q2 * E.V2 / 2; m = Math.max(m, Math.abs(sum - w.eval(`MODEL.W(MODEL.all("${mode}",${a},${b},${V}).C,${V})`))); } return m; }, expect: 0, tol: 1e-9 },
  { name: 'メモ：くらべる 並列 162µJ・直列 36µJ（3µF 24µJ、6µF 12µJ）', actual: () => { const P = solve('par', 3, 6, 6), S = solve('ser', 3, 6, 6); return (P.Q1 * P.V1 + P.Q2 * P.V2) / 2 * 1e6 + (S.Q1 * S.V1 / 2) * 1e3 + S.Q2 * S.V2 / 2; }, expect: 162 * 1e6 + 24 * 1e3 + 12, tol: 1e-6 },
  { name: 'R13：88.5pF × 3 × 10V ＝ 2655pC', actual: qa('R13'), expect: cap(3, 0.01, 0.001) * 10 * 1e12, tol: 1e-6 },
  { name: 'R13：もとの 88.5pF は、空気・100cm²・1mm の値', actual: () => cap(1, 0.01, 0.001) * 1e12, expect: 88.5, tol: 1e-9 },
  { name: 'R14：面積2倍・間隔半分・電圧半分 → 電荷 2倍', actual: qa('R14'), expect: (cap(1, 2, 0.5) * 0.5) / (cap(1, 1, 1) * 1), tol: 1e-9 },
  { name: 'R15：½ × 100µF × 10² ＝ 5mJ', actual: qa('R15'), expect: 0.5 * 100e-6 * 100 * 1e3, tol: 1e-9 },
  { name: 'R16：½ × 400µC × 20V ＝ 4mJ', actual: qa('R16'), expect: 0.5 * 400e-6 * 20 * 1e3, tol: 1e-9 },
  { name: 'R17：電圧3倍でエネルギー 9倍', actual: qa('R17'), expect: (0.5 * 1 * 9) / (0.5 * 1 * 1), tol: 1e-9 },
  { name: 'E1：並列 2µF・3µF・12V の全体 ＝ 360µJ（1個ずつ足す）', actual: qa('E1'), expect: (2 * 12 * 12 + 3 * 12 * 12) / 2, tol: 1e-9 },
  { name: 'E2：直列 3µF・6µF・12V の全体 ＝ 144µJ（1個ずつ足す）', actual: qa('E2'), expect: (() => { const E = solve('ser', 3, 6, 12); return (E.Q1 * E.V1 + E.Q2 * E.V2) / 2; })(), tol: 1e-9 },
  { name: 'E2：解説の「並列にすると 648µJ・4.5倍」', actual: () => { const P = solve('par', 3, 6, 12), S = solve('ser', 3, 6, 12); const wp = (P.Q1 * P.V1 + P.Q2 * P.V2) / 2, ws = (S.Q1 * S.V1 + S.Q2 * S.V2) / 2; return wp * 100 + wp / ws; }, expect: 64804.5, tol: 1e-9 },
  // 発展：電荷を分け合う（電荷の合計はそのまま、電圧が同じ。q1/C1 = q2/C2, q1+q2 = Q0）
  { name: 'X1：6µF・12V を空の 3µF につなぐ → 8V', actual: qa('X1'), expect: (6 * 12) / (6 + 3), tol: 1e-9 },
  { name: 'X2：つないだあと 288µJ（1個ずつ：½×48×8＋½×24×8）、つなぐ前 432µJ', actual: w => w.eval('QI.X2.a') * 1000 + 0.5 * 72 * 12, expect: (0.5 * 48 * 8 + 0.5 * 24 * 8) * 1000 + 432, tol: 1e-9 },
  { name: '分け合う：シミュレーターで A→切る→B の順に動かすと、8V・48µC・24µC になり、合格', actual: w => { const S = runSim(w, 'wakeru', {}, 12, '(S,t)=>{S.a=t<4;S.b=t>=6}'); return w.eval(mis('x1'))(S) ? S.q1 * 100 + S.q2 + S.q0 * 1e4 + S.w0 * 1e7 : -1; }, expect: 4800 + 24 + 72 * 1e4 + 432 * 1e7, tol: 1e-6 },
  { name: '分け合う：どの組み合わせ（3×3）でも、つないだあと電荷の合計が変わらず、電圧が同じ', actual: w => { let m = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const S = runSim(w, 'wakeru', { i1: i, i2: j }, 12, '(S,t)=>{S.a=t<4;S.b=t>=6}'); m = Math.max(m, Math.abs(S.q1 + S.q2 - CSET[i] * 12), Math.abs(S.q1 / CSET[i] - S.q2 / CSET[j])); } return m; }, expect: 0, tol: 1e-9 },
  { name: 'x1：電池につないだまま B を入れると不合格（はずしていない）', actual: w => w.eval(mis('x1'))(runSim(w, 'wakeru', {}, 10, '(S,t)=>{S.a=true;S.b=t>=4}')) ? 1 : 0, expect: 0, tol: 0 },
  { name: 'x1：2個とも電池でためてから A を切っても不合格（分け合っていない）', actual: w => w.eval(mis('x1'))(runSim(w, 'wakeru', {}, 12, '(S,t)=>{S.a=t<8;S.b=t>=4}')) ? 1 : 0, expect: 0, tol: 0 },
  { name: 'x1：ためただけ・最初の状態では不合格', actual: w => (w.eval(mis('x1'))(runSim(w, 'wakeru', { a: true }, 5)) || w.eval(mis('x1'))(runSim(w, 'wakeru', {}, 5))) ? 1 : 0, expect: 0, tol: 0 },
  { name: 'さわる（分け合う）：スイッチ A・B をタップで入り切り、C₁ をタップで大きさが変わる', actual: w => w.eval('(()=>{const S=SIMS.wakeru.init(),P=SIMS.wakeru.ptr;P.down(S,168,56);const a=S.a;P.down(S,368,56);const b=S.b;P.down(S,168,56);P.down(S,270,176);return (a&&b&&!S.a)?S.i1:-1})()'), expect: 0, tol: 0 },
  // 直並列（C1 と「C2∥C3」の直列）。まとめずに、電荷と電圧のつり合いから解く：Q = C1·V1 = (C2+C3)·(V−V1)
  { name: 'M1〜M4：6µF・(1µF∥2µF)・18V → 合成 2µF、C₁ 6V、C₂ 12µC、全体 324µJ', actual: w => { const V1 = (1 + 2) * 18 / (6 + 1 + 2), Qa = 6 * V1, Vp = 18 - V1; const W = Qa * V1 / 2 + 1 * Vp * Vp / 2 + 2 * Vp * Vp / 2; return Math.abs(w.eval('QI.M1.a') - Qa / 18) + Math.abs(w.eval('QI.M2.a') - V1) + Math.abs(w.eval('QI.M3.a') - 1 * Vp) + Math.abs(w.eval('QI.M4.a') - W); }, expect: 0, tol: 1e-9 },
  { name: 'M4：解説の「C₁ 108、C₂ 72、C₃ 144 µJ」', actual: () => 6 * 6 * 6 / 2 * 1e6 + 1 * 12 * 12 / 2 * 1e3 + 2 * 12 * 12 / 2, expect: 108e6 + 72e3 + 144, tol: 1e-6 },
  { name: '直並列のページの例：3µF・(2µF∥4µF)・12V → 2µF、24µC、8V と 4V、8µC と 16µC', actual: w => { const V1 = (2 + 4) * 12 / (3 + 2 + 4), Vp = 12 - V1; return w.eval('MODEL.mix(3,2,4)') * 1e8 + 3 * V1 * 1e6 + V1 * 1e4 + Vp * 1e3 + 2 * Vp * 10 + 4 * Vp / 100; }, expect: 2e8 + 24e6 + 8e4 + 4e3 + 80 + 0.16, tol: 1e-6 },
  { name: '復習③の例：½ × 10µF × 20² ＝ 2mJ（ページの文）', actual: w => /<b>2 mJ<\/b>/.test(w.eval('PAGES.find(P=>/復習③/.test(P.title)).html')) ? 0.5 * 10e-6 * 400 * 1e3 : -1, expect: 2, tol: 1e-9 },
  { name: 'エネルギー（E）と直並列（M）の問題は、全部どこかのページで出る', actual: w => w.eval('Q.filter(q=>(q.ch==="E"||q.ch==="M")&&FLOW.some(P=>P.qid===q.id||P.q===q.id)).length'), expect: 8, tol: 0 },
  // 数式の表示（⟦ ⟧ → 分数・下つき）
  { name: '数式：a/b が上下に重ねた分数になる', actual: w => w.eval('fx("⟦C ＝ Q/V⟧")'), str: '<span class="m">C ＝ <span class="fr"><span>Q</span><span>V</span></span></span>' },
  { name: '数式：かっこつきの分数は、かっこを外して重ねる。C1 は下つき', actual: w => w.eval('fx("⟦(C1×C2)/(C1＋C2)⟧")'), str: '<span class="m"><span class="fr"><span>C<sub>1</sub>×C<sub>2</sub></span><span>C<sub>1</sub>＋C<sub>2</sub></span></span></span>' },
  { name: '数式：⟦ ⟧ の外の「F/m」は分数にしない', actual: w => w.eval('fx("単位は F/m です")'), str: '単位は F/m です' },
  { name: '数式：画面に出る文（用語・問題・選択肢・解説・ページ）に、⟦ ⟧ が残っていない', actual: w => w.eval('[...Object.values(TERMS),...Q.flatMap(q=>[q.q,q.e,...(q.o||[])]),...PAGES.map(P=>P.html||"")].filter(t=>/[⟦⟧]/.test(t)).length'), expect: 0, tol: 0 },
  { name: '数式：先生用メモと題には、タグも ⟦ ⟧ も入っていない（文字のまま出る所）', actual: w => w.eval('PAGES.filter(P=>/[⟦⟧<]/.test((P.note||"")+(P.title||""))).length'), expect: 0, tol: 0 },
  // 問題の答え
  { name: 'R12：4V で 20µC のコンデンサ（5µF）に 10V ＝ 50µC', actual: qa('R12'), expect: 20 / 4 * 10, tol: 1e-9 },
  { name: 'S7：並列 10µF・15µF・6V の 10µF の電荷 ＝ 60µC（15µF は 90µC）', actual: w => w.eval('QI.S7.a') * 1000 + solve('par', 10, 15, 6).Q2, expect: 60090, tol: 1e-9 },
  { name: 'S8：直列 6µF・12µF ＝ 4µF', actual: qa('S8'), expect: solve('ser', 6, 12, 1).C, tol: 1e-9 },
  { name: 'S9：直列 2µF・2µF ＝ 1µF', actual: qa('S9'), expect: solve('ser', 2, 2, 1).C, tol: 1e-9 },
  { name: 'S11：直列 20µF・30µF・100V の電荷 ＝ 1200µC（合成 12µF）', actual: w => w.eval('QI.S11.a') + solve('ser', 20, 30, 100).C / 100, expect: 1200.12, tol: 1e-9 },
  { name: 'S12：その 20µF の電圧 ＝ 60V（30µF は 40V）', actual: w => w.eval('QI.S12.a') * 100 + solve('ser', 20, 30, 100).V2, expect: 6040, tol: 1e-9 },
  { name: 'S13：並列 2µF・4µF に全体 90µC → 15V（逆に 15V をかけると 90µC）', actual: w => solve('par', 2, 4, w.eval('QI.S13.a')).Q, expect: 90, tol: 1e-9 },
  { name: 'R5：300µC ÷ 50µF ＝ 6V', actual: qa('R5'), expect: 300 / 50, tol: 1e-9 },
  { name: 'R10：8.85e-12 × 50e-4 ÷ 1e-3 ＝ 44.25pF', actual: qa('R10'), expect: 8.85 * 5, tol: 1e-6 },
  { name: 'R10：解説の「44.3 pF」も、44.25 も正解の範囲', actual: w => Math.abs(44.3 - w.eval('QI.R10.a')) <= w.eval('QI.R10.tol') ? 1 : 0, expect: 1, tol: 0 },
  { name: 'S1：並列 4µF＋6µF ＝ 10µF', actual: qa('S1'), expect: solve('par', 4, 6, 1).C, tol: 1e-9 },
  { name: 'S2：直列 4µF・12µF ＝ 3µF', actual: qa('S2'), expect: solve('ser', 4, 12, 1).C, tol: 1e-9 },
  { name: 'S4：並列 2µF・3µF・12V の全体の電荷 ＝ 60µC（24＋36）', actual: qa('S4'), expect: 2 * 12 + 3 * 12, tol: 1e-9 },
  { name: 'S5：直列 3µF・6µF・12V の 3µF の電圧 ＝ 8V', actual: qa('S5'), expect: solve('ser', 3, 6, 12).V1, tol: 1e-9 },
  { name: 'S5：解説の数（合成 2µF・24µC・6µF は 4V）', actual: () => { const E = solve('ser', 3, 6, 12); return E.C * 10000 + E.Q * 10 + E.V2; }, expect: 20244, tol: 1e-9 },
  { name: 'S6：6µF 2個、並列 12µF ÷ 直列 3µF ＝ 4倍', actual: qa('S6'), expect: solve('par', 6, 6, 1).C / solve('ser', 6, 6, 1).C, tol: 1e-9 },
  { name: '復習①の例：30µF × 4V ＝ 120µC（ページの文）', actual: w => /120 µC/.test(w.eval('PAGES.find(P=>/復習①/.test(P.title)).html')) ? 30 * 4 : -1, expect: 120, tol: 0 },
  { name: '復習②の例：空気・100cm²・1mm ＝ 88.5pF（ページの文）', actual: w => /88\.5 pF/.test(w.eval('PAGES.find(P=>/復習②/.test(P.title)).html')) ? w.eval('MODEL.C(1,100e-4,1e-3)*1e12') : -1, expect: cap(1, 100e-4, 1e-3) * 1e12, tol: 1e-9 },
  { name: '直列の式のページの例：3µF・6µF → 2µF', actual: w => /<span>18<\/span><span>9<\/span><\/span><\/span> ＝ 2 µF/.test(w.eval('PAGES.find(P=>/直列の式/.test(P.title)).html')) ? 3 * 6 / (3 + 6) : -1, expect: 2, tol: 0 },
  { name: '小テストは復習（R）の10問を全部出す。接続（S）の12問は、全部どこかのページで出る', actual: w => w.eval('Q.filter(q=>q.ch==="R"&&TEST.types.includes(q.t)).length*100+TEST.plan.R*10+Q.filter(q=>q.ch==="S"&&FLOW.some(P=>P.qid===q.id||P.q===q.id)).length-Q.filter(q=>q.ch==="R"&&FLOW.some(P=>P.qid===q.id||P.q===q.id)).length'), expect: 1112, tol: 0 },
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
