// kyouzai の確認スクリプト（jsdom）。ひな形 template.html から作った教材用。
//   写して regression-<フォルダ>.js にし、★授業ごと の所（CALC と EXPECT）だけ書きかえる。
//   node regression-<フォルダ>.js <本体>.html
// 見るもの：0 禁止事項  1 データ  2 計算の検証（独立に計算し直す）  3 通しで解く  4 先生用  5 保存  6 小テスト  7 エラー
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || 'template.html';
const html = fs.readFileSync(file, 'utf8');

/* ============ ★授業ごと ============ */
// コンデンサの接続（コンデンサの接続.html）。電気回路α・コンデンサ2回目（1コマ45分）
const EXPECT = { questions: 28, missions: 5 };
// 独立の計算（教科書の式と、電気のきまりから書く。教材の MODEL は使わない）
//   Q = CV、W = QV/2。並列：電圧が同じ → Q = Q1 + Q2。直列：電荷が同じ → V = V1 + V2
const solve = (mode, C1, C2, V) => {
  if (mode === 'par') { const Q1 = C1 * V, Q2 = C2 * V; return { C: (Q1 + Q2) / V, V1: V, V2: V, Q1, Q2, Q: Q1 + Q2 }; }
  const Q = V / (1 / C1 + 1 / C2); return { C: Q / V, V1: Q / C1, V2: Q / C2, Q1: Q, Q2: Q, Q };
};
const CSET = [2, 3, 6], VSET = [6, 12];
const mis = id => `FLOW.find(P=>P.id==="${id}").ok`;
const runSim = (w, name, set, sec, policy) => w.eval(`(()=>{const S=Object.assign(SIMS.${name}.init(),${JSON.stringify(set)});const pol=${policy || 'null'};for(let k=0;k<${Math.round(sec / 0.05)};k++){if(pol)pol(S,k*0.05);SIMS.${name}.step(S,0.05)}return S})()`);
const qa = id => w => w.eval(`QI["${id}"].a`);
// シミュレーターで作れる回路を全部ならべる（段は3つまで、1つの段は1個か並列2個、大きさは 2・3・6 µF）
const STAGES = []; for (const a of CSET) { STAGES.push([a]); for (const b of CSET) STAGES.push([a, b]); }
const NETS = []; for (const s1 of STAGES) { NETS.push([s1]); for (const s2 of STAGES) { NETS.push([s1, s2]); for (const s3 of STAGES) NETS.push([s1, s2, s3]); } }
// 教材の答えが、電気のきまりを全部みたしているかを見る（合成の公式は使わない）。ずれの最大を返す
//   ①段の電圧を足すと電池の電圧 ②1個ずつ q = C×v ③どの段も、電荷の合計が同じ（＝全体の電荷） ④C = Q/V ⑤W = 1個ずつの qv/2 の合計
const lawDiff = w => { let m = 0; for (const st of NETS) for (const V of VSET) { const T = w.eval(`MODEL.net(${JSON.stringify(st)},${V})`); m = Math.max(m, Math.abs(T.v.reduce((a, b) => a + b, 0) - V)); let W = 0; st.forEach((a, k) => { let qs = 0; a.forEach((c, j) => { m = Math.max(m, Math.abs(T.q[k][j] - c * T.v[k])); qs += T.q[k][j]; W += T.q[k][j] * T.v[k] / 2; }); m = Math.max(m, Math.abs(qs - T.Q)); }); m = Math.max(m, Math.abs(T.C - T.Q / V), Math.abs(T.W - W)); } return m; };
const build = (w, name, ops) => w.eval(`(()=>{const S=SIMS.${name}.init();${ops};for(let k=0;k<80;k++)SIMS.${name}.step(S,0.05);return S})()`);
const CALC = [
  { name: 'シミュレーターで選べる値が、確認スクリプトの表と同じ（2・3・6 µF、電池は 6 V に固定、段は3つまで・並列は2個まで）', actual: w => w.eval('MODEL.CS.join()+"/"+MODEL.VB+"/"+MODEL.NB+"/"+B_MAXST+"/"+B_MAXPAR') === '2,3,6/6/1/3/2' ? 1 : 0, expect: 1, tol: 0 },
  { name: `回路：作れる回路 ${NETS.length * 2} 通りすべてで、教材の数が電気のきまり（電圧の和・q＝Cv・電荷が同じ・W の和）をみたす`, actual: lawDiff, expect: 0, tol: 1e-9 },
  { name: '回路：2個の並列・直列は、独立計算と同じ（18通り×2電圧）', actual: w => { let m = 0; for (const a of CSET) for (const b of CSET) for (const V of VSET) { const P = w.eval(`MODEL.net([[${a},${b}]],${V})`), S = w.eval(`MODEL.net([[${a}],[${b}]],${V})`), EP = solve('par', a, b, V), ES = solve('ser', a, b, V); m = Math.max(m, Math.abs(P.C - EP.C), Math.abs(P.q[0][0] - EP.Q1), Math.abs(P.q[0][1] - EP.Q2), Math.abs(S.C - ES.C), Math.abs(S.v[0] - ES.V1), Math.abs(S.v[1] - ES.V2), Math.abs(S.Q - ES.Q)); } return m; }, expect: 0, tol: 1e-9 },
  { name: 'メモ：最初は 3µF が1個・6V・18µC', actual: w => { const S = w.eval('SIMS.kairo1.init()'); const T = w.eval(`MODEL.net(${JSON.stringify(S.st.map(a => a.map(i => CSET[i])))},6)`); return T.C * 100 + T.Q; }, expect: 3 * 100 + 18, tol: 1e-9 },
  { name: 'メモ：並列 3＋3＝6µF、直列 3・3＝1.5µF、直列 3・6 で 4V と 2V', actual: w => { const S = solve('ser', 3, 6, 6); return solve('par', 3, 3, 6).C * 1e4 + solve('ser', 3, 3, 6).C * 1e3 + S.V1 * 10 + S.V2; }, expect: 6e4 + 1500 + 42, tol: 1e-9 },
  // ミッション
  { name: 'p1：並列に足して、足した1個を 6µF にすると合格（3＋6＝9）', actual: w => w.eval(mis('p1'))(build(w, 'kairo1', 'bAddPar(S,0);bSize(S,1)')) ? 1 : 0, expect: 1, tol: 0 },
  { name: 'p1：並列に足しただけ（6µF）・直列で足した・最初の状態では不合格', actual: w => (w.eval(mis('p1'))(build(w, 'kairo1', 'bAddPar(S,0)')) || w.eval(mis('p1'))(build(w, 'kairo1', 'bAddSer(S);bSize(S,1)')) || w.eval(mis('p1'))(build(w, 'kairo1', ''))) ? 1 : 0, expect: 0, tol: 0 },
  { name: 's1：直列に足して、足した1個を 6µF にすると合格（3×6÷9＝2）', actual: w => w.eval(mis('s1'))(build(w, 'kairo2', 'bAddSer(S);bSize(S,1)')) ? 1 : 0, expect: 1, tol: 0 },
  { name: 's1：直列に足しただけ（1.5µF）・並列で足したのでは不合格', actual: w => (w.eval(mis('s1'))(build(w, 'kairo2', 'bAddSer(S)')) || w.eval(mis('s1'))(build(w, 'kairo2', 'bAddPar(S,0);bSize(S,1)'))) ? 1 : 0, expect: 0, tol: 0 },
  { name: 'm1：3µF に「3µF と 3µF の並列」を直列（メモの答えの例）で合格', actual: w => w.eval(mis('m1'))(build(w, 'kairo3', 'bAddSer(S);bAddPar(S,1)')) ? 1 : 0, expect: 1, tol: 0 },
  { name: 'm1：2個の直列で 2µF（3個使っていない）・3個の直列・3µF＋並列(3,6) では不合格', actual: w => (w.eval(mis('m1'))(build(w, 'kairo3', 'bAddSer(S);bSize(S,1)')) || w.eval(mis('m1'))(build(w, 'kairo3', 'bAddSer(S);bAddSer(S)')) || w.eval(mis('m1'))(build(w, 'kairo3', 'bAddSer(S);bAddPar(S,1);bSize(S,1)'))) ? 1 : 0, expect: 0, tol: 0 },
  { name: 'm1：3個の直並列で 2µF になる回路が、作れる回路の中にある（独立に数える）', actual: () => NETS.filter(st => st.length >= 2 && st.flat().length === 3 && st.some(a => a.length === 2) && Math.abs(1 / st.reduce((x, a) => x + 1 / a.reduce((p, c) => p + c, 0), 0) - 2) < 1e-9).length > 0 ? 1 : 0, expect: 1, tol: 0 },
  { name: 'メモ：6µF に「6µF と 6µF の並列」を直列で 4µF', actual: w => w.eval('MODEL.net([[6],[6,6]],6).C'), expect: 6 * 12 / 18, tol: 1e-9 },
  // 回路をつくる操作
  { name: 'つくる：直列は3段まで、並列は2個まで。それ以上は足せない', actual: w => { const S = build(w, 'kairo3', 'for(let k=0;k<5;k++)bAddSer(S);for(let k=0;k<5;k++)bAddPar(S,0)'); return S.st.length * 10 + S.st[0].length; }, expect: 32, tol: 0 },
  { name: 'つくる：はずすと1個へる。段が空になれば段ごと消える。最後の1個ははずせない', actual: w => { const S = build(w, 'kairo3', 'bAddSer(S);bAddPar(S,1);bRemove(S);const a=JSON.stringify(S.st);bRemove(S);const b=JSON.stringify(S.st);bRemove(S);bRemove(S);S.zz=a+b+JSON.stringify(S.st)'); return S.zz === '[[1],[1]][[1]][[1]]' ? 1 : 0; }, expect: 1, tol: 0 },
  { name: 'つくる：形を変えると、ためなおす（f が 0 にもどり、3秒以内に 1）', actual: w => w.eval('(()=>{const S=SIMS.kairo1.init();for(let k=0;k<60;k++)SIMS.kairo1.step(S,0.05);const a=S.f;bAddPar(S,0);const b=S.f;for(let k=0;k<60;k++)SIMS.kairo1.step(S,0.05);return a*100+b*10+S.f})()'), expect: 101, tol: 0 },
  { name: '動き：たまり切るまでの時間は、並列（3µF＋3µF）＞ 1個（3µF）＞ 直列（3µF・3µF）。どれも 0.7〜2.5秒', actual: w => { const d = st => w.eval(`bDur({st:${JSON.stringify(st)},n:1})`); const a = d([[1, 1]]), b = d([[1]]), c = d([[1], [1]]); return (a > b && b > c && c >= 0.7 && a <= 2.5) ? 1 : 0; }, expect: 1, tol: 0 },
  { name: '動き：全体の電荷は、並列 36µC ＞ 1個 18µC ＞ 直列 9µC（棒が黒い線より長い・短い）', actual: () => { const P = solve('par', 3, 3, 6), S = solve('ser', 3, 3, 6); return P.Q * 1e4 + 3 * 6 * 100 + S.Q; }, expect: 36e4 + 1800 + 9, tol: 1e-9 },
  // ゲーム：コンデンサ砲（独立計算：合成は 並列＝足し算、直列＝逆数の足し算。1発 ½×C×6²、ためる時間は C に比例）
  { name: 'ゲーム：合成（3・2・6 µF）が、並列 11・直列 1・直並列（3 と 8 の直列）24/11', actual: w => w.eval('[gdC([3,2,6],"par"),gdC([3,2,6],"ser"),gdC([3,2,6],"mix")].map(v=>v.toFixed(6)).join()'), str: [11, 1 / (1 / 3 + 1 / 2 + 1 / 6), 3 * 8 / 11].map(v => v.toFixed(6)).join() },
  { name: 'ゲーム：1発は並列が強く、ためる時間は直列が短い（どの持ち方でも）', actual: w => w.eval('(()=>{let ok=1;for(const a of MODEL.CS)for(const b of MODEL.CS)for(const c of [0,...MODEL.CS]){const caps=c?[a,b,c]:[a,b];if(!(gdFull(caps,"par")>gdFull(caps,"ser")&&gdTime(caps,"ser")<gdTime(caps,"par")))ok=0;if(Math.abs(gdFull(caps,"par")-0.5*(a+b+c)*36)>1e-9)ok=0}return ok})()'), expect: 1, tol: 0 },
  { name: 'ゲーム：どのコンデンサをえらんでも、クリアできる（第2面：直列の1発がちび以上で2秒以内に2体ぶん撃てる／第3面：並列がよろい 80 以上／第5面：4個並列がボスのよろい 150 以上）', actual: w => w.eval('(()=>{let ok=1;for(const a of MODEL.CS){if(gdFull([3,a],"ser")*2<GD_E.c.hp||gdTime([3,a],"ser")>0.8)ok=0;for(const b of MODEL.CS){if(gdFull([3,a,b],"par")<GD_E.a.ar)ok=0;for(const c of MODEL.CS){if(gdFull([3,a,b,c],"par")<GD_E.b.ar)ok=0}}}return ok})()'), expect: 1, tol: 0 },
  { name: 'ゲーム：満タン（95%）になるまで撃てない。撃つと 0 V にもどる。よろいより弱い1発は、はね返される。並列 12µF なら 216µJ', actual: w => w.eval('(()=>{const S=gdNew();gdStart(S);S.es=[{k:"a",x:500,hp:300}];S.v=3;const a=gdFire(S);S.v=6;const b=gdFire(S);const hp=S.es[0].hp,v=S.v;S.caps=[6,6];S.mode="par";S.v=6;gdFire(S);return [a,b,hp,v,S.es[0].hp].join()})()'), str: [false, true, 300, 0, 300 - 0.5 * 12 * 36].join() },
  { name: 'ゲーム：敵が基地に入ると ♥ がへり、0 で負け。負けたら同じ面をやり直せる。つなぎ方を変えると充電は 0', actual: w => w.eval('(()=>{const S=gdNew();gdStart(S);for(let k=0;k<2000&&S.ph==="play";k++)SIMS.game.step(S,0.05);const a=S.ph+S.lives;gdTap(S);const b=S.ph+S.lives+S.wave;S.caps=[3,3];S.mode="par";S.v=5;S.tc=1;gdMode(S,"ser");return a+"/"+b+"/"+S.v})()'), str: 'lose0/play30/0' },
  { name: 'ゲーム：満タンのたびにすぐ撃つと、第1面をクリアして、ごほうびが出る。えらぶと第2面。5面を全部クリアで合格（第3面まででは不合格）', actual: w => w.eval('(()=>{const S=gdNew();gdStart(S);for(let k=0;k<4000&&S.ph==="play";k++){SIMS.game.step(S,0.05);gdFire(S)}const a=S.ph+S.best;gdPick(S,6);const b=S.ph+S.wave+S.caps.join("");const ok=FLOW.find(P=>P.id==="g1").ok;return a+"/"+b+"/"+(ok(S)?1:0)+(ok({best:3,wins:0})?1:0)+(ok({best:5,wins:1})?1:0)})()'), str: 'reward1/play136/001' },
  { name: 'ゲーム：5面を全部クリアするまで「次へ」が押せない（生徒の画面）。クリアすると押せる', actual: w => w.eval('(()=>{const k=FLOW.findIndex(P=>P.id==="g1");const keep=[st.p,st.missions.g1];st.p=k;delete st.missions.g1;const a=canNext();st.missions.g1=true;const b=canNext();st.p=keep[0];if(keep[1])st.missions.g1=keep[1];else delete st.missions.g1;return (SENSEI?"s":"")+a+b})()'), str: 'falsetrue' },
  // 図を指で直接さわる（ptr）。座標は図の中の位置（800×450）
  { name: 'さわる：「＋並列に足す」をタップで並列2個、「＋直列に足す」をタップで2段', actual: w => w.eval('(()=>{const S=SIMS.kairo1.init(),P=SIMS.kairo1.ptr;let G=bGeo(S);P.down(S,G.par[0][0]+10,G.par[0][1]+10);const a=S.st[0].length;G=bGeo(S);P.down(S,G.ser[0]+10,G.ser[1]+10);return a*10+S.st.length})()'), expect: 22, tol: 0 },
  { name: 'さわる：コンデンサを1回タップでえらぶ（大きさは変わらない）、えらんだ物をもう一度タップで 3→6→2 µF', actual: w => w.eval('(()=>{const S=SIMS.kairo1.init(),P=SIMS.kairo1.ptr;bAddSer(S);S.sel=[0,0];const c=bGeo(S).caps[1];P.down(S,c.x,c.y);const a=MODEL.CS[S.st[1][0]],s=S.sel.join("");P.down(S,c.x,c.y);const b=MODEL.CS[S.st[1][0]];P.down(S,c.x,c.y);return s+a+b+MODEL.CS[S.st[1][0]]})()') === '10362' ? 1 : 0, expect: 1, tol: 0 },
  { name: 'さわる：電池は 6V に固定（タップしても変わらない）。何もない所は変わらない', actual: w => w.eval('(()=>{const S=SIMS.kairo1.init(),P=SIMS.kairo1.ptr;P.down(S,60,182);const a=S.n;P.down(S,60,182);P.down(S,700,300);return a*10+S.n+(JSON.stringify(S.st)==="[[1]]"?0:100)})()'), expect: 11, tol: 0 },
  // 練習の答え
  { name: 'S1：並列 4µF＋6µF ＝ 10µF', actual: qa('S1'), expect: solve('par', 4, 6, 1).C, tol: 1e-9 },
  { name: 'S4：並列 2µF・3µF・12V の全体の電荷 ＝ 60µC（24＋36）', actual: qa('S4'), expect: 2 * 12 + 3 * 12, tol: 1e-9 },
  { name: 'E1：その全体のエネルギー ＝ 360µJ（1個ずつ足す）', actual: qa('E1'), expect: (2 * 12 * 12 + 3 * 12 * 12) / 2, tol: 1e-9 },
  { name: 'S2：直列 4µF・12µF ＝ 3µF', actual: qa('S2'), expect: solve('ser', 4, 12, 1).C, tol: 1e-9 },
  { name: 'S9：直列 2µF・2µF ＝ 1µF', actual: qa('S9'), expect: solve('ser', 2, 2, 1).C, tol: 1e-9 },
  { name: 'S5：直列 3µF・6µF・12V の 3µF の電圧 ＝ 8V（合成 2µF・24µC・6µF は 4V）', actual: w => { const E = solve('ser', 3, 6, 12); return w.eval('QI.S5.a') * 1e6 + E.C * 10000 + E.Q * 10 + E.V2; }, expect: 8e6 + 20244, tol: 1e-9 },
  { name: 'M1〜M3：6µF・(1µF∥2µF)・18V → 合成 2µF、C₁ 6V、C₂ 12µC（つり合い Q = C1·V1 = (C2+C3)(V−V1) から）', actual: w => { const V1 = (1 + 2) * 18 / (6 + 1 + 2), Qa = 6 * V1, Vp = 18 - V1; return Math.abs(w.eval('QI.M1.a') - Qa / 18) + Math.abs(w.eval('QI.M2.a') - V1) + Math.abs(w.eval('QI.M3.a') - 1 * Vp) + Math.abs(Qa - 36) + Math.abs(2 * Vp - 24); }, expect: 0, tol: 1e-9 },
  { name: '直並列のページの例：3µF・(2µF∥4µF)・12V → 2µF、24µC、8V と 4V、8µC と 16µC', actual: w => { const V1 = (2 + 4) * 12 / (3 + 2 + 4), Vp = 12 - V1; return w.eval('MODEL.mix(3,2,4)') * 1e8 + 3 * V1 * 1e6 + V1 * 1e4 + Vp * 1e3 + 2 * Vp * 10 + 4 * Vp / 100; }, expect: 2e8 + 24e6 + 8e4 + 4e3 + 80 + 0.16, tol: 1e-6 },
  // 小テストの答え
  { name: 'R12：4V で 20µC のコンデンサ（5µF）に 10V ＝ 50µC', actual: qa('R12'), expect: 20 / 4 * 10, tol: 1e-9 },
  { name: 'R11：0.5µF × 100V ＝ 50µC', actual: qa('R11'), expect: 0.5 * 100, tol: 1e-9 },
  { name: 'R3：20µF × 6V ＝ 120µC', actual: qa('R3'), expect: 20 * 6, tol: 1e-9 },
  { name: 'R4：40µC ÷ 8V ＝ 5µF', actual: qa('R4'), expect: 40 / 8, tol: 1e-9 },
  { name: 'R8：面積2倍・間隔半分 ＝ 4倍', actual: qa('R8'), expect: 2 / 0.5, tol: 1e-9 },
  { name: 'R10：8.85pF/m × 50cm² ÷ 1mm ＝ 44.25pF', actual: qa('R10'), expect: 8.85 * 0.005 / 0.001, tol: 1e-6 },
  { name: 'R5：300µC ÷ 50µF ＝ 6V', actual: qa('R5'), expect: 300 / 50, tol: 1e-9 },
  { name: 'T3：½ × 100µF × 10² ＝ 5mJ', actual: qa('T3'), expect: 0.5 * 100e-6 * 100 * 1e3, tol: 1e-9 },
  { name: 'T4：½ × 400µC × 20V ＝ 4mJ', actual: qa('T4'), expect: 0.5 * 400e-6 * 20 * 1e3, tol: 1e-9 },
  { name: 'T5：並列 10µF・15µF・6V の 10µF の電荷 ＝ 60µC（15µF は 90µC）', actual: w => w.eval('QI.T5.a') * 1000 + solve('par', 10, 15, 6).Q2, expect: 60090, tol: 1e-9 },
  { name: 'T6：並列 2µF・4µF に全体 90µC → 15V（逆に 15V をかけると 90µC）', actual: w => solve('par', 2, 4, w.eval('QI.T6.a')).Q, expect: 90, tol: 1e-9 },
  { name: 'T7：直列 6µF・12µF ＝ 4µF', actual: qa('T7'), expect: solve('ser', 6, 12, 1).C, tol: 1e-9 },
  { name: 'T8：直列 20µF・30µF・100V の 20µF の電圧 ＝ 60V（合成 12µF・1200µC・30µF は 40V）', actual: w => { const E = solve('ser', 20, 30, 100); return w.eval('QI.T8.a') * 1e8 + E.C * 1e6 + E.Q * 100 + E.V2; }, expect: 60e8 + 12e6 + 120000 + 40, tol: 1e-6 },
  { name: 'T9：直列 3µF・6µF・12V の全体 ＝ 144µJ（1個ずつ足す）', actual: qa('T9'), expect: (() => { const E = solve('ser', 3, 6, 12); return (E.Q1 * E.V1 + E.Q2 * E.V2) / 2; })(), tol: 1e-9 },
  { name: 'T10：4µF と (4µF∥8µF) の直列 ＝ 3µF（つり合いから）', actual: qa('T10'), expect: (() => { const V1 = 12 * 1 / (4 + 12); return 4 * V1 / 1; })(), tol: 1e-9 },
  { name: '復習の例：10µF・20V で 200µC（ページの文）', actual: w => /<b>200 µC<\/b>/.test(w.eval('PAGES[0].html')) ? 10 * 20 : -1, expect: 200, tol: 0 },
  // 静電エネルギーの導入：電荷を6回に分けて運ぶ。1回の仕事 ＝ 運ぶ電荷 × その間の平均の電圧。ここでは台形の面積（はじめと終わりの電圧の平均）で足し直す
  { name: 'エネルギー：6回運んだ合計が、6V で 54µJ・12V で 216µJ（台形で足し直す）。½CV² とも同じ', actual: w => { let m = 0; for (const V of [6, 12]) { const dq = 3 * V / 6; let W = 0; for (let k = 0; k < 6; k++) W += dq * (k * V / 6 + (k + 1) * V / 6) / 2; m = Math.max(m, Math.abs(w.eval(`MODEL.carry(MODEL.EC,${V},EN_STEPS,EN_STEPS).W`) - W), Math.abs(W - 0.5 * 3 * V * V), Math.abs(W - (V === 6 ? 54 : 216))); } return m; }, expect: 0, tol: 1e-9 },
  { name: 'エネルギー：途中（k 回）でも、合計は ½ × 電荷 × 電圧 と同じ（画面の「くらべる」が合う）', actual: w => { let m = 0; for (let k = 0; k <= 6; k++) { const T = w.eval(`MODEL.carry(3,12,6,${k})`); m = Math.max(m, Math.abs(T.W - 0.5 * T.Q * T.v), Math.abs(T.Q - 3 * 12 * k / 6), Math.abs(T.v - 12 * k / 6)); } return m; }, expect: 0, tol: 1e-9 },
  { name: 'エネルギー：コンデンサは 3µF・6回（確認スクリプトの数と同じ）', actual: w => w.eval('MODEL.EC*10+EN_STEPS'), expect: 36, tol: 0 },
  { name: 'e1：6V でいっぱいにして光らせると合格', actual: w => w.eval('(()=>{const S=SIMS.energy.init();for(let k=0;k<6;k++)enCarry(S);enFlash(S);return FLOW.find(P=>P.id==="e1").ok(S)?1:0})()'), expect: 1, tol: 0 },
  { name: 'e1：途中（5回）で光らせた・光らせていない、では不合格', actual: w => w.eval('(()=>{const ok=FLOW.find(P=>P.id==="e1").ok,E=SIMS.energy;const B=E.init();for(let k=0;k<5;k++)enCarry(B);enFlash(B);const C=E.init();for(let k=0;k<6;k++)enCarry(C);return (ok(B)||ok(C))?1:0})()'), expect: 0, tol: 0 },
  { name: 'エネルギー：7回目は運べない。光らせると空になる。光っている間は運べない', actual: w => w.eval('(()=>{const S=SIMS.energy.init();for(let k=0;k<9;k++)enCarry(S);const a=S.k;enFlash(S);const b=S.k;enCarry(S);return a*100+b*10+S.k})()'), expect: 600, tol: 0 },
  { name: 'さわる（エネルギー）：コンデンサをタップで1回運ぶ、ランプをタップで光る', actual: w => w.eval('(()=>{const S=SIMS.energy.init(),P=SIMS.energy.ptr;P.down(S,175,175);P.down(S,175,175);const a=S.k;P.down(S,285,302);return a*10+(S.lamp>0&&S.k===0?1:0)})()'), expect: 21, tol: 0 },
  { name: 'N1：½ × 20µF × 10² ＝ 1000µJ（½QV でも同じ：Q＝200µC）', actual: w => w.eval('QI.N1.a') + (0.5 * (20 * 10) * 10) / 1e6, expect: 0.5 * 20 * 100 + 0.001, tol: 1e-9 },
  { name: '直列の式のページの例：3µF・6µF → 2µF', actual: w => /<span>18<\/span><span>9<\/span><\/span><\/span> ＝ 2 µF/.test(w.eval('PAGES.find(P=>/直列の式/.test(P.title)).html')) ? 3 * 6 / (3 + 6) : -1, expect: 2, tol: 0 },
  { name: '小テストは R の復習10問を全部出す。復習のページのすぐあとにある。練習（S・M・T）は全部どこかのページで出て、小テストの問題は練習に出ない', actual: w => w.eval('Q.filter(q=>q.ch==="R").length*1000+TEST.plan.R*100+(PAGES[1].kind==="test"?50:0)+Q.filter(q=>q.ch!=="R"&&FLOW.some(P=>P.qid===q.id||P.q===q.id)).length-Q.filter(q=>q.ch==="R"&&FLOW.some(P=>P.qid===q.id||P.q===q.id)).length'), expect: 11068, tol: 0 },
  { name: 'ε0 の値が、復習のページと小テストの案内に出ている', actual: w => (/8\.85×10⁻¹²/.test(w.eval('PAGES[0].html')) ? 1 : 0) + (/8\.85×10⁻¹²/.test(w.eval('TEST.info')) ? 1 : 0), expect: 2, tol: 0 },
  // 数式の表示（⟦ ⟧ → 分数・下つき）
  { name: '数式：a/b が上下に重ねた分数になる', actual: w => w.eval('fx("⟦C ＝ Q/V⟧")'), str: '<span class="m">C ＝ <span class="fr"><span>Q</span><span>V</span></span></span>' },
  { name: '数式：かっこつきの分数は、かっこを外して重ねる。C1 は下つき', actual: w => w.eval('fx("⟦(C1×C2)/(C1＋C2)⟧")'), str: '<span class="m"><span class="fr"><span>C<sub>1</sub>×C<sub>2</sub></span><span>C<sub>1</sub>＋C<sub>2</sub></span></span></span>' },
  { name: '数式：⟦ ⟧ の外の「F/m」は分数にしない', actual: w => w.eval('fx("単位は F/m です")'), str: '単位は F/m です' },
  { name: '数式：画面に出る文（用語・問題・選択肢・解説・ページ）に、⟦ ⟧ が残っていない', actual: w => w.eval('[...Object.values(TERMS),...Q.flatMap(q=>[q.q,q.e,...(q.o||[])]),...PAGES.map(P=>(P.html||"")+(P.goal||""))].filter(t=>/[⟦⟧]/.test(t)).length'), expect: 0, tol: 0 },
  { name: '数式：先生用メモと題には、タグも ⟦ ⟧ も入っていない（文字のまま出る所）', actual: w => w.eval('PAGES.filter(P=>/[⟦⟧<]/.test((P.note||"")+(P.title||""))).length'), expect: 0, tol: 0 },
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
    ok('外への通信は、小テストの提出（共通の受け口 SUBMIT_URL への fetch 1か所）だけ', (code.match(/\bfetch\(/g) || []).length === 1 && /fetch\(SUBMIT_URL \+ q,/.test(code) && !/XMLHttpRequest|sendBeacon|WebSocket/.test(code));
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
      if (P.gate) { ok(`クリアするまで「次へ」が押せない（${P.title}）`, $(w, '#next').disabled); w.eval(`st.missions["${P.id}"]=true;render()`); }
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
      ok('提出後に開き直しても、結果のまま（受け直せない）', !!$(w2, '.rv') && !$(w2, '#tgo') && ![...w2.document.querySelectorAll('#card .btn')].some(b => /もう一度受ける/.test(b.textContent)));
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
