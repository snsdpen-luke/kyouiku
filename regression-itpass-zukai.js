// 図で解く ITパスポート（itpass-zukai/）の確認スクリプト（jsdom）
//   node regression-itpass-zukai.js 図で解くITパスポート.html
// 見るもの：0 禁止事項  1 12問の答えを、教材のコードを使わずに計算し直す  2 生徒だけで最初から最後まで進める（次へのしばり・提出・コピー・続きから）
//           3 先生用  4 自習監督の案内  5 100問と重ならない  6 エラー
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '図で解くITパスポート.html';
const html = fs.readFileSync(file, 'utf8');
const src100 = fs.readFileSync('ITパスポート風テクノロジ100.html', 'utf8');
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ok  ' + name); }
  else { fail++; console.log('  NG  ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra).slice(0, 300) : '')); }
}
const errors = [], sent = [];
function open(path, opt = {}) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message));
  vc.on('error', m => errors.push(String(m)));
  return new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/itpass-zukai/' + path, virtualConsole: vc,
    beforeParse(w) {
      w.confirm = () => false; w.alert = () => { throw new Error('alert は使わない'); }; w.prompt = () => null;
      for (const [k, s] of Object.entries(opt.store || {})) w.localStorage.setItem(k, s);
      w.fetch = async (url, init) => {
        if (opt.net === 'down') throw new Error('offline');
        if (init && init.method === 'POST') { sent.push({ url, body: JSON.parse(init.body), headers: init.headers }); return { json: async () => ({ ok: true }) }; }
        return { json: async () => ({ ok: true, rows: [{ '出席番号': '0101', '点数': '12 / 12', A1: '○ ウ', '記述': 'テスト' }] }) };
      };
    },
  }).window;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
