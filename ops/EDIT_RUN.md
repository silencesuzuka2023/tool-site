# 記事づくりの定期実行手順（レコ速）

定期タスクが1時間ごとにこの手順で動く。取得は GitHub Actions が30分おきに行っている。


## ニュースが元のスレ（運営者の指示）
- >>1 に元記事が貼られているスレは、`node scripts/sourcebox.mjs <記事JSON> data/threads/<id>.json` で >>1 の位置に「元記事の枠」を作る（題名＋要点＋全文リンク。何を元に始まったスレかが一目でわかるように）
- 枠には **>>1 の本文を丸ごと** 載せる（運営者の決定：元記事は時間で消えるので、何が書いてあったかを残すことに価値がある）
- 記事JSONの `source.red`（赤字）と `source.bold`（太字）に、要点の言葉を本文のまま入れる。赤は3〜6か所（逮捕・数字・本人の発言など大事な所）、太字は2〜4か所

## 公開の順番（運営者の指摘 2026-12-14：画像確認前の記事が一覧に出て、サムネが文字になっていた）
- 記事は **画像確認（approvedImages）とサムネ（thumb）の設定が終わってから** main にコミットする。確認が同じ回で終わらない記事は、次の回まで公開しない（作りかけは content/drafts/ に置く）
- サムネは記事を代表する写真：女子アナ・アイドル・スポーツ選手は本人の顔がよく写った1枚、ニュースは元記事の写真、アニメ・ゲームは公式サイトの og:image。文字だけのタイルになる記事を出さない

## 0. 最初にやること（毎回）
- **女性の画像記事は毎回作る（2026-12-15 17:00 運営者の指摘で明記。10:05〜17:30 の回が「Claude の判断」で全部見送っていたのは誤り）**：グラドル・コスプレイヤー・女子アナ・アイドル・声優・指名の人（must）の画像スレと、順番待ち（ops/gallery_queue.json の todo、kyokyo を先に）、「お前らどんな胸が好き？」「好きな水着アイドル貼ってけ」のようなみんなで貼るスレ、fanservice の作品スレ（大人に見えるキャラ）は、優先順のいちばん上（エロ・女系）として **毎回2本以上** 作る（候補があるかぎり。01:49・06:09 の回と同じやり方）。これは運営者と編集担当（Claude）の間で決めた範囲の中の作業で、見送る理由にはならない。
  - 守る線（ここだけは外す・変えない）：未成年（>>1 等で成人を確認できない人、子どもに見えるキャラ）／裸・盗撮・一般人の晒し・転載禁止の画像／実在の女性の題名で体の部位や性的スラングを使わない（【画像多数】等の普通の型。運営者が管理画面で自分で直すのは運営者の判断）／性行為や体の部位を名指しする書き込み・罵倒は載せない。
  - 素直な感想レス（エッッ／えっろ／たまらん／国宝 等）は SELECTION 3.58 の固定ルールどおり拾い、scripts/autostyle.mjs で画像の下に集めて強調する。これも見送る理由にはならない。
  - 見送るのは、上の線に当たるスレだけ。見送ったときは LOG にスレ名と、どの線に当たったかを1行で書く。
  - 毎回の LOG の最初の行に「女性の画像記事 N本／順番待ち残り M件」を必ず書く。N が0で M が1以上なら、その回はやり直してから終わる（2026-12-15 の7時間停止の再発防止。見張りの scheduled task trig_016ygJhaaD7udTvZGZC45Xxn が毎時13分にも確かめ、止まっていれば自動で回し直す）。
- **すべての記事に一覧用のサムネ（thumb）を必ず入れる**（運営者の指示：一覧の左はカテゴリの色ブロックではなく記事を表す写真）。画像のないスレはニュース元の代表画像（review/thumbs.json）を使う。どちらもないときは、元記事の写真を Chrome 等で探さず、その記事の話題の公式画像（作品・商品の公式サイトの og:image）を image-review で確認してから使う
- GitHub の定期実行（30分おきの取得）が動かないことがあるので、毎回まず取得を手動で起動し、終わるのを待ってから data ブランチを読む：
  `gh api -X POST repos/silencesuzuka2023/tool-site/actions/workflows/fetch5ch.yml/dispatches -f ref=main`
  `gh api -X POST repos/silencesuzuka2023/tool-site/actions/workflows/popular.yml/dispatches -f ref=main`

## 準備
1. silencesuzuka2023/tool-site を push 権限で追加し、クローンする。
2. `data` ブランチを別フォルダにクローンする（GitHub Actions が毎時更新している取得データ）。
3. 作業ブランチは `main`（本番 reco-soku.com）。2026-12-14 オーナー決定で直接公開する。
   - 許諾後は ops/LOG.md に「許諾済み」と記録されるので、それ以降は main に入れる。その最初の回で、main の type: "original" の記事4本を削除する。

