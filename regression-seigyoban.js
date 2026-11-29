// 温室制御ボード（制御ボード.html）の確認スクリプト（jsdom）
//   node regression-seigyoban.js 制御ボード.html
// 見るもの：0 禁止事項  1 計算の検証（教材のコードを使わずに模型を計算し直す）
//           2 判定：見本で合格・典型的な誤りで不合格  3 画面の操作  4 保存・提出  5 先生用  6 エラー
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || '制御ボード.html';
const html = fs.readFileSync(file, 'utf8');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ok  ' + name); }
  else { fail++; console.log('  NG  ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra).slice(0, 300) : '')); }
}
const errors = [];
function open(opt = {}) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message));
  vc.on('error', m => errors.push(String(m)));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/k/' + (opt.hash || ''), virtualConsole: vc,
    beforeParse(w) {
      if (opt.noStorage) Object.defineProperty(w, 'localStorage', { get() { throw new Error('SecurityError'); } });
      else for (const [k, s] of Object.entries(opt.store || {})) w.localStorage.setItem(k, s);
      w.confirm = () => false; w.alert = () => { throw new Error('alert は使わない'); }; w.prompt = () => null;
    },
  });
  return dom.window;
}
const $ = (w, sel) => w.document.querySelector(sel);
const click = (w, sel) => { const e = $(w, sel); if (!e) throw new Error('ない: ' + sel); e.click(); };

/* ---------- 独立の模型（教材のコードを使わない） ----------
   1回 = 1秒。T ← T + 0.02(外 − T) + 0.4·[ヒーター] − 0.6·ファン/100 （ゆらぎなし）
   釣り合い：0.02(外 − T) + 0.4h − 0.006 f = 0                                   */
const L = 0.02, H = 0.4, F = 0.6;
// 比例：f = g(T − b) のときの釣り合いの温度（ヒーターはオフ）
const eqP = (air, b, g) => (L * air + F / 100 * g * b) / (L + F / 100 * g);
// ファン一定 f のときの釣り合い
const eqFan = (air, f) => air - F / 100 * f / L;
// ヒーターだけ（ずっとオン）のときの釣り合い
const eqHeat = air => air + H / L;

