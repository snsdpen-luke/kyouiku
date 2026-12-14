// ITパスポート ふりかえり（itpass-furikaeri/）の確認スクリプト（jsdom）
//   node regression-itpass-furikaeri.js ITパスポートふりかえり.html
// 見るもの：0 禁止事項  1 100問との対応（番号の問題の正解に、その言葉が入っているか）  2 4択とシミュレーターの数を計算し直す
//           3 生徒だけで最初から最後まで進める（次へのしばり・提出・コピー・続きから）  4 先生用  5 自習監督の案内  6 エラー
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || 'ITパスポートふりかえり.html';
const html = fs.readFileSync(file, 'utf8');
const src100 = fs.readFileSync('ITパスポート風テクノロジ100.html', 'utf8');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ok  ' + name); }
  else { fail++; console.log('  NG  ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra).slice(0, 300) : '')); }
}
const errors = [];
const sent = [];
// opt.net：'ok'（受け口が ok を返す）／'down'（つながらない）。opt.store：localStorage に先に入れる
function open(path, opt = {}) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message));
  vc.on('error', m => errors.push(String(m)));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/itpass-furikaeri/' + path, virtualConsole: vc,
    beforeParse(w) {
      w.confirm = () => false; w.alert = () => { throw new Error('alert は使わない'); }; w.prompt = () => null;
      for (const [k, s] of Object.entries(opt.store || {})) w.localStorage.setItem(k, s);
      w.fetch = async (url, init) => {
        if (opt.net === 'down') throw new Error('offline');
        if (init && init.method === 'POST') { sent.push({ url, body: JSON.parse(init.body), headers: init.headers }); return { json: async () => ({ ok: true }) }; }
        return { json: async () => ({ ok: true, rows: [{ '出席番号': '0101', '点数': '9 / 9', Q1: '○ イ IaaS', '記述': 'テスト' }] }) };
      };
    },
  });
  return dom.window;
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
ok('合言葉を書いていない', !/KEY\s*[:=]\s*['"][A-Za-z0-9]{8,}/.test(html));

console.log('1 100問との対応');
const RAW = eval(src100.match(/const RAW = (\[[\s\S]*?\n\]);/)[1]);
const w0 = open('index.html');
const MAP = w0.eval('MAP'), QS = w0.eval('QS'), PAGES = w0.eval('PAGES'), SIM = w0.eval('SIM');
const MUST = {
  'クラウド': 'クラウドコンピューティング', 'IaaS': 'IaaS', 'SaaS': 'SaaS', 'UPS': 'UPS', 'CDN': 'CDN', 'スケールアウト': 'スケールアウト',
  '稼働率（並列）': '0.99', '稼働率（直列）': '0.81', '可用性': '可用性', 'RAID1': 'RAID1',
  '伝送時間': '50秒', 'CPU': 'プログラムの命令',
  '低遅延': '遠隔操作', 'エッジ': 'エッジコンピューティング',
  'データベース': 'DBMS', 'フィルターバブル': 'フィルターバブル', 'GPU': 'GPU', 'ディープラーニング': 'ディープラーニング', '生成 AI': 'もっともらしいまちがい',
};
const nums = MAP.flatMap(m => m[1].map(x => x[0]));
ok('対応は19問', nums.length === 19, nums.length);
ok('番号が重ならない', new Set(nums).size === nums.length);
ok('授業は5回', MAP.length === 5);
for (const m of MAP) for (const [n, word] of m[1]) {
  const d = RAW[n - 1];
  ok(`問${n} の正解に「${word}」が合う`, d && MUST[word] && d[4][0].includes(MUST[word]), d && d[4][0]);
}
ok('問32 は並列・問31 は直列の問題', RAW[31][3].includes('並列') && RAW[30][3].includes('直列'));
ok('セキュリティは100問中24問（ページのメモ）', RAW.filter(d => d[0] === 'k8').length === 24 && html.includes('100問でも24問'));
ok('授業の19問のうちセキュリティは可用性の1問だけ', nums.filter(n => RAW[n - 1][0] === 'k8').length === 1 && RAW[71][4][0] === '可用性');

console.log('2 4択とシミュレーターの数');
ok('4択は9問（授業5・セキュリティ4）', QS.length === 9 && QS.filter(q => q[1] === 'セキュリティ').length === 4);
const ansOf = id => { const q = QS.find(q => q[0] === id); return q[3][q[4]]; };
ok('Q2 並列 0.99×2 → 0.9999', Math.abs(1 - 0.01 * 0.01 - 0.9999) < 1e-12 && ansOf('Q2') === '0.9999');
ok('Q2 直列の誤答 0.9801', QS[1][3].includes(String(+(0.99 * 0.99).toFixed(4))));
ok('Q3 150MB・40Mbps・75% → 40秒', 150 * 8 / (40 * 0.75) === 40 && ansOf('Q3') === '40秒');
ok('Q3 誤答：効率なし30秒・×8なし5秒と3.75秒', QS[2][3].includes(150 * 8 / 40 + '秒') && QS[2][3].includes(150 / 30 + '秒') && QS[2][3].includes(150 / 40 + '秒'));
ok('Q1 IaaS・Q4 エッジ・Q5 外部キー', ansOf('Q1') === 'IaaS' && ansOf('Q4') === 'エッジコンピューティング' && ansOf('Q5') === '外部キー');
ok('S1 フィッシング・S2 多要素認証・S3 バックアップ・S4 デジタル署名', ansOf('S1') === 'フィッシング' && /多要素認証/.test(ansOf('S2')) && /バックアップ/.test(ansOf('S3')) && ansOf('S4') === 'デジタル署名');
ok('選択肢は4つで重ならない', QS.every(q => q[3].length === 4 && new Set(q[3]).size === 4));
const pos = QS.map(q => q[4]);
ok('正解の位置がばらける（同じ位置が3回続かない・4か所すべて使う）', !pos.some((p, i) => i >= 2 && p === pos[i - 1] && p === pos[i - 2]) && new Set(pos).size === 4, pos);
ok('正解だけが一番長い問題が3問以下', QS.filter(q => q[3][q[4]].length > Math.max(...q[3].filter((_, j) => j !== q[4]).map(c => c.length))).length <= 3);
ok('ページの答えの目安と正解が合う', QS.slice(0, 5).every(q => PAGES.find(p => p.id === q[0]).ans.startsWith('アイウエ'[q[4]] + '　' + q[3][q[4]])));
ok('ページの時間の合計は45分', PAGES.reduce((a, p) => a + p.tm, 0) === 45, PAGES.map(p => p.tm));
// 稼働率：教材の SIM を使わずに計算
const down = (a, n, par) => 8760 * (1 - (par ? 1 - Math.pow(1 - a, n) : Math.pow(a, n)));
const passA = []; for (const a of [0.9, 0.95, 0.99]) for (let n = 1; n <= 4; n++) for (const par of [true, false]) if (down(a, n, par) <= 1) passA.push(a + '-' + n + '-' + par);
ok('稼働率：教材の式と独立計算が全通りで合う', [0.9, 0.95, 0.99].every(a => [1, 2, 3, 4].every(n => [true, false].every(p => Math.abs(SIM.down(a, n, p) - down(a, n, p)) < 1e-9))));
ok('稼働率：目標達成は 0.9×4並列・0.95×4並列・0.99×2〜4並列（直列は1つもない）', passA.join() === ['0.9-4-true', '0.95-4-true', '0.99-2-true', '0.99-3-true', '0.99-4-true'].join(), passA);
ok('稼働率：0.99×2並列は約53分（メモの数）', Math.round(down(0.99, 2, true) * 60) === 53 && /約53分/.test(html));
ok('稼働率：0.95×3並列は1時間をこえる（ちょうどの境目でない）', down(0.95, 3, true) > 1);
// 回線：600MB・効率0.8・60秒以内でいちばん遅い
const tB = s => 600 * 8 / (s * 0.8);
const okB = [20, 50, 100, 200, 1000].filter(s => tB(s) <= 60);
ok('回線：60秒以内でいちばん遅いのは 100M（ちょうど60秒）・50M は120秒', okB[0] === 100 && tB(100) === 60 && tB(50) === 120 && SIM.sec(600, 100, 0.8) === 60);
// パスワード：1秒100億回で1年以上になる最短
const yr = 365 * 24 * 3600, minL = n => { for (let L = 4; L <= 20; L++) if (Math.pow(n, L) / 1e10 >= yr) return L; };
ok('パスワード：1年をこえる最短は 62種→10文字・26種→13文字・10種→18文字（メモの数）', minL(62) === 10 && minL(26) === 13 && minL(10) === 18 && /10文字、英小文字だけなら13文字、数字だけなら18文字/.test(html));
ok('パスワード：62種10文字は約84京通り・約2.7年（メモの数）', Math.round(Math.pow(62, 10) / 1e16) === 84 && (Math.pow(62, 10) / 1e10 / yr).toFixed(1) === '2.7' && w0.eval('fmtBig(SIM.tries(62,10))') === '84京' && w0.eval('fmtTime(SIM.crack(62,10))') === '2.7年');

console.log('3 生徒だけで進める');
const w = open('index.html', { net: 'ok' }), d = w.document;
const $ = id => d.getElementById(id), next = () => $('next').click(), cur = () => $('page').dataset.id;
const tap = sel => { const e = d.querySelector(sel); if (!e) throw new Error('ない: ' + sel); e.click(); };
ok('16ページ・最初は「はじめに」', PAGES.length === 16 && cur() === 'hajime');
ok('出席番号がないと次へ押せない・理由が出る', $('next').disabled && /出席番号/.test($('gate').textContent));
const inp = $('no'); inp.value = '12'; inp.dispatchEvent(new w.Event('input'));
ok('2けたでは進めない', $('next').disabled);
inp.value = '０１０１'; inp.dispatchEvent(new w.Event('input'));
ok('全角の4けたも受けて進める', !$('next').disabled && w.eval('st.no') === '0101');
next(); ok('予想のページ', cur() === 'yosou' && $('next').disabled);
tap('.guess button[data-j="2"]'); ok('予想を選ぶと進める', !$('next').disabled);
next(); ok('対応表のページ・19問の表', cur() === 'map' && d.querySelectorAll('#map .h').length === 5 && $('next').disabled);
tap('#mapBtn'); ok('答えの例を見ると進める', !$('next').disabled && /答えの例/.test($('page').textContent));
next(); ok('Q1：答えないと進めない', cur() === 'Q1' && $('next').disabled);
tap('.qi1 .ch button[data-j="0"]');
ok('Q1：まちがえると × と正解・解説', /× 正解は イ/.test($('page').textContent) && d.querySelectorAll('.qi1 .ch button')[1].classList.contains('ok'));
tap('.qi1 .ch button[data-j="1"]'); ok('答えたあとは変えられない', w.eval('st.ans.Q1') === 0);
ok('答えたら進める', !$('next').disabled);
next(); tap('.qi1 .ch button[data-j="2"]'); ok('Q2 正解は ○', /○ 正解/.test($('page').textContent));
next(); ok('稼働率シミュ：最初は目標前で進めない', cur() === 'simA' && $('next').disabled);
tap('#sp button[data-v="0"]'); tap('#np'); tap('#np'); tap('#np');
ok('直列4台は達成しない', $('next').disabled && w.eval('st.simA.n') === 4);
tap('#np'); ok('台数は4台まで', w.eval('st.simA.n') === 4);
tap('#sa button[data-v="0.99"]'); tap('#sp button[data-v="1"]'); tap('#nm'); tap('#nm');
ok('0.99・並列で達成・記録（最初に達成した組み合わせ）', !$('next').disabled && /0\.99・\d台・並列/.test(w.eval('st.simA.best')) && /0\.9999/.test($('page').textContent));
next(); tap('.qi1 .ch button[data-j="0"]'); next();
ok('回線シミュ', cur() === 'simB' && $('next').disabled);
tap('#sb button[data-v="200"]'); tap('#bOk');
ok('200M に決めると「もっと遅くても」', /もっと遅い/.test($('bMsg').textContent) && $('next').disabled);
tap('#sb button[data-v="50"]'); tap('#bOk');
ok('50M に決めると「60秒をこえます」', /60秒をこえます/.test($('bMsg').textContent) && $('next').disabled);
tap('#sb button[data-v="100"]'); tap('#bOk');
ok('100M で正解・進める', !$('next').disabled && /正解/.test($('bMsg').textContent));
next(); tap('.qi1 .ch button[data-j="3"]'); next(); tap('.qi1 .ch button[data-j="1"]'); next();
ok('分野の予想', cur() === 'sec' && $('next').disabled);
tap('.guess button[data-t="データベース"]'); ok('選ぶと答え（セキュリティ）が出る', /セキュリティです/.test($('page').textContent) && !$('next').disabled);
next(); ok('パスワードシミュ', cur() === 'simC' && $('next').disabled);
tap('#ck button[data-v="2"]'); for (let i = 0; i < 3; i++) tap('#lp');
ok('62種9文字ではまだ', w.eval('st.simC.L') === 9 && $('next').disabled);
tap('#lp'); ok('62種10文字で達成', !$('next').disabled && /10文字/.test(w.eval('st.simC.best')));
next(); ok('セキュリティ4問は1ページ', cur() === 'secq' && d.querySelectorAll('.qi1').length === 4);
['2', '0', '3'].forEach((j, i) => d.querySelectorAll('.qi1')[i].querySelector(`.ch button[data-j="${j}"]`).click());
ok('3問ではまだ進めない', $('next').disabled);
d.querySelectorAll('.qi1')[3].querySelector('.ch button[data-j="1"]').click();
ok('4問答えると進める', !$('next').disabled);
next(); ok('試験のしくみ（しばりなし）', cur() === 'shiken' && !$('next').disabled);
next(); ok('記述', cur() === 'kiju' && $('next').disabled);
const ta = $('kj'); ta.value = 'みじかい'; ta.dispatchEvent(new w.Event('input'));
ok('40字未満は進めない', $('next').disabled);
ta.value = 'Amazon の授業の Netflix の配信ゲームで、地域ごとの箱に作品を先に入れた。試験では CDN という。利用者の近くのサーバーから配信するしくみ。';
ta.dispatchEvent(new w.Event('input'));
ok('40字以上で進める・字数', !$('next').disabled && /字/.test($('kjn').textContent));
next(); ok('結果と提出・9問中8問', cur() === 'teishutsu' && /8 \/ 9/.test($('page').textContent) && /3 \/ 3/.test($('page').textContent));
ok('最後のページで次へは押せない', $('next').disabled);
tap('#send'); await sleep(30);
ok('送信しました', /送信しました/.test($('smsg').textContent) && w.eval('st.net') === 'ok');
const b = sent[0] && sent[0].body;
ok('送った中身：教材名・出席番号・点数・9問・シミュ・記述', b && b.k === 'itpass-furikaeri' && b.who === '0101' && b.data['出席番号'] === '0101' && b.data['点数'] === '8 / 9' && /^× ア/.test(b.data.Q1) && /^○ イ/.test(b.data.S4) && /0\.99/.test(b.data['稼働率シミュ']) && /100M/.test(b.data['回線シミュ']) && /10文字/.test(b.data['パスワードシミュ']) && /CDN/.test(b.data['記述']), b);
ok('ヘッダを付けない（text/plain のまま）', sent[0] && !sent[0].headers);
ok('提出IDは端末ごと＋出席番号', b && /^s[a-z0-9]+-0101$/.test(b.id));
tap('#send'); await sleep(30);
ok('送り直しは同じ提出ID', sent.length === 2 && sent[1].body.id === b.id);
tap('#copy'); ok('答えをコピーで文が出る', !$('cbox').hidden && /出席番号：0101/.test($('cbox').value) && /記述：/.test($('cbox').value));
const saved = w.localStorage.getItem('itpass-furikaeri-v1');
// 続きから
const w2 = open('index.html', { store: { 'itpass-furikaeri-v1': saved } });
ok('開き直すと同じページ・同じ答え', w2.document.getElementById('page').dataset.id === 'teishutsu' && w2.eval('st.ans.Q1') === 0);
w2.document.getElementById('prev').click();
ok('前へで戻れる・記述が残っている', w2.document.getElementById('page').dataset.id === 'kiju' && /CDN/.test(w2.document.getElementById('kj').value));
// つながらないとき
const w3 = open('index.html', { net: 'down', store: { 'itpass-furikaeri-v1': saved.replace('"net":"ok"', '"net":""') } });
w3.document.getElementById('send').click(); await sleep(30);
ok('つながらないと「送れませんでした」とコピーの案内', /送れませんでした/.test(w3.document.getElementById('smsg').textContent) && /Classroom/.test(w3.document.getElementById('smsg').textContent));
// localStorage が使えない
const w4 = (() => { const vc = new VirtualConsole(); vc.on('jsdomError', e => errors.push(e.message));
  return new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/itpass-furikaeri/', virtualConsole: vc,
    beforeParse(x) { Object.defineProperty(x, 'localStorage', { get() { throw new Error('SecurityError'); } }); } }).window; })();
