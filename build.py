# -*- coding: utf-8 -*-
"""配布物を作る。本体（日本語名の .html）を、配る場所（<フォルダ>/index.html）へ写すだけ。

  python3 build.py                  下の表 PAGES の全部を作る
  python3 build.py <出力先.html>    ラダー工房の Artifact 用断片も作る

本体を直したら必ず走らせること。生成物を手で編集してはいけない。
新しい教材を足すときは、PAGES に1行足す（README の2つの表にも書く）。
"""
import io, os, sys, shutil

# (本体, 配る場所, メモ)。配る場所の URL は https://snsdpen-luke.github.io/kyouiku/<配る場所のフォルダ>/
PAGES = [
    ("ラダー工房v2.html",          "index.html",          "ラダー工房（トップ）"),
    ("進路シミュレーション.html",  "shinro/index.html",   "進路学習（高2）"),
    ("馬レース.html",              "uma/index.html",      "翔陽ダービー（文化祭の QR は /uma/）"),
    ("翔陽ミニマート.html",        "mart/index.html",     "翔陽ミニマート（文化祭の QR は /mart/。下の FREE にも写す）"),
    ("サンプラー.html",            "sampler/index.html",  "こえサンプラー（マイクを使うので https で配る）"),
    ("お化け屋敷サンプラー.html",  "obake/index.html",    "文化祭のお化け屋敷の音響"),
    ("メッセージが届くまで.html",  "network/index.html",  "TCP/IP。導入スライドの QR は /network/"),
    ("車の制御50.html",            "car/index.html",      "センサ当て。導入スライドの QR は /car/"),
    ("車輪速センサ1.html",         "wheel/index.html",    "車輪速センサ 第1時"),
    ("車輪速センサ2.html",         "wheel2/index.html",   "車輪速センサ 第2時"),
    ("距離センサ1.html",           "dist/index.html",     "距離センサ 第1時（超音波）"),
    ("距離センサ2.html",           "dist2/index.html",    "距離センサ 第2時（ミリ波レーダー）"),
    ("自動駐車.html",              "parking/index.html",  "自動駐車をつくろう"),
    ("駐車を学習する車.html",      "parking2/index.html", "駐車を学習する車（試作）"),
    ("自動運転への階段.html",      "parking3/index.html", "自動運転への階段"),
    ("複線図練習.html",            "fukusen/index.html",  "第二種電気工事士 技能試験の複線図"),
    ("速い遅いの正体.html",        "speed/index.html",    "通信速度・画質・ギガ"),
    ("電波はどこまで届くか.html",  "wifi/index.html",     "Wi-Fi・間取り・ルーターの置き方"),
    ("残高はどこにある.html",      "emoney/index.html",   "電子マネー①"),
    ("キャッシュレス商店.html",    "shop/index.html",     "電子マネー単元の経営ゲーム"),
    ("決済をえらぶ.html",          "emoney2/index.html",  "電子マネー②"),
    ("ふりかえり演習.html",        "review1/index.html",  "コンピュータシステム技術の復習演習"),
    ("小テスト第2回導入.html",     "review1/intro.html",  "小テスト第2回の前に映す導入スライド"),
    ("小テスト第2回解説.html",     "review1/kaisetsu.html", "道標：解説はふりかえり演習のメニュー「解説」へ移った"),
    ("サトシ・ナカモト事件ファイル.html", "bitcoin/index.html", "ブロックチェーン・マイニング"),
    ("技能筆記練習.html",          "ginou/index.html",    "技能試験 筆記トレーニング"),
    ("制御クイズ100.html",         "seigyo100/index.html", "電子計測制御の5択150問"),
    ("制御クイズ導入.html",        "seigyo100/intro.html", "制御クイズ100 の導入スライド"),
    ("テックリーダー調べ.html",    "leaders/index.html",  "時代をつくったテックリーダーの調べ学習ノート"),
    ("巨大なAmazon.html",          "amazon/index.html",   "テックリーダー：Amazonの本当の主役は？～AWS～（なぜ貸す・Netflix・データセンター・電気）"),
    ("巨大なAmazon導入.html",      "amazon/intro.html",   "Amazonの本当の主役は？の前に大画面に映す導入スライド"),
    ("止まらないデータセンター.html", "datacenter/index.html", "テックリーダー：データセンター編（分けて置く・PUE・冷やし方）"),
    ("孫正義と2つの賭け.html",      "son/index.html",      "テックリーダー：孫正義編（ADSL とネットの速さ・Arm の設計図）"),
    ("宇宙から届くネット.html",      "musk/index.html",     "テックリーダー：イーロン・マスク編（再使用ロケット・衛星の高さと遅延・Starlink）"),
    ("SNSとAIのしくみ.html",       "futari/index.html",   "テックリーダー第5回：きみのアプリは、どうできている？～SNS と AI～（大画面スライド14枚・おすすめAIになるワーク・アプリの4つの層を書くワーク）"),
    ("SNSとAIのしくみ.html",       "futari/sensei.html",  "テックリーダー第5回の先生用の確認ページ（全スライドの問いと答えの目安・ワークの見本・記述3問の模範解答）"),
    ("セキュリティ会社起業ゲーム.html", "kigyou/index.html", "コンピュータシステム技術：セキュリティ会社 起業ゲーム（大画面スライド・事件カード6枚・1人1社で共有スプレッドシートにいいね・ランキング）"),
    ("セキュリティ会社起業ゲーム.html", "kigyou/sensei.html", "セキュリティ会社 起業ゲームの先生用の確認ページ（進め方・信用ポイントのつけ方・事件ごとの答えの目安）"),
    ("お金と投資のシミュレーター.html", "okane/index.html", "コンピュータシステム技術：18歳からのお金と投資シミュレーター（最後の授業・2時間連続。家計・複利・手数料・分散・NISA／証券口座の乗っ取りと楽天証券の情報漏えい・守りの設定・始める順番）"),
    ("お金と投資のシミュレーター.html", "okane/sensei.html", "お金と投資シミュレーターの先生用の確認ページ（2時間の流れ・選ぶ12問の答え・記述6問の模範解答と採点の目安・出典）"),
    ("NISA実践編.html",            "okane/nisa/index.html", "コンピュータシステム技術：NISA実践編（1時間・お金と投資の続き。なぜインデックス→税金→NISAのしくみ→自分のNISAプランシミュ→いつから・始める順番・よくある失敗・守る。選ぶ5問・記述1問）"),
    ("3つの部品RLC.html",          "rlcintro/index.html", "電気回路α：導入。世界を変えた3つの部品 R・L・C（30分）"),
    ("コイルとコンデンサ.html",    "rlc/index.html",      "電気回路α：RLC回路から学ぶコイルとコンデンサ（30分の序論）"),
    ("コンデンサのしくみ.html",    "capacitor/index.html", "電気回路α：コンデンサ1回目。しくみと公式（タッチパネルの導入・電気力線・Q=CV・C=ε0εr A/l・W=½CV²）"),
    ("コンデンサの接続.html",      "capacitor2/index.html", "電気回路α：コンデンサ2回目。復習と小テスト10問、並列・直列の接続（合成静電容量）"),
    ("磁気の話.html",              "jiki/index.html",     "電気回路α：磁気の話（大画面に映すスライド16枚。コイルのつくりと役目・電磁力・フレミング左手・モーター。計算なし）"),
    ("磁気の話先生用.html",        "jiki/sensei.html",    "磁気の話の先生用の確認ページ（流れと時間・発問と答え・練習の答え・よくあるまちがい）"),
    ("磁気のワーク.html",          "jiki/work.html",      "磁気の話の後半に生徒が Chromebook で解くワーク15問（向き・名前・モーター。選ぶとすぐ○×）"),
    ("モーターからRLCへ.html",      "motor/index.html",    "電気回路α：モーターから RLC へ（大画面に映すスライド22枚・4章・章ごとに確認テスト。本物のモーターのつくり・電磁誘導・回生ブレーキ・自己誘導とL・RLC の入口。計算なし）"),
    ("RLC回路と共振.html",          "kyoushin/index.html", "電気回路α：RLC 回路と共振（大画面に映すスライド18枚・確認テスト3回。リアクタンス・RLC 直列・共振・選局ミッション。知識中心）"),
    ("交流の基本.html",            "kouryuu/index.html", "電気回路α：交流の基本（45分×2回を1つのリンクに。第1回 交流とは＝スライド22枚：直流と交流・発電機と sin・周期・周波数・角周波数・瞬時値・位相・実効値・平均値。第2回 複素数で計算＝23枚：回る矢印・j・複素平面・直交形式と極形式・足し算・掛け算・R・L・C とインピーダンス。各回に整理・ノートに解く例題・類題・応用・確認テスト3回・計算練習8問）"),
    ("複素数で交流を計算.html",       "fukuso/index.html",  "電気回路α：複素数で交流を計算する（いまは 交流の基本 kouryuu/ の第2回に入っている。大画面に映すスライド18枚・確認テスト3回・計算練習8問。回る矢印・j・複素平面・大きさと角度・足し算・掛け算・R・L・C とインピーダンス）"),
    ("クルマ電気ラボ.html",        "kuruma/index.html",   "電気回路α：好きな3台のスペックを入れて4つのミッションで走らせ、1つ変えて比べ、レポートの下書きを作る（モーター・回生・キャパシタ）"),
    ("クルマ電気ラボ.html",        "kuruma/sensei.html",  "クルマ電気ラボの先生用の確認ページ（授業の流れ・レポートの形・見本の結果・模範解答・評価の目安。本体は同じで、URL が sensei.html だと先生用）"),
    ("クルマ電気ラボ導入.html",    "kuruma/intro.html",   "クルマ電気ラボの前に大画面に映す導入スライド（5枚）"),
    ("クルマ電気ラボ導入2.html",   "kuruma/intro2.html",  "クルマ電気ラボ2コマ目の導入スライド（6枚・自習でも読めば分かる）：ものづくりの技術者の目でレポートを書く・面接で話せる言葉にする"),
    ("クルマ電気ラボ自習案内.html", "kuruma/jishu.html",   "クルマ電気ラボ2コマ目が自習のときに監督の先生が読む1枚の案内（開くURL・時間配分・提出物・困ったとき）"),
    ("生まれ変わりのサイコロ.html", "umare/index.html",   "総合的な探究 Lesson01「壁」の冒頭。生まれと進路と壁の人生ゲーム"),
    ("進路ナビ.html",              "navi/index.html",     "総合的な探究 Lesson02「現在地」。進路のゴールまでの距離と道のりを組む（高2・12月、20分）"),
    ("制御ボード.html",            "seigyoban/index.html", "電子計測制御：温室制御ボード（6時間で組み上げ、学年末の評価にも使う）"),
    ("コンベア練習盤.html",        "conveyor/index.html", "電子計測制御：ラダーでコンベアを動かす練習（5問＋自由。スマホでも使える）"),
    ("インターロック練習盤.html",  "interlock/index.html", "電子計測制御：インターロックの練習（正転・逆転／同時押し／順番起動／非常停止）"),
    ("模擬テストシーケンス制御編.html", "mogi-seq/index.html", "電子計測制御：学年末考査 模擬テスト シーケンス制御編（選択10問＝ラダー図の空欄・記述3問＝まちがい探し、30分）"),
    ("模擬テストシーケンス制御編.html", "mogi-seq/sensei.html", "模擬テスト シーケンス制御編の先生用の確認ページ（全問の答え・解説・記述の採点の目安を一覧。本体は同じで、URL が sensei.html だと一覧になる）"),
    ("信号機で総合練習.html",      "shingou/index.html", "電子計測制御：押しボタン式信号機の回路を4段階で自分で組む（15分。模擬テストの前）"),
    ("信号機で総合練習.html",      "shingou/sensei.html", "押しボタン式信号機で総合練習の先生用の確認ページ（4段階の空欄の正解とヒント）"),
    ("模擬テストシーケンス制御編導入.html", "mogi-seq/intro.html", "模擬テスト シーケンス制御編の前に大画面に映す導入スライド（4枚）"),
    ("ドローンでフィードバック1.html", "feedback1/index.html", "電子計測制御：フィードバック制御 第1回。アイスを守れゲーム＋ドローンを組んで飛ばす（4段階）＋確かめ3問"),
    ("ドローンでフィードバック1.html", "feedback1/sensei.html", "フィードバック制御 第1回の先生用の確認ページ（全段階の正解・確かめ3問・授業の流れ）"),
    ("ITパスポート風テクノロジ100.html", "itpass/index.html", "コンピュータシステム技術：ITパスポート模擬問題 テクノロジ系の4択100問（自習・学年末考査の出題の元。選ぶとすぐ○×・分野しぼり・まちがえた問題の解き直し）"),
    ("ITパスポート風テクノロジ100.html", "itpass/sensei.html", "ITパスポート模擬問題100問の先生用の確認ページ（全問の正解・解説・分野と難しさの集計・本物の試験の傾向・期末の候補えらび。本体は同じで、URL が sensei.html だと一覧になる）"),
    ("ITパスポートふりかえり.html", "itpass-furikaeri/index.html", "コンピュータシステム技術：ITパスポート ふりかえり（45分・16ページ・自習でも進められる。100問とテックリーダー5回の対応19問・4択9問・シミュレーター3つ・記述・共通の受け口へ提出）"),
    ("ITパスポートふりかえり.html", "itpass-furikaeri/sensei.html", "ITパスポート ふりかえりの先生用の確認ページ（4択9問の答え・記述の模範解答と観点・100問との対応表・ページごとのメモ・提出を見る）"),
    ("ITパスポートふりかえり.html", "itpass-furikaeri/jishu.html", "ITパスポート ふりかえりの自習監督の先生への案内1枚（開くURL・時間配分・提出の確かめ方・困ったとき）"),
    ("図で解くITパスポート.html", "itpass-zukai/index.html", "コンピュータシステム技術：図で解く ITパスポート（28ページ。6テーマ×「説明 → 動かしながら解く例題1問 → 練習2問」＝例題6・練習12・記述1・共通の受け口へ提出）"),
    ("図で解くITパスポート.html", "itpass-zukai/sensei.html", "図で解く ITパスポートの先生用の確認ページ（12問の答え・図・解説・まちがいの理由・採点の目安・記述の観点・提出を見る）"),
    ("図で解くITパスポート.html", "itpass-zukai/jishu.html", "図で解く ITパスポートの自習監督の先生への案内1枚（開くURL・時間配分・提出の確かめ方・困ったとき）"),
    ("フィードバック制御1導入.html", "feedback1/intro.html", "フィードバック制御 第1回の前に大画面に映す導入スライド（5枚）"),
    ("玉を浮かせろ.html",     "feedback2/index.html", "電子計測制御：フィードバック制御 第2回 ブロック線図で組むフィードバック制御。ロボットアームを止めろ（手で浮かせるゲーム→現場→設計5ステップ→部品→loop→組む1 輪をつなぐ→組む2 P→PI→PID→現場の作り方→確かめ3問）"),
    ("玉を浮かせろ.html",     "feedback2/sensei.html", "フィードバック制御 第2回の先生用の確認ページ（45分の流れ・正解のブロック線図・P/PI/PID の結果・確かめ3問）"),
    ("フィードバック制御2導入.html", "feedback2/intro.html", "フィードバック制御 第2回の前に大画面に映す導入スライド（7枚）"),
    ("倒立振子で現代制御.html",   "feedback3/index.html", "電子計測制御：フィードバック制御 第3回 現代制御。棒を立てろ（倒立振子：手で立てる→古典制御では台車が流れる→状態→状態フィードバックを組む→最適制御 LQR→現場→確認テスト15分・提出）"),
    ("倒立振子で現代制御.html",   "feedback3/sensei.html", "フィードバック制御 第3回の先生用の確認ページ（45分の流れ・状態フィードバック16通りと最適制御12通りの結果・確認テストの正解と採点の観点）"),
    ("フィードバック制御3導入.html", "feedback3/intro.html", "フィードバック制御 第3回の前に大画面に映す導入スライド（7枚）"),
    ("倒立振子で現代制御2.html",  "feedback3-2/index.html", "電子計測制御：フィードバック制御 第3回 レベル2。棒を立てろ つつかれても、見えなくても（外乱→センサが足りない：0/差分/オブザーバ→オブザーバのしくみ→設計ミッション→現場の作り方→確認テスト15分・提出）"),
    ("倒立振子で現代制御2.html",  "feedback3-2/sensei.html", "フィードバック制御 第3回 レベル2の先生用の確認ページ（45分の流れ・センサ3通りと設計ミッション24通りの結果・確認テストの正解と採点の観点）"),
    ("フィードバック制御3レベル2導入.html", "feedback3-2/intro.html", "フィードバック制御 第3回 レベル2の前に大画面に映す導入スライド（5枚）"),
    ("人にはできない制御.html",  "feedback3-3/index.html", "電子計測制御：現代制御の発展。人にはできない制御（手で振り上げるゲーム→振り上げと立てる制御の切りかえ→二重倒立振子→モデル予測制御で障害物よけ→現場→確認テスト15分・提出）"),
    ("人にはできない制御.html",  "feedback3-3/sensei.html", "現代制御の発展の先生用の確認ページ（45分の流れ・切りかえ7通り・二重倒立振子3通り・見通す時間4通りの結果・確認テストの正解と採点の観点）"),
    ("人にはできない制御導入.html", "feedback3-3/intro.html", "現代制御の発展の前に大画面に映す導入スライド（5枚）"),
    ("電子計測制御の集大成.html", "feedback-matome/index.html", "電子計測制御：1年の集大成（12/16 自習。1年の地図 → 学年末考査の模擬テスト：シーケンス・フィードバック・現代制御・総合＝選択15問＋記述4問・100点 → 1年をふりかえる・自分をフィードバック制御の図に → 提出）"),
    ("電子計測制御の集大成.html", "feedback-matome/sensei.html", "1年の集大成の先生用の確認ページ（代理の先生への案内・選択の答え一覧・全問の解説・記述の模範解答と採点の観点）"),
    ("フィードバック制御のまとめ.html", "feedback-matome/slides.html", "電子計測制御：フィードバック制御のまとめ（大画面スライド14枚・先生が話す前提の版）"),
    ("フィードバック制御のまとめ先生用.html", "feedback-matome/slides-sensei.html", "フィードバック制御のまとめスライドの先生用の確認ページ（流れと時間・発問と答え・記述3問の模範解答と採点の観点・グラフの数）"),
]

