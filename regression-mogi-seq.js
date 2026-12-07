// 模擬テスト シーケンス制御編（模擬テストシーケンス制御編.html）の確認スクリプト（jsdom）
//   node regression-mogi-seq.js 模擬テストシーケンス制御編.html
// 見るもの：0 禁止事項  1 データ  2 答えが1つに決まるか（回路を動かして確かめる）  3 記述の「実際の動き」が本当か
//           4 通しで解く  5 1回だけ・時間切れ  6 先生用
// 2 と 3 は、教材のコードを使わず、ここに書いた PLC（上の行から順に計算する）と、ここに書き直した正しい回路で確かめる。
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '模擬テストシーケンス制御編.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (name, c, info) => { if (c) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  NG  ' + name + (info !== undefined ? '　→ ' + JSON.stringify(info).slice(0, 300) : '')); } };

/* ===== 独立の PLC =====
   回路は文字で書く：行は「;」、直列は空白、並列は (A|B)、b接点は末尾に /。例 "(X0|Y0) X1/ > Y0"、タイマは "> T0:10" */
function parseLad(src) {
  return src.split(';').map(s => s.trim()).filter(Boolean).map(row => {
    const [l, r] = row.split('>').map(x => x.trim());
    const out = r.includes(':') ? { T: r.split(':')[0], k: +r.split(':')[1] } : r;
    return { els: parseSer(l), out };
  });
}
function parseSer(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    if (s[i] === ' ') { i++; continue; }
    if (s[i] === '(') { let d = 1, j = i + 1; while (d) { if (s[j] === '(') d++; if (s[j] === ')') d--; j++; } out.push({ t: 'p', br: splitTop(s.slice(i + 1, j - 1)).map(parseSer) }); i = j; continue; }
    let j = i; while (j < s.length && s[j] !== ' ') j++; const tok = s.slice(i, j); out.push({ t: 'c', d: tok.replace('/', ''), n: tok.endsWith('/') }); i = j;
  }
  return out;
}
function splitTop(s) { const r = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === '|' && !d) { r.push(cur); cur = ''; } else cur += ch; } r.push(cur); return r; }
// 教材の形（{t:"c",d,n} / {t:"p",br} / {t:"q",k}）の空欄に、選んだ接点を入れる
function fillProg(prog, fill) {
  const f = els => els.map(e => e.t === 'q' ? { t: 'c', d: fill[e.k].slice(0, 2), n: fill[e.k][2] === 'b' } : e.t === 'p' ? { t: 'p', br: e.br.map(f) } : { t: 'c', d: e.d, n: !!e.n });
  return prog.map(r => ({ els: f(r.els), out: r.out }));
}
function evalSer(els, I) { return els.every(e => e.t === 'p' ? e.br.some(b => evalSer(b, I)) : (e.n ? !I[e.d] : !!I[e.d])); }
// 1回分の動き。press：[{d, a(何スキャン目から), n(何スキャン)}]。conv は箱を動かす（センサ X2 を入れる）
function run(prog, mac, press, len) {
  const I = {}, acc = {}, tr = []; const box = { pos: 0, hold: 0, empty: 0, fall: 0, taken: 0 };
  for (let s = 0; s < len; s++) {
    for (const k of Object.keys(I)) if (k[0] === 'X') I[k] = false;
    for (const p of press) if (s >= p.a && s < p.a + (p.n || 4)) I[p.d] = true;
    if (mac === 'conv') I.X2 = box.pos >= 0.98;
    for (const r of prog) {
      const on = evalSer(r.els, I);
      if (typeof r.out === 'string') I[r.out] = on;
      else { acc[r.out.T] = on ? (acc[r.out.T] || 0) + 1 : 0; I[r.out.T] = acc[r.out.T] * 0.05 >= r.out.k / 10 - 1e-9; }
    }
    if (mac === 'conv') {
      const run = !!I.Y0;
      if (box.pos < 0) { if (++box.empty >= 20) { box.pos = 0; box.empty = 0; } }
      else {
        if (run) box.pos += 0.012;
        if (box.pos > 1.12) { box.fall++; box.pos = -1; box.hold = 0; }
        else if (box.pos >= 0.98 && !run) { if (++box.hold >= 40) { box.taken++; box.pos = -1; box.hold = 0; } } else box.hold = 0;
      }
    }
    tr.push(['Y0', 'Y1', 'Y2'].map(y => I[y] ? 1 : 0).join('') + (mac === 'conv' ? (I.X2 ? 'S' : '-') : ''));
  }
  return { tr, box };
}
const runAll = (prog, mac) => SCEN[mac].map(sc => run(prog, mac, sc.press, sc.len).tr.join(' ')).join(' | ');

