# 画像の自前保存（運営者の決定 2026-12-14）

元の画像サイト（livetest.net は約2週間で消える等）が消えても、レコ速の画像は残るようにする。

- 保存先：Cloudflare R2 のバケット `reco-soku-img`、公開URL `https://img.reco-soku.com/<元URLのsha1>.<拡張子>`
- 保存のしかた：`image-store` ワークフロー（1時間おき、Worker から起動）が、記事の approvedImages と thumb を全部ダウンロードし、画像そのものか確かめてから R2 に置く。記録は data ブランチの `data/stored.json`（保存済み）と `data/store_failed.json`（失敗回数。3回で諦める。404は即諦める）
- 表示：build.mjs の `imgUrl()` が自前のURLを出す。まだ保存されていない・読めないときはブラウザ側で元のURLに切り替え、それもだめなら隠す（config/site.json の `imgBase` が空なら元のURLのまま）
- 承認した画像はなるべく早く保存する（古いスレの画像ほど消えやすい）。記事を作ったら image-store を手動起動してよい：`gh api -X POST repos/silencesuzuka2023/tool-site/actions/workflows/image-store.yml/dispatches -f ref=main`
- 削除依頼が来たら、記事から外すのに加えて R2 の該当ファイルも消す

# 見張りと定期実行（Cloudflare Worker `reco-soku-worker`）
- GitHub の cron が動かないため、Worker（コードは worker/、main に push すると deploy-worker が自動で反映。必要な鍵：GitHub Secrets の CLOUDFLARE_WORKERS_TOKEN と WORKER_GH_TOKEN）（30分おき）が fetch5ch / image-store / popular / scan-gallery を起動する。コードは worker/index.js
- 見張り：data ブランチが3時間、記事が4時間更新されない、Actions が続けて失敗 → GitHub に Issue（ラベル heartbeat）を立てる＝運営者にメール。直ると自動で閉じる
- `https://reco-soku-worker.<アカウント>.workers.dev/check` で今の状態を確認できる
