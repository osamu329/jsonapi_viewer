# TODO

## サーバー無しで閲覧できる HTML を書き出す（`-export`）

別ブランチで着手する。Linear issue は未作成。

データを埋め込んだ HTML 1枚を書き出し、サーバー無しで（ダブルクリックで）開けるようにする。

```sh
jsonapi-viewer -export viewer.html './testdata/sample/sample-*.json'
```

- [ ] Go 側：読み込みと設定の検証は今のまま使い、`/api/config`・`/api/types`・`/api/resources`・`/api/meta` と同じ形の JSON を HTML に `<script type="application/json" id="data">` として埋め込む
- [ ] `</script>` で壊れないよう `<` をエスケープする（`json.Marshal` の既定の動作）
- [ ] フロントエンド：`api.ts` の `get()` で、埋め込みデータがあれば `fetch` の代わりにそこから返す
- [ ] `file://` で開けるよう、JS と CSS を HTML に取り込むビルドにする（`vite-plugin-singlefile` など）
- [ ] 書き出した時点のスナップショットであること、データが丸ごと入ることを README に書く

検討事項：

- データが数十 MB になる場合は、gzip と base64 で埋め込み、`DecompressionStream` で展開する
- データを差し替えたい場合は、HTML と `data.js`（`window.__DATA__ = {...}`、`<script src>` で読む）に分ける案もある
- semver：CLI にフラグを足す機能追加なので minor
