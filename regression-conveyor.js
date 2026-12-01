/* コンベア練習盤 確認スクリプト（jsdom）
   使い方: node regression-conveyor.js コンベア練習盤.html
   見るもの：全練習で お手本＝正解／初期＝未完成／半分回路＝未完成、典型的な誤答が落ちる、
   別の組み方でも動きが同じなら正解、操作盤と編集の基本動作、confirm/alert を使っていない。 */
const {JSDOM,VirtualConsole}=require("jsdom");
const fs=require("fs");
const vc=new VirtualConsole(); vc.on("jsdomError",()=>{});
const TARGET=process.argv[2]||"コンベア練習盤.html";
console.log("対象: "+TARGET+"\n");
const dom=new JSDOM(fs.readFileSync(TARGET,"utf8"),
 {runScripts:"dangerously",pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document;
w.scrollTo=()=>{};
/* Classroom などのサンドボックスの実測に合わせる：confirm は即 false、alert は何も出さない。使ったら落とす */
const usedModal=[];
w.alert  =m=>{ usedModal.push("alert: "+m); };
w.confirm=m=>{ usedModal.push("confirm: "+m); return false; };
w.HTMLElement.prototype.scrollIntoView=function(){};
const $=id=>d.getElementById(id);
const errs=[]; w.onerror=(m,s,l,c,e)=>{errs.push((e&&e.stack||m).split("\n")[0]);return true;};
let fail=0;
const ok=(cond,msg)=>{ if(!cond){fail++;console.log("  ✗ "+msg);} else console.log("  ✓ "+msg); };
const yes2=()=>{ const b=$("okBtn"); if(b) b.click(); };
const judge=()=>$("verdict").className.includes("ok");
const check=(i,p)=>{ w.eval(`idx=${i};load();`+(p?`prog=${p};`:"")); $("checkBtn").click(); return judge(); };

console.log("【A】全練習 お手本=正解 / 初期=未完成 / 半分回路=未完成");
const n=w.eval("LESSONS.length");
ok(n===7,"はじめに＋練習5問＋自由制作の7件");
for(let i=0;i<n;i++){
  if(w.eval(`!!LESSONS[${i}].free`))continue;
  const nm=w.eval(`LESSONS[${i}].name`);
  ok(check(i,"clone(L().ref)"), `${nm}: お手本が正解`);
  ok(!check(i), `${nm}: 初期は未完成`);
  if(w.eval(`!!LESSONS[${i}].halfway`)) ok(!check(i,"clone(L().halfway)"), `${nm}: 半分回路は未完成`);
  if(!w.eval(`!!LESSONS[${i}].tut`)) ok(w.eval(`LESSONS[${i}].hints.length>=2`), `${nm}: ヒントが2段以上ある`);
}

console.log("【B】典型的な誤答が落ちる");
const HOLD='R([PAR([C("X0")],[C("Y0")]),C("X1",true),C("X2",true)],{t:"OUT",dev:"Y0"})';
const LAMP='R([C("X2")],{t:"OUT",dev:"Y1"})';
const wrong=[
 [0,'[R([PAR([C("X0")],[C("X1")]),C("X2",true)],{t:"OUT",dev:"Y0"}),'+LAMP+']',"はじめに: 停止ボタンでも回る"],
 [0,'[R([C("X0")],{t:"OUT",dev:"Y0"}),'+LAMP+']',"はじめに: センサの b接点 なし（箱が落ちる）"],
 [0,'[R([C("X0"),C("X2")],{t:"OUT",dev:"Y0"}),'+LAMP+']',"はじめに: センサが a接点 のまま"],
 [0,'[R([C("X0"),C("X2",true)],{t:"OUT",dev:"Y0"})]',"はじめに: ランプの行なし"],
 [0,'[R([PAR([C("X0")],[C("Y0")]),C("X2",true)],{t:"OUT",dev:"Y0"}),'+LAMP+']',"はじめに: 自己保持になっている"],
 [1,'[R([PAR([C("X0")],[C("Y0")])],{t:"OUT",dev:"Y0"})]',"練習1: 自己保持にした（はなしても止まらない）"],
 [1,'[R([PAR([C("X0")],[C("X1")])],{t:"OUT",dev:"Y0"})]',"練習1: 停止ボタンでも回る"],
 [1,'[R([C("X0",true)],{t:"OUT",dev:"Y0"})]',"練習1: b接点にした"],
 [2,'[R([C("X0"),C("X1",true)],{t:"OUT",dev:"Y0"})]',"練習2: 自己保持なし"],
 [2,'[R([PAR([C("X0")],[C("Y0")]),C("X1")],{t:"OUT",dev:"Y0"})]',"練習2: 停止を a接点 にした"],
 [2,'[R([PAR([C("X0"),C("X1",true)],[C("Y0")])],{t:"OUT",dev:"Y0"})]',"練習2: 停止を並列の枝の中に入れた（止まらない）"],
 [3,'[R([C("X0"),C("X1",true),C("X2",true)],{t:"OUT",dev:"Y0"}),'+LAMP+']',"練習3: 自己保持なし"],
 [3,'[R([PAR([C("X0")],[C("Y0")]),C("X2",true)],{t:"OUT",dev:"Y0"}),'+LAMP+']',"練習3: 停止ボタンなし"],
 [3,'[R([PAR([C("X0")],[C("Y0")]),C("X1",true),C("X2")],{t:"OUT",dev:"Y0"}),'+LAMP+']',"練習3: センサを a接点 にした"],
 [3,'['+HOLD+',R([C("Y0")],{t:"OUT",dev:"Y1"})]',"練習3: ランプを運転中にした"],
 [3,'['+HOLD+']',"練習3: ランプなし"],
 [4,'['+HOLD+','+LAMP+',R([C("X2")],{t:"OUT",dev:"Y2"})]',"練習4: タイマなしですぐ鳴る"],
 [4,'['+HOLD+','+LAMP+',R([C("X2")],{t:"TON",dev:"T0",k:30}),R([C("T0")],{t:"OUT",dev:"Y2"})]',"練習4: 3秒にした（鳴る前に箱が取られる）"],
 [4,'['+HOLD+','+LAMP+',R([C("X2")],{t:"TON",dev:"T0",k:5}),R([C("T0")],{t:"OUT",dev:"Y2"})]',"練習4: 0.5秒にした"],
 [4,'['+HOLD+','+LAMP+',R([C("X0")],{t:"TON",dev:"T0",k:10}),R([C("T0")],{t:"OUT",dev:"Y2"})]',"練習4: タイマを運転ボタンで動かした"],
 [5,'[R([PAR([C("X0")],[C("M0")])],{t:"OUT",dev:"M0"}),R([C("M0"),C("X2",true)],{t:"OUT",dev:"Y0"}),'+LAMP+']',"練習5: 停止ボタンなし"],
 [5,'[R([PAR([C("X0")],[C("M0")]),C("X1",true)],{t:"OUT",dev:"M0"}),R([C("M0"),C("X2",true)],{t:"OUT",dev:"Y0"})]',"練習5: ランプなし"],
 [5,'[R([PAR([C("X0")],[C("M0")]),C("X1",true),C("X2",true)],{t:"OUT",dev:"M0"}),R([C("M0")],{t:"OUT",dev:"Y0"}),'+LAMP+']',"練習5: 運転中のリレーをセンサで切った（1個で止まる）"],
];
wrong.forEach(([i,p,nm])=>ok(!check(i,p), nm+" が落ちる"));

console.log("【C】別の組み方でも、動きが同じなら正解");
ok(check(4,'['+HOLD+','+LAMP+',R([C("Y1")],{t:"TON",dev:"T0",k:10}),R([C("T0")],{t:"OUT",dev:"Y2"})]'),
   "練習4: タイマを到着ランプ Y1 で動かしても正解");
ok(check(3,'['+LAMP+',R([PAR([C("X0")],[C("Y0")]),C("X2",true),C("X1",true)],{t:"OUT",dev:"Y0"})]')===
   check(3,'['+LAMP+','+HOLD+']'), "練習3: 直列の順番を入れかえても結果は同じ");

console.log("【D】機械の動き（教材のコードとは別に数えた値と突き合わせる）");
{ // 速さ 0.012/スキャン。0→0.98 は 82 スキャン（0.012×82=0.984）。右端で止まって 40 スキャンで取られ、20 スキャンで次の箱
  const r=JSON.parse(w.eval(`(()=>{const M=MACHINES.conv,st=M.init(),p=newPLC();let arrive=-1,taken=-1,next=-1;
    for(let i=0;i<400;i++){M.sense(st,p);p.Y["0"]=!p.X["2"];M.act(st,p,M.spd);
      if(arrive<0&&st.pos>=0.98)arrive=i; if(taken<0&&st.taken===1)taken=i; if(taken>=0&&next<0&&st.pos===0)next=i;}
    return JSON.stringify({arrive,taken,next,fall:st.fall});})()`));
  ok(r.arrive===81,"箱は 82 スキャン目（約4.1秒）で右端に着く（実際 "+(r.arrive+1)+"）");
  ok(r.taken-r.arrive===40,"右端で止まって 40 スキャン（2秒）で取られる（実際 "+(r.taken-r.arrive)+"）");
  ok(r.next-r.taken===20,"取られて 20 スキャン（1秒）で次の箱（実際 "+(r.next-r.taken)+"）");
  ok(r.fall===0,"センサで止めていれば箱は落ちない");
  const f=w.eval(`(()=>{const M=MACHINES.conv,st=M.init(),p=newPLC();for(let i=0;i<120;i++){M.sense(st,p);p.Y["0"]=true;M.act(st,p,M.spd);}return st.fall;})()`);
  ok(f===1,"止めずに回し続けると箱が落ちる");
}

console.log("【E】操作盤と編集");
w.eval("idx=2;load();prog=clone(L().ref);drawLadder();");
ok($("machbox").style.display!=="none" && $("mach").innerHTML.length>200,"機械の絵が描画される");
ok(d.querySelectorAll("#xrow .xbtn").length===2,"押すボタンが2つ出る");
ok(d.querySelectorAll("#xrow .sens").length===1,"センサが押せない枠で出る");
ok(d.querySelectorAll("#yrow .ylamp").length===3,"出力が3つ出る");
ok(!w.eval("running"),"はじめは止まっている");
d.querySelector("#xrow .xbtn").click();
ok(w.eval("running"),"止まっていても、操作盤のボタンを押すと動き出す");
ok($("runBtn").textContent.includes("止める"),"動いている間は「止める」ボタンになる");
d.querySelector("#ladder .el").click();
ok(!w.eval("running"),"動いている間に接点を押すと止まる");
ok(!$("pop").classList.contains("show") && $("pal").textContent.includes("えらんだ部品"),"選ぶ画面は出ず、その部品にできることが下に出る");
w.eval("sel=null;drawLadder();");

console.log("【E2】組み方：部品をえらぶ → 置く場所を押す");
{ const P=()=>w.eval("JSON.stringify(prog)"), J=x=>w.eval("JSON.stringify("+x+")");
  const pb=(dv,neg)=>d.querySelector(`#pal .pbtn[data-pd="${dv}"][data-pn="${neg?1:0}"]`);
  w.eval("idx=6;load();");                                   // 自由に組む：X0 → Y0
  ok(d.querySelectorAll("#ladder .slot").length===0,"部品を持っていない間は、置く場所（点線）を出さない");
  ok(d.querySelectorAll("#pal .pbtn").length===20,"部品箱に全部の部品（ボタン・センサ・出力・リレー・タイマ）が「流れる・切れる」の2つずつ、はじめから出る");
  ok(/X0を押すと電気が流れる/.test($("pal").textContent)&&/X2が入ると電気が切れる/.test($("pal").textContent),"部品に「X0を押すと電気が流れる」のような説明が出る");
  ok(/運転/.test(d.querySelector("#ladder .el .dv").textContent),"ラダー図の接点に名前が出る");
  ok(d.querySelector("#ladder .el .cont .bar"),"接点の記号（┤├）は残っている");
  pb("X1",true).click();
  ok(w.eval("pick&&pick.dev==='X1'&&pick.neg"),"部品箱を押すと、その部品を持つ");
  ok(d.querySelectorAll("#ladder .ins.slot").length===2 && d.querySelectorAll("#ladder .pslot").length===1 && !!$("rowSlot"),"置ける場所が出る（横2・下1・新しい行1）");
  d.querySelector('#ladder .ins[data-ins="r0.1"]').click();
  ok(P()===J('[R([C("X0"),C("X1",true)],{t:"OUT",dev:"Y0"})]'),"「＋ここ」で、持っている部品が直列に入る（X0 のままにならない）");
  ok(w.eval("pick===null") && d.querySelectorAll("#ladder .slot").length===0,"置いたら手ばなし、点線は消える");
  ok(!!pb("Y0",false)&&!!pb("T1",true),"モータ・リレー・タイマも、はじめから出ている");
  pb("Y0",false).click(); d.querySelector('#ladder .pslot[data-par="r0.0"]').click();
  ok(P()===J('[R([PAR([C("X0")],[C("Y0")]),C("X1",true)],{t:"OUT",dev:"Y0"})]'),"「＋下に並べる」で並列になる");
  pb("M0",false).click(); d.querySelector('#ladder .pslot[data-par="r0.0"]').click();
  ok(w.eval("prog[0].elems[0].br.length===3"),"並列にもう1本、枝を足せる");
  // とりかえる・通る/切れる・消す
  d.querySelector('#ladder .el[data-path="r0.0.b2.0"]').click();
  pb("X2",true).click();
  ok(w.eval("prog[0].elems[0].br[2][0].dev==='X2'&&prog[0].elems[0].br[2][0].neg&&sel===null"),"置いた部品をえらんで部品箱を押すと、とりかわる");
  d.querySelector('#ladder .el[data-path="r0.0.b2.0"]').click(); $("pal").querySelector('[data-act="neg"]').click();
  ok(w.eval("!prog[0].elems[0].br[2][0].neg"),"「通る／切れる」を変えられる");
  $("pal").querySelector('[data-act="del"]').click();
  ok(w.eval("prog[0].elems[0].br.length===2"),"枝の部品を消すと、空の枝は残らない");
  d.querySelector('#ladder .el[data-path="r0.0.b1.0"]').click(); $("pal").querySelector('[data-act="del"]').click();
  ok(P()===J('[R([C("X0"),C("X1",true)],{t:"OUT",dev:"Y0"})]'),"枝が1本になったら並列をやめて、元の直列に戻る");
  d.querySelector('#ladder .el[data-path="r0.1"]').click(); $("pal").querySelector('[data-act="del"]').click();
  d.querySelector('#ladder .el[data-path="r0.0"]').click(); $("pal").querySelector('[data-act="del"]').click();
  ok(w.eval("prog[0].elems.length===1") && $("pop").classList.contains("show"),"行の最後の1つは消せず、理由を知らせる");
  w.eval("closePop();sel=null;drawLadder();");
  // 新しい行と右はしの部品
  pb("X2",false).click(); $("rowSlot").click();
  ok(w.eval("prog.length===2&&prog[1].elems[0].dev==='X2'&&prog[1].coil.dev==='?'"),"新しい行ができ、右はしは、えらぶまで空（？）");
  ok(w.eval("(()=>{const p=newPLC();p.X['2']=true;scanOnce(p,prog,null);return JSON.stringify(p.Y)+JSON.stringify(p.M);})()").indexOf("true")<0,"空（？）の行は何も動かさない");
  ok(w.eval("sel&&sel.path==='coil1'") && $("pal").textContent.includes("動かす物"),"そのまま右はしの部品を選ぶ所が出る");
  $("pal").querySelector('[data-cd="T0"]').click();
  ok(w.eval("prog[1].coil.t==='TON'&&prog[1].coil.k===10&&sel!==null"),"タイマをえらぶと 1.0 秒で入り、時間を決められる");
  $("pal").querySelector('[data-k="5"]').click();
  ok(w.eval("prog[1].coil.k===15") && /1\.5秒/.test($("pal").textContent),"＋で 0.5 秒ずつふえる");
  $("pal").querySelector('[data-cd="Y2"]').click();
  ok(w.eval("prog[1].coil.t==='OUT'&&prog[1].coil.dev==='Y2'&&prog[1].coil.k===undefined&&sel===null"),"出力をえらぶと決まって、とじる");
  d.querySelector('#ladder .coil[data-coil="1"]').click(); $("pal").querySelector('[data-act="delrow"]').click(); yes2();
  ok(w.eval("prog.length===1"),"「この行を消す」で行が消える");
  ok(d.querySelectorAll("#refladder .slot").length===0,"お手本の図には点線が出ない");
}
$("runBtn").click(); ok(w.eval("running"),"「動かす」で動く"); $("runBtn").click(); ok(!w.eval("running"),"「止める」で止まる");
w.eval("idx=3;load();"); $("hintBtn").click();
ok($("hintbox").innerHTML.includes("ヒント1"),"ヒントが段階表示される");
ok(/版/.test($("scanbar").textContent) && $("scanbar").textContent.includes(w.eval("VER")),"版が画面に出る");
{ const c=d.body.cloneNode(true); c.querySelectorAll("script").forEach(x=>x.remove());
  const m=c.textContent.match(/RUN|STOP|MONITOR|INPUT|OUTPUT|PROGRAM|MACHINE|SCAN/);
  ok(!m,"画面に英語の見出しが残っていない"+(m?"　→ "+m[0]:"")); }
ok(/<meta name="color-scheme" content="light">/.test(fs.readFileSync(TARGET,"utf8")),"ライトモード固定");


/* 【F】はじめに：黄色いわくの所だけを押し続けて、最後の手順まで行けるか（生徒と同じ進み方をする） */
(async()=>{
  console.log("【F】はじめに（使い方の手引き）");
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  w.eval("idx=0;load();");
  ok(d.body.classList.contains("tuton"),"はじめにを開くと手引きが出る");
  ok($("tut").textContent.includes("手順 1"),"手順1から始まる");
  ok(w.eval("TUT.every(t=>TP[t.pre])"),"どの手順にも「この手順の形」がある");
  ok(w.eval("TUT.every(t=>t.act&&t.act.length<=30)"),"どの手順にも、1行の「やること」がある");
  ok(w.eval("LESSONS.every(l=>l.free||(l.goal&&l.goal.length>=2))"),"どの練習にも「ゴール（こう動けばOK）」がある");
  ok(w.eval("!JSON.stringify(TUT).includes('X1')&&!JSON.stringify(clone(LESSONS[0].ref)).includes('X1')"),"はじめにの例題は停止ボタンを使わない");
  ok(!!$("tutTip")&&$("tut").querySelector(".tutdo"),"吹き出しと「やること」の行がある");
  ok(w.eval("JSON.stringify(TP.i())===JSON.stringify(clone(LESSONS[0].ref))"),"最後の形はお手本と同じ");
  ok(w.eval("JSON.stringify(TP.a())===JSON.stringify(clone(LESSONS[0].start))"),"最初の形は初期の回路と同じ");
  w.eval("window.__seen=[0]; {const td=tutDraw; tutDraw=function(){ td(); if(__seen[__seen.length-1]!==tutStep) __seen.push(tutStep); };}");
  const N=w.eval("TUT.length"); let guard=0, held=null, seen=new Set();
  const up=()=>{ if(held!==null){ const b=d.querySelector('#xrow .xbtn[data-x="'+held+'"]'); if(b&&b.onmouseup) b.onmouseup({preventDefault(){}}); held=null; } };
  while(w.eval("tutStep")<N-1 && guard++<400){
    const st=w.eval("tutStep"); seen.add(st);
    if($("tutNext")){ $("tutNext").click(); continue; }
    const el=d.querySelector(".tut-hi");
    if(!el){ await sleep(60); continue; }
    if(el.classList.contains("xbtn")){            // 押し続ける手順
      if(held===null){ held=el.dataset.x; el.onmousedown({preventDefault(){}}); }
      await sleep(120);
      if(w.eval("tutStep")!==st) up();
    }else{ up(); el.click(); await sleep(30); w.eval("tutTick()"); }
  }
  up();
  ok(w.eval("tutStep")===N-1,"黄色いわくだけを押して最後の手順まで進める（止まった手順: "+(w.eval("tutStep")+1)+"）");
  ok(w.eval("__seen.join(',')")===[...Array(N).keys()].join(","),"手順を1つも飛ばさず、順番どおりに出る（"+w.eval("__seen.join(',')")+"）");
  ok(w.eval("!!done[0]"),"途中の「できたか確かめる」で正解になる");
  ok(w.eval("JSON.stringify(prog)===JSON.stringify(clone(LESSONS[0].ref))"),"組み上がった回路がお手本と同じ");
  ok(d.querySelector(".tut-hi")===$("nx"),"最後は「次へ」を囲む");
  // 途中でこわしても「この手順の形に直す」で戻れる
  w.eval("tutStep=4;tutDraw();prog=[R([C('M1')],{t:'OUT',dev:'Y2'})];pick=null;drawLadder();");
  $("tutFix").click();
  ok(w.eval("JSON.stringify(prog)===JSON.stringify(TP.a())&&pick&&pick.dev==='X2'&&pick.neg"),"「この手順の形に直す」で、その手順の回路と、持っている部品に戻る");
  $("tutBack").click();
  ok(w.eval("tutStep")===3 && w.eval("JSON.stringify(prog)===JSON.stringify(TP.a())&&pick===null"),"「1つ戻る」で前の手順と回路に戻る");
  w.eval("idx=1;load();");
  ok(!d.body.classList.contains("tuton") && !d.querySelector(".tut-hi"),"練習1に移ると手引きは消える");
  { const css=fs.readFileSync(TARGET,"utf8").split("</style>")[0];
    ok(!/[\n{}]\s*#tut\{display:(grid|block)/.test(css),"手引きの箱は、はじめに以外では出ない（#tut を出す CSS は body.tuton つきだけ）"); }
  w.eval("idx=0;load();");
  ok(w.eval("tutStep")===0,"はじめにを開き直すと手順1に戻る");

  ok(usedModal.length===0,"confirm / alert を使っていない"+(usedModal.length?"　→ "+usedModal.join(" / "):""));
  w.eval("stop()");
  console.log("\n"+(fail?("不合格 "+fail+" 件"):"すべて合格"));
  console.log("実行時エラー: "+(errs.length?[...new Set(errs)].join("\n"):"なし"));
  process.exit(fail||errs.length?1:0);
  
})();
