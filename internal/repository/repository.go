// Package repository はビュアーが読むデータの出どころを抽象化する。
//
// サーバーは読み取り専用の Repository だけを使う。実装は設定ファイルの repository.type で選ぶ
// （今は filesystem のみ）。filesystem はファイルを読み込んでインメモリの Store に格納する。
package repository

import (
	"context"
	"errors"

	"github.com/osamu329/jsonapi_viewer/internal/jsonapi"
)

var ErrNotFound = errors.New("resource not found")

// Repository はサーバーが使う読み取り用のインターフェース。
type Repository interface {
	// Get は見つからなければ ErrNotFound を返す。
	Get(ctx context.Context, typ, id string) (*jsonapi.Resource, error)
	// List は type のリソースを最初に読み込んだ順で返す。
	List(ctx context.Context, typ string) ([]jsonapi.Resource, error)
	// Types は type ごとの件数を type 名順で返す。
	Types(ctx context.Context) ([]jsonapi.TypeCount, error)
}

// Store は書き込みもできる保存先。filesystem などの Repository が内部で使う。
type Store interface {
	Repository
	// Put はリソースを保存する。同じ type+id が既にあれば上書きし、上書き前のものを返す。
	Put(ctx context.Context, r jsonapi.Resource) (replaced *jsonapi.Resource, err error)
}

// Info は Repository を開いたときの結果。画面の「Nファイル / N件 / 警告」に使う。
type Info struct {
	Type      string   `json:"type"`
	Root      string   `json:"root,omitempty"`
	Files     []string `json:"files"`
	Resources int      `json:"resources"`
	Warnings  []string `json:"warnings"`
}
