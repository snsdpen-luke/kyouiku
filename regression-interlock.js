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
ok(n===11,"復習3問＋練習4問＋応用3問＋自由制作の11件");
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
 [0,`[R([PAR([C("X0")],[C("Y0")])],{t:"OUT",dev:"Y0"})]`,"復習1: 自己保持にした（はなしても止まらない）"],
 [0,`[R([C("X1")],{t:"OUT",dev:"Y0"})]`,"復習1: 逆転ボタンで正転する"],
 [0,`[R([C("X0")],{t:"OUT",dev:"Y1"})]`,"復習1: 逆転の接触器をえらんだ"],
 [1,`[R([C("X0"),C("X2",true)],{t:"OUT",dev:"Y0"})]`,"復習2: 自己保持なし"],
 [1,`[R([PAR([C("X0"),C("X2",true)],[C("Y0")])],{t:"OUT",dev:"Y0"})]`,"復習2: 停止を枝の中に入れた（止まらない）"],
 [1,`[${S("X0","Y0",na("X2"))}]`,"復習2: 停止を a接点 にした"],
 [2,`[${S("X0","Y0",nb("X2"))},${S("X1","Y0",nb("X2"))}]`,"復習3: 2行目のコイルを Y0 のままにした"],
 [2,`[${S("X0","Y0",nb("X2"))},R([PAR([C("X1")],[C("Y0")]),C("X2",true)],{t:"OUT",dev:"Y1"})]`,"復習3: 並列を Y0 の接点にした"],
 [3,`[${S("X0","Y0",nb("X2"))},${S("X1","Y1",nb("X2"))}]`,"練習1: インターロックなし（ショートする）"],
 [3,`[${S("X0","Y0",[nb("X2"),na("Y1")].join())},${S("X1","Y1",[nb("X2"),na("Y0")].join())}]`,"練習1: 相手の接点を a接点 にした（回らない）"],
 [3,`[${S("X0","Y0",nb("Y1"))},${S("X1","Y1",nb("Y0"))}]`,"練習1: 停止ボタンを消した"],
 [3,`[${S("X0","Y0",[nb("X2"),nb("Y0")].join())},${S("X1","Y1",[nb("X2"),nb("Y1")].join())}]`,"練習1: 自分の b接点 を入れた"],
 [4,`[R([PAR([C("X0"),C("X1",true)],[C("Y0")]),C("X2",true),C("Y1",true)],{t:"OUT",dev:"Y0"}),R([PAR([C("X1"),C("X0",true)],[C("Y1")]),C("X2",true),C("Y0",true)],{t:"OUT",dev:"Y1"})]`,"練習2: ボタンの b接点 を枝の中に入れた（切りかわらない）"],
 [4,`[${S("X0","Y0",[nb("X2"),nb("Y1"),nb("X0")].join())},${S("X1","Y1",[nb("X2"),nb("Y0"),nb("X1")].join())}]`,"練習2: 自分のボタンの b接点 を入れた"],
 [5,`[${S("X0","Y0",nb("X2"))},${S("X1","Y1",[nb("X2"),nb("Y0")].join())}]`,"練習3: コンベア1 を b接点 にした"],
 [5,`[${S("X0","Y0",[nb("X2"),na("Y1")].join())},${S("X1","Y1",nb("X2"))}]`,"練習3: 条件を逆の行に入れた"],
 [5,`[${S("X0","Y0",nb("X2"))},R([C("X1"),C("Y0"),C("X2",true)],{t:"OUT",dev:"Y1"})]`,"練習3: コンベア2 の自己保持を消した"],
 [6,`[${S("X0","Y0",[nb("X2"),na("X3")].join())},${S("X1","Y1",[nb("X2"),na("Y0"),na("X3")].join())}]`,"練習4: 非常停止を a接点 にした"],
 [6,`[R([PAR([C("X0"),C("X3",true)],[C("Y0")]),C("X2",true)],{t:"OUT",dev:"Y0"}),R([PAR([C("X1"),C("X3",true)],[C("Y1")]),C("X2",true),C("Y0")],{t:"OUT",dev:"Y1"})]`,"練習4: 非常停止を枝の中に入れた（回っていると止まらない）"],
 [6,`[R([C("X0"),C("X2",true),C("X3",true)],{t:"OUT",dev:"Y0"}),R([C("X1"),C("X2",true),C("Y0"),C("X3",true)],{t:"OUT",dev:"Y1"})]`,"練習4: 自己保持を消した"],
 [7,`[R([PAR([C("X0"),C("X1",true)],[C("Y0")]),C("X2",true)],{t:"OUT",dev:"Y0"}),R([PAR([C("X1")],[C("Y0")])],{t:"OUT",dev:"Y1"})]`,"応用1: ドアを枝の中に入れた（加熱中に開けると止まらない）"],
 [7,`[${S("X0","Y0",[nb("X2"),na("X1")].join())},R([PAR([C("X1")],[C("Y0")])],{t:"OUT",dev:"Y1"})]`,"応用1: ドアを a接点 にした"],
 [7,`[R([C("X0"),C("X2",true),C("X1",true)],{t:"OUT",dev:"Y0"}),R([PAR([C("X1")],[C("Y0")])],{t:"OUT",dev:"Y1"})]`,"応用1: 自己保持なし"],
 [7,`[${S("X0","Y0",[nb("X2"),nb("X1")].join())},R([C("Y0")],{t:"OUT",dev:"Y1"})]`,"応用1: ランプが加熱中だけ"],
 [8,`[R([PAR([C("X0")],[C("X1")]),C("X2",true)],{t:"OUT",dev:"Y0"})]`,"応用2: 左右を並列にした（片手で動く）"],
 [8,`[R([PAR([C("X0"),C("X1")],[C("Y0")]),C("X2",true)],{t:"OUT",dev:"Y0"})]`,"応用2: 自己保持にした（はなしても下りる）"],
 [8,`[R([C("X0"),C("X1"),C("X2")],{t:"OUT",dev:"Y0"})]`,"応用2: 光線センサを a接点 にした"],
 [9,`[R([C("X0")],{t:"OUT",dev:"Y0"}),R([C("X1",true)],{t:"OUT",dev:"Y1"})]`,"応用3: 遮断機センサを b接点 にした"],
 [9,`[R([C("X1")],{t:"OUT",dev:"Y0"}),R([C("X1")],{t:"OUT",dev:"Y1"})]`,"応用3: 遮断機を下ろす条件をまちがえた（下りない）"],
 [9,`[R([C("X0")],{t:"OUT",dev:"Y0"})]`,"応用3: 信号の行がない（電車が来ない）"],
];
wrong.forEach(([i,p,nm])=>ok(!check(i,p), nm+" が落ちる"));
check(3,`[${S("X0","Y0",nb("X2"))},${S("X1","Y1",nb("X2"))}]`);
ok(/ショート/.test($("verdict").textContent),"練習1: インターロックなしは「ショートしました」と出る");
check(3,"clone(L().halfway)"); ok(/止めずに反対へ切りかわりました/.test($("verdict").textContent),"練習1: 片方の行だけのインターロックは「止めずに反対へ切りかわりました」と出る");
{ const r=JSON.parse(w.eval(`(()=>{idx=3;const M=MACHINES.motor,st=M.init(),p=newPLC();p.Y["1"]=true;M.act(st,p);p.Y["0"]=true;p.Y["1"]=false;M.act(st,p);
    return JSON.stringify({nd:st.noDirect,trip:st.trip,dir:st.direct});})()`));
  ok(r.nd&&r.trip&&r.dir,"練習1: 逆転中に正転へ直接切りかわると、ブレーカーが切れる"); }
{ const r=JSON.parse(w.eval(`(()=>{idx=4;const M=MACHINES.motor,st=M.init(),p=newPLC();p.Y["1"]=true;M.act(st,p);p.Y["0"]=true;p.Y["1"]=false;M.act(st,p);
    return JSON.stringify({nd:st.noDirect,trip:st.trip});})()`));
  ok(!r.nd&&!r.trip,"練習2: 直接切りかえは正しい動き（ボタンの二重インターロック）なので、ショートにしない"); }
