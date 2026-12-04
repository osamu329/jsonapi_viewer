# jsonapi_viewer

ローカルに保存した JSON:API のレスポンスファイルを読み込み、ブラウザで閲覧するビュアーです。
読み取り専用で、HTTP リクエストは送らず、データの編集もしません。

## 使い方

```sh
jsonapi-viewer [-config viewer.yaml] [-labels labels.yaml] [-tz Asia/Tokyo] [-profile camel] [-addr 127.0.0.1:8080] './dir/prefix-*.json' ...
```

- パターンは Go の `filepath.Glob` 形式で、カレントディレクトリからの相対です（`**` は使えません）。シェルに展開させないよう、引数はクォートしてください。
- パターンを省略すると、設定ファイルの `files` を使います。
- フラグはパターンより前に書きます。
- 起動するとログに `http://127.0.0.1:8080/` が出るので、ブラウザで開きます（ブラウザは自動では開きません）。アドレスは `-addr` で変えられます。
- `-config` を省略するとカレントディレクトリの `viewer.yaml` を読み、無ければ既定値で起動します。

読み込むのは各ファイルの `data`（配列でも1件でも可）と `included` のリソースです。同じ type/id が複数のファイルにあれば後から読んだもので上書きし、警告にします。一致するファイルが無いパターン、壊れた JSON、type/id を持たない要素も警告になります。

### WSL で起動して Windows から見る

```sh
./bin/jsonapi-viewer -addr 0.0.0.0:8080 './testdata/sample/sample-*.json'
```

Windows のブラウザで `http://localhost:8080/` を開きます。開けない場合は、WSL で `hostname -I` を実行し、表示された IP アドレスで開きます。

API に認証はありません。`0.0.0.0` で待ち受けると、そのアドレスに届く相手は読み込んだデータをすべて閲覧できます。

## ビルド

Go 1.24 以上と、Node.js 20.19 以上または 22.12 以上（Vite 8 の要件）が必要です。

```sh
make build        # web をビルドして bin/jsonapi-viewer を作る
make run          # サンプルデータで起動
```

Go のバイナリはビルド済みのフロントエンド（`web/dist`）を埋め込みます。先に web をビルドしないと、`go build` や `go install` は通っても画面が表示されません。

Windows で make が無い場合は、次のとおりです。

```powershell
cd web; npm ci; npm run build; cd ..
go build -o bin\jsonapi-viewer.exe .\cmd\jsonapi-viewer
.\bin\jsonapi-viewer.exe ".\testdata\sample\sample-*.json"
```

PowerShell はワイルドカードを展開しないので、パターンはそのまま渡せます（クォートは空白対策です）。

### 開発

`make dev-api`（サンプルデータで 8080 番に起動）と `make dev-web` を別々のターミナルで起動し、`http://localhost:5173/` を開きます。Vite は `/api` を `127.0.0.1:8080` に転送するので、`dev-api` の `-addr` は変えないでください。

テストは `go test ./...`、フロントエンドの lint は `cd web && npm run lint` です。

### 件数の多いテストデータ

```sh
go run ./tools/gendata -n 2000 -groups 20 -o testdata/big.json
```

| フラグ | 内容 |
| --- | --- |
| `-n` | 件数（既定 2000） |
| `-type` | type 名（既定 `bulk`） |
| `-groups` | `bulk` を to-many で参照する親リソース（`bulkgroups`）の件数。0 番の親は全件を参照する（既定 0 で出力しない） |
| `-o` | 出力ファイル（省略すると標準出力） |

Windows PowerShell 5.1 のリダイレクト（`>`）は UTF-16 で書き出すため、`-o` を使ってください。`testdata/big*.json` は git の管理外です。

## 設定ファイル

`viewer.example.yaml` を `viewer.yaml` にコピーして使います。

| キー | 内容 |
| --- | --- |
| `files` | 読み込むパターン。コマンドライン引数で指定した場合はそちらが優先 |
| `timezone` | 日時の表示タイムゾーン（IANA 名）。省略するとブラウザのタイムゾーン。`-tz` で上書き |
| `labels` | 表示名ファイル。設定ファイルからの相対パス |
| `profile` / `profiles` | 共通 attributes（`key` / `label` / `type`）のプロファイル。メインの見出しの下に並ぶ。`-profile` で切り替え |
| `sidebar.sections` | 左端の縦タブ。`short` はタブに出す短い名前、`types` で type を並べ、`groups` でサブセクションに分ける |
| `sidebar.show_unlisted` | どのセクションにもない type を「その他」にまとめる（既定 true） |
| `types` | 一覧と関連表に出す項目。`title` は名前に使う属性、`summary` は添える属性。`_default` が既定 |

