// Package repository はリソースの保存先を抽象化する。
// 実装はインメモリ（memory）を用意しており、SQLite などに差し替えられる。
package repository

import (
	"context"
	"errors"

	"github.com/osamu329/jsonapi_viewer/internal/jsonapi"
)

var ErrNotFound = errors.New("resource not found")

type Repository interface {
	// Put はリソースを保存する。同じ type+id が既にあれば上書きし、上書き前のものを返す。
	Put(ctx context.Context, r jsonapi.Resource) (replaced *jsonapi.Resource, err error)
	// Get は見つからなければ ErrNotFound を返す。
	Get(ctx context.Context, typ, id string) (*jsonapi.Resource, error)
	// List は type のリソースを最初に読み込んだ順で返す。
	List(ctx context.Context, typ string) ([]jsonapi.Resource, error)
	// Types は type ごとの件数を type 名順で返す。
	Types(ctx context.Context) ([]jsonapi.TypeCount, error)
}