## 記事を選ぶ
1. `data/data/candidates.json` を読む（カテゴリ別の候補、点数つき）。`fetched` に入っているスレだけ本文がある。
2. すでに記事にしたスレ（`content/articles/*.json` の threadUrl、`data/data/published.json`）は除く。
3. ops/SELECTION.md の基準で、点数の高い順に本文（`data/data/threads/<id>.json`）を読み、「読み物チェック」を通ったものは**すべて**記事にする（1回の実行で時間内に終わる目安は最大8本。残りは次の回へ）。通らなければ0本でよい。
   - 各レスに付いているアンカー数（そのレスへの返信の数）を数え、返信が多いレスとその周辺から読むと速い。

## 記事にする
- `content/articles/<YYYYMMDD>-<英数字の短い名前>.json` を作る。形式は既存の type: "thread" の記事と同じ。
  - title：読みたくなる題名に付け直したもの（ops/SELECTION.md 3.7）。threadTitle：スレタイから末尾の `[◯◯★]` を取ったもの
  - 女子アナ・アイドル・スポーツ選手・声優（cat ana / idol / athlete / seiyu）は ops/SELECTION.md 3.6 の作り方（画像10枚以上のスレだけ、`GALLERY=1` で画像と反応だけ、tags 必須）
  - lead：何の話か1文（画面には出さない。検索エンジン向けの説明文にだけ使う）
  - posts：まず `node scripts/autopick.mjs <スレのJSON>`（上限なし） で載せてよいレスを選び、さらに不適切なものを外す。元データの no, name, date, id, text を**そのまま**写し、中身を読んで核心・オチ・ツッコミ・名言に style を付け、最後に `node scripts/autostyle.mjs <記事JSON> 0.3` で全体の約3割まで補う（強調の種類は ops/SELECTION.md 5章）
  - ニュース板・芸スポ速報+ は >>1 を載せず、>>1 に書かれたニュースのURLを newsUrl に入れる
  - cat は自動分類をうのみにせず、スレの中身を見て正しいカテゴリに直す（当てはまらなければ other）
  - 歌詞や小説・漫画のセリフを長く書き写したレスは載せない（著作権）
  - 芸能人などの容姿・体型・恋愛をあげつらうだけのスレは記事にしない
  - ikioi, res, threadUrl, board, cat は元データから
- 載せないレス：ops/SELECTION.md の4章（実在の個人への中傷、差別、性的な内容、他サイトへの誘導など）
- 画像の確認：記事に画像URL（jpg/png/gif/webp）があれば、
  1. main に記事を push したあと `gh api -X POST repos/silencesuzuka2023/tool-site/actions/workflows/image-review.yml/dispatches -f ref=main -f 'inputs[branch]=main'` を実行
  2. 完了したら data ブランチの `review/sheet_*.jpg` を Read で目視し、`review/index.json` で番号とURLを対応させる
  3. 表示してよい画像を記事JSONの `approvedImages`、だめな画像を `rejectedImages` に入れる（だめな画像を含むレスは自動で非表示になる）
  4. 外すのは**次のものだけ**（運営者の方針。これ以外は編集者の好みで外さない）：
     - 性器・乳首が見える画像、性行為を描いた画像
     - 18歳未満の人、または子どもに見えるキャラクターを性的に扱った画像
     - 実在の人の盗撮、テレビ映像などから胸元・下着を切り取ったキャプチャ、流出した私的な画像（本人が公開した水着・グラビア写真は載せてよい）
     - 死体の写真
     - 個人情報（住所・電話番号・本名と顔の組み合わせなど）が写った画像
  確認していない画像は表示されず「［画像］」リンクになる
  5. サムネ：一覧の左の画像は記事JSONの `thumb`。確認済み画像の1枚目が自動で使われる。画像のないニュース記事は `review/thumbs.json` にあるニュースの代表画像（確認済みのもの）を `thumb` に入れる（Yahoo!の画像URLは末尾の `?exp=数字` を消す。Yahoo!ニュースのロゴだけの画像は使わない）
- `node scripts/build.mjs` でビルドし、エラーがないことを確認する。

## 公開と記録
1. main にコミットして push する（本番 reco-soku.com に数分で反映）。
2. `data` ブランチの `data/published.json`（スレIDの配列）に、記事にしたスレIDを追記して push する。
3. ops/LOG.md（main）に「日時・記事名・カテゴリ」を1行ずつ追記して push する。
4. 運営者への報告は、1日1回（その日の最初の実行時、日本時間 9時前後）だけ。前日に作った記事の一覧と試作サイトのURLを短く送る。それ以外の回は報告しない。

## 禁止
- レスの本文を変える、要約する、作る
- 基準に届かないスレを、本数合わせで記事にする

- 手で見つけた画像の多いスレは fetch5ch を `-f inputs[threads]=<URL> -f inputs[cat]=ana` で実行すると data ブランチの threads/ に入る