/* ===== 機械ごとの試し方（ゴールの動きを全部ためす押し方） ===== */
const SCEN = {
  conv: [
    { press: [{ d: 'X0', a: 5, n: 20 }, { d: 'X1', a: 40 }, { d: 'X0', a: 60, n: 3 }, { d: 'X1', a: 100 }, { d: 'X0', a: 120, n: 3 }, { d: 'X1', a: 420 }, { d: 'X0', a: 440, n: 3 }], len: 520 },
    { press: [{ d: 'X1', a: 10, n: 50 }, { d: 'X0', a: 20 }, { d: 'X0', a: 80 }], len: 140 },
    { press: [{ d: 'X0', a: 5 }, { d: 'X1', a: 30 }, { d: 'X0', a: 50, n: 20 }, { d: 'X1', a: 50, n: 20 }, { d: 'X1', a: 90 }], len: 120 },
  ],
  lineT: [{ press: [{ d: 'X0', a: 5 }, { d: 'X2', a: 120 }, { d: 'X0', a: 140 }], len: 220 }],
  ovenT: [{ press: [{ d: 'X0', a: 5 }, { d: 'X0', a: 100 }, { d: 'X2', a: 130 }, { d: 'X0', a: 160 }], len: 240 }],
  press: [{ press: [{ d: 'X0', a: 5, n: 20 }, { d: 'X1', a: 35, n: 20 }, { d: 'X0', a: 65, n: 40 }, { d: 'X1', a: 65, n: 40 }, { d: 'X0', a: 120, n: 50 }, { d: 'X1', a: 120, n: 50 }, { d: 'X2', a: 135, n: 25 }], len: 200 }],
  motor: [{ press: [{ d: 'X0', a: 5 }, { d: 'X1', a: 30 }, { d: 'X2', a: 50 }, { d: 'X1', a: 60 }, { d: 'X0', a: 80 }, { d: 'X2', a: 100 },
    { d: 'X0', a: 120, n: 6 }, { d: 'X1', a: 120, n: 6 }, { d: 'X2', a: 140 }, { d: 'X0', a: 160 }, { d: 'X1', a: 180 }, { d: 'X0', a: 200 }, { d: 'X2', a: 220 }], len: 240 }],
  line: [{ press: [{ d: 'X1', a: 5 }, { d: 'X0', a: 25 }, { d: 'X1', a: 45 }, { d: 'X2', a: 70 }, { d: 'X1', a: 90 }, { d: 'X0', a: 100 }, { d: 'X2', a: 120 }], len: 140 }],
  lineE: [{ press: [{ d: 'X0', a: 5 }, { d: 'X1', a: 20 }, { d: 'X3', a: 50, n: 70 }, { d: 'X0', a: 70 }, { d: 'X1', a: 80 }, { d: 'X0', a: 150 }, { d: 'X1', a: 170 }, { d: 'X2', a: 200 }], len: 230 }],
  oven: [{ press: [{ d: 'X0', a: 5 }, { d: 'X1', a: 30, n: 30 }, { d: 'X0', a: 40 }, { d: 'X0', a: 80 }, { d: 'X2', a: 110 }, { d: 'X0', a: 130 }, { d: 'X1', a: 150, n: 20 }, { d: 'X0', a: 190 }], len: 220 }],
};

