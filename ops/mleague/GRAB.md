# Mリーグ X 画像収集の手順（運営者の Chrome、X ログイン済み）
ツール：mcp__claude-in-chrome__*（使えないときは mcp__claude-device__chrome_*）。自分のタブグループのタブで x.com を開く。X では読むだけ（投稿・いいね・フォローしない）。

1. 検索URL（f=live 最新／ときどき f=top）：
   https://x.com/search?q=<クエリ>%20filter%3Aimages%20since%3A2026-12-15&f=live
   クエリ例：#Mリーグ ／ Mリーグ ／ 選手名の OR（内川 OR HIRO柴田 OR 醍醐 OR 鈴木大介 OR 多井 OR 渡辺太 OR 第2試合の選手）／ (跳満 OR 倍満 OR 役満 OR 三倍満) Mリーグ ／ from:mleague_results ／ from:m_league_ ／ from:yaginumatakao（局ごとの速報画像）／ from:MLEAGUE_GAHO ／ チーム公式
2. 各ページで次の JS を実行（localStorage 'mlx' に貯まる）：
   var M=JSON.parse(localStorage.getItem('mlx')||'{}');for(let k=0;k<5;k++){[...document.querySelectorAll('article')].forEach(a=>{var l=[...a.querySelectorAll('a[href*="/status/"]')].map(x=>x.getAttribute('href')).find(h=>/^\/\w+\/status\/\d+$/.test(h));var n=a.querySelectorAll('[data-testid=tweetPhoto]').length;if(!l||!n)return;M[l]=[l.slice(1),n,((a.querySelector('time')||{}).dateTime||'').slice(11,16),(a.querySelector('[data-testid=like]')||{innerText:''}).innerText,(a.querySelector('[data-testid=tweetText]')||{innerText:''}).innerText.replace(/\s+/g,' ').slice(0,38)].join('|')});window.scrollBy(0,2500);await new Promise(r=>setTimeout(r,1300));} localStorage.setItem('mlx',JSON.stringify(M)); Object.keys(M).length
3. 取り出し（出力が切れるので15件ずつ。麻雀に関係ないものは正規表現で除く）：
   var R=/Mリーグ|M\.League|麻雀|卓|ツモ|ロン|リーチ|翻|満|試合|風林火山|JETS|フェニックス|ABEMAS|サクラナイツ|雷電|Pirates|BEAST|ドリブンズ|格闘倶楽部|選手名…/; Object.values(JSON.parse(localStorage.getItem('mlx'))).filter(s=>R.test(s.split('|')[4])).slice(0,15).join('\n')
4. ops/mleague/x_YYYY-MM-DD.json の posts に、まだ無いもの（u=https://x.com/<user>/status/<id>, time=JST, n, t=要約, 山場は hot:true）を追記して push。

## 効率化（19:25 追加）
- localStorage 'mlk' に取り込み済みの status ID の配列を入れておき、取り出しでは K.includes(id) のものを除く。取り込んだら mlk に追記する。
- メディア検索の「user:id」行は `python3 scripts/mlx_ids.py ops/mleague/x_YYYY-MM-DD.json` で追記（時刻・他競技除外は自動）。
- 追記は `python3 scripts/mlx_merge.py ops/mleague/x_2026-12-15.json` に「user/status/id|枚数|HH:MM(UTC)|いいね|要約」の行を渡すだけ（JST変換・hot 付けは自動）。

## いちばん取りこぼしが少ないやり方（19:58 運営者「本当に全部取ってる？少ない」を受けて）
- 「メディア」タブで一気に取る：https://x.com/search?q=(Mリーグ OR %23Mリーグ OR %23Mリーグ速報) since:YYYY-MM-DD&f=media を開き、14回ほどスクロールしながら a[href*="/status/"] の user/status/id を集める（画像つき投稿だけが並ぶ）。
- 取り出しは出力が千字で切れるので、document.body を <main><article><pre> に置き換えて一覧を書き、get_page_text で読む。
- id から投稿時刻が出せる（(id>>22)+1288834974657 ミリ秒）。今夜の試合分（19:00 以降）だけ入れる。明らかに麻雀と関係ない（他競技・ポケカ等）アカウントは除く。同じ投稿は1回だけ（重複なし）。

