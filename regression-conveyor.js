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
const judge=()=>$("verdict").className.includes("ok");
const check=(i,p)=>{ w.eval(`idx=${i};load();`+(p?`prog=${p};`:"")); $("checkBtn").click(); return judge(); };

console.log("【A】全練習 お手本=正解 / 初期=未完成 / 半分回路=未完成");
const n=w.eval("LESSONS.length");
ok(n===6,"練習5問＋自由制作の6件");
for(let i=0;i<n;i++){
  if(w.eval(`!!LESSONS[${i}].free`))continue;
  const nm=w.eval(`LESSONS[${i}].name`);
  ok(check(i,"clone(L().ref)"), `${nm}: お手本が正解`);
  ok(!check(i), `${nm}: 初期は未完成`);
  if(w.eval(`!!LESSONS[${i}].halfway`)) ok(!check(i,"clone(L().halfway)"), `${nm}: 半分回路は未完成`);
  ok(w.eval(`LESSONS[${i}].hints.length>=2`), `${nm}: ヒントが2段以上ある`);
}

console.log("【B】典型的な誤答が落ちる");
const HOLD='R([PAR([C("X0")],[C("Y0")]),C("X1",true),C("X2",true)],{t:"OUT",dev:"Y0"})';
const LAMP='R([C("X2")],{t:"OUT",dev:"Y1"})';
const wrong=[
 [0,'[R([PAR([C("X0")],[C("Y0")])],{t:"OUT",dev:"Y0"})]',"練習1: 自己保持にした（はなしても止まらない）"],
 [0,'[R([PAR([C("X0")],[C("X1")])],{t:"OUT",dev:"Y0"})]',"練習1: 停止ボタンでも回る"],
 [0,'[R([C("X0",true)],{t:"OUT",dev:"Y0"})]',"練習1: b接点にした"],
 [1,'[R([C("X0"),C("X1",true)],{t:"OUT",dev:"Y0"})]',"練習2: 自己保持なし"],
 [1,'[R([PAR([C("X0")],[C("Y0")]),C("X1")],{t:"OUT",dev:"Y0"})]',"練習2: 停止を a接点 にした"],
 [1,'[R([PAR([C("X0"),C("X1",true)],[C("Y0")])],{t:"OUT",dev:"Y0"})]',"練習2: 停止を並列の枝の中に入れた（止まらない）"],
 [2,'[R([C("X0"),C("X1",true),C("X2",true)],{t:"OUT",dev:"Y0"}),'+LAMP+']',"練習3: 自己保持なし"],
 [2,'[R([PAR([C("X0")],[C("Y0")]),C("X2",true)],{t:"OUT",dev:"Y0"}),'+LAMP+']',"練習3: 停止ボタンなし"],
 [2,'[R([PAR([C("X0")],[C("Y0")]),C("X1",true),C("X2")],{t:"OUT",dev:"Y0"}),'+LAMP+']',"練習3: センサを a接点 にした"],
 [2,'['+HOLD+',R([C("Y0")],{t:"OUT",dev:"Y1"})]',"練習3: ランプを運転中にした"],
 [2,'['+HOLD+']',"練習3: ランプなし"],
 [3,'['+HOLD+','+LAMP+',R([C("X2")],{t:"OUT",dev:"Y2"})]',"練習4: タイマなしですぐ鳴る"],
 [3,'['+HOLD+','+LAMP+',R([C("X2")],{t:"TON",dev:"T0",k:30}),R([C("T0")],{t:"OUT",dev:"Y2"})]',"練習4: 3秒にした（鳴る前に箱が取られる）"],
 [3,'['+HOLD+','+LAMP+',R([C("X2")],{t:"TON",dev:"T0",k:5}),R([C("T0")],{t:"OUT",dev:"Y2"})]',"練習4: 0.5秒にした"],
 [3,'['+HOLD+','+LAMP+',R([C("X0")],{t:"TON",dev:"T0",k:10}),R([C("T0")],{t:"OUT",dev:"Y2"})]',"練習4: タイマを運転ボタンで動かした"],
 [4,'[R([PAR([C("X0")],[C("M0")])],{t:"OUT",dev:"M0"}),R([C("M0"),C("X2",true)],{t:"OUT",dev:"Y0"}),'+LAMP+']',"練習5: 停止ボタンなし"],
 [4,'[R([PAR([C("X0")],[C("M0")]),C("X1",true)],{t:"OUT",dev:"M0"}),R([C("M0"),C("X2",true)],{t:"OUT",dev:"Y0"})]',"練習5: ランプなし"],
 [4,'[R([PAR([C("X0")],[C("M0")]),C("X1",true),C("X2",true)],{t:"OUT",dev:"M0"}),R([C("M0")],{t:"OUT",dev:"Y0"}),'+LAMP+']',"練習5: 運転中のリレーをセンサで切った（1個で止まる）"],
];
wrong.forEach(([i,p,nm])=>ok(!check(i,p), nm+" が落ちる"));

console.log("【C】別の組み方でも、動きが同じなら正解");
ok(check(3,'['+HOLD+','+LAMP+',R([C("Y1")],{t:"TON",dev:"T0",k:10}),R([C("T0")],{t:"OUT",dev:"Y2"})]'),
   "練習4: タイマを到着ランプ Y1 で動かしても正解");
ok(check(2,'['+LAMP+',R([PAR([C("X0")],[C("Y0")]),C("X2",true),C("X1",true)],{t:"OUT",dev:"Y0"})]')===
   check(2,'['+LAMP+','+HOLD+']'), "練習3: 直列の順番を入れかえても結果は同じ");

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
w.eval("idx=1;load();prog=clone(L().ref);drawLadder();");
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
ok($("pop").classList.contains("show"),"そのまま編集が開く");
w.eval("closePop();");
$("runBtn").click(); ok(w.eval("running"),"「動かす」で動く"); $("runBtn").click(); ok(!w.eval("running"),"「止める」で止まる");
w.eval("idx=2;load();"); $("hintBtn").click();
ok($("hintbox").innerHTML.includes("ヒント1"),"ヒントが段階表示される");
ok(/版/.test($("scanbar").textContent) && $("scanbar").textContent.includes(w.eval("VER")),"版が画面に出る");
{ const c=d.body.cloneNode(true); c.querySelectorAll("script").forEach(x=>x.remove());
  const m=c.textContent.match(/RUN|STOP|MONITOR|INPUT|OUTPUT|PROGRAM|MACHINE|SCAN/);
  ok(!m,"画面に英語の見出しが残っていない"+(m?"　→ "+m[0]:"")); }
ok(/<meta name="color-scheme" content="light">/.test(fs.readFileSync(TARGET,"utf8")),"ライトモード固定");

ok(usedModal.length===0,"confirm / alert を使っていない"+(usedModal.length?"　→ "+usedModal.join(" / "):""));
w.eval("stop()");
console.log("\n"+(fail?("不合格 "+fail+" 件"):"すべて合格"));
console.log("実行時エラー: "+(errs.length?[...new Set(errs)].join("\n"):"なし"));
process.exit(fail||errs.length?1:0);