/* ===== 正しい回路（ここで書き直したもの。教材のデータからは作らない） ===== */
const REF = {
  S1: 'X0 > Y0',
  S2: '(X0|Y0) X1/ > Y0',
  S3: '(X0|Y0) X1/ > Y0',
  S4: '(X0|Y0) X1/ X2/ > Y0; X2 > Y1',
  S5: '(X0|Y0) X1/ X2/ > Y0; X2 > Y1; X2 > T0:10; T0 > Y2',
  S6: '(X0|Y0) X2/ Y1/ > Y0; (X1|Y1) X2/ Y0/ > Y1',
  S7: '(X0|Y0) X2/ Y1/ X1/ > Y0; (X1|Y1) X2/ Y0/ X0/ > Y1',
  S8: '(X0|Y0) X2/ > Y0; (X1|Y1) X2/ Y0 > Y1',
  S9: '(X0|Y0) X2/ X3/ > Y0; (X1|Y1) X2/ Y0 X3/ > Y1',
  S10: '(X0|Y0) X2/ X1/ > Y0; (X1|Y0) > Y1',
  S11: '(X0|Y0) X2/ Y1/ > Y0; (X1|Y1) X2/ Y0/ > Y1',
  S12: '(X0|Y0) X2/ X1/ > Y0; (X1|Y0) > Y1',
  S13: 'X0 X1 X2/ > Y0',
  G1: '(X0|M0) X1/ > M0; M0 X2/ > Y0; X2 > Y1',
  G2: '(X0|Y0) X2/ > Y0; Y0 > T0:20; T0 > Y1',
  G3: '(X0|Y0) X2/ T0/ > Y0; Y0 > T0:30',
  G4: '(X0|Y0 X1/) > Y0',
  G5: '(X0|M0) X2/ > M0; M0 > T0:20; M0 T0/ > Y0; T0 > Y1',
  W1: '(X0|Y0) X1/ > Y0',
  W2: '(X0|Y0) X2/ > Y0; (X1|Y1) X2/ Y0 > Y1',
  W3: '(X0|Y0) X2/ Y1/ > Y0; (X1|Y1) X2/ Y0/ > Y1',
  W4: '(X0|Y0) X1/ X2/ > Y0; X2 > Y1; X2 > T0:10; T0 > Y2',
};