(async () => {
  console.log('■ 0 禁止事項');
  {
    const code = html.replace(/<!--[\s\S]*?-->/g, '');
    ok('外からファイルを読まない', !/(src|href)\s*=\s*["']?https?:|@import|url\(\s*["']?https?:/i.test(code));
    ok('外への通信がない', !/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(code));
    ok('confirm / alert / prompt を使わない', !/\b(confirm|alert|prompt)\(/.test(code.replace(/\.(confirm|alert|prompt)\b/g, '')));
    ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(code) && /color-scheme:\s*light/.test(code) && !/prefers-color-scheme:\s*dark/.test(code));
    ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]+"/.test(code));
    ok('300KB 以下', Buffer.byteLength(html) <= 300 * 1024);
    ok('保存の名前 seigyoban-v1', /"seigyoban-v1"/.test(code));
  }

  const w = open();
  const J = (id, rules) => w.eval(`TASKS["${id}"].judge(${JSON.stringify(rules)})`);
  const S = k => w.eval(`clone(SAMPLE["${k}"])`);
  const sim = (rules, sc, mod) => w.eval(`simulate(${JSON.stringify(rules)}, Object.assign(clone(SC.${sc}), ${JSON.stringify(mod || {})}))`);
  const noNoise = () => w.eval('MODEL.NOISE=0');
  const reNoise = () => w.eval('MODEL.NOISE=0.1');

  console.log('■ 1 計算の検証（独立の式と突き合わせる）');
  {
    ok('模型の定数が独立の式と同じ（0.02・0.4・0.6）', w.eval('MODEL.LOSS===0.02&&MODEL.HEAT===0.4&&MODEL.FAN===0.6'));
    noNoise();
    // ヒーターずっとオン：T∞ = 外 + 20。300秒後の値を解析解 T(t)=T∞+(T0−T∞)(1−L)^t と比べる
    const tr = sim([{ c: [{ k: 'always' }], a: { o: 'heater', v: 'on' } }], 'cold');
    const exact = eqHeat(10) + (15 - eqHeat(10)) * Math.pow(1 - L, 300);
    ok('ヒーターずっとオン：300秒後の温度が解析解と一致', Math.abs(tr[299].T - exact) < 1e-9, [tr[299].T, exact]);
    // ファン一定 30：外38 → 29℃、外32 → 23℃
    const f30 = [{ c: [{ k: 'always' }], a: { o: 'fan', m: 'num', n: 30 } }];
    ok('ファン一定30・外38℃：釣り合い 29℃ に近づく', Math.abs(sim(f30, 'hot1', { phases: [{ n: 2000, sw: 1, lux: 60 }] })[1999].T - eqFan(38, 30)) < 0.01, eqFan(38, 30));
    ok('ファン一定30・外32℃：釣り合い 23℃（6-1 の範囲の外）', Math.abs(sim(f30, 'hot2', { phases: [{ n: 2000, sw: 1, lux: 60 }] })[1999].T - eqFan(32, 30)) < 0.01 && eqFan(32, 30) < 26);
    // 比例 (T−26)×20：外38 → 27.71、外32 → 26.86（丸めの分だけずれるので 0.15 まで）
    const p = S('6-1');
    const e38 = eqP(38, 27, 20), e32 = eqP(32, 27, 20);
    ok('比例(T−27)×20・外38℃：釣り合い ≒ ' + e38.toFixed(2), Math.abs(sim(p, 'hot1')[299].T - e38) < 0.15, sim(p, 'hot1')[299].T);
    ok('比例(T−27)×20・外32℃：釣り合い ≒ ' + e32.toFixed(2), Math.abs(sim(p, 'hot2')[299].T - e32) < 0.15, sim(p, 'hot2')[299].T);
    ok('比例(T−27)×5・外38℃：釣り合い ' + eqP(38, 27, 5).toFixed(2) + '℃ は 30℃ をこえる（かける数が小さいと届かない）', eqP(38, 27, 5) > 30);
    reNoise();
    ok('ゆらぎありでも、同じ表なら判定の場面は毎回同じ', JSON.stringify(sim(p, 'hot1')) === JSON.stringify(sim(p, 'hot1')));
  }

  console.log('■ 2 判定：見本で合格・典型的な誤りで不合格');
  {
    const ids = w.eval('Object.keys(TASKS)');
    for (const id of ids) ok(id + '：見本で合格', J(id, S(id)) === '', J(id, S(id)));
    const A = 'always';
    const row = (c, a) => ({ c: c.map(x => Object.assign({ k: A, op: '<', n: 0, v: 'on' }, x)), a: Object.assign({ m: 'num', b: 26, g: 10, n: 0 }, a) });
    ok('1-1：行なしは不合格', J('1-1', []) !== '');
    ok('1-2：オンの行を消してしまうと不合格', J('1-2', [row([{}], { o: 'lamp', v: 'off' })]) !== '');
    ok('1-2：オフの行が上だと不合格（下の行が勝つ）', J('1-2', [row([{}], { o: 'lamp', v: 'off' }), row([{}], { o: 'lamp', v: 'on' })]) !== '');
    ok('2-1：「オンなら点ける」の1行だけでは不合格（保持）', J('2-1', [row([{ k: 'sw', v: 'on' }], { o: 'lamp', v: 'on' })]) !== '');
    ok('3-1：点ける行だけでは不合格', J('3-1', [row([{ k: 'lux', op: '<', n: 30 }], { o: 'light', v: 'on' })]) !== '');
    ok('3-1：くらべ方が逆だと不合格', J('3-1', [row([{ k: 'lux', op: '>', n: 30 }], { o: 'light', v: 'on' }), row([{ k: 'lux', op: '<=', n: 30 }], { o: 'light', v: 'off' })]) !== '');
    ok('3-2：3-1 のままでは不合格', J('3-2', S('3-1')) !== '');
    ok('3-2：スイッチの行が上だと不合格（下の行が勝つ）', J('3-2', [S('3-2')[2], S('3-2')[0], S('3-2')[1]]) !== '');
    ok('3-2：「かつ」で作っても合格', J('3-2', [row([{ k: 'sw', v: 'on' }, { k: 'lux', op: '<', n: 30 }], { o: 'light', v: 'on' }), row([{ k: 'lux', op: '>=', n: 30 }], { o: 'light', v: 'off' }), row([{ k: 'sw', v: 'off' }], { o: 'light', v: 'off' })]) === '');
    const hsw = rules => w.eval(`(()=>{const t=simulate(${JSON.stringify(rules)},SC.cold);return t[t.length-1].hsw})()`);
    const n41 = hsw(S('4-1')), n42 = hsw(S('4-2'));
    ok('4-1 の見本（区切り1つ）は切り替えが多い（' + n41 + ' 回 > 60）', n41 > 60);
    ok('4-1 の見本は 4-2 で不合格（切り替えが多すぎる）', J('4-2', S('4-1')) !== '');
    ok('4-2 の見本（23/27）は切り替えが ' + n42 + ' 回（20 以下）', n42 <= 20);
    ok('4-1：オンの行だけ（消さない）は不合格', J('4-1', [row([{ k: 'temp', op: '<', n: 25 }], { o: 'heater', v: 'on' })]) !== '');
    ok('4-2：区切りを広げすぎ（20/30）は温度の範囲で不合格', J('4-2', [row([{ k: 'temp', op: '<', n: 20 }], { o: 'heater', v: 'on' }), row([{ k: 'temp', op: '>', n: 30 }], { o: 'heater', v: 'off' })]) !== '');
    ok('4-2：24/26 でも合格する（幅の取り方は1つでない）', J('4-2', [row([{ k: 'temp', op: '<', n: 24 }], { o: 'heater', v: 'on' }), row([{ k: 'temp', op: '>', n: 26 }], { o: 'heater', v: 'off' })]) === '', J('4-2', [row([{ k: 'temp', op: '<', n: 24 }], { o: 'heater', v: 'on' }), row([{ k: 'temp', op: '>', n: 26 }], { o: 'heater', v: 'off' })]));
    ok('5-1：段階を進める行がないと不合格', J('5-1', S('5-1').slice(0, 3)) !== '');
    ok('5-1：黄を 5秒にすると不合格', J('5-1', S('5-1').map((r, i) => i === 4 ? row([{ k: 'step', op: '=', n: 2 }, { k: 'el', op: '>=', n: 4 }], { o: 'step', n: 3 }) : r)) !== '');
    ok('5-1：順番が青→赤→黄だと不合格', J('5-1', S('5-1').map((r, i) => i === 1 ? row([{ k: 'step', op: '=', n: 2 }], { o: 'sig', v: 'red' }) : i === 2 ? row([{ k: 'step', op: '=', n: 3 }], { o: 'sig', v: 'yellow' }) : r)) !== '');
    ok('5-1：≧5 でも合格（±1秒）', J('5-1', S('5-1').map((r, i) => i === 3 ? row([{ k: 'step', op: '=', n: 1 }, { k: 'el', op: '>=', n: 5 }], { o: 'step', n: 2 }) : r)) === '');
    ok('5-2：5-1 のままでは不合格', J('5-2', S('5-1')) !== '');
    ok('5-2：赤にするだけ（段階を戻さない）では不合格', J('5-2', S('5-1').concat([row([{ k: 'sw', v: 'off' }], { o: 'sig', v: 'red' })])) !== '');
    ok('6-1：オン・オフのファン（>27 で100、<25 で0）は不合格', J('6-1', [row([{ k: 'temp', op: '>', n: 27 }], { o: 'fan', n: 100 }), row([{ k: 'temp', op: '<', n: 25 }], { o: 'fan', n: 0 })]) !== '');
    ok('6-1：ファン一定 30 は不合格（32℃ の日に下がりすぎる）', J('6-1', [row([{}], { o: 'fan', n: 30 })]) !== '');
    ok('6-1：かける数が小さい (T−27)×5 は不合格', J('6-1', [row([{}], { o: 'fan', m: 'p', b: 27, g: 5 })]) !== '');
    const all = w.eval(`judgeAll(clone(SAMPLE.all))`);
    ok('総合：全部入りの見本で全部合格', all.every(x => !x.msg), all);
    const broken = w.eval(`judgeAll(clone(SAMPLE.all).filter(r=>r.a.o!=="lamp"))`);
    ok('総合：運転ランプの行を消すと 2-1 だけ不合格', broken.filter(x => x.msg).map(x => x.id).join() === '2-1', broken);
  }

  console.log('■ 3 画面の操作');
  {
    const v = open();
    ok('版が右上に出る', /版 \d{4}-/.test($(v, '#ver').textContent));
    click(v, '#addBtn');
    ok('行を足すとルール表に1行', v.document.querySelectorAll('.rule').length === 1);
    // 1行目を「いつも → 運転ランプ オン」にして判定
    click(v, '[data-judge="1-1"]');
    ok('1-1 を画面で判定して合格', /合格/.test($(v, '.task .res').textContent), $(v, '.task .res') && $(v, '.task .res').textContent);
    // 条件を温度にかえると数の欄が出る
    const sel = $(v, 'select[data-f="k"]'); sel.value = 'temp'; sel.dispatchEvent(new v.Event('change', { bubbles: true }));
    ok('条件を温度にかえると、くらべ方と数の欄が出る', !!$(v, 'select[data-f="op"]') && !!$(v, 'input[data-f="n"]'));
    const act = $(v, 'select[data-a="o"]'); act.value = 'fan'; act.dispatchEvent(new v.Event('change', { bubbles: true }));
    ok('動作をファンにかえると強さの欄が出る', !!$(v, 'input[data-a="n"]'));
    const m = $(v, 'select[data-a="m"]'); m.value = 'p'; m.dispatchEvent(new v.Event('change', { bubbles: true }));
    ok('「差に比例」で目標とかける数の欄が出る', !!$(v, 'input[data-a="b"]') && !!$(v, 'input[data-a="g"]'));
    click(v, '[data-x="addc"]');
    ok('「＋かつ」で条件が2つになる', v.eval('st.rules[0].c.length') === 2);
    click(v, '#stepBtn');
    ok('1回だけ進めると時間が 1 になる', v.eval('live.t') === 1);
    click(v, '#swBtn');
    ok('運転スイッチを押すとオンになる', v.eval('live.sw') === 1);
    click(v, '#clrBtn');
    ok('全部消すは確かめを出す（ブラウザの confirm ではない）', $(v, '#veil').classList.contains('on'));
    click(v, '#mYes');
    ok('はいで行が全部消える', v.eval('st.rules.length') === 0);
    click(v, '[data-tab="4"]');
    click(v, '[data-show="4-1"]');
    ok('「場面を見る」で寒い日の場面になり、スイッチは押せなくなる', v.eval('live.air') === 10 && $(v, '#swBtn').disabled);
    v.eval('stopRun()');
    click(v, '#resetBtn');
    ok('「はじめから」でスイッチを押せるようにもどる', !$(v, '#swBtn').disabled);
  }

  console.log('■ 4 保存・提出');
  {
    const v = open();
    v.eval('st.rules = clone(SAMPLE.all); save(); renderRules();');
    click(v, '[data-tab="7"]'); click(v, '#allBtn');
    ok('総合判定に合格すると記録が残る', !!v.eval('st.pass.all'));
    click(v, '[data-tab="1"]');
    const ta = $(v, 'textarea[data-memo="1"]'); ta.value = '下の行が勝った'; ta.dispatchEvent(new v.Event('input', { bubbles: true }));
    const saved = v.localStorage.getItem('seigyoban-v1');
    const v2 = open({ store: { 'seigyoban-v1': saved } });
    ok('開き直しても表とふりかえりが残る', v2.eval('st.rules.length') === v.eval('SAMPLE.all.length') && v2.eval('st.memo[1]') === '下の行が勝った');
    click(v2, '[data-tab="8"]');
    const no = $(v2, '#noIn'); no.value = '12a345'; no.dispatchEvent(new v2.Event('input', { bubbles: true }));
    ok('出席番号は数字4けたに', v2.eval('st.no') === '1234');
    click(v2, '#mkBtn');
    const t = $(v2, '#out').textContent;
    ok('提出の文章に版・番号・総合判定・ふりかえり・表・コードが入る', t.includes(v2.eval('VER')) && t.includes('1234') && t.includes('総合判定（今の表）：合格') && t.includes('下の行が勝った') && /1\. もし /.test(t) && /SB1:/.test(t));
    ok('コードを読み直すと同じ表', JSON.stringify(v2.eval(`readSubmission(${JSON.stringify(t)})`)) === JSON.stringify(v2.eval('st.rules')));
    const v3 = open({ noStorage: true });
    click(v3, '#addBtn'); click(v3, '[data-judge="1-1"]');
    ok('localStorage が使えなくても動く', /合格/.test($(v3, '.task .res').textContent));
  }

  console.log('■ 5 先生用');
  {
    const s = open({ hash: '#sensei' });
    ok('先生用の帯が出る', !$(s, '#sbar').hidden);
    ok('見本ボタンが出る', !!$(s, '[data-sample="1-1"]'));
    ok('先生用メモが出る', !!$(s, '.tnote'));
    const g = open();
    ok('生徒の画面には見本もメモも出ない', !$(g, '[data-sample]') && !$(g, '.tnote'));
    click(s, '[data-sample="1-2"]'); click(s, '#mYes');
    ok('見本を入れると 1-2 の表になる', s.eval('st.rules.length') === 2);
    ok('先生の記録は別の箱', !!s.localStorage.getItem('seigyoban-sensei-v1') && !s.localStorage.getItem('seigyoban-v1'));
    // 提出を読む
    const v = open(); v.eval('st.rules = clone(SAMPLE["5-2"]); save();'); const text = v.eval('submission()');
    click(s, '[data-tab="8"]'); $(s, '#readIn').value = text; click(s, '#readBtn');
    ok('提出を読むと、その表が入り総合判定が出る', s.eval('st.rules.length') === 8 && /5-2 合格/.test($(s, '#readOut').textContent), $(s, '#readOut').textContent);
  }

  console.log('■ 6 エラー');
  ok('console のエラーがない', !errors.length, errors.slice(0, 5));

  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('NG 例外 ' + e.stack); console.log(`\n合格 ${pass} / 不合格 ${fail + 1}`); process.exit(1); });
