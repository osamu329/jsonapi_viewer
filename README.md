# jsonapi_viewer

ローカルに保存した JSON:API のレスポンスファイルを読み込み、localhost のブラウザで閲覧するビュアーです。
読み取り専用で、HTTP リクエストは送らず、データの編集もしません。

## 使い方

```sh
cp viewer.example.yaml viewer.yaml
jsonapi-viewer [-config viewer.yaml] [-labels labels.yaml] [-tz Asia/Tokyo] [-profile camel] [-addr 127.0.0.1:8080] ['PATTERN' ...]
```

- 読み込むファイルは、設定ファイルの `repository` で指定します（下記）。
- `PATTERN` を渡すと、カレントディレクトリを基準にして `repository.paths` を上書きします。設定ファイルを書き換えずに別のファイルを見たいとき用です。`PATTERN` も相対パス必須です。シェルに展開させないよう、クォートしてください。
- フラグはパターンより前に書きます。
- 起動後、`http://127.0.0.1:8080/` を開きます。

## リポジトリ（読み込むファイル）

```yaml
repository:
  type: filesystem      # 今は filesystem のみ
  root: ./testdata      # 省略時は設定ファイルのあるディレクトリ
  paths:                # root からの相対パス。複数可、glob 可
    - sample/sample-*.json
    - "api/**/*.json"
```

- `paths` は相対パス必須です。絶対パスや、`..` で `root` の外を指すパスは起動時にエラーになります。
- glob は `*` `?` `[abc]` `{a,b}` に加え、`**`（任意の深さのディレクトリ）が使えます。区切りは Windows でも `/` で書けます。
- 一致するファイルが無いパターンは、警告として画面左下とログに出ます。
- 同じファイルに複数のパターンが一致しても、読み込みは1回です。

## ビルド

Go 1.24 以上と Node.js 22 以上が必要です。

```sh
make build        # web をビルドして bin/jsonapi-viewer を作る
make run          # サンプルデータで起動
```

Windows で make が無い場合は、次のとおりです。

```powershell
cd web; npm ci; npm run build; cd ..
go build -o bin\jsonapi-viewer.exe .\cmd\jsonapi-viewer
copy viewer.example.yaml viewer.yaml
.\bin\jsonapi-viewer.exe
```

開発時は `make dev-api` と `make dev-web` を別々に起動し、`http://localhost:5173/` を開きます。Vite が `/api` を Go に転送します。

## 設定ファイル

`viewer.example.yaml` を `viewer.yaml` にコピーして使います。共通 attributes のプロファイル、左端の縦タブのセクション（サブセクション可）、一覧に出す項目を指定できます。

フィールドの表示名（日本語名など）は別ファイルに書き、`viewer.yaml` の `labels` か `-labels` フラグで指定します。書式は `labels.example.yaml` を参照してください。attributes と relationships は分けて書き、type ごとの指定が `common` より優先されます。未知のキー（綴り間違いなど）があると起動時にエラーになります。

## 画面

- 左端の縦タブ：設定ファイルのセクション。クリックで Type 一覧の引き出しが開きます。
- リソース一覧：選んだ Type のリソース。クリックで今のタブに、Ctrl/⌘＋クリックか中クリックで新しいタブに開きます。
- タブ：1タブ＝メイン＋参照先。タブごとに戻る／進むの履歴を持ち、localStorage に保存されます。
- メイン：attributes と relationships。1:1 は1行、1:N は表で表示します。
- 参照先：メインで選んだ relationship の参照先。ここから relationship を辿ると、参照先がメインに昇格します。

## 構成

```
cmd/jsonapi-viewer/      エントリポイント
internal/config/         設定ファイル（YAML）
internal/jsonapi/        リソースの型
internal/repository/     データの出どころのインターフェースと実装（filesystem、memory）
internal/server/         API と静的ファイルの配信
web/                     フロントエンド（Vite + React + TypeScript + Zustand）
testdata/sample/         サンプルデータ
```

リポジトリは `repository.Repository`（読み取り用）を実装すれば種類を増やせます。filesystem は読み込んだ内容をインメモリの `repository.Store` に格納します。SQLite にする場合は、cgo 不要で Windows でもビルドできる `modernc.org/sqlite` を想定しています。

## API

| パス | 内容 |
| --- | --- |
| `GET /api/config` | 設定（共通 attributes、セクション、type ごとの表示項目） |
| `GET /api/meta` | 読み込んだファイル、件数、警告 |
| `GET /api/types` | type ごとの件数 |
| `GET /api/resources/{type}` | type のリソース一覧 |
| `GET /api/resources/{type}/{id}` | 1件 |