console.log('0 禁止事項');
ok('外のフォント・CDN を読まない', !/fonts\.googleapis|<link[^>]+href="https?:|<script[^>]+src=/.test(html));
ok('confirm / alert / prompt を使わない', !/\b(confirm|alert|prompt)\s*\(/.test(html));
ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /color-scheme:light/.test(html));
ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));
ok('通信は共通の受け口だけ（fetch は subFetch の1か所）', (html.match(/fetch\(/g) || []).length === 1 && /const SUBMIT_URL="https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec"/.test(html) && !/XMLHttpRequest|sendBeacon/.test(html));
ok('キャラクター口調がない（です・ます調）', !/だぞ|だぜ|〜〜♫|愚か/.test(html));
ok('「〇〇風」の題を使わない', !/<title>[^<]*風/.test(html));

console.log('1 12問の答え（教材のコードを使わずに計算）');
const w0 = open('index.html');
const QS = w0.eval('QS'), PAGES = w0.eval('PAGES'), OPT = w0.eval('OPT');
const ans = id => { const q = QS.find(q => q.id === id); return OPT(q)[q.pos]; };
const opts = id => QS.find(q => q.id === id).o;
ok('12問・6テーマ×2問', QS.length === 12 && 'ABCDEF'.split('').every(u => QS.filter(q => q.id[0] === u).length === 2));
ok('選択肢は4つで重ならない', QS.every(q => q.o.length === 4 && new Set(q.o).size === 4 && q.ng.length === 3));
const pos = QS.map(q => q.pos);
ok('正解の位置：ア〜エが3回ずつ・同じ位置が3回続かない', [0, 1, 2, 3].every(p => pos.filter(x => x === p).length === 3) && !pos.some((p, i) => i >= 2 && p === pos[i - 1] && p === pos[i - 2]), pos);
ok('画面の並びで正解が pos の位置にある', QS.every(q => OPT(q)[q.pos] === q.o[0] && OPT(q).length === 4 && new Set(OPT(q)).size === 4));
ok('正解だけが一番長い問題が3問以下', QS.filter(q => q.o[0].length > Math.max(...q.o.slice(1).map(c => c.length))).length <= 3);
// A1：X = NOT(A OR B) AND C
const parse = s => Object.fromEntries([...s.matchAll(/([A-Z])＝(\d)/g)].map(m => [m[1], +m[2]]));
const X = v => (!(v.A || v.B) && v.C) ? 1 : 0;
ok('A1：X＝1 になるのは正解の1つだけ', opts('A1').map(s => X(parse(s))).join() === '1,0,0,0', opts('A1').map(s => X(parse(s))));
// A2：ブザー＝(窓 OR ドア) AND S
const bz = s => { const win = /窓が開|窓とドアが両方開/.test(s), door = /ドアが開|両方開/.test(s), S = /ON/.test(s); return (win || door) && S ? 1 : 0; };
ok('A2：鳴るのは正解の1つだけ', opts('A2').map(bz).join() === '1,0,0,0', opts('A2').map(bz));
// B1：i=1..4 で s += i*2
let s = 0; for (let i = 1; i <= 4; i++) s += i * 2;
let s3 = 0; for (let i = 1; i <= 3; i++) s3 += i * 2; let s5 = 0; for (let i = 1; i <= 5; i++) s5 += i * 2;
ok('B1：20（誤答 12・30・8 は i≤3・i≤5・最後だけ）', String(s) === ans('B1') && opts('B1').join() === [s, s3, s5, 8].join());
// B2：条件ごとに合計
const run = c => { let t = 0, i = 1, n = 0; while (c(i) && n < 100) { t += i; i++; n++; } return t; };
const B2 = { 'i ≤ 10': i => i <= 10, 'i ＜ 10': i => i < 10, 'i ≥ 10': i => i >= 10, 'i ＞ 10': i => i > 10 };
ok('B2：55 になるのは i ≤ 10 だけ（i＜10 は45、ほかは0）', run(B2['i ≤ 10']) === 55 && run(B2['i ＜ 10']) === 45 && run(B2['i ≥ 10']) === 0 && run(B2['i ＞ 10']) === 0 && ans('B2') === 'i ≤ 10' && /45/.test(QS.find(q => q.id === 'B2').ng[0]));
// C1 スタック・C2 キュー
const sim = (ops, stack) => { const b = [], out = []; ops.forEach(o => { if (o[0] === '入') b.push(o.split(' ')[1]); else out.push(stack ? b.pop() : b.shift()); }); return out; };
const c1 = sim(['入れる A', '入れる B', '取り出す', '入れる C', '取り出す', '取り出す'], true);
ok('C1：スタック B→C→A（誤答のキューは A→B→C）', ans('C1') === c1.join(' → ') && opts('C1')[1] === sim(['入れる A', '入れる B', '取り出す', '入れる C', '取り出す', '取り出す'], false).join(' → '));
const ops2 = ['入れる 1', '入れる 2', '入れる 3', '取り出す', '入れる 4', '取り出す', '取り出す'];
ok('C2：キューの3回目は 3（スタックなら 2）', ans('C2') === sim(ops2, false)[2] && opts('C2')[1] === sim(ops2, true)[2]);
ok('C1・C2 の図の操作が計算と同じ', /'入れる A','入れる B','取り出す','入れる C','取り出す','取り出す'/.test(html) && /'入れる 1','入れる 2','入れる 3','取り出す','入れる 4','取り出す','取り出す'/.test(html));
// D1・D2
ok('D1：DMZ', /DMZ/.test(ans('D1')));
const RULES = [[f => f === 'net', t => t === 'web', 1], [f => f === 'lan', t => t === 'net', 1], [f => f === 'lan', t => t === 'dmz' || t === 'web', 1], [() => true, () => true, 0]];
const judge = (f, t) => RULES.find(r => r[0](f) && r[1](t))[2];
const D2 = [['net', 'lan'], ['lan', 'net'], ['net', 'web'], ['lan', 'web']].map(x => judge(...x));
ok('D2：止められるのは「インターネット→社内LAN」だけ', D2.join() === '0,1,1,1' && /インターネットから、社内LAN/.test(ans('D2')));
// E1・E2
ok('E1：射影', ans('E1') === '射影');
const SEITO = [[101, '青木', 3, 'B1'], [102, '井上', 2, 'B1'], [103, '上田', 3, 'B2'], [104, '江藤', 3, 'B1'], [105, '小野', 1, 'B3']], BU = { B1: 'サッカー', B2: '吹奏楽', B3: '写真' };
const e2 = SEITO.filter(r => BU[r[3]] === 'サッカー' && r[2] === 3).map(r => r[1]).join('、');
ok('E2：青木、江藤（表のデータと同じ）', ans('E2') === e2 && JSON.stringify(w0.eval('SEITO2')) === JSON.stringify(SEITO));
ok('E2 誤答：学年なし＝青木・井上・江藤／サッカーなし＝青木・上田・江藤', opts('E2')[1] === SEITO.filter(r => BU[r[3]] === 'サッカー').map(r => r[1]).join('、') && opts('E2')[2] === SEITO.filter(r => r[2] === 3).map(r => r[1]).join('、'));
ok('F1：署名は A の秘密鍵で作り A の公開鍵で確かめる', ans('F1') === '① A さんの秘密鍵　② A さんの公開鍵');
ok('F2：Cc の人に見えるのは To と Cc（Bcc は見えない）', ans('F2') === 'B さんと C さん');
ok('説明のデータベース：選択で2行・結合で部活名', w0.eval('dbResult("sentaku")[1]').split('<tr>').length - 2 === 2 && /野球/.test(w0.eval('dbResult("ketsugou")[1]')));
console.log('1b 例題6問（動かしながら解く）');
const REI = w0.eval('REI'), rans = u => { const r = REI.find(r => r.u === u); return OPT(r)[r.pos]; }, ropts = u => REI.find(r => r.u === u).o;
ok('例題は6テーマに1問ずつ・選択肢4つ・理由3つ', REI.length === 6 && 'ABCDEF'.split('').every(u => REI.filter(r => r.u === u).length === 1) && REI.every(r => r.o.length === 4 && new Set(r.o).size === 4 && r.ng.length === 3 && r.steps.length === 3));
const rp = REI.map(r => r.pos); ok('例題の正解の位置が4か所に散る', new Set(rp).size === 4, rp);
const Y = v => ((v.A && v.B) || !v.C) ? 1 : 0;
ok('例題A：Y＝0 になるのは正解の1つだけ', ropts('A').map(t => Y(parse(t))).join() === '0,1,1,1');
ok('例題A：教材の回路と独立計算が8通りで合う', [0, 1].every(A => [0, 1].every(B => [0, 1].every(C => w0.eval('reiA({A:' + A + ',B:' + B + ',C:' + C + '})').y === Y({ A, B, C })))));
let rs = 0; for (let i = 1; i <= 3; i++) rs += i;
ok('例題B：6（誤答 3・10・5）', rans('B') === String(rs) && ropts('B').join() === ['6', '3', '10', '5'].join());
ok('例題B：教材のたどりの最後の s も 6', w0.eval('reiBtrace().slice(-1)[0].s') === 6);
const OPC = ['入れる X', '入れる Y', '入れる Z', '取り出す', '取り出す', '入れる W', '取り出す'];
ok('例題C：スタック Z→Y→W・誤答のキューは X→Y→Z', rans('C') === sim(OPC, true).join(' → ') && ropts('C')[1] === sim(OPC, false).join(' → ') && JSON.stringify(w0.eval('OPSC')) === JSON.stringify(OPC));
ok('例題D：DMZ→社内LAN はルール4で止める（独立計算）', judge('web', 'lan') === 0 && RULES.findIndex(r => r[0]('web') && r[1]('lan')) === 3 && rans('D') === 'ルール4 で止められる' && w0.eval('dJudge("dmz","lan")') === 3);
const RS = [[201, '森', 3, 'B1'], [202, '林', 2, 'B2'], [203, '川口', 3, 'B2'], [204, '中村', 1, 'B1']], RB = { B1: '野球', B2: '軽音' };
ok('例題E：軽音は 林、川口（独立計算）', rans('E') === RS.filter(r => RB[r[3]] === '軽音').map(r => r[1]).join('、') && JSON.stringify(w0.eval('reiEtable(3)[1]')) === JSON.stringify([['林'], ['川口']]));
ok('例題F：B さんの公開鍵。教材の鍵の判定（B が開ける・盗む人は読めない）が正解だけ両方 ○', rans('F') === 'B さんの公開鍵' && ['Apub', 'Apri', 'Bpub', 'Bpri'].filter(k => { const r = w0.eval('reiF("' + k + '")'); return r.can && r.bOpen && !r.thief; }).join() === 'Bpub');

console.log('2 生徒だけで進める');
const w = open('index.html', { net: 'ok' }), d = w.document;
const $ = id => d.getElementById(id), next = () => $('next').click(), cur = () => $('page').dataset.id;
const tap = sel => { const e = d.querySelector(sel); if (!e) throw new Error('ない: ' + sel); e.click(); };
ok('28ページ・最初は「はじめに」', PAGES.length === 28 && cur() === 'hajime');
ok('最初のページに「提出が必要」と明記', /提出が必要/.test($('page').textContent));
ok('出席番号がないと次へ押せない・理由が出る', $('next').disabled && /出席番号/.test($('gate').textContent));
const inp = $('no'); inp.value = '０１０１'; inp.dispatchEvent(new w.Event('input'));
ok('全角の4けたも受けて進める', !$('next').disabled && w.eval('st.no') === '0101');
next(); ok('導入：ためし問題に答えないと進めない', cur() === 'dounyu' && $('next').disabled);
tap('#pr button[data-j="2"]'); ok('ためし問題：× と正解「6」・進める', /正解は ア「6」/.test($('page').textContent) && !$('next').disabled);
next(); ok('A 説明：さわらないと進めない', cur() === 'A0' && $('next').disabled);
tap('#ab button[data-k="A"]'); tap('#ab button[data-k="B"]');
ok('A＝1・B＝1：AND 1・OR 1・NOT 0', /出力 1[\s\S]*出力 1[\s\S]*出力 0/.test(d.querySelector('.fig svg').textContent) && !$('next').disabled);
next();
// 例題：動かすまで選べない → 動かす → 正解を選ぶ
const rei = (id, acts, check) => { ok(id + '：例題のページ・動かすまで選択肢が押せない', cur() === id && $('next').disabled && d.querySelector('.rei .ch button').disabled && /まず図を動かして/.test($('gate').textContent));
  acts.forEach(a => tap(a)); if (check) ok(id + '：' + check[0], check[1]());
  const r = REI.find(r => r.id === id); ok(id + '：動かすと選べる', !d.querySelector('.rei .ch button').disabled);
  tap('.rei .ch button[data-j="' + r.pos + '"]'); ok(id + '：○ と解説・進める', /○ 正解/.test($('page').textContent) && !$('next').disabled); next(); };
rei('RA', ['#rab button[data-k="A"]', '#rab button[data-k="C"]'], ['A＝1・C＝1 で Y＝0', () => /Y＝0/.test($('page').textContent)]);
// 問題：わざと A1 をまちがえ、ほかは正解
const answer = (id, right) => { ok(id + '：答えないと進めない', cur() === id && $('next').disabled); const q = QS.find(q => q.id === id); const j = right ? q.pos : (q.pos + 1) % 4;
  tap('.zq .ch button[data-j="' + j + '"]'); ok(id + '：' + (right ? '○' : '× と正解・選んだ選択肢の理由'), right ? /○ 正解/.test($('page').textContent) : /× 正解は/.test($('page').textContent) && /あなたが選んだ/.test($('page').textContent));
  ok(id + '：答えると進める', !$('next').disabled); next(); };
answer('A1', false); answer('A2', true);
ok('B 説明', cur() === 'B0' && $('next').disabled);
for (let i = 0; i < 5; i++) tap('#fstep');
ok('B 説明：終了までたどると進める（x＝3 → 大きい）', !$('next').disabled && /終わり/.test($('page').textContent) && w.eval('st.flow.k') === 5);
next(); rei('RB', Array(12).fill('#rbstep'), ['「s を表示」で s＝6・変数の表', () => /s（＝6）を表示/.test($('page').textContent)]); answer('B1', true); answer('B2', true);
ok('C 説明', cur() === 'C0' && $('next').disabled);
tap('#sqin'); tap('#sqin'); tap('#sqout');
ok('C 説明：スタックは B が先に出る・3回で進める', /B/.test(w.eval('st.sq.out.join()')) && !$('next').disabled);
tap('#sqm button[data-m="q"]'); tap('#sqin'); tap('#sqin'); tap('#sqout'); ok('キューは A が先に出る', w.eval('st.sq.out[0]') === 'A');
next(); rei('RC', Array(7).fill('#rcstep'), ['(7) まで実行で Z → Y → W', () => /Z → Y → W/.test(d.querySelector('.rei svg').textContent)]); answer('C1', true); answer('C2', true);
ok('D 説明', cur() === 'D0' && $('next').disabled);
const clickDev = k => d.querySelector('.dev[data-dev="' + k + '"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
clickDev('fw'); clickDev('dmz'); ok('2つでは進めない', $('next').disabled && /DMZ/.test(d.querySelector('.devinfo').textContent));
clickDev('lan'); ok('3つで進める', !$('next').disabled);
next(); rei('RD', ['#dfrom button[data-v="dmz"]', '#dto button[data-v="lan"]', '#dsend'], ['DMZ→社内LAN はルール4で止める', () => /ルール4/.test($('page').textContent) && d.querySelectorAll('.rei td.hl').length === 4]); answer('D1', true); answer('D2', true);
ok('E 説明', cur() === 'E0' && $('next').disabled);
tap('#dbop button[data-op="sentaku"]'); tap('#dbop button[data-op="shaei"]'); ok('2つでは進めない', $('next').disabled);
tap('#dbop button[data-op="ketsugou"]'); ok('3つで進める・結合の結果', !$('next').disabled && /部活名/.test($('page').textContent));
next(); rei('RE', ['#eops button[data-i="0"]', '#eops button[data-i="1"]', '#eops button[data-i="2"]'], ['結合→選択→射影で 林・川口', () => /射影のあと/.test($('page').textContent)]); answer('E1', true); answer('E2', true);
ok('F 説明', cur() === 'F0' && $('next').disabled);
tap('#kstep'); tap('#kstep'); ok('途中では進めない', $('next').disabled); tap('#kstep');
ok('4つ目で進める', !$('next').disabled && /秘密鍵/.test($('page').textContent));
next(); rei('RF', ['#fkey button[data-v="Apri"]'], ['A の秘密鍵では盗む人に読まれる', () => /読めてしまう/.test($('page').textContent)]); answer('F1', true); answer('F2', true);
ok('記述', cur() === 'kiju' && $('next').disabled);
const ta = $('kj'); ta.value = 'みじかい'; ta.dispatchEvent(new w.Event('input')); ok('30字未満は進めない', $('next').disabled);
ta.value = 'Web サーバはインターネットから見られる必要があるが、DMZ に置けばファイアウォールが社内LAN への通信を止めるので社内を守れる。';
ta.dispatchEvent(new w.Event('input')); ok('30字以上で進める', !$('next').disabled);
next(); ok('結果と提出・練習12問中11問・例題6問中6問・提出は必ず', cur() === 'teishutsu' && /11 \/ 12/.test($('page').textContent) && /6 \/ 6/.test($('page').textContent) && /必ず/.test($('page').textContent));
ok('最後のページで次へは押せない', $('next').disabled);
tap('#send'); await sleep(30);
ok('送信しました', /送信しました/.test($('smsg').textContent) && w.eval('st.net') === 'ok');
const b = sent[0] && sent[0].body;
ok('送った中身：教材名・出席番号・点数・12問・記述', b && b.k === 'itpass-zukai' && b.who === '0101' && b.data['点数'] === '11 / 12' && /^×/.test(b.data.A1) && /^○/.test(b.data.F2) && /DMZ/.test(b.data['記述']) && QS.every(q => q.id in b.data) && b.data['例題'] === '6 / 6' && /^○/.test(b.data['例題A']), b);
ok('ヘッダを付けない（text/plain のまま）', sent[0] && !sent[0].headers);
ok('提出IDは端末ごと＋出席番号', b && /^s[a-z0-9]+-0101$/.test(b.id));
tap('#send'); await sleep(30); ok('送り直しは同じ提出ID', sent.length === 2 && sent[1].body.id === b.id);
tap('#copy'); ok('答えをコピーで文が出る', !$('cbox').hidden && /出席番号：0101/.test($('cbox').value) && /記述：/.test($('cbox').value));
const saved = w.localStorage.getItem('itpass-zukai-v1');
const w2 = open('index.html', { store: { 'itpass-zukai-v1': saved } });
ok('開き直すと同じページ・同じ答え', w2.document.getElementById('page').dataset.id === 'teishutsu' && w2.eval('st.ans.A1') != null);
const w3 = open('index.html', { net: 'down', store: { 'itpass-zukai-v1': saved.replace('"net":"ok"', '"net":""') } });
w3.document.getElementById('send').click(); await sleep(30);
ok('つながらないと「送れませんでした」とコピーの案内', /送れませんでした/.test(w3.document.getElementById('smsg').textContent));
const w4 = (() => { const vc = new VirtualConsole(); vc.on('jsdomError', e => errors.push(e.message));
  return new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/itpass-zukai/', virtualConsole: vc,
    beforeParse(x) { Object.defineProperty(x, 'localStorage', { get() { throw new Error('SecurityError'); } }); } }).window; })();