`viewer.yaml` の未知のキーはエラーにならず無視されます。綴りに注意してください。

フィールドの表示名（日本語名など）は別ファイルに書き、`viewer.yaml` の `labels` か `-labels` フラグで指定します（`-labels` はカレントディレクトリからの相対）。書式は `labels.example.yaml` を参照してください。attributes と relationships は分けて書き、type ごとの指定が `common` より優先されます。表示名ファイルに未知のキー（綴り間違いなど）があると、起動時にエラーになります。

## 画面

- 左端の縦タブ：設定ファイルのセクション。クリックで Type 一覧の引き出しが開きます。今の Type が属するタブは白く、一段長く表示されます。
- リソース一覧：選んだ Type のリソース。クリックで今のタブに、Ctrl/⌘＋クリックで新しいタブに開きます。各行の ↗ アイコンで、ブラウザの別タブに開けます。
- 絞り込み：一覧の上の欄で、次の書式が使えます。大文字と小文字は区別しません。書式は欄の横の「?」にホバーすると確認できます。

  | 入力 | 意味 |
  | --- | --- |
  | `xxx` | id と attributes 全体の部分一致 |
  | `name:xxx` | 名前（一覧のタイトル）の部分一致 |
  | `name:/re/` | 名前の正規表現（閉じの `/` は省略可） |
  | `id:123` | id の先頭一致 |

- タブ：1タブ＝メイン＋参照先。タブごとに戻る／進むの履歴を持ち、localStorage に保存されます。同じリソースを表示中のタブがあれば、新しいタブを作らずそこへ切り替えます。右上の「×▾」で、すべてのタブ、または Type を選んでまとめて閉じられます。
- メイン：attributes と relationships。relationships は to-one も to-many も表で表示し、件数が多い表はその中でスクロールします。見出しをクリックすると折りたためます（users の articles を畳むと、どの user でも畳まれます）。
- 参照先：メインで選んだ relationship の参照先。ここから relationship を選ぶと、今の参照先がメインに移り、選んだリソースが参照先に表示されます。上部のボタンで、メインで開く／新しいタブで開く／閉じる、ができます。
- 読み込んだファイルに無い参照先には「未取得」と表示します。詳細の下端には読み込み元のファイルが出ます。
- 一覧の下端に、読み込んだファイル数・件数・警告数が出ます。クリックすると、ファイルの一覧と警告を確認できます。

### URL

開いているリソースは URL のハッシュに反映されます。ブックマークや共有に使えます。

```
http://127.0.0.1:8080/#/organizations/1?side=users/10
```

- `#/type/id` がメイン、`?side=type/id` が参照先です。
- この URL を開くと、新しいタブに表示します。アドレスバーでハッシュを書き換えると、今のタブに表示します。
- ブラウザのタブのタイトルは `type:名前`（名前が無ければ `type:id`）です。
- 2つのブラウザタブで開くと、localStorage の同じ保存先を共有します。再読み込みすると、後から保存したほうの状態が復元されます。

## 構成

```
cmd/jsonapi-viewer/      エントリポイント
internal/config/         設定ファイル（YAML）
internal/jsonapi/        リソースの型
internal/loader/         ファイルの読み込み
internal/repository/     保存先のインターフェースと実装（memory）
internal/server/         API と静的ファイルの配信
web/                     フロントエンド（Vite + React + TypeScript + Zustand）
tools/gendata/           件数の多いテストデータの生成
testdata/sample/         サンプルデータ
```

保存先は今は memory の実装だけです。`repository.Repository` を実装すれば差し替えられます。SQLite にする場合は、cgo 不要で Windows でもビルドできる `modernc.org/sqlite` を想定しています。

## API

| パス | 内容 |
| --- | --- |
| `GET /api/config` | 設定（共通 attributes、セクション、type ごとの表示項目） |
| `GET /api/meta` | 読み込んだファイル、件数、警告 |
| `GET /api/types` | type ごとの件数 |
| `GET /api/resources/{type}` | type のリソース一覧 |
| `GET /api/resources/{type}/{id}` | 1件 |