## 記事に入れるとき（2026-12-16 01:58 運営者「相変わらず画像ない」）
- X の埋め込み（blockquote＋widgets.js）は運営者の環境で表示されない（iframe が高さ0のまま）。clips には必ず `img`（画像URLの配列、最大4）と `by`（投稿者）を入れる。build.mjs は img があれば画像を直接表示し、「出典：@投稿者 の投稿」リンクを付ける（動画は `video: true` でサムネ＋「動画は…で見る」）。
- 画像URLの取り方：Chrome で https://cdn.syndication.twimg.com/tweet-result?id=20&token=4 を開き、そのページ上の JS で `fetch('/tweet-result?id=<ID>&token=4')` を ID ごとに呼び、mediaDetails の media_url_https を取る（photo はそのまま、video は thumb）。消えた投稿は clips から外す。
- 動画の投稿（2026-12-16 運営者「ツモっていくぅ・ナイス満貫と画像が合っていない」）：動画のサムネは動画の最初の場面で、視聴者の言葉の場面ではない。見出しは「時刻｜黒卓 東3局」のように画面の局だけにし、視聴者の言葉は clips の cap に入れて画像の下に「▶ 動画「…」：@投稿者（Xで再生）」と出す。
- 注釈（2026-12-16 運営者「注釈と画像が合っていない」）：見出しは「時刻｜その画像に写っているもの」。局の結果の画像は「黒卓 南3局1本場 尻無濱がツモ（混一色・赤1・ドラ2）」のように卓・局・アガリ。視聴者のキャプチャは「23:22｜視聴者「…」」だけ（「〜ごろの画面」は付けない。2026-12-16 運営者「くどい」）。選手名を見出しに出すのは、その選手が写っている・その選手の結果のときだけ。試合と関係ない画像（別の麻雀ゲーム、店の宣伝、真っ暗な画像）は入れない。公開前に画像を一覧にして、注釈と見比べる。

## 注釈と並び順の確認（2026-12-16 運営者「時系列とキャプチャが逆（レスでネタバレ）」「画像と説明文が合ってない」）
- **局は画面の点数で決める**：対局画面の下の4人の点数を、柳沼さん（yaginumatakao）の結果速報の「その局のあとの点数」と照らし、どの局の画面かを決める（ツイートの時刻や結果速報の時刻は数分遅れるので、それで局を決めない）。和了画面（役と点数の表示）は「◯局 誰々のツモ／アガリ（役）」と書く。
- **人物と卓を画面で確かめる**：結果速報の顔写真・対局画面の名前で白卓・黒卓・第1/第2試合を決める。別の試合の画像はその記事に入れない。
- **ネタバレ防止**：画像は、その場面に反応するレス（「振り込んだああ」等）より**前**に置く。局の順（結果速報はその局の最後）に並べ、後ろの画像より後に置かない。スレが立つ前の画像は時刻順で先頭にまとめる。
- 公開前に全画像を「注釈＋画面の点数の帯」の一覧で目視してから公開する。
- 記事での見せ方（2026-12-16 運営者「局ごとという考え方は素晴らしい。縦に。どの局のどのシーンへのレスか判断して画像の下にレスを」）：clips が15個以上の記事は build が「局ごとの区切り」で組む（見出し＝卓・試合・局、その局の画像を縦に、その下にその局へのレス）。局の区間は、その卓の前の局の結果（柳沼さんの速報）から、この局の結果の90秒後まで。選手名が出るレスはその選手の卓へ、出ないレスは画像の多い卓へ。注釈に「白卓／黒卓・局」を必ず書くこと（区切りの決め手になる）。
  - 2026-12-16 18:11 追記（運営者「卓ごとに分けて」「画像①→レス→レス→画像②と対応させて」）：卓ごと（記事の主役の卓が先、題名の選手名で決める）→局ごと→画像ごとにレスを付ける。レスは、場面の時刻（投稿の60秒前、結果速報は局の終わり）がそのレスより前で一番新しい画像の下へ。選手名が出るレスはその選手が注釈にある画像を優先、アンカー付きの返信は親のレスと同じ画像の下。注釈に卓がない投稿（「1G 東2 フェニックスが…」）はチーム名・選手名から卓を決める。
  - 2026-12-16 18:15 運営者「ゼロレスなんてありえない」：記事には試合時間（19:00〜終了、第2試合も含む）にかかる Mリーグ本スレを **全部**（前スレ・次スレも）入れる。別のスレのレスは no を パート番号×10000＋元の番号、dno＝元の番号、part を付けて posts に足す（build が「前スレ」と表示し、引用元に全スレを並べる）。どの局にもレスが付いているかを公開前に確かめる。
  - 2026-12-16 18:20 運営者「このレスたちは画像のあとに来ないとだめ。ちゃんと画像まで判別して」：画像の場面の時刻は投稿の2分半前とみなし、局の最初の画像より前のレスも最初の画像の下へ（画像が先、レスが後）。選手の愛称（たかはる・太・ハギー・大介 等）とキャプションで、レスの卓と画像を判別する。