ok('localStorage が使えなくても開ける', w4.document.getElementById('page').dataset.id === 'hajime');
ok('すべてのページにメモと時間', PAGES.every(p => p.note && p.tm > 0));

ok('生徒用の画面とメモに「自習」「先生」が出ない（2026-12-15 つよしさん）', PAGES.every(p => !/自習|先生/.test(p.title + p.note)) && (() => { const ww = open('index.html', { store: { 'itpass-zukai-v1': saved } }); let all = ''; for (let i = 0; i < PAGES.length; i++) { ww.eval('go(' + i + ')'); all += ww.document.getElementById('stage').textContent; } const m = all.match(/.{0,20}(自習|先生).{0,20}/g); if (m) console.log(m); return !m; })());
console.log('3 先生用の確認ページ');
const ws = open('sensei.html', { net: 'ok' }), ds = ws.document, lt = ds.getElementById('list').textContent;
ok('一覧になる', ds.body.classList.contains('list'));
ok('12問の正解と解説・図がすべてある', QS.every(q => lt.includes(q.o[0]) && lt.includes(q.ex)) && ds.querySelectorAll('#list .zrow').length === 18);
ok('答えの一覧（練習12・例題6）と採点の目安', ds.querySelectorAll('#list .top div').length === 18 && /採点の目安/.test(lt));
ok('例題6問の正解と解説・生徒の手順', REI.every(r => lt.includes(r.ex) && lt.includes(r.steps[0])));
ok('記述の模範解答と観点3つ', lt.includes('模範解答') && ds.querySelectorAll('#list .kiju li').length === 3);
ds.getElementById('tpKey').value = 'aikotoba'; ds.getElementById('tpLoad').click(); await sleep(30);
ok('提出を見る：合言葉で読み込んで表', /1人/.test(ds.getElementById('tpMsg').textContent) && ds.querySelectorAll('#tpOut tr').length === 2);

console.log('4 自習監督の案内');
const dj = open('jishu.html').document, jt = dj.getElementById('jishu').textContent;
ok('案内になる', dj.body.classList.contains('jishu'));
ok('開く URL・出席番号・提出・時間', jt.includes('https://snsdpen-luke.github.io/kyouiku/itpass-zukai/') && /出席番号/.test(jt) && /「送信する」/.test(jt) && /40〜45分/.test(jt));
ok('答えを書いていない', !QS.some(q => q.o[0].length > 4 && jt.includes(q.o[0])));

console.log('5 100問と重ならない');
const RAW = eval(src100.match(/const RAW = (\[[\s\S]*?\n\]);/)[1]);
ok('問題文が100問のどれとも同じでない', QS.every(q => !RAW.some(r => r[3] === q.q)));

console.log('6 エラー');
ok('エラーなし', errors.length === 0, errors);
console.log(`\n${pass} 合格 / ${fail} 不合格`);
process.exit(fail ? 1 : 0);
})();