check(7,"clone(L().demo)"); ok(/マイクロ波/.test($("verdict").textContent),"応用1: 初期の回路は「マイクロ波がもれました」と出る");
check(8,"clone(L().demo)"); ok(/片手/.test($("verdict").textContent),"応用2: 初期の回路は「片手」と出る");
check(8,"clone(L().halfway)"); ok(/手がはさまれる/.test($("verdict").textContent),"応用2: 光線センサなしは「手がはさまれる」と出る");
check(9,"clone(L().demo)"); ok(/遮断機が下りる前/.test($("verdict").textContent),"応用3: 初期の回路は「遮断機が下りる前に」と出る");

console.log("【C】別の組み方でも、動きが同じなら正解");
ok(check(3,`[R([PAR([C("X0"),C("Y1",true)],[C("Y0")]),C("X2",true)],{t:"OUT",dev:"Y0"}),R([PAR([C("X1"),C("Y0",true)],[C("Y1")]),C("X2",true)],{t:"OUT",dev:"Y1"})]`),
   "練習1: 相手の b接点 をボタンの枝に入れても正解（入口でふさいでいる）");
ok(check(3,`[${S("X0","Y0",[nb("Y1"),nb("X2")].join())},${S("X1","Y1",[nb("Y0"),nb("X2")].join())}]`),"練習1: 直列の順番を入れかえても正解");
ok(check(6,`[${S("X0","Y0",[nb("X2"),nb("X3")].join())},${S("X1","Y1",[nb("X2"),na("Y0")].join())}]`),"練習4: 非常停止を1行目だけに入れても正解（コンベア2 はコンベア1 の接点で止まる）");
ok(check(9,`[R([C("X0")],{t:"OUT",dev:"Y0"}),R([C("X0"),C("X1")],{t:"OUT",dev:"Y1"})]`),"応用3: 信号を X0 と X1 の直列にしても正解");
ok(check(8,`[R([C("X2",true),C("X1"),C("X0")],{t:"OUT",dev:"Y0"})]`),"応用2: 直列の順番を入れかえても正解");

