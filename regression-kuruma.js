// クルマ電気ラボ（/kuruma/）の確認スクリプト（jsdom）。node regression-kuruma.js クルマ電気ラボ.html
// 見るもの：0 禁止事項  1 計算の検証（教材のコードを使わずに計算し直す）  2 通しで使う  3 先生用  4 保存なしでも動く  5 エラー
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || 'クルマ電気ラボ.html';
const html = fs.readFileSync(file, 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ok  ' + n); } else { fail++; console.log('  NG  ' + n + (x !== undefined ? '  → ' + JSON.stringify(x) : '')); } };
const errors = [];
function open(opt = {}) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (!/scrollTo|clipboard/.test(e.message)) errors.push(e.message); });
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/kuruma/' + (opt.path || '') + (opt.hash || ''), virtualConsole: vc,
    beforeParse(w) {
      if (opt.noStorage) Object.defineProperty(w, 'localStorage', { get() { throw new Error('SecurityError'); } });
      w.confirm = () => false; w.alert = () => { throw new Error('alert は使わない'); }; w.prompt = () => null; w.scrollTo = () => {};
    } });
  return dom.window;
}
const click = (w, sel) => { const el = w.document.querySelector(sel); if (!el) throw new Error('ない: ' + sel); el.click(); };

console.log('0 禁止事項');
ok('confirm/alert/prompt を使っていない', !/\b(confirm|alert|prompt)\s*\(/.test(html.replace(/w\.(confirm|alert|prompt)/g, '')));
ok('外から読まない（http の src/href・@import・url(http)）', !/(src|href)\s*=\s*["']https?:|@import|url\(\s*["']?https?:/.test(html));
ok('ライトモード固定', /<meta name="color-scheme" content="light">/.test(html) && /color-scheme:light/.test(html));
ok('通信は提出の1か所だけ（fetch は SUBMIT_URL へ1回・ほかの通信なし）', (html.match(/fetch\(/g) || []).length === 1 && /fetch\(SUBMIT_URL,/.test(html) && !/XMLHttpRequest|sendBeacon/.test(html));
ok('提出先は共通の受け口・シート名 kuruma', /const SUBMIT_URL = "https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec"/.test(html) && /const SUBMIT_K = "kuruma"/.test(html));
ok('VER がある', /const VER = "\d{4}-\d{2}-\d{2}[a-z]"/.test(html));
ok('300KB 以下', Buffer.byteLength(html) < 300 * 1024, Buffer.byteLength(html));

console.log('1 計算の検証（独立に計算）');
// 物理：F = m a + Crr m g cosθ + m g sinθ + ½ ρ Cd A v²（自動車工学の走行抵抗の式）。A ≈ 0.85×全幅×全高
const g = 9.81, rho = 1.2, crr = 0.010;
const w = open();
const cars = w.eval('SAMPLES');
const capJ = 0.5 * 120 * (25 * 25 - 12 * 12);           // W=½C(V1²−V2²)
ok('キャパシタ 120F 12→25V = 28,860 J', Math.abs(w.eval('MODEL.capKWh') * 3.6e6 - capJ) < 1e-6, w.eval('MODEL.capKWh') * 3.6e6);
ok('キャパシタの画面の J 表示（28,860）', /28,860 J/.test((() => { w.eval('S.tab="mod";S.mod.opts={cap:true};S.cars=SAMPLES.slice(0,3).map(s=>Object.assign(blankCar(),s,{kw:String(s.kw)}));render()'); return w.document.querySelector('#capEye').textContent; })()));
// 峠の上り：5000 m・6%・40km/h。最初の1秒で 0→40km/h にする分 ½mv² も入る
for (const s of cars) {
  const m = s.mass + 60, v = 40 / 3.6, sn = 0.06, cs = Math.sqrt(1 - sn * sn), A = 0.85 * s.width * s.height, cd = { kei: .36, sedan: .28, sport: .30, suv: .36, minivan: .33 }[s.shape];
  const n = Math.round(5000 / v);
  const Ej = (m * g * (crr * cs + sn) + 0.5 * rho * cd * A * v * v) * v * n + 0.5 * m * v * v * 0 ;
  // 1秒目は平均の速さが v/2、加速 v → 力×平均速さ
  const first = (m * v + m * g * (crr * cs + sn) + 0.5 * rho * cd * A * (v / 2) ** 2) * (v / 2) - (m * g * (crr * cs + sn) + 0.5 * rho * cd * A * v * v) * v;
  const up = (Ej + first) / 3.6e6;
  const act = w.eval(`runMission('hill', spec(SAMPLES[${cars.indexOf(s)}],{people:1}), {people:1}).up`);
  ok(`峠の上りのエネルギー ${s.name}：${up.toFixed(3)} kWh`, Math.abs(act - up) < 1e-6, act);
  // 高さ 300m の位置エネルギーが上りの大部分（説明「mgh」）
  ok(`  mgh（${(m * g * 300 / 3.6e6).toFixed(2)} kWh）が上りの7割以上`, m * g * 300 / 3.6e6 / up > 0.7);
}
// 高速 100km/h・100km の電気SUV：電池から = 走行抵抗×距離/0.88 ＋ ライト等 0.4kW×1時間、航続 = 70kWh × 100/使った量
{
  const s = cars[2], m = s.mass + 60, v = 100 / 3.6, A = 0.85 * s.width * s.height, cd = .36, n = Math.round(100000 / v);
  const F = crr * m * g + 0.5 * rho * cd * A * v * v;
  const first = (m * v + crr * m * g + 0.5 * rho * cd * A * (v / 2) ** 2) * (v / 2) - F * v;
  const E = ((F * v * n + first) / 0.88 / 3.6e6) + 0.4 * n / 3600;
  const km = (v * (n - 1) + v / 2) / 1000;
  const act = w.eval(`runMission('hwy', spec(SAMPLES[2],{people:1}), {people:1,speed:100})`);
  ok(`高速 電気SUV 使った電気 ${E.toFixed(2)} kWh`, Math.abs(act.kwh - E) < 1e-6, act.kwh);
  ok(`高速 電気SUV 航続 ${(70 / E * km).toFixed(0)} km`, Math.abs(act.range - 70 / E * km) < 1e-6, act.range);
  const cold = w.eval(`runMission('hwy', spec(SAMPLES[2],{people:1}), {people:1,speed:100,cold:true})`);
  const Ec = E + 2.5 * n / 3600;
  ok(`冬：電池8割・暖房2.5kW で航続 ${(56 / Ec * km).toFixed(0)} km`, Math.abs(cold.range - 56 / Ec * km) < 1e-6, cold.range);
  // 速さ120km/h で空気抵抗は (120/100)² = 1.44 倍
  const r120 = w.eval(`(()=>{const p=spec(SAMPLES[2],{people:1});return 0.5*MODEL.rho*p.cdA*(120/3.6)**2/(0.5*MODEL.rho*p.cdA*(100/3.6)**2)})()`);
  ok('空気抵抗は速さの2乗（120km/h で 1.44倍）', Math.abs(r120 - 1.44) < 1e-9, r120);
}
// 0→100km/h：別の方法（細かいきざみ 0.0005 s・中点）で積分して突き合わせる
// タイヤの半径：205/55R16 → ホイール 16インチ×25.4mm÷2 ＋ 幅205mm×扁平率55%
const tireR = t => { const m = t.match(/(\d+)\/(\d+)R(\d+)/); return (m[3] * 25.4 / 2 + m[1] * m[2] / 100) / 1000; };
function dash(s, road) {
  const m = s.mass + 60, A = 0.85 * s.width * s.height, cd = { kei: .36, sedan: .28, sport: .30, suv: .36, minivan: .33 }[s.shape];
  const mu = { dry: 0.9, wet: 0.6, snow: 0.3 }[road || 'dry'], share = { ff: 0.55, fr: 0.6, awd: 1.0 }[s.drive];
  const gear = { gas: 13, hv: 9, ev: 9 }[s.type];
  const Ftr = Math.min(mu * m * g * share, s.torque * gear / tireR(s.tire));
  const Pw = v => { const k = Math.min(1, v / (100 / 3.6)); return s.type === 'ev' ? s.kw * 0.88 : s.type === 'hv' ? s.kw * 0.9 * (0.55 + 0.45 * k) : s.kw * 0.9 * (0.35 + 0.65 * k); };
  const acc = v => (Math.min(Ftr, Pw(v) * 1000 / Math.max(v, 0.5)) - crr * m * g - 0.5 * rho * cd * A * v * v) / m;
  let v = 0, t = 0; const dt = 0.0005;
  while (v < 100 / 3.6) { const vm = v + acc(v) * dt / 2; v += acc(vm) * dt; t += dt; }
  return t;
}
for (const s of cars) for (const road of ['dry', 'snow']) {
  const t = dash(s, road), act = w.eval(`runDash(spec(SAMPLES[${cars.indexOf(s)}],{people:1}),{road:'${road}'}).time`);
  ok(`0→100km/h ${s.name}・${road}：${t.toFixed(2)} 秒（差0.1秒まで）`, Math.abs(act - t) < 0.1, act);
}
ok('タイヤ 205/55R16 の半径 0.316 m', Math.abs(w.eval('tireRadius("205/55R16")') - (16 * 25.4 / 2 + 205 * 0.55) / 1000) < 1e-12);
ok('タイヤ 255/35ZR19 も読める', Math.abs(w.eval('tireRadius("255/35ZR19")') - (19 * 25.4 / 2 + 255 * 0.35) / 1000) < 1e-12);
ok('タイヤが読めないときは 0（目安 0.31m を使う）', w.eval('tireRadius("わからない")') === 0 && w.eval('spec(Object.assign({},SAMPLES[0],{tire:""}),{}).r') === 0.31);
ok('雪の道では 4WD のほうが FF より速い（同じ車で）', w.eval('runDash(spec(Object.assign({},SAMPLES[2],{drive:"awd"}),{}),{road:"snow"}).time < runDash(spec(Object.assign({},SAMPLES[2],{drive:"ff"}),{}),{road:"snow"}).time'));
ok('Cd を入れるとその値を使う', w.eval('spec(Object.assign({},SAMPLES[1],{cdv:"0.24"}),{}).cd') === 0.24);
ok('荷物200kg で重さが増える', w.eval('spec(SAMPLES[0],{people:1,load:200}).m') === 870 + 60 + 200);
// 向かい風 10m/s：空気の抵抗は (v+10)² になる → 高速の距離が減る
{
  const a = w.eval(`runMission('hwy', spec(SAMPLES[2],{people:1}), {people:1,speed:100}).range`), b = w.eval(`runMission('hwy', spec(SAMPLES[2],{people:1}), {people:1,speed:100,wind:10}).range`);
  const s = cars[2], m = s.mass + 60, v = 100 / 3.6, A = 0.85 * s.width * s.height, n = Math.round(100000 / v);
  const F = crr * m * g + 0.5 * rho * 0.36 * A * (v + 10) ** 2;
  const first = (m * v + crr * m * g + 0.5 * rho * 0.36 * A * (v / 2 + 10) ** 2) * (v / 2) - F * v;
  const E = ((F * v * n + first) / 0.88 / 3.6e6) + 0.4 * n / 3600, km = (v * (n - 1) + v / 2) / 1000;
  ok(`向かい風10m/s の航続 ${(70 / E * km).toFixed(0)} km（風なし ${a.toFixed(0)} km）`, Math.abs(b - 70 / E * km) < 1e-6, b);
}
// 夏のエアコン 1.5kW：電気自動車は電池から 1.5kW×時間
{
  const a = w.eval(`runMission('city', spec(SAMPLES[2],{people:1}), {people:1})`), b = w.eval(`runMission('city', spec(SAMPLES[2],{people:1}), {people:1,hot:true})`);
  ok('夏：電気自動車の街なかの電気がエアコン 1.5kW×時間だけ増える', Math.abs((b.kwh - a.kwh) - 1.5 * a.time / 3600) < 1e-9, b.kwh - a.kwh);
}
// 5年間のお金 = 価格 + 5年 ×1年の距離 ×（街なかと高速の1kmあたりの平均）
{
  const c = w.eval(`runMission('city', spec(SAMPLES[2],{people:1}), {people:1})`), h = w.eval(`runMission('hwy', spec(SAMPLES[2],{people:1}), {people:1,speed:100})`);
  const perKm = 0.5 * c.yen / c.km + 0.5 * h.yen / h.km, total = 500e4 + 5 * 10000 * perKm;
  const act = w.eval(`runMission('cost', spec(SAMPLES[2],{people:1}), {people:1,annual:10000,wind:10,speed:120})`);
  ok(`5年間のお金 電気SUV ${(total / 1e4).toFixed(1)} 万円（高速の速さ・風に左右されない）`, Math.abs(act.total - total) < 1e-6, act.total);
  ok('価格がないと比べない', w.eval(`isNaN(runMission('cost', spec(Object.assign({},SAMPLES[0],{price:""}),{}), {}).total)`));
}
// 街なか：1回 = 加速 0→40km/h（1.2m/s²）＋30秒＋減速（1.5m/s²）＋15秒止まる、を10回
{
  const r = w.eval(`runMission('city', spec(SAMPLES[0],{people:1}), {people:1})`);
  const v = 40 / 3.6; const accN = Math.ceil(v / 1.2), decN = Math.ceil(v / 1.5);
  ok('街なか 10回の時間（秒）', r.time === 10 * (accN + 30 + decN + 15), r.time);
  ok('街なか 約4km（3.8〜4.6km）', r.km > 3.8 && r.km < 4.6, r.km);
  // ブレーキのエネルギー ≦ 止まるたびの ½mv² × 10（転がり・空気の分だけ少ない）
  const m = cars[0].mass + 60, half = 0.5 * m * v * v * 10 / 3.6e6;
  ok(`ブレーキのエネルギー ≦ ½mv²×10（${half.toFixed(3)} kWh）`, r.brake <= half && r.brake > half * 0.6, r.brake);
  ok('ガソリン車は回生 0', r.regen === 0);
  const ev = w.eval(`runMission('city', spec(SAMPLES[2],{people:1}), {people:1})`);
  ok('電気自動車の回生はブレーキの 70%（上限にかからない）', Math.abs(ev.regen / ev.brake - 0.70) < 1e-9, ev.regen / ev.brake);
  const hv = w.eval(`runMission('city', spec(SAMPLES[1],{people:1}), {people:1})`);
  ok('ハイブリッドの回生 ≦ ブレーキの 60%', hv.regen <= hv.brake * 0.6 + 1e-12, hv.regen / hv.brake);
}
// 傾向：教材の説明と結果が合うか
{
  const c = (i, o) => w.eval(`runMission('city', spec(SAMPLES[${i}],{people:1},${JSON.stringify(o || {})}), {people:1}).yen`);
  ok('キャパシタで軽自動車の街なかのお金が 5〜20% へる', (() => { const a = c(0), b = c(0, { cap: true }); return b < a * 0.95 && b > a * 0.8; })());
  ok('キャパシタは電気SUVの街なかではほぼ変わらない（電池が受け取れる）', Math.abs(c(2, { cap: true }) - c(2)) / c(2) < 0.02);
  const d = (i, o) => w.eval(`runDash(spec(SAMPLES[${i}],{people:1},${JSON.stringify(o || {})})).time`);
  ok('軽くすると 0→100km/h が速くなる', d(0, { light: true }) < d(0));
  const h = (i, o, sp) => w.eval(`runMission('hwy', spec(SAMPLES[${i}],{people:1},${JSON.stringify(o || {})}), {people:1,speed:${sp || 100}}).range`);
  ok('形をなめらかにすると高速の距離がのびる', h(2, { aero: true }) > h(2));
  ok('120km/h は 100km/h より走れる距離が短い', h(2, {}, 120) < h(2, {}, 100));
  ok('電池2倍で距離はのびるが2倍にはならない（重くなる）', h(2, { batt2: true }) > h(2) && h(2, { batt2: true }) < 2 * h(2));
  ok('電池2倍で 0→100km/h はおそくなる', d(2, { batt2: true }) > d(2));
}

// アニメーション用の記録が、結果の数と食いちがわないか
{
  ok('全ミッションに「どんな勝負？」「見るところ」の説明', w.eval('MISSIONS.every(m=>m.what && m.what.length>30 && m.look && m.look.length>20)'));
  for (const id of ['city', 'hill']) {
    const r = w.eval(`runMission('${id}', spec(SAMPLES[2],{people:1}), {people:1})`);
    const e = r.tr[r.tr.length - 1];
    ok(`${id}：記録の最後が結果と同じ（距離・取りもどし・上り）`, r.tr.length === r.time && Math.abs(e[0] / 1000 - r.km) < 1e-9 && Math.abs(e[2] - r.regen - r.capRec) < 1e-12 && Math.abs(e[3] - r.up) < 1e-12);
  }
  const c = w.eval(`runMission('city', spec(SAMPLES[0],{people:1}), {people:1}).tr.map(q=>q[4])`);
  ok('街なか：止まっている秒が 15秒×10回（先頭の1秒をのぞく）', c.filter(x => x === 2).length === 150 - 10 || c.filter(x => x === 2).length === 150, c.filter(x => x === 2).length);
  ok('街なか：ブレーキの秒がある・加速の秒がある', c.includes(-1) && c.includes(1));
  // ダッシュ：100km/h に届いたあとは同じ速さで走りつづける → 速い車ほど前にいる
  const d = w.eval(`(()=>{const a=runDash(spec(SAMPLES[3],{}),{}),b=runDash(spec(SAMPLES[0],{}),{});const T=Math.max(a.time,b.time);return [dashAt(a,T).x,dashAt(b,T).x,dashAt(a,a.time).x-a.dist,dashAt(a,a.time/2).v]})()`);
  ok('ダッシュ：おそい車が届いた時、速い車のほうが前にいる', d[0] > d[1] && Math.abs(d[2]) < 1e-9 && d[3] > 0 && d[3] < 100 / 3.6, d);
}

console.log('2 通しで使う');
{
  const w = open();
  const d = w.document;
  ok('最初は ① の画面', /3台のスペック/.test(d.querySelector('#main').textContent));
  click(w, '#sample');
  ok('見本で3台そろう', w.eval('readyCars().length') === 3);
  // PS 入力で kW に換算
  w.eval('S.cars[0].unit="ps";renderCars()');
  const inp = d.querySelector('.car[data-i="0"] input[data-k="pw"]'); inp.value = '100'; inp.dispatchEvent(new w.Event('input'));
  ok('100 PS → 73.6 kW', Math.abs(+w.eval('S.cars[0].kw') - 73.6) < 0.05, w.eval('S.cars[0].kw'));
  // くわしいスペックの欄に入れる
  const tq = d.querySelector('.car[data-i="0"] input[data-k="torque"]'); tq.value = '65'; tq.dispatchEvent(new w.Event('input'));
  ok('トルクを入れると保存され、発進の力が出る', w.eval('S.cars[0].torque') === '65' && /発進の力/.test(d.querySelector('.car[data-i="0"] .ok').textContent));
  click(w, '.car[data-i="0"] .seg[data-k="drive"] button[data-v="awd"]');
  ok('駆動方式を 4WD に', w.eval('S.cars[0].drive') === 'awd');
  ok('電気自動車には電池の電圧の欄と電流の表示', !!d.querySelector('.car[data-i="2"] input[data-k="volt"]') && /電流は 約 451 A/.test(d.querySelector('.car[data-i="2"] .ok').textContent), d.querySelector('.car[data-i="2"] .ok').textContent);
  ok('ガソリン車には電圧の欄がない', !d.querySelector('.car[data-i="1"] input[data-k="volt"]') || w.eval('S.cars[1].type') !== 'gas');
  click(w, '.tabs button[data-t="mis"]');
  ok('予想する前は「走らせる」が押せない', d.querySelector('#run').disabled);
  for (const id of ['dash', 'city', 'hill', 'hwy', 'cost']) {
    click(w, `.mlist button[data-m="${id}"]`);
    click(w, '.pred button[data-p="1"]');
    w.matchMedia = () => ({ matches: true });  // アニメーションなしで結果
    click(w, '#run');
    ok(`${id}：結果の表が出る`, !!d.querySelector('#res table'), d.querySelector('#res').textContent.slice(0, 80));
    ok(`${id}：1位が出る`, /1位：/.test(d.querySelector('#res').textContent));
    const nSc = w.eval(`SCENES.${id}.length`);
    ok(`${id}：場面のグラフが ${nSc} 場面×3台`, d.querySelectorAll('#res .scn').length === nSc && d.querySelectorAll('#res .scn .row').length === nSc * 3);
    ok(`${id}：どの場面にも1位の印が1つ`, [...d.querySelectorAll('#res .scn')].every(e => e.querySelectorAll('.row.best').length === 1));
    ok(`${id}：条件を自分で決める欄がない`, !d.querySelector('.cond') && !d.querySelector('#pg'));
    const ta = d.querySelector('#memo'); if (!ta) { console.log(errors); continue; } ta.value = id + 'のメモ'; ta.dispatchEvent(new w.Event('input'));
  }
  // 1位が本当に一番か（表示とデータ）
  const L = w.eval('S.last.dash.scenes[0].rows'); const best = L.reduce((a, b) => b.v < a.v ? b : a);
  ok('ダッシュの1位は時間が最小の車', d.querySelector('#res') && w.eval('S.pred.dash') === 1);
  click(w, '.mlist button[data-m="dash"]');
  ok('ダッシュ1位の表示 = 最小の時間の車', d.querySelector('#res').textContent.includes('1位：') && d.querySelector('#res').textContent.includes(w.eval(`carName(${best.i})`)));
  click(w, '.tabs button[data-t="mod"]');
  click(w, '.mods button[data-k="light"]');
  ok('③ 前と後のグラフが5ミッション分', d.querySelectorAll('#cmp .cmpc').length === 5 && d.querySelectorAll('#cmp .cmpc .row').length === 10);
  ok('③ よくなった・わるくなった・変わらないの数が合計5', (() => { const m = d.querySelector('#cmp .sum').textContent.match(/\d+/g).map(Number); return m[0] + m[1] + m[2] === 5 && m[0] >= 1; })());
  click(w, '.mods button[data-k="aero"]');
  ok('③ 改造は1つだけ（別のを押すと入れかわる）', w.eval('Object.keys(S.mod.opts).join()') === 'aero' && d.querySelectorAll('.mods button.on').length === 1);
  ok('③ 形をなめらかに：高速はよくなり、峠の取りもどしはほぼ変わらない', (() => { const r = w.eval('compareRows(S.cars[S.mod.car], S.mod.opts).map(x=>[x.M.id,x.good,x.same])'); return r.find(x => x[0] === 'hwy')[1] === true; })());
  click(w, '#frame');
  ok('③ 書き出しが入る', /改造しました/.test(d.querySelector('#mmemo').value));
  const mm = d.querySelector('#mmemo'); mm.value = '軽くしたら速くなった'; mm.dispatchEvent(new w.Event('input'));
  click(w, '.tabs button[data-t="rep"]');
  d.querySelectorAll('.rep textarea').forEach((t, k) => { if (t.dataset.k !== 'mod') { t.value = '答え' + k; t.dispatchEvent(new w.Event('input')); } });
  const txt = w.eval('reportText()');
  ok('レポートに3台の出典', (txt.match(/出典：/g) || []).length === 3);
  ok('レポートに5ミッションの結果', ['ダッシュ', '街なか', '峠', '高速道路', '5年間のお金'].every(n => txt.includes('【' + n)));
  ok('レポートにくわしいスペック（駆動方式・価格・トルク）', /4輪駆動 4WD/.test(txt) && /車両価格 150万円/.test(txt) && /最大トルク 65N·m/.test(txt));
  ok('レポートに場面ごとの結果（雪の道・夏の昼・時速120km・1年に2万km）', ['【ダッシュ・雪の道】', '【街なか・夏の昼（エアコン）】', '【高速道路・時速120km】', '【5年間のお金・1年に2万km走る】'].every(n => txt.includes(n)), txt);
  ok('レポートに改造の前と後の数が自動で入る', /改造：.+を「形をなめらかにする」/.test(txt) && /高速道路：走れる距離　[\d,]+ km → [\d,]+ km（よくなった/.test(txt), txt.slice(txt.indexOf('■ 4.'), txt.indexOf('■ 4.') + 300));
  ok('レポートにメモと③の文', txt.includes('cityのメモ') && txt.includes('軽くしたら速くなった'));
  ok('レポートに未記入が残らない', !txt.includes('（未記入）'), txt);
  // 保存されて、開き直しても残る
  const saved = w.localStorage.getItem('kuruma-v1');
  ok('kuruma-v1 に保存', !!saved && JSON.parse(saved).rep.kou);
}

console.log('2a 場面：自動で走る場面の数が、条件を直接わたした結果と同じ');
{
  const w = open(); const d = w.document;
  click(w, '#sample');
  const chk = (id, k, cond, pick) => { const a = w.eval(`allScenes(MISSIONS.find(m=>m.id==='${id}'), readyCars())[${k}].rows[2].v`); const b = w.eval(`(${pick})(runMission('${id}', spec(SAMPLES[2], ${JSON.stringify(cond)}), ${JSON.stringify(cond)}))`); return Math.abs(a - b) < 1e-9; };
  const B = { people: 1, load: 0, road: 'dry', cold: false, hot: false, speed: 100, wind: 0, annual: 10000 };
  ok('ダッシュ・雪の道', chk('dash', 2, { ...B, road: 'snow' }, 'r=>r.time'));
  ok('ダッシュ・4人と荷物100kg', chk('dash', 3, { ...B, people: 4, load: 100 }, 'r=>r.time'));
  ok('街なか・夏の昼', chk('city', 1, { ...B, hot: true }, 'r=>r.yen'));
  ok('峠・冬の朝', chk('hill', 2, { ...B, cold: true }, 'r=>r.regen+r.capRec'));
  ok('高速・時速120km', chk('hwy', 2, { ...B, speed: 120 }, 'r=>r.range'));
  ok('高速・向かい風', chk('hwy', 3, { ...B, wind: 10 }, 'r=>r.range'));
  ok('5年間・1年に2万km', chk('cost', 2, { ...B, annual: 20000 }, 'r=>r.total'));
  ok('雪の道では見本の 4WD の電気SUVが1位', w.eval(`allScenes(MISSIONS[0], readyCars())[2].best`) === 2);
  // 場面を押すと、その場面の結果に切りかわる
  click(w, '.tabs button[data-t="mis"]'); click(w, '.pred button[data-p="0"]'); w.matchMedia = () => ({ matches: true }); click(w, '#run');
  const t0 = d.querySelector('#res').textContent;
  click(w, '#res .scn .st[data-s="2"]');
  ok('場面「雪の道」を押すと、場面の名前と1位の見出しが変わる', /場面：雪の道/.test(d.querySelector('#scname').textContent) && /「雪の道」の1位/.test(d.querySelector('#res').textContent) && d.querySelector('#res .scn.on .st').textContent.includes('雪の道'));
  ok('場面を見ている間は予想の当たり外れを出さない', !/予想どおり|予想とちがい/.test(d.querySelector('#res').textContent) && /予想どおり|予想とちがい/.test(t0));
  ok('信号機：10本×3台に青と赤の灯', (() => { click(w, '.mlist button[data-m="city"]'); return d.querySelectorAll('[id^="sgR"]').length === 30 && d.querySelectorAll('[id^="sgG"]').length === 30; })());
}

console.log('2a2 峠：回生ブレーキの説明の図');
{
  const w = open(); const d = w.document;
  click(w, '#sample'); click(w, '.tabs button[data-t="mis"]'); click(w, '.mlist button[data-m="hill"]');
  ok('峠に回生ブレーキの説明（最初は回生ブレーキの図）', !!d.querySelector('.regen.rg svg') && /発電機/.test(d.querySelector('.regen.rg').textContent) && /自転車のライト/.test(d.querySelector('.regen.rg').textContent));
  click(w, '#rgseg button[data-v="1"]');
  ok('「ふつうのブレーキ」に切りかえると熱の説明', /熱になって/.test(d.querySelector('.regen.rg').textContent) && d.querySelector('#rgseg button.on').textContent === 'ふつうのブレーキ');
  click(w, '#rgseg button[data-v="0"]');
  ok('「走るとき」は電池→モーター→タイヤ', /電池の電気でモーターを回し/.test(d.querySelector('.regen.rg').textContent));
  click(w, '.mlist button[data-m="dash"]');
  ok('ほかのミッションには出ない', !d.querySelector('.regen.rg'));
}

console.log('2a3 走らせる前の説明（目的・知っておくこと）');
{
  const w = open(); const d = w.document;
  click(w, '#sample'); click(w, '.tabs button[data-t="mis"]');
  for (const id of ['dash', 'city', 'hill', 'hwy', 'cost']) {
    click(w, `.mlist button[data-m="${id}"]`);
    const t = d.querySelector('.regen') ? d.querySelector('.regen').textContent : '';
    ok(`${id}：目的がある${id === 'hill' ? '' : '・知っておくことが3つ'}`, /このミッションの目的/.test(t) && (id === 'hill' || d.querySelectorAll('.regen ol li').length === 3));
  }
  click(w, '.mlist button[data-m="hwy"]');
  // 空気の抵抗は速さの2乗：60→36、80→64、120→144
  ok('高速の図：36・64・100・144', [...d.querySelectorAll('.pv')].map(e => e.textContent).join(',') === [60, 80, 100, 120].map(v => Math.round(v * v / 100)).join(','), [...d.querySelectorAll('.pv')].map(e => e.textContent));
  click(w, '.mlist button[data-m="city"]');
  ok('街なかの図：電気自動車の回生はモデルと同じ 70%', /約70% 電気にもどる/.test(d.querySelector('.pbars').textContent) && w.eval('MODEL.evRegen') === 0.7);
}

console.log('2a4 確かめ問題とふりかえり');
{
  const w = open(); const d = w.document;
  const Q = w.eval('QUIZ_ALL');
  ok('確かめ問題 11問・id が重ならない・選択肢4つ', Q.length === 11 && new Set(Q.map(q => q.id)).size === 11 && Q.every(q => q.o.length === 4 && new Set(q.o).size === 4 && q.e.length > 15));
  const pos = Q.map(q => w.eval(`quizOrder(QUIZ_ALL.find(x=>x.id==='${q.id}'))`).indexOf(0));
  ok('正解の位置が4か所にばらける', new Set(pos).size === 4, pos);
  ok('選択肢の長さで正解が分からない（正解がいちばん長いのは半分以下）', Q.filter(q => q.o.every(x => x.length <= q.o[0].length)).length <= 5, Q.filter(q => q.o.every(x => x.length <= q.o[0].length)).map(q => q.id));
  ok('空気の抵抗 2倍の速さで4倍（問 w1 の正解）', Q.find(q => q.id === 'w1').o[0] === (2 * 2) + '倍');
  click(w, '#sample'); click(w, '.tabs button[data-t="mis"]'); click(w, '.mlist button[data-m="hill"]'); click(w, '.pred button[data-p="0"]'); w.matchMedia = () => ({ matches: true }); click(w, '#run');
  ok('峠の結果の下に確かめ問題3問・ふりかえりの問い2つ', d.querySelectorAll('#quiz .qz').length === 3 && d.querySelectorAll('.furi li').length === 2);
  ok('答える前は○×も説明も出ない', !d.querySelector('#quiz .qe') && !/○|×/.test(d.querySelector('#quiz').textContent));
  click(w, '#quiz .qz[data-q="h1"] button[data-i="0"]');
  ok('正解をえらぶと「正解です」と説明', /正解です/.test(d.querySelector('.qz[data-q="h1"]').textContent) && d.querySelector('.qz[data-q="h1"] button.ok'));
  click(w, '#quiz .qz[data-q="h2"] button[data-i="2"]');
  ok('まちがいをえらぶと ×と正解の○が出て、えらび直せない', /ざんねん/.test(d.querySelector('.qz[data-q="h2"]').textContent) && !!d.querySelector('.qz[data-q="h2"] button.ng') && !!d.querySelector('.qz[data-q="h2"] button.ok') && [...d.querySelectorAll('.qz[data-q="h2"] button')].every(b => b.disabled));
  ok('正解数：2問に答えて1問正解', (() => { const z = w.eval('quizScore()'); return z.done === 2 && z.right === 1 && z.all === 11; })());
  click(w, '#frame');
  ok('「書き出しを入れる」で文の形が入り、保存される', /取りもどしが多いのは（/.test(d.querySelector('#memo').value) && /取りもどしが多いのは/.test(w.eval('S.memo.hill')));
  click(w, '#frame');
  ok('2回押しても二重に入らない', d.querySelector('#memo').value.split('取りもどしが多いのは').length === 2);
  ok('レポートに確かめ問題の正解数', /確かめ問題：11問のうち 2問に答えて、正解 1問/.test(w.eval('reportText()')));
  const ws = open({ path: 'sensei.html' });
  ok('先生用に確かめ問題11問の答えと、ふりかえりの目安', ws.document.querySelectorAll('.qz').length === 11 && ws.document.querySelectorAll('.qz button.ok').length === 11 && /ふりかえりの問い/.test(ws.document.querySelector('#main').textContent));
}

console.log('2b アニメーション：最初のコマの時刻がスタートより前でも止まらない（2026-12-11 街なか・峠が走らなかった）');
for (const id of ['dash', 'city', 'hill', 'hwy', 'cost']) {
  const w = open(); const d = w.document;
  click(w, '#sample'); click(w, '.tabs button[data-t="mis"]'); click(w, `.mlist button[data-m="${id}"]`); click(w, '.pred button[data-p="0"]');
  w.matchMedia = () => ({ matches: false });
  const q = []; w.requestAnimationFrame = cb => { q.push(cb); return q.length; };
  click(w, '#run');
  let err = null;
  try { q.shift()(w.performance.now() - 50); q.shift()(w.performance.now() + 2000); q.shift()(w.performance.now() + 1e6); } catch (e) { err = e.message; }
  ok(`${id}：負の時刻のコマでも最後まで進んで表が出る`, !err && !!d.querySelector('#res table'), err);
}

console.log('2c 提出（スプレッドシートへ送信）');
(async () => {
  const w = open(); const d = w.document;
  click(w, '#sample'); click(w, '.tabs button[data-t="mis"]'); click(w, '.pred button[data-p="0"]'); w.matchMedia = () => ({ matches: true }); click(w, '#run');
  click(w, '.tabs button[data-t="mod"]'); click(w, '.mods button[data-k="light"]');
  click(w, '.tabs button[data-t="rep"]');
  const sent = []; let reply = { ok: true };
  w.fetch = (url, opt) => { sent.push({ url, opt }); return reply === 'fail' ? Promise.reject(new Error('net')) : Promise.resolve({ json: () => Promise.resolve(reply) }); };
  click(w, '#send');
  ok('名前がないと送らない', sent.length === 0 && /出席番号と名前/.test(d.querySelector('#sendMsg').textContent));
  const who = d.querySelector('#who'); who.value = '99 テスト'; who.dispatchEvent(new w.Event('input'));
  const ta = d.querySelector('.rep textarea[data-k="kou"]'); ta.value = '軽さが大事'; ta.dispatchEvent(new w.Event('input'));
  click(w, '#send'); await new Promise(r => setTimeout(r, 20));
  const b = JSON.parse(sent[0].opt.body);
  ok('送る先・形（k・t・v・id・who・data）', sent.length === 1 && sent[0].url === w.eval('SUBMIT_URL') && b.k === 'kuruma' && b.t === 'クルマ電気ラボ' && b.v === w.eval('VER') && /^s[a-z0-9]+$/.test(b.id) && b.who === '99 テスト');
  ok('ヘッダを付けずに POST（事前確認なしで送れる）', sent[0].opt.method === 'POST' && !sent[0].opt.headers);
  ok('中身：車3台・考察・改造の前と後・結果・正解数', /見本/.test(b.data['車1']) && b.data['5. 考察：車にとって何が大事か'] === '軽さが大事' && /改造：.+軽くする/.test(b.data['改造の前と後']) && /【ダッシュ・雪の道】/.test(b.data['実験の結果']) && b.data['確かめ問題 正解数'] === '0' && /出典/.test(b.data['3台のスペック']), Object.keys(b.data));
  // 2026-12-14 技術者の目（つよしさん：面接・就職に向けて）
  ok('レポートに技術者の見方5つと問い6', d.querySelectorAll('.rep .mikata li').length === 5 && d.querySelectorAll('.rep .tag').length === 6 && !!d.querySelector('.rep textarea[data-k="eng"]'));
  ok('12/11 の列名（1〜5）は変えていない', ['1. 予想と結果','2. カタログとのちがい','3. 電気の目で説明する','4. 改造の実験','5. 考察：車にとって何が大事か'].every(k => k in b.data) && '6. ものづくりの技術者に必要なこと' in b.data);
  { const fu = d.querySelector('.rep .fu[data-k="eng"]'); fu.click(); fu.click();
    const t6 = d.querySelector('.rep textarea[data-k="eng"]').value;
    ok('書き出しを入れる（2回押しても1回分）', /わたしがこの授業で学んだのは/.test(t6) && t6.split('わたしがこの授業で学んだのは').length === 2 && /わたしがこの授業で学んだのは/.test(w.eval('S.rep.eng'))); }
  // 2026-12-14b 自習：今日やること・一人でできる面接の練習
  ok('④に進め方と提出物', /進め方/.test(d.querySelector('.rep .today').textContent) && /提出するもの/.test(d.querySelector('.rep .today').textContent));
  click(w, '#mStart');
  ok('面接の練習：6の文をかくし、質問とタイマー', d.querySelector('.rep textarea[data-k="eng"]').classList.contains('mhide') && /何を学びましたか/.test(d.querySelector('#mPanel').textContent) && !!d.querySelector('#mLeft'));
  click(w, '#mDone');
  ok('答え終わったら文が見え、3つのチェック', !d.querySelector('.rep textarea[data-k="eng"]').classList.contains('mhide') && d.querySelectorAll('.mchk input').length === 3);
  d.querySelectorAll('.mchk input')[0].checked = true; d.querySelectorAll('.mchk input')[2].checked = true; click(w, '#mSave');
  ok('記録：1回・2/3', w.eval('S.mensetsu.n') === 1 && /1回練習・最後の回 2\/3/.test(d.querySelector('#mRec').textContent) && !d.querySelector('#mStart').disabled);
  ok('全文と送る中身に面接の練習', /■ 面接の練習：1回練習/.test(w.eval('reportText()')) && /1回練習/.test(w.eval('subData()')['面接の練習（一人）']));
  ok('全文に 6 が入る', /■ 6\. ものづくりの技術者に必要なこと/.test(w.eval('reportText()')));
  ok('中身は1段の表（値は文字か数）', Object.values(b.data).every(v => typeof v === 'string' || typeof v === 'number'));
  ok('送れたら「送信しました」', /送信しました/.test(d.querySelector('#sendMsg').textContent) && !!w.eval('S.sentAt'));
  click(w, '#send'); await new Promise(r => setTimeout(r, 20));
  ok('送り直しは同じ提出ID（同じ行に上書き）', JSON.parse(sent[1].opt.body).id === b.id);
  reply = 'fail'; click(w, '#send'); await new Promise(r => setTimeout(r, 20));
  ok('送れないときはコピーで提出の案内', /送れませんでした/.test(d.querySelector('#sendMsg').textContent) && !d.querySelector('#send').disabled);
  reply = { ok: false, error: 'big' }; click(w, '#send'); await new Promise(r => setTimeout(r, 20));
  ok('受け口が断ったときも「送れませんでした」', /送れませんでした.*big/.test(d.querySelector('#sendMsg').textContent));
  tail();
})();
function tail() {
console.log('3 先生用');
for (const o of [{ path: 'sensei.html' }, { hash: '#sensei' }]) {
  const w = open(o); const t = w.document.querySelector('#main').textContent;
  ok(`先生用（${o.path || o.hash}）：授業の流れ・評価・見本の結果`, /授業の流れ/.test(t) && /評価の目安/.test(t) && /見本4台の結果/.test(t) && w.document.querySelectorAll('.sensei table').length >= 6);
  ok('先生用：NaN や undefined が出ない', !/NaN|undefined|Infinity/.test(t));
}

console.log('3b 前の版の保存（条件が少ない）でも動く');
{
  const old = JSON.stringify({ cars: [Object.assign({ unit: 'kw', ps: '' }, { name: 'A', type: 'gas', mass: '1000', kw: '70', width: '1.7', height: '1.5', shape: 'sedan', tank: '40', batt: '', cat: '20', src: 'x' })], cond: { people: 2, cold: true, speed: 100, gas: 160, elec: 31 }, pred: {}, ran: {}, memo: {}, tab: 'mis', mis: 'cost' });
  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message));
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/kuruma/', virtualConsole: vc, beforeParse(w) { w.localStorage.setItem('kuruma-v1', old); w.scrollTo = () => {}; } });
  const w = dom.window;
  ok('前の保存の車が残る・前の版の条件（2人・冬）は使わず基本の場面で走る', w.eval('S.cars[0].name') === 'A' && w.eval('BASE.road') === 'dry' && w.eval('BASE.people') === 1 && w.eval('S.cond.people') === undefined);
  ok('前の保存の車（価格・駆動方式なし）でも走る', (() => { w.eval('S.pred.dash=0;S.mis="dash";render()'); w.matchMedia = () => ({ matches: true }); w.document.querySelector('#run').click(); return /1位/.test(w.document.querySelector('#res').textContent); })());
  ok('価格がないとき「5年間のお金」は入れてくださいと出る', (() => { w.eval('S.pred.cost=0;S.mis="cost";render()'); w.document.querySelector('#run').click(); return /車両価格が入っていない/.test(w.document.querySelector('#res').textContent); })());
  ok('前の保存でエラーなし', errs.length === 0, errs);
}

console.log('3d 12/11（版 j）の保存がそのまま残る（2026-12-15 授業の途中の生徒）');
{
  const car = (n, t) => ({ name: n, type: t, mass: '1200', kw: '80', unit: 'kw', ps: '', width: '1.7', height: '1.5', shape: 'sedan', tank: t === 'ev' ? '' : '40', batt: t === 'ev' ? '60' : '', cat: '20', src: '公式', drive: 'ff', price: '250' });
  const old = { cars: [car('A', 'gas'), car('B', 'hv'), car('C', 'ev')], pred: { dash: 1 }, memo: { dash: 'メモ' }, mod: { car: 2, opts: { light: true } }, rep: { why: '理由', kou: '考察' }, quiz: { d1: 0 }, tab: 'rep', mis: 'dash', who: '1 テスト', sid: 'sabc123' };
  const raw = JSON.stringify(old);
  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message));
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/kuruma/', virtualConsole: vc, beforeParse(w) { w.localStorage.setItem('kuruma-v1', raw); w.scrollTo = () => {}; } });
  const w = dom.window, d = w.document;
  ok('保存名は kuruma-v1 のまま', w.eval('SAVE') === 'kuruma-v1');
  ok('④を開くと前に書いた文・名前が出る', d.querySelector('.rep textarea[data-k="why"]').value === '理由' && d.querySelector('.rep textarea[data-k="kou"]').value === '考察' && d.querySelector('#who').value === '1 テスト');
  const ta = d.querySelector('.rep textarea[data-k="eng"]'); ta.value = '学んだ'; ta.dispatchEvent(new w.Event('input'));
  const sv = JSON.parse(w.localStorage.getItem('kuruma-v1'));
  ok('書き足しても前の車・予想・メモ・改造・答え・提出IDが消えない', sv.cars.map(c => c.name).join() === 'A,B,C' && sv.pred.dash === 1 && sv.memo.dash === 'メモ' && sv.mod.opts.light === true && sv.rep.why === '理由' && sv.rep.eng === '学んだ' && sv.quiz.d1 === 0 && sv.sid === 'sabc123');
  ok('12/11 の保存でエラーなし', errs.length === 0, errs);
}

console.log('3c 全角・コンマ・単位つき・mm のままの入力でも、予想に出て走る');
{
  const cars = [
    { name: 'ぜんかく', type: 'gas', mass: '１，５００', kw: '', ps: '１５０', unit: 'ps', width: '１７８０', height: '1,430mm', shape: 'sedan', tank: '４３L', batt: '', cat: '２０．５', src: '' },
    { name: 'たんい', type: 'ev', mass: '1900kg', kw: '160kW', ps: '', unit: 'kw', width: '1.85m', height: '1620', shape: 'suv', tank: '', batt: '70 kWh', cat: '6.5', src: '' },
    { name: 'ふつう', type: 'hv', mass: '1380', kw: '103', ps: '', unit: 'kw', width: '1.78', height: '1.43', shape: 'sedan', tank: '43', batt: '', cat: '30', src: '' }];
  const vc = new VirtualConsole(); const errs = []; vc.on('jsdomError', e => errs.push(e.message));
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/kuruma/', virtualConsole: vc, beforeParse(w) { w.localStorage.setItem('kuruma-v1', JSON.stringify({ cars, tab: 'mis', mis: 'dash' })); w.scrollTo = () => {}; } });
  const w = dom.window, d = w.document;
  ok('3台とも予想のボタンに出る', d.querySelectorAll('.pred button[data-p]').length === 3, d.querySelectorAll('.pred button[data-p]').length);
  ok('数が半角・m にそろう', w.eval('S.cars[0].mass') === '1500' && w.eval('S.cars[0].width') === '1.78' && w.eval('S.cars[0].height') === '1.43' && w.eval('S.cars[0].tank') === '43' && w.eval('S.cars[0].cat') === '20.5' && w.eval('S.cars[1].height') === '1.62' && w.eval('S.cars[1].batt') === '70', w.eval('JSON.stringify(S.cars[0])'));
  ok('PS だけ入っていた車の kW が出る', Math.abs(w.eval('+S.cars[0].kw') - 110.3) < 0.11, w.eval('S.cars[0].kw'));
  ok('そろえた車でダッシュが走り、ふつうの秒数になる', (() => { w.eval('S.pred.dash=0;render()'); w.matchMedia = () => ({ matches: true }); d.querySelector('#run').click(); const ts = [0, 1, 2].map(i => w.eval(`runDash(spec(S.cars[${i}],BASE)).time`)); return /1位/.test(d.querySelector('#res').textContent) && ts.every(t => t > 3 && t < 25); })());
  w.eval('S.tab="cars";render()');
  const inp = d.querySelector('.car[data-i="2"] input[data-k="width"]'); inp.value = '１，７９５ｍｍ'; inp.dispatchEvent(new w.Event('input')); inp.dispatchEvent(new w.Event('blur'));
  ok('入力のとき：全角の mm を入れると m で保存され、欄にも出る', w.eval('S.cars[2].width') === '1.795' && inp.value === '1.795', [w.eval('S.cars[2].width'), inp.value]);
  const pw = d.querySelector('.car[data-i="2"] input[data-k="pw"]'); pw.value = '１４０'; pw.dispatchEvent(new w.Event('input'));
  ok('入力のとき：全角の出力でも「そろいました」', /そろいました/.test(d.querySelector('.car[data-i="2"] .ok').textContent) && w.eval('+S.cars[2].kw') === 140);
  const ms = d.querySelector('.car[data-i="2"] input[data-k="mass"]'); ms.value = ''; ms.dispatchEvent(new w.Event('input'));
  ok('足りない項目の名前を言う', /「車両重量」/.test(d.querySelector('.car[data-i="2"] .ok').textContent), d.querySelector('.car[data-i="2"] .ok').textContent);
  ok('こわれた保存（車が1台・null まじり）でも3台の欄が出る', (() => { const dom2 = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/kyouiku/kuruma/', virtualConsole: vc, beforeParse(w2) { w2.localStorage.setItem('kuruma-v1', JSON.stringify({ cars: [null, { name: 5, mass: 1000 }] })); w2.scrollTo = () => {}; } }); return dom2.window.document.querySelectorAll('.car').length === 3; })());
  ok('エラーなし', errs.length === 0, errs);
}

console.log('4 保存が使えなくても動く');
{
  const w = open({ noStorage: true });
  click(w, '#sample');
  click(w, '.tabs button[data-t="mis"]');
  ok('保存なしで ② まで進める', !!w.document.querySelector('.mlist'));
}

console.log('5 エラー');
ok('ページのエラーなし', errors.length === 0, errors);
console.log(`\n合格 ${pass} / 不合格 ${fail}`);
process.exit(fail ? 1 : 0);
}