ok('localStorage が使えなくても開ける', w4.document.getElementById('page').dataset.id === 'hajime');
w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'n' }));
ok('N でメモが出る', !$('note').hidden && $('note').textContent.length > 20);
ok('すべてのページにメモ', PAGES.every(p => p.note && p.tm > 0));

console.log('4 先生用の確認ページ');
const ws = open('sensei.html', { net: 'ok' }), ds = ws.document;
ok('一覧になる', ds.body.classList.contains('list'));
const lt = ds.getElementById('list').textContent;
ok('9問の答えがすべてある', QS.every(q => lt.includes(q[3][q[4]])) && lt.includes('4択9問の答え'));
ok('記述の模範解答と観点3つ', lt.includes('模範解答') && ds.querySelectorAll('#list .kiju li').length === 3);
ok('19問の対応表', lt.includes('100問の対応（19問）') && nums.every(n => lt.includes('問' + n)));
ok('16ページぶんのメモと時間', PAGES.every(p => lt.includes(p.title)) && lt.includes('合計 45分'));
ds.getElementById('tpKey').value = 'aikotoba'; ds.getElementById('tpLoad').click(); await sleep(30);
ok('提出を見る：合言葉で読み込んで表', /1人/.test(ds.getElementById('tpMsg').textContent) && ds.querySelectorAll('#tpOut tr').length === 2);

console.log('5 自習監督の案内');
const wj = open('jishu.html'), dj = wj.document;
const jt = dj.getElementById('jishu').textContent;
ok('案内になる（生徒の画面は出ない）', dj.body.classList.contains('jishu') && !dj.body.classList.contains('list'));
ok('開く URL・出席番号・提出・時間の目安', jt.includes('https://snsdpen-luke.github.io/kyouiku/itpass-furikaeri/') && /出席番号/.test(jt) && /先生に送信する/.test(jt) && /0〜5分/.test(jt) && /41〜45分/.test(jt));
ok('困ったとき（送れない・早く終わった）', /送れませんでした/.test(jt) && /itpass\//.test(jt));
ok('答えを書いていない', !QS.some(q => jt.includes(q[3][q[4]]) && q[3][q[4]].length > 4));

console.log('6 エラー');
ok('エラーなし', errors.length === 0, errors);
console.log(`\n${pass} 合格 / ${fail} 不合格`);
process.exit(fail ? 1 : 0);
})();
