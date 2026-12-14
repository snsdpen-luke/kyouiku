// ITパスポート ふりかえり（itpass-furikaeri/）の確認スクリプト（jsdom）
//   node regression-itpass-furikaeri.js ITパスポートふりかえり.html
// 見るもの：0 禁止事項  1 100問との対応（番号の問題の正解に、その言葉が入っているか）  2 新しい5問の答えを計算し直す
//           3 生徒に映す画面（○×・答えを見る・ページ送り）  4 先生用の確認ページ  5 エラー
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
function open(path) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message));
  vc.on('error', m => errors.push(String(m)));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/itpass-furikaeri/' + path, virtualConsole: vc,
    beforeParse(w) { w.confirm = () => false; w.alert = () => { throw new Error('alert は使わない'); }; w.prompt = () => null; },
  });
  return dom.window;
}

console.log('0 禁止事項');
ok('外のフォント・CDN を読まない', !/fonts\.googleapis|<link[^>]+href="https?:|<script[^>]+src=/.test(html));
ok('confirm / alert / prompt を使わない', !/\b(confirm|alert|prompt)\s*\(/.test(html.replace(/w\.(confirm|alert|prompt)/g, '')));
ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /color-scheme:light/.test(html));
ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));
ok('通信しない（fetch・XMLHttpRequest・sendBeacon なし）', !/fetch\(|XMLHttpRequest|sendBeacon/.test(html));
ok('キャラクター口調がない（です・ます調）', !/だぞ|だぜ|〜〜♫|愚か/.test(html));

console.log('1 100問との対応');
const RAW = eval(src100.match(/const RAW = (\[[\s\S]*?\n\]);/)[1]);
const w0 = open('index.html');
const MAP = w0.eval('MAP'), QS = w0.eval('QS');
// 言葉 → 100問の正解の文に入っているはずの文字（独立に書く）
const MUST = {
  'クラウド': 'クラウドコンピューティング', 'IaaS': 'IaaS', 'SaaS': 'SaaS', 'UPS': 'UPS', 'CDN': 'CDN', 'スケールアウト': 'スケールアウト',
  '稼働率（並列）': '0.99', '稼働率（直列）': '0.81', '可用性': '可用性', 'RAID1': 'RAID1',
  '伝送時間': '50秒', 'CPU': 'プログラムの命令',
  '低遅延': '遠隔操作', 'エッジ': 'エッジコンピューティング',
  'データベース': 'DBMS', 'フィルターバブル': 'フィルターバブル', 'GPU': 'GPU', 'ディープラーニング': 'ディープラーニング', '生成 AI': 'もっともらしいまちがい',
};
const nums = MAP.flatMap(m => m[1].map(x => x[0]));
ok('対応は19問（スライド01・02の答えと同じ）', nums.length === 19, nums.length);
ok('スライドの答え「19問」と数が合う', html.includes('答え：<span class="b">' + nums.length + '問</span>'));
ok('番号が重ならない', new Set(nums).size === nums.length);
ok('授業は5回', MAP.length === 5);
for (const m of MAP) for (const [n, word] of m[1]) {
  const d = RAW[n - 1];
  ok(`問${n} の正解に「${word}」が合う`, d && MUST[word] && d[4][0].includes(MUST[word]), d && d[4][0]);
}
// 稼働率の並列・直列は問題文も確かめる
ok('問32 は並列の問題', RAW[31][3].includes('並列'));
ok('問31 は直列の問題', RAW[30][3].includes('直列'));
ok('セキュリティは100問中24問（スライド08のメモ）', RAW.filter(d => d[0] === 'k8').length === 24 && html.includes('100問でも24問'));
ok('授業の19問のうちセキュリティは可用性の1問だけ（スライド08）', nums.filter(n => RAW[n - 1][0] === 'k8').length === 1 && RAW[71][4][0] === '可用性');

console.log('2 新しい5問');
ok('5問', QS.length === 5);
const par = 1 - (1 - 0.99) * (1 - 0.99);
ok('並列 0.99×2 → 0.9999', Math.abs(par - 0.9999) < 1e-12 && QS[1][2][QS[1][3]] === '0.9999');
ok('直列の誤答 0.9801 が入っている', QS[1][2].includes(String(+(0.99 * 0.99).toFixed(4))));
const t = 150 * 8 / (40 * 0.75);
ok('150MB・40Mbps・75% → 40秒', t === 40 && QS[2][2][QS[2][3]] === '40秒');
ok('誤答：効率なし30秒・×8なし5秒と3.75秒', QS[2][2].includes(150 * 8 / 40 + '秒') && QS[2][2].includes(150 / 30 + '秒') && QS[2][2].includes(150 / 40 + '秒'));
ok('IaaS・エッジ・外部キー', QS[0][2][QS[0][3]] === 'IaaS' && QS[3][2][QS[3][3]] === 'エッジコンピューティング' && QS[4][2][QS[4][3]] === '外部キー');
ok('選択肢は4つで重ならない', QS.every(q => q[2].length === 4 && new Set(q[2]).size === 4));
const pos = QS.map(q => q[3]);
ok('正解の位置がばらける（同じ位置が3回続かない）', !pos.some((p, i) => i >= 2 && p === pos[i - 1] && p === pos[i - 2]), pos);
ok('スライドの data-ans と正解が合う', QS.every((q, i) => {
  const s = w0.document.querySelectorAll('.slide')[i + 3];
  return s.dataset.ans.startsWith('アイウエ'[q[3]] + '　' + q[2][q[3]]);
}));

console.log('3 生徒に映す画面');
const w = open('index.html'), d = w.document;
const slides = d.querySelectorAll('.slide');
ok('スライドは11枚', slides.length === 11);
ok('最初は表紙', slides[0].classList.contains('on'));
d.getElementById('next').click(); d.getElementById('next').click();
ok('次へで02', slides[2].classList.contains('on'));
ok('対応表に5行', d.querySelectorAll('#map .h').length === 5);
ok('「答えを見る」は 01・02・08 の3枚', d.querySelectorAll('.reveal').length === 3);
const rb = slides[1].querySelector('.reveal'); rb.click();
ok('答えを見るで答えが出る', !slides[1].querySelector('.kotae').hidden && rb.textContent === '答えをかくす');
const q0 = slides[3].querySelector('.qi1');
ok('問いと4つのボタン', q0.querySelectorAll('.ch button').length === 4);
q0.querySelectorAll('.ch button')[0].click(); // SaaS（まちがい）
ok('まちがいを押すと × と正解', q0.querySelector('.ex').textContent.includes('× 正解は イ') && q0.querySelectorAll('.ch button')[1].classList.contains('ok'));
q0.querySelectorAll('.ch button')[1].click();
ok('答えたあとは押し直せない', !q0.querySelectorAll('.ch button')[1].classList.contains('ng') && q0.querySelector('.ex').textContent.includes('×'));
q0.querySelector('.again').click();
ok('やり直すで元にもどる', !q0.classList.contains('done') && q0.querySelector('.ex').hidden);
q0.querySelectorAll('.ch button')[1].click();
ok('正解を押すと ○', q0.querySelector('.ex').textContent.startsWith('○ 正解'));
w.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'n' }));
ok('N でメモが出る', !d.getElementById('note').hidden && d.getElementById('note').textContent.length > 20);
for (let i = 0; i < 20; i++) d.getElementById('next').click();
ok('最後のスライドで止まる', slides[10].classList.contains('on') && d.getElementById('next').disabled);
ok('すべてのスライドにメモと時間', [...slides].every(s => s.dataset.note && s.dataset.tm));
ok('版の表示', d.getElementById('ver').textContent.startsWith('版 '));

console.log('4 先生用の確認ページ');
const ws = open('sensei.html'), ds = ws.document;
ok('一覧になる', ds.body.classList.contains('list'));
const lt = ds.getElementById('list').textContent;
ok('5問の答えがすべてある', QS.every(q => lt.includes(q[2][q[3]])) && lt.includes('新しい5問の答え'));
ok('19問の対応表', lt.includes('100問の対応（19問）') && nums.every(n => lt.includes('問' + n)));
ok('11枚ぶんのメモ', ds.querySelectorAll('#list section').length >= 11 + 3);
ok('出どころ', lt.includes('IPA'));

console.log('5 エラー');
ok('エラーなし', errors.length === 0, errors);
console.log(`\n${pass} 合格 / ${fail} 不合格`);
process.exit(fail ? 1 : 0);