(async () => {
  console.log('■0 禁止事項');
  ok('confirm / alert / prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html.replace(/\/\/.*$/gm, '')));
  ok('外のフォント・CDN を読まない', !/<link[^>]+href=["']https?:|@import|fonts\.googleapis|<script[^>]+src=/.test(html));
  ok('ライトモード固定（meta と :root の両方）', /<meta name="color-scheme" content="light">/.test(html) && /:root\{color-scheme:light/.test(html));
  ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));
  ok('番号はハッシュだけ（巨大なAmazonと同じ）', html.includes('3eabf5421d71b9cf1c2c2fca18c0ce36bbc8d31ff0ad9b80194b2144359fff51'));
  ok('300KB 以下', Buffer.byteLength(html) < 300 * 1024, Buffer.byteLength(html));

  const open = (pre) => {
    const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message)); vc.on('error', e => errs.push(String(e)));
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.org/mogi-seq/', virtualConsole: vc,
      beforeParse(w) { w.confirm = () => false; w.alert = () => { throw new Error('alert'); }; if (pre) pre(w); } });
    return { w: dom.window, errs, dom };
  };
  let { w, errs } = open();
  const SQ = w.eval('SQ'), WQ = w.eval('WQ');

  console.log('■1 データ');
  ok('選択18問（うち総合5問）・記述4問', SQ.length === 18 && SQ.filter(q => q.sec === '総合').length === 5 && WQ.length === 4, [SQ.length, WQ.length]);
  ok('id が重複しない', new Set([...SQ, ...WQ].map(q => q.id)).size === 22);
  ok('選択はどれも5つ・同じ問題の中で重複なし', SQ.every(q => q.o.length === 5 && new Set(q.o).size === 5));
  ok('空欄の数と選択肢の形が合う', SQ.every(q => { const ks = [...new Set(w.eval(`collectQ(SQ.find(q=>q.id==="${q.id}").prog)`))]; return q.o.every(s => s.split(',').length === ks.length && s.split(',').every(x => /^[XYTM]\d[ab]$/.test(x))); }));
  ok('選択肢に出る部品は、その機械の入出力表にある', SQ.every(q => q.o.every(s => s.split(',').every(x => w.eval(`!!ioOf("${q.mac}","${x.slice(0, 2)}")`)))));
  ok('解説がある・です・ます調', SQ.every(q => q.e && /(す|ません)(（[^）]*）)?。$/.test(q.e)));
  ok('記述：模範解答2つ・観点3つ・（確かめ用の）実際の動きがある・まちがいの接点が1つだけ', WQ.every(q => q.m.length === 2 && q.k.length === 3 && q.saw && JSON.stringify(q.prog).split('"bad":true').length === 2));
  ok('範囲：練習盤で扱っていない命令（カウンタ・SET/RST など）を出していない', !/カウンタ|SET|RST|PLS|MOV/.test(JSON.stringify(SQ) + JSON.stringify(WQ)));

  console.log('■2 選択：正解で動きが正しくなり、ほかの4つでは正しくならない（回路を動かして確かめる）');
  for (const q of SQ) {
    const ks = [...new Set(w.eval(`collectQ(SQ.find(q=>q.id==="${q.id}").prog)`))];
    const ref = runAll(parseLad(REF[q.id]), q.mac);
    const tr = s => { const f = {}; s.split(',').forEach((x, i) => f[ks[i]] = x); return runAll(fillProg(q.prog, f), q.mac); };
    ok(`${q.id} ${q.title}：正解（${q.o[0]}）を入れると、正しい回路と同じ動き`, tr(q.o[0]) === ref);
    const same = q.o.slice(1).filter(s => tr(s) === ref);
    ok(`${q.id}：まちがいの4つは、どれも正しい動きにならない（別解なし）`, same.length === 0, same);
  }
  // 動きそのものも見る（正しい回路が、ゴールの文どおりに動くか）
  const T = (id, mac, k) => run(parseLad(REF[id]), mac, SCEN[mac][k || 0].press, SCEN[mac][k || 0].len);
  { const r = T('S4', 'conv'); ok('S4 の正しい回路：箱を落とさず運ぶ（落ちた 0 個・運んだ 1 個以上）', r.box.fall === 0 && r.box.taken >= 1, r.box); }
  { const tr = T('S6', 'motor').tr; ok('S6/S7 の正しい回路：正転と逆転が同時に入る瞬間がない', !tr.some(t => t.startsWith('11')) && !T('S7', 'motor').tr.some(t => t.startsWith('11'))); }
  { const tr = T('S7', 'motor').tr; ok('S7 の正しい回路：同時押しでどちらも回らない・正転中に逆転ボタンで逆転に切りかわる', tr.slice(121, 127).every(t => t.startsWith('00')) && tr[170].startsWith('10') && tr[190].startsWith('01'), [tr[124], tr[170], tr[190]]); }
  { const tr = T('S9', 'lineE').tr; ok('S9 の正しい回路：非常停止で両方止まり、戻しても動かない（120〜149）、押し直すと動く', tr.slice(51, 149).every(t => t.startsWith('00')) && tr[180].startsWith('11'), [tr[60], tr[130], tr[180]]); }
  { const tr = T('S10', 'oven').tr; ok('S10 の正しい回路：ドアを開けると加熱が止まり、閉めても再開しない', tr[20][0] === '1' && tr.slice(31, 80).every(t => t[0] === '0') && tr[90][0] === '1', [tr[20], tr[50], tr[70], tr[90]]); }

  { const tr = T('G2', 'lineT').tr; ok('G2 の正しい回路：コンベア2はコンベア1の2秒あと（40スキャン目より前は止まっている）', tr[20] === '100' && tr[50] === '110', [tr[20], tr[50]]); }
  { const tr = T('G3', 'ovenT').tr; ok('G3 の正しい回路：3秒で自動で止まる・とりけしで止まる', tr[30][0] === '1' && tr[70][0] === '0' && tr[120][0] === '1' && tr[135][0] === '0', [tr[30], tr[70], tr[120], tr[135]]); }
  { const tr = T('G4', 'conv', 2).tr; ok('G4 の正しい回路：同時押しの間は回る（起動優先）', tr[60][0] === '1' && tr[95][0] === '0'); const st = run(parseLad(REF.S2), 'conv', SCEN.conv[2].press, SCEN.conv[2].len).tr; ok('G4：いつもの形（停止優先）とは、同時押しで動きがちがう', st[60][0] === '0'); }
  { const tr = T('G5', 'lineT').tr; ok('G5 の正しい回路：最初はコンベア1だけ、2秒後にコンベア2だけ', tr[20] === '100' && tr[60] === '010' && tr[125] === '000', [tr[20], tr[60], tr[125]]); }
  { const tr = T('S13', 'press').tr; ok('S13 の正しい回路：片手では下りず、両手で下り、光線で止まる', tr[10][0] === '0' && tr[40][0] === '0' && tr[80][0] === '1' && tr[140][0] === '0'); }
  console.log('■3 記述：「実際の動き」の文が、まちがった回路の本当の動きと合う／模範の直し方で正しくなる');
  const WI = id => WQ.find(q => q.id === id);
  const wrong = (id, k) => { const q = WI(id); const sc = SCEN[q.mac][k || 0]; return run(fillProg(q.prog, {}), q.mac, sc.press, sc.len).tr; };
  const fixed = id => { const q = WI(id); const f = els => els.map(e => e.t === 'p' ? { t: 'p', br: e.br.map(f) } : { t: 'c', d: e.d, n: e.bad ? !e.n : !!e.n }); return runAll(q.prog.map(r => ({ els: f(r.els), out: r.out })), q.mac); };
  for (const q of WQ) ok(`${q.id}：まちがいの接点の a/b を入れかえると、正しい回路と同じ動き`, fixed(q.id) === runAll(parseLad(REF[q.id]), q.mac));
  { const a = wrong('W1', 0), b = wrong('W1', 1);
    ok('W1：運転ボタンだけでは回らない', a.every(t => t[0] === '0'));
    ok('W1：停止ボタンを押したまま運転ボタンで回り、停止ボタンをはなすと止まる', b[30][0] === '1' && b[61][0] === '0' && b[100][0] === '0', [b[30], b[61], b[100]]); }
  { const tr = wrong('W2');
    ok('W2：コンベア1が止まっているのにコンベア2だけ回る', tr[15] === '010', tr[15]);
    ok('W2：コンベア2が回っているときにコンベア1を動かすと、コンベア2が止まる', tr[30] === '100', tr[30]); }
  { const tr = wrong('W3');
    ok('W3：止まっているときに逆転ボタンを押しても逆転しない（60〜79）', tr.slice(60, 80).every(t => t[1] === '0'));
    const k = tr.findIndex((t, i) => i >= 30 && t.startsWith('11'));
    ok('W3：正転中に逆転ボタンで、一瞬（1スキャン）だけ両方入り、そのあと両方止まる', k >= 30 && k < 35 && tr.slice(k + 1, k + 10).every(t => t.startsWith('00')) && tr.filter((t, i) => i < 60 && t.startsWith('11')).length === 1, [k, tr.slice(28, 36), tr.filter(t => t.startsWith('11')).length]); }

  { const tr = wrong('W4');
    ok('W4：運転ボタンを押す前から、1秒たつと赤いランプがつく', tr[3][2] === '0' && tr[24][2] === '1', [tr[3], tr[24]]);
    const k = tr.findIndex(t => t[3] === 'S'); ok('W4：運んでいる間もついたままで、箱が着くと消える', k > 30 && tr[k - 1][2] === '1' && tr[k + 1][2] === '0', [k, tr[k - 1], tr[k + 1]]); }
  console.log('■4 通しで解く（生徒）');
  const $ = id => w.document.getElementById(id), click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const fin = () => new Promise(r => setTimeout(r, 30));
  ok('最初は表紙・時計は動いていない', w.eval('st.p') === 0 && /時間制限なし/.test($('clock').textContent));
  $('noIn').value = '12'; click($('next'));
  ok('出席番号が4けたでないと始まらない', w.eval('st.start') === 0 && $('veil').classList.contains('on'));
  click($('mNo'));
  $('noIn').value = '０３１５'; click($('next'));
  ok('全角の4けたでも始まり、選択1へ・時間制限なし（締め切りを持たない）', w.eval('st.no') === '0315' && w.eval('st.p') === 1 && w.eval('st.end') === 0 && /時間制限なし/.test($('clock').textContent));
  ok('ラダー図が描かれ、空欄「ア」がある', /<svg/.test($('main').innerHTML) && />ア</.test($('main').innerHTML));
  ok('選択肢が5つ', $('main').querySelectorAll('#ch button').length === 5);
  // 選択はわざと S2 だけまちがえる。記述は書く
  for (let i = 0; i < SQ.length; i++) {
    const want = SQ[i].id === 'S2' ? 1 : 0;
    click($('main').querySelector(`#ch button[data-k="${want}"]`));
    click($('next'));
  }
  ok('選んだ答えは保存される', w.eval('st.ans.S1') === 0 && w.eval('st.ans.S2') === 1);
  for (let i = 0; i < WQ.length; i++) {
    const ta = $('main').querySelectorAll('textarea'); ok(`記述${i + 1}：書く欄が2つ・「理想の動き」を見せ、「実際の動き」は生徒に見せない`, ta.length === 2 && /理想の動き/.test($('main').textContent) && !$('main').textContent.includes(WQ[i].saw) && !/実際の動き（おかしい）/.test($('main').textContent));
    ta[0].value = '2行目のY0'; ta[0].dispatchEvent(new w.Event('input', { bubbles: true }));
    click($('next'));
  }
  ok('見直しのページ：答えていない問題はなし', w.eval('FLOW[st.p].k') === 'check' && !$('main').querySelector('.yet'));
  click($('subBtn')); ok('提出の前に確かめる（自前のダイアログ）', $('veil').classList.contains('on'));
  click($('mYes')); await fin();
  ok('提出後：選択 17 / 18 問正解', /選択 17 \/ 18 問正解/.test($('main').textContent), $('main').textContent.slice(0, 120));
  ok('提出後：答え合わせに正解と解説・ラダー図', $('main').querySelectorAll('.rq svg').length === 18 && /自己保持です/.test($('main').textContent));
  ok('提出後：記述の模範解答を全問ぶん出す（つよしさん 2026-12-07）・採点の観点は出さない', ($('main').textContent.match(/模範解答/g) || []).length === WQ.length + 1 && !/採点の観点/.test($('main').textContent), ($('main').textContent.match(/模範解答/g) || []).length);
  ok('送る先がまだないので「答えをコピー」で出す', !!$('cpBtn') && /Classroom/.test($('main').textContent));
  const rec = w.eval('recText()');
  ok('コピーの文：出席番号・正解数・記述が入る', /出席番号 0315/.test(rec) && /選択 17 \/ 18/.test(rec) && /記述1① 2行目のY0/.test(rec));
  ok('エラーなし（生徒）', errs.length === 0, errs);

  console.log('■5 1回だけ・時間切れ');
  const saved = w.localStorage.getItem('mogi-seq-v1');
  ({ w, errs } = open(x => x.localStorage.setItem('mogi-seq-v1', saved)));
  ok('開き直しても提出後の画面のまま（受け直せない）', /提出しました/.test(w.document.getElementById('main').textContent) && w.document.getElementById('next').hidden);
  ({ w, errs } = open(x => x.localStorage.setItem('mogi-seq-v1', JSON.stringify({ p: 3, no: '0101', start: Date.now() - 31 * 60000, end: Date.now() - 60000, ans: { S1: 0 }, ord: {}, w: {}, sub: null, sid: 'sx' }))));
  await fin();
  ok('時間制限なし：前の版の締め切りが残っていても、自動で提出されない', !w.eval('st.sub') && /時間制限なし/.test(w.document.getElementById('clock').textContent));

  console.log('■6 先生用（隠しモード）');
  ({ w, errs } = open(x => { x.sessionStorage.setItem('mogi-seq-sensei-on', '1'); x.localStorage.setItem('mogi-seq-v1', saved); }));
  const d = w.document;
  ok('先生用の帯が出る・記録は別の箱（生徒の提出は残る）', w.eval('SENSEI') && w.eval('KEY') === 'mogi-seq-sensei-v1' && !!w.localStorage.getItem('mogi-seq-v1'));
  w.eval('go(1)');
  ok('選択：正解が緑で出て、解説がある', !!d.querySelector('#ch button.ok') && /正解：/.test(d.getElementById('main').textContent));
  w.eval(`go(FLOW.findIndex(F=>F.k==="w"))`);
  ok('記述：模範解答と採点の観点、まちがいの接点を赤でかこむ', /模範解答/.test(d.getElementById('main').textContent) && /採点の観点/.test(d.getElementById('main').textContent) && /stroke="#c62828"/.test(d.getElementById('main').innerHTML));
  const tg = [...d.querySelectorAll('#sbar button')].find(b => /答えを/.test(b.textContent)); tg.dispatchEvent(new w.MouseEvent('click'));
  ok('「答えをかくす」で生徒と同じ画面になる（大画面で問題だけ映せる）', !/模範解答/.test(d.getElementById('main').textContent));
  ok('先生用は出席番号なしで始められる', (() => { w.eval('go(0)'); d.getElementById('next').dispatchEvent(new w.MouseEvent('click')); return w.eval('st.p') === 1; })());
  ok('エラーなし（先生用）', errs.length === 0, errs);

  console.log('■7 先生用の確認ページ（sensei.html）');
  { const vc = new VirtualConsole(); const e2 = []; vc.on('jsdomError', e => e2.push(e.message));
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.org/mogi-seq/sensei.html', virtualConsole: vc });
    const x = dom.window, m = x.document.getElementById('main');
    ok('一覧になる（記述の②の模範解答に、確かめた実際の動きが入る）：正解の表に全問・選択の図（正解を緑）と記述の図（赤わく）', m.querySelectorAll('table.io tr').length === SQ.length + 1 && m.querySelectorAll('.rq svg').length === SQ.length + WQ.length && (m.innerHTML.match(/stroke="#c62828"/g) || []).length === WQ.length, [m.querySelectorAll('table.io tr').length, m.querySelectorAll('.rq svg').length]);
    ok('記述の模範解答と採点の観点が全問ぶん', (m.textContent.match(/模範解答/g) || []).length === WQ.length && (m.textContent.match(/採点の観点/g) || []).length === WQ.length);
    ok('正解の文が、データの先頭の選択肢と同じ', SQ.every(q => m.textContent.includes(x.eval(`optText(SQ.find(q=>q.id==="${q.id}"),SQ.find(q=>q.id==="${q.id}").o[0])`))));
    ok('生徒の記録を作らない・時計がない', x.localStorage.length === 0 && !x.document.getElementById('clock'));
    ok('エラーなし（確認ページ）', e2.length === 0, e2); }

  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  NG  途中で止まった: ' + e.stack); process.exit(1); });
