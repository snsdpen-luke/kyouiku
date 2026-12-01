/* インターロック練習盤 確認スクリプト（jsdom）
   使い方: node regression-interlock.js インターロック練習盤.html
   見るもの：全練習で お手本＝正解／初期＝未完成／半分回路＝未完成、典型的な誤答が落ちる、
   別の組み方でも動きが同じなら正解、機械の動き（ショート・つまり・非常停止）、操作盤、confirm/alert を使っていない。 */
const {JSDOM,VirtualConsole}=require("jsdom");
const fs=require("fs");
const vc=new VirtualConsole(); vc.on("jsdomError",()=>{});
const TARGET=process.argv[2]||"インターロック練習盤.html";
console.log("対象: "+TARGET+"\n");
const SRC=fs.readFileSync(TARGET,"utf8");
const dom=new JSDOM(SRC,{runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document;
w.scrollTo=()=>{};
const usedModal=[];
w.alert  =m=>{ usedModal.push("alert: "+m); };
w.confirm=m=>{ usedModal.push("confirm: "+m); return false; };
w.HTMLElement.prototype.scrollIntoView=function(){};
const $=id=>d.getElementById(id);
const errs=[]; w.onerror=(m,s,l,c,e)=>{errs.push((e&&e.stack||m).split("\n")[0]);return true;};
let fail=0;
const ok=(cond,msg)=>{ if(!cond){fail++;console.log("  ✗ "+msg);} else console.log("  ✓ "+msg); };
const judge=()=>$("verdict").className.includes("ok");
const check=(i,p)=>{ w.eval(`idx=${i};load();`+(p?`prog=${p};`:"")); $("checkBtn").click(); return judge(); };

console.log("【A】全練習 お手本=正解 / 初期=未完成 / 半分回路=未完成");
const n=w.eval("LESSONS.length");
ok(n===5,"練習4問＋自由制作の5件");
for(let i=0;i<n;i++){
  if(w.eval(`!!LESSONS[${i}].free`))continue;
  const nm=w.eval(`LESSONS[${i}].name`);
  ok(check(i,"clone(L().ref)"), `${nm}: お手本が正解`);
  ok(!check(i), `${nm}: 初期は未完成`);
  if(w.eval(`!!LESSONS[${i}].halfway`)) ok(!check(i,"clone(L().halfway)"), `${nm}: 半分回路は未完成`);
  ok(w.eval(`LESSONS[${i}].hints.length>=2`), `${nm}: ヒントが2段以上ある`);
  ok(w.eval(`LESSONS[${i}].goal.length>=2`), `${nm}: ゴールが2つ以上ある`);
}

console.log("【B】典型的な誤答が落ちる");
const S=(on,me,ex)=>`R([PAR([C("${on}")],[C("${me}")]),${ex}],{t:"OUT",dev:"${me}"})`;
const nb=x=>`C("${x}",true)`, na=x=>`C("${x}")`;
const wrong=[
 [0,`[${S("X0","Y0",nb("X2"))},${S("X1","Y1",nb("X2"))}]`,"練習1: インターロックなし（ショートする）"],
 [0,`[${S("X0","Y0",[nb("X2"),na("Y1")].join())},${S("X1","Y1",[nb("X2"),na("Y0")].join())}]`,"練習1: 相手の接点を a接点 にした（回らない）"],
 [0,`[${S("X0","Y0",nb("Y1"))},${S("X1","Y1",nb("Y0"))}]`,"練習1: 停止ボタンを消した"],
 [0,`[${S("X0","Y0",[nb("X2"),nb("Y0")].join())},${S("X1","Y1",[nb("X2"),nb("Y1")].join())}]`,"練習1: 自分の b接点 を入れた"],
 [1,`[R([PAR([C("X0"),C("X1",true)],[C("Y0")]),C("X2",true),C("Y1",true)],{t:"OUT",dev:"Y0"}),R([PAR([C("X1"),C("X0",true)],[C("Y1")]),C("X2",true),C("Y0",true)],{t:"OUT",dev:"Y1"})]`,"練習2: ボタンの b接点 を枝の中に入れた（切りかわらない）"],
 [1,`[${S("X0","Y0",[nb("X2"),nb("Y1"),nb("X0")].join())},${S("X1","Y1",[nb("X2"),nb("Y0"),nb("X1")].join())}]`,"練習2: 自分のボタンの b接点 を入れた"],
 [2,`[${S("X0","Y0",nb("X2"))},${S("X1","Y1",[nb("X2"),nb("Y0")].join())}]`,"練習3: コンベア1 を b接点 にした"],
 [2,`[${S("X0","Y0",[nb("X2"),na("Y1")].join())},${S("X1","Y1",nb("X2"))}]`,"練習3: 条件を逆の行に入れた"],
 [2,`[${S("X0","Y0",nb("X2"))},R([C("X1"),C("Y0"),C("X2",true)],{t:"OUT",dev:"Y1"})]`,"練習3: コンベア2 の自己保持を消した"],
 [3,`[${S("X0","Y0",[nb("X2"),na("X3")].join())},${S("X1","Y1",[nb("X2"),na("Y0"),na("X3")].join())}]`,"練習4: 非常停止を a接点 にした"],
 [3,`[R([PAR([C("X0"),C("X3",true)],[C("Y0")]),C("X2",true)],{t:"OUT",dev:"Y0"}),R([PAR([C("X1"),C("X3",true)],[C("Y1")]),C("X2",true),C("Y0")],{t:"OUT",dev:"Y1"})]`,"練習4: 非常停止を枝の中に入れた（回っていると止まらない）"],
 [3,`[R([C("X0"),C("X2",true),C("X3",true)],{t:"OUT",dev:"Y0"}),R([C("X1"),C("X2",true),C("Y0"),C("X3",true)],{t:"OUT",dev:"Y1"})]`,"練習4: 自己保持を消した"],
];
wrong.forEach(([i,p,nm])=>ok(!check(i,p), nm+" が落ちる"));
check(0,`[${S("X0","Y0",nb("X2"))},${S("X1","Y1",nb("X2"))}]`);
ok(/ショート/.test($("verdict").textContent),"練習1: インターロックなしは「ショートしました」と出る");

console.log("【C】別の組み方でも、動きが同じなら正解");
ok(check(0,`[R([PAR([C("X0"),C("Y1",true)],[C("Y0")]),C("X2",true)],{t:"OUT",dev:"Y0"}),R([PAR([C("X1"),C("Y0",true)],[C("Y1")]),C("X2",true)],{t:"OUT",dev:"Y1"})]`),
   "練習1: 相手の b接点 をボタンの枝に入れても正解（入口でふさいでいる）");
ok(check(0,`[${S("X0","Y0",[nb("Y1"),nb("X2")].join())},${S("X1","Y1",[nb("Y0"),nb("X2")].join())}]`),"練習1: 直列の順番を入れかえても正解");
ok(check(3,`[${S("X0","Y0",[nb("X2"),nb("X3")].join())},${S("X1","Y1",[nb("X2"),na("Y0")].join())}]`),"練習4: 非常停止を1行目だけに入れても正解（コンベア2 はコンベア1 の接点で止まる）");

console.log("【D】機械の動き（教材のコードとは別に数えた値と突き合わせる）");
{ // モーター：正転 15度/スキャン、逆転 −15度。2つ同時に入るとブレーカーが切れ、戻すまで回らない
  const r=JSON.parse(w.eval(`(()=>{const M=MACHINES.motor,st=M.init(),p=newPLC();
    p.Y["0"]=true;for(let i=0;i<4;i++)M.act(st,p);const a1=st.ang;
    p.Y["0"]=false;p.Y["1"]=true;for(let i=0;i<6;i++)M.act(st,p);const a2=st.ang;
    p.Y["0"]=true;M.act(st,p);const sh=st.short,tr=st.trip;
    p.Y["0"]=false;for(let i=0;i<5;i++)M.act(st,p);
    return JSON.stringify({a1,a2,sh,tr,a3:st.ang,trip2:st.trip,sh2:st.short});})()`));
  ok(r.a1===60,"正転 4スキャンで 60度（実際 "+r.a1+"）");
  ok(r.a2===330,"逆転 6スキャンで 60−90＝−30＝330度（実際 "+r.a2+"）");
  ok(r.sh&&r.tr,"正転と逆転が同時に入るとショートし、ブレーカーが切れる");
  ok(r.trip2&&!r.sh2&&r.a3===330,"ブレーカーが切れたあとは、逆転だけになっても回らない");
}
{ // 2台のコンベア：速さ 0.02/スキャン。0.5 の箱は 17 スキャンで 0.84（つなぎ目）。コンベア1 が止まっていると 8 スキャンでつまる
  const r=JSON.parse(w.eval(`(()=>{const M=MACHINES.line,st=M.init(),p=newPLC();p.Y["1"]=true;let at=-1,jam=-1;
    for(let i=0;i<60;i++){M.act(st,p,M.spd);if(at<0&&Math.max(...st.boxes)>=0.84)at=i;if(jam<0&&st.jam)jam=i;}
    return JSON.stringify({at,jam,front:Math.max(...st.boxes)});})()`));
  ok(r.at===16,"先頭の箱は 17 スキャン目でつなぎ目に着く（実際 "+(r.at+1)+"）");
  ok(r.jam-r.at===8,"そこから 8 スキャンでつまる（実際 "+(r.jam-r.at)+"）");
  ok(Math.abs(r.front-0.84)<1e-9,"つまった箱はつなぎ目から先へ進まない（"+r.front+"）");
  const done=w.eval(`(()=>{const M=MACHINES.line,st=M.init(),p=newPLC();p.Y["0"]=true;p.Y["1"]=true;let j=false;
    for(let i=0;i<200;i++){M.act(st,p,M.spd);if(st.jam)j=true;}return JSON.stringify({done:st.done,j});})()`);
  const dd=JSON.parse(done);
  // 0.5→1.84 は 67 スキャン、0→1.84 は 92 スキャン。入口があいて 30 スキャンで次の箱（0.3 をこえるのは 15 スキャン目）
  ok(dd.done>=3&&!dd.j,"両方回せば、つまらずに箱が流れる（200スキャンで "+dd.done+" 個）");
  for(const i of [2,3]){
    const j=w.eval(`(()=>{const l=LESSONS[${i}],M=MACHINES[l.machine],st=M.init(),p=newPLC();let jam=false;
      for(let k=0;k<l.len;k++){M.io.filter(x=>x.role==="btn"||x.role==="estop").forEach(x=>{p.X[x.dev.slice(1)]=l.press.some(e=>e.d===x.dev&&k>=e.a&&k<e.a+(e.n||4));});
        scanOnce(p,clone(l.ref),null);M.act(st,p,M.spd);if(st.jam)jam=true;}return jam;})()`);
    ok(!j,`練習${i+1}: お手本では一度もつまらない`);
  }
  const j0=w.eval(`(()=>{const l=LESSONS[2],M=MACHINES.line,st=M.init(),p=newPLC();let jam=false;
      for(let k=0;k<l.len;k++){M.io.filter(x=>x.role==="btn").forEach(x=>{p.X[x.dev.slice(1)]=l.press.some(e=>e.d===x.dev&&k>=e.a&&k<e.a+(e.n||4));});
        scanOnce(p,clone(l.start),null);M.act(st,p,M.spd);if(st.jam)jam=true;}return jam;})()`);
  ok(j0,"練習3: 初期の回路では箱がつまる（確かめの押し方で）");
}

console.log("【E】操作盤");
w.eval("idx=0;load();prog=clone(L().ref);drawLadder();");
ok($("mach").innerHTML.length>200,"機械の絵が描画される");
ok(d.querySelectorAll("#xrow .xbtn[data-x]").length===3,"押すボタンが3つ出る");
ok(!!$("comboBtn"),"「正転と逆転を同時に押す」ボタンがある");
ok(d.querySelectorAll("#yrow .ylamp").length===2,"出力が2つ出る");
$("comboBtn").click();
ok(w.eval("running&&plc.X['0']&&plc.X['1']"),"同時押しで2つとも押され、動き出す");
w.eval("stop();resetBtn.click();idx=0;load();");   // 初期（インターロックなし）で同時押し → ショート
w.eval(`(()=>{plc.X["0"]=true;plc.X["1"]=true;mach.sense(mstate,plc);scanOnce(plc,prog,null);mach.act(mstate,plc,mach.spd);drawDev();})()`);
ok(w.eval("mstate.trip") && /ショート/.test($("mach").textContent),"インターロックなしで同時押しすると、機械の絵に「ショート」が出る");
$("resetBtn").click();
ok(!w.eval("mstate.trip"),"「機械を戻す」でブレーカーが戻る");
w.eval("idx=3;load();");
ok(d.querySelectorAll("#xrow .estop").length===1 && !$("comboBtn"),"練習4は非常停止が出て、同時押しは出ない");
d.querySelector("#xrow .estop").click();
ok(w.eval("plc.X['3']===true&&running"),"非常停止を押すと押されたままになる");
w.eval("stop()"); d.querySelector("#xrow .estop").click();
ok(w.eval("plc.X['3']===false"),"もう一度押すと戻る");
w.eval("stop()");
w.eval("idx=2;load();");
ok(d.querySelectorAll("#xrow .estop").length===0,"練習3には非常停止は出ない");
ok(d.querySelectorAll("#pal .pbtn").length===6,"部品箱に入力3つの「通る・切れる」が出る");
w.eval("idx=1;load();"); $("hintBtn").click();
ok($("hintbox").innerHTML.includes("ヒント1"),"ヒントが段階表示される");
ok($("scanbar").textContent.includes(w.eval("VER")),"版が画面に出る");
{ const c=d.body.cloneNode(true); c.querySelectorAll("script").forEach(x=>x.remove());
  const m=c.textContent.match(/RUN|STOP|MONITOR|INPUT|OUTPUT|PROGRAM|MACHINE|SCAN|コンベア練習盤|到着センサ/);
  ok(!m,"画面に英語の見出しや、コンベア練習盤の言葉が残っていない"+(m?"　→ "+m[0]:"")); }
ok(/<meta name="color-scheme" content="light">/.test(SRC),"ライトモード固定");
ok(!/fonts\.googleapis|<link[^>]+stylesheet|<script[^>]+src=/.test(SRC),"外から何も読まない");
ok(!/tutDraw|TUT\[/.test(SRC.split("<script>")[1]||""),"手引きのコードは残っていない");

ok(usedModal.length===0,"confirm / alert を使っていない"+(usedModal.length?"　→ "+usedModal.join(" / "):""));
w.eval("stop()");
console.log("\n"+(fail?("不合格 "+fail+" 件"):"すべて合格"));
console.log("実行時エラー: "+(errs.length?[...new Set(errs)].join("\n"):"なし"));
process.exit(fail||errs.length?1:0);