# 来校者に配る URL は https://kyouiku-free.github.io/mart/（個人名の出ない別の箱）。横に clone してあればそこにも写す。
# 写したあと、その箱で git commit / push する（作者は kyouiku-free。個人名で記録しない）
FREE = os.path.join("..", "kyouiku-free.github.io")
FREE_PAGES = [("翔陽ミニマート.html", "mart/index.html")]


def copy(src, dst):
    d = os.path.dirname(dst)
    if d:
        os.makedirs(d, exist_ok=True)
    shutil.copyfile(src, dst)
    print("生成: " + dst)


for src, dst, _ in PAGES:
    copy(src, dst)

if os.path.isdir(FREE):
    for src, dst in FREE_PAGES:
        copy(src, os.path.join(FREE, dst))
else:
    print("注意: ../kyouiku-free.github.io が無い。来校者用の URL は更新されない")

# Artifact 用（ラダー工房）。<!DOCTYPE>/<html>/<head>/<body> は claude.ai 側が付けるので剥がす
if len(sys.argv) > 1:
    out = sys.argv[1]
    s = io.open("ラダー工房v2.html", encoding="utf-8").read()
    style = s[s.index("<style>") : s.index("</style>") + len("</style>")]
    body  = s[s.index("<body>") + len("<body>") : s.rindex("</body>")]
    style = style.replace(":root{\n", ":root{\n  color-scheme:light;\n", 1)
    assert "color-scheme:light" in style, "color-scheme の差し込みに失敗"
    frag = "<title>ラダー工房</title>\n" + style + "\n" + body.strip() + "\n"
    for tag in ("<!DOCTYPE", "<html", "</html>", "<head>", "</head>", "<body>", "</body>"):
        assert tag not in frag, "剥がし残し: " + tag
    io.open(out, "w", encoding="utf-8").write(frag)
    print("生成: %s  (%d KB)" % (out, len(frag.encode("utf-8")) // 1024))