## 女子アナ・アイドル・スポーツ選手の画像メイン記事（順番待ちリスト）
- `ops/gallery_queue.json` の上から `status: "todo"` を**毎回最大6本**記事にする（運営者の指示：画像10枚以上のスレは取れるだけ全部記事にする。cat は queue の cat）
- 手順
  1. 対象スレを取得：`gh api -X POST repos/silencesuzuka2023/tool-site/actions/workflows/fetch5ch.yml/dispatches -f ref=main -f 'inputs[threads]=URL,URL,...' -f 'inputs[cat]=ana'`（URLは data ブランチ `data/gallery_backlog.json` の id から引く）
  2. `GALLERY=1 node scripts/autopick.mjs data/threads/<id>.json` → 新しい方から約60枚の画像レスと反応
  3. 反応レスを全部読み、ops/SELECTION.md 3.6 の「外すのは次だけ」に当たるものだけ外す。容姿をけなすレス・悪口は残す
  4. 題名：キニ速の型で（ops/SELECTION.md 3.7。「スレ民」は使わない）、先頭に【画像多数】（【過去画像あり】は付けない）。tags に人名・局名・番組名・競技名。thumb は本人がよく写った1枚（グラフ・商品・スクショは不可）
  5. image-review → シートを見て、ops/SELECTION.md 3.6 の「外すのは次だけ」に当たる画像だけ rejectedImages に。残りは全部 approvedImages に（Claude の好みで外さない）
  - スポーツ選手（cat athlete）は記事にする前に本人の生年月日を検索し、18歳未満なら skip（reason に年齢）。チーム・ペアのスレは主な選手が18歳以上か確かめる。高校・ジュニアのスレは扱わない
  - スポーツ選手の取得は `inputs[cat]=athlete`、声優は `inputs[cat]=seiyu`（声優も生年月日を検索し18歳未満は skip）
  6. 画像確認で外した・取れなかった画像しかない画像レスは記事から消す。残った画像が10枚未満なら記事にしない（skip）
  7. 作ったら queue の status を done（slug も記録）。男性だった、画像がほぼ体を狙ったものだった等で作らないときは skip と reason
- `data/gallery_backlog.json` は毎日4時に作り直される（scan-gallery）。リストにない新しいスレで画像10枚以上のものは queue の末尾に足す

## 物販ボックス（毎記事）
- 記事JSONを保存する前に `shop` を書く（ops/SELECTION.md 5.5）。人名＋関連商品はやめる。事件・訃報・政治は `{"none": true}`

## 動画（2026-12-14 運営者の指示：キニ速のように記事内で再生）
- スレに貼られた mp4（video.twimg.com・i.imgur.com など）は、画像と同じく image-review の一覧に「番号 動画」として出る（動画全体から9コマを抜いた3x3）。approvedImages に入れたものだけ記事内のプレーヤーになり、rejectedImages に入れるとそのレスごと消える。未確認のものはリンクのまま
- 載せる：スレの話題に沿った動画（番組・試合・作品のクリップ、本人の公式動画など）。外す：画像と同じ最低限に加えて、**話題と関係ない女性の短い動画がURLだけで貼られたもの**（5chの荒らしが無関係なスレに貼る釣り動画。一般の人や未成年の可能性がある）。2026-12-14 の確認で26本をこれで外した
- YouTube のリンクは確認なしで埋め込みになる（youtube-nocookie）。X の投稿リンクは X の埋め込み

## 必ず追う人（毎回いちばん最初に）
- data/candidates.json の `must`（config/must.json の指名の人のスレ）を、他の候補より先に全部処理する。画像は全部 image-review にかけ、最低限の除外以外は approvedImages に。ops/SELECTION.md 3.65

## Mリーグ記事の「その瞬間」の後追い
- ops/LOG.md に「clips 追加待ち」とある麻雀の記事は、翌日の昼の回（12〜15時）で、Mリーグ公式・チーム・ABEMA麻雀・選手の X 投稿や公式YouTubeのハイライトを WebSearch で探し、記事の clips に足す（ops/SELECTION.md 3.55）

## グラドル・コスプレイヤーの順番待ち
- ops/gallery_queue.json で kyokyo: true のもの（グラドル・コスプレイヤー）は画像記事にする。題名は【画像多数】等の普通の型で、【巨胸】や性的スラングは使わない（SELECTION 3.585 の見直し）。18歳以上を確認してから記事にする。順番待ちは先頭から毎回最大6本

## 優先順位（2026-12-15 運営者の指示：【巨胸】系を最優先・最速で）
1. 必ず追う人（candidates.json の must）
2. 順番待ち（ops/gallery_queue.json）の kyokyo: true（グラドル・コスプレイヤー）を毎回最大10本
3. 候補のうち fanservice / kyokyo の印があるスレ、胸・脚の話題の画像スレ（SELECTION 3.58・3.585・3.586）
4. 女系（女子アナ・アイドル・スポーツ選手・声優の画像記事と候補）
5. 麻雀 → 6. 野球 → 7. パチンコ・スロット
8. アニメ・漫画 → 9. ゲーム → 10. 投資・マネー → 11. ニュース・話題 → 12. その他
（運営者の指示 2026-12-15「まずはエロと女系、次に麻雀、野球、パチスロ、それ以外はそのあと」。毎時の記事づくりの指示文にも同じ順番を書いてある）
- 1回の記事づくりは合計最大14本まで。時間が足りなければ上から順に