console.log("【D】機械の動き（教材のコードとは別に数えた値と突き合わせる）");
{ // モーター：正転 15度/スキャン、逆転 −15度。2つ同時に入るとブレーカーが切れ、戻すまで回らない
  const r=JSON.parse(w.eval(`(()=>{const M=MACHINES.motor,st=M.init(),p=newPLC();st.noDirect=false;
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
  for(const i of [5,6]){
    const j=w.eval(`(()=>{const l=LESSONS[${i}],M=MACHINES[l.machine],st=M.init(),p=newPLC();let jam=false;
      for(let k=0;k<l.len;k++){M.io.filter(x=>x.role==="btn"||x.role==="estop").forEach(x=>{p.X[x.dev.slice(1)]=l.press.some(e=>e.d===x.dev&&k>=e.a&&k<e.a+(e.n||4));});
        scanOnce(p,clone(l.ref),null);M.act(st,p,M.spd);if(st.jam)jam=true;}return jam;})()`);
    ok(!j,`練習${i-2}: お手本では一度もつまらない`);
  }
  const j0=w.eval(`(()=>{const l=LESSONS[5],M=MACHINES.line,st=M.init(),p=newPLC();let jam=false;
      for(let k=0;k<l.len;k++){M.io.filter(x=>x.role==="btn").forEach(x=>{p.X[x.dev.slice(1)]=l.press.some(e=>e.d===x.dev&&k>=e.a&&k<e.a+(e.n||4));});
        scanOnce(p,clone(l.demo),null);M.act(st,p,M.spd);if(st.jam)jam=true;}return jam;})()`);
  ok(j0,"練習3: 初期の回路では箱がつまる（確かめの押し方で）");
}

{ // 踏切：遮断機は 1スキャンに 1/60。電車は 0.01 ずつ。お手本では信号の手前（40）で待ち、遮断機が下りきってから進む
  const r=JSON.parse(w.eval(`(()=>{const l=LESSONS[9],M=MACHINES.fumikiri,st=M.init(),p=newPLC();let wait=0,bad=false,maxf=0,minBarIn=99;
    for(let k=0;k<l.len;k++){M.sense(st,p);scanOnce(p,clone(l.ref),null);const f0=st.f;M.act(st,p);if(f0===40&&st.f===40)wait++;if(st.bad)bad=true;
      if(st.f!==null&&st.f>=45&&st.f-35<=60)minBarIn=Math.min(minBarIn,st.bar);}
    return JSON.stringify({wait,bad,trains:st.trains,minBarIn});})()`));
  // 接近センサは f=2 で入る（f=-10 から 12 スキャン目）。遮断機は 60 スキャンで下りきる。電車は f=40 まで 38 スキャン → 約 22 スキャン待つ
  ok(r.wait>=40&&r.wait<=48,"踏切: お手本では電車2本とも、信号で約1秒ずつ待つ（合わせて "+r.wait+" スキャン）");
  ok(!r.bad&&r.minBarIn===60,"踏切: お手本では、電車が踏切にいる間ずっと遮断機が下りきっている");
  ok(r.trains>=1,"踏切: 電車が通りすぎる（"+r.trains+" 本）");
  const p2=JSON.parse(w.eval(`(()=>{const M=MACHINES.press,st=M.init(),p=newPLC();p.X["0"]=true;p.X["1"]=true;p.Y["0"]=true;let n=0;
    while(st.ram<1&&n<50){M.act(st,p,M.spd);n++;}return JSON.stringify({n,parts:st.parts});})()`));
  ok(p2.n===17&&p2.parts===1,"プレス: 0.06 ずつ 17 スキャンで下まで下り、部品が1個できる（"+p2.n+"）");
  const o=w.eval(`(()=>{const M=MACHINES.oven,st=M.init(),p=newPLC();p.Y["0"]=true;for(let i=0;i<40;i++)M.act(st,p);return st.temp;})()`);
  ok(o===40,"電子レンジ: 加熱 40 スキャンで 20℃ → 40℃（"+o+"）");
}

console.log("【H】ヒントとお手本");
w.eval("idx=3;load();");
ok($("ansBtn").style.display==="none","お手本のボタンは出ない");
ok($("checkBtn").textContent==="答え合わせをする","ボタンの名前は「答え合わせをする」");
{ const tot=w.eval("hintTotal(L())");
  ok(tot===5,"練習1のヒントは5段（行の形 → 接点を左から1つずつ → 答え）（"+tot+"）");
  $("hintBtn").click();
  ok($("hintbox").querySelectorAll(".el.hid").length===8 && $("hintbox").querySelectorAll(".coil").length===2,"ヒント1は、右はしだけ見えて接点は全部「？」");
  ok(w.eval("prog.length===0"),"ヒントを見ても、自分のラダー図は変わらない");
  $("hintBtn").click();
  ok($("hintbox").querySelectorAll(".el.hid").length===6,"ヒント2で各行の接点が1つずつ見える");
  $("hintBtn").click(); $("hintBtn").click(); $("hintBtn").click();
  ok($("hintbox").querySelectorAll(".el.hid").length===0 && /答え/.test($("hintbox").textContent),"最後のヒントで答えの全部が見える");
  ok(d.querySelectorAll("#ladder .el").length===0,"ヒントの図は自分のラダー図に入らない（押しても組めない）");
}
console.log("【W】起きたら危ない動きは警告が出る");
const warnOf=(i,p,script)=>w.eval(`(()=>{idx=${i};load();prog=${p};const l=L(),M=MACHINES[l.machine],st=M.init(),pp=newPLC();const S=${script};
  for(let k=0;k<S.len;k++){M.io.filter(x=>x.role!=="out"&&x.role!=="sens").forEach(x=>{pp.X[x.dev.slice(1)]=S.press.some(e=>e.d===x.dev&&k>=e.a&&k<e.a+(e.n||4));});
    M.sense(st,pp);scanOnce(pp,prog,null);M.act(st,pp,M.spd);const d=M.danger&&M.danger(st,pp);if(d)return d.t;}return "";})()`);
ok(/勝手|押していないのに動き出し/.test(warnOf(6,`[${S("X0","Y0",nb("X2"))},${S("X1","Y1",[nb("X2"),na("Y0")].join())}]`,'{len:200,press:[{d:"X0",a:5},{d:"X1",a:20},{d:"X3",a:40,n:30},{d:"X0",a:50},{d:"X1",a:55}]}'))
   ||/非常停止中/.test(warnOf(6,`[${S("X0","Y0",nb("X2"))},${S("X1","Y1",[nb("X2"),na("Y0")].join())}]`,'{len:200,press:[{d:"X0",a:5},{d:"X1",a:20},{d:"X3",a:40,n:30}]}')),"練習4: 非常停止を入れていないと「非常停止中なのに動いています」");
ok(/押していないのに動き出し/.test(warnOf(6,`[R([C("X3",true)],{t:"OUT",dev:"Y0"})]`,'{len:80,press:[{d:"X3",a:5,n:20}]}')),"練習4: 非常停止を戻したら勝手に動く回路は「押していないのに動き出しました」");
ok(/つまりました/.test(warnOf(5,`[${S("X0","Y0",nb("X2"))},${S("X1","Y1",nb("X2"))}]`,'{len:80,press:[{d:"X1",a:5}]}')),"練習3: コンベア2だけ回すと「箱がつまりました」");
ok(/スタートを押していないのに加熱/.test(warnOf(7,`[R([C("X1",true)],{t:"OUT",dev:"Y0"})]`,'{len:80,press:[{d:"X1",a:5,n:20}]}')),"応用1: ドアを閉めたら勝手に加熱する回路は警告");
ok(/押していないのに回り出し/.test(warnOf(0,`[R([C("X0",true)],{t:"OUT",dev:"Y0"})]`,'{len:20,press:[]}')),"復習1: ボタンを押していないのに回る回路は警告");
for(let i=0;i<10;i++){ const r=w.eval(`(()=>{idx=${i};load();const l=L(),M=MACHINES[l.machine],st=M.init(),p=newPLC();
    for(let k=0;k<l.len;k++){M.io.filter(x=>x.role!=="out"&&x.role!=="sens").forEach(x=>{p.X[x.dev.slice(1)]=l.press.some(e=>e.d===x.dev&&k>=e.a&&k<e.a+(e.n||4));});
      M.sense(st,p);scanOnce(p,clone(l.ref),null);M.act(st,p,M.spd);const d=M.danger&&M.danger(st,p);if(d)return d.t;}return "";})()`);
  ok(r==="",`${w.eval("LESSONS["+i+"].name")}: 正しい回路では警告が一度も出ない${r?"　→ "+r:""}`); }
console.log("【E0】一から組む");
w.eval("idx=0;load();");
ok(w.eval("prog.length===0") && /まだ何もありません/.test($("ladder").textContent),"復習1はラダー図が空っぽで、何をすればよいか出る");
ok($("steps").querySelector(".st.now").textContent.includes("部品箱"),"組み方の段は①から");
d.querySelector('#pal .pbtn[data-pd="X0"][data-pn="0"]').click();
ok($("steps").querySelector(".st.now").textContent.includes("点線"),"部品を持つと②になる");
$("rowSlot").click();
ok($("steps").querySelector(".st.now").textContent.includes("？"),"行ができると③（右はしをえらぶ）になる");
$("pal").querySelector('[data-cd="Y0"]').click();
ok($("steps").querySelector(".st.now").textContent.includes("動かして"),"右はしを決めると④になる");
$("checkBtn").click(); ok(judge(),"空っぽから組んだ回路が正解になる");
ok(d.querySelectorAll("#tabs .tabrow").length===3 && /復習/.test($("tabs").textContent),"課題のタブが「復習・インターロック・応用」の3段");

console.log("【E】操作盤");
w.eval("idx=3;load();prog=clone(L().ref);drawLadder();");
ok($("mach").innerHTML.length>200,"機械の絵が描画される");
ok(d.querySelectorAll("#xrow .xbtn[data-x]").length===3,"押すボタンが3つ出る");
ok(!!$("comboBtn"),"「正転と逆転を同時に押す」ボタンがある");
ok(d.querySelectorAll("#yrow .ylamp").length===2,"出力が2つ出る");
$("comboBtn").click();
ok(w.eval("running&&plc.X['0']&&plc.X['1']"),"同時押しで2つとも押され、動き出す");
w.eval("stop();resetBtn.click();idx=3;load();prog=clone(L().demo);");   // 初期（インターロックなし）で同時押し → ショート
w.eval(`(()=>{plc.X["0"]=true;plc.X["1"]=true;mach.sense(mstate,plc);scanOnce(plc,prog,null);mach.act(mstate,plc,mach.spd);drawDev();})()`);
ok(w.eval("mstate.trip") && /ショート/.test($("mach").textContent),"インターロックなしで同時押しすると、機械の絵に「ショート」が出る");
$("resetBtn").click();
ok(!w.eval("mstate.trip"),"「機械を戻す」でブレーカーが戻る");
w.eval("idx=6;load();");
ok(d.querySelectorAll("#xrow .estop").length===1 && !$("comboBtn"),"練習4は非常停止が出て、同時押しは出ない");
d.querySelector("#xrow .estop").click();
ok(w.eval("plc.X['3']===true&&running"),"非常停止を押すと押されたままになる");
w.eval("stop()"); d.querySelector("#xrow .estop").click();
ok(w.eval("plc.X['3']===false"),"もう一度押すと戻る");
w.eval("stop()");
w.eval("idx=7;load();");
ok(d.querySelectorAll("#xrow .estop.tog").length===1,"応用1: ドアは入れたままになるスイッチで出る");
d.querySelector("#xrow .estop.tog").click();
ok(w.eval("plc.X['1']===true") && /開いています/.test($("xrow").textContent),"ドアを押すと開いたままになる");
ok(/ドアが開くと電気が流れる/.test($("pal").textContent),"部品箱にドアが「ドアが開くと電気が流れる」で出る");
w.eval("stop();idx=8;load();");
const cb=$("comboBtn"); cb.onmousedown({preventDefault(){}});
ok(w.eval("plc.X['0']&&plc.X['1']&&running"),"応用2: 「両手で押す」を押している間は両方入る");
cb.onmouseup({preventDefault(){}});
w.eval("stop()");
w.eval("idx=9;load();");
ok(d.querySelectorAll("#xrow .xbtn").length===0&&d.querySelectorAll("#xrow .sens").length===2,"応用3: ボタンはなく、センサが2つ出る");
w.eval("idx=5;load();");
ok(d.querySelectorAll("#xrow .estop").length===0,"練習3には非常停止は出ない");
ok(d.querySelectorAll("#pal .pbtn").length===18,"部品箱に全部の部品（入力3・出力2・リレー2・タイマ2）が、はじめから2つずつ出る");
ok(/X0を押すと電気が流れる/.test($("pal").textContent)&&/Y0が入ると電気が切れる/.test($("pal").textContent),"部品に「X0を押すと電気が流れる」のような説明が出る");
w.eval("idx=4;load();"); $("hintBtn").click();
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
