// Package jsonapi は JSON:API のリソースを表す型を定義する。
package jsonapi

import "encoding/json"

// Resource は1件のリソース。attributes などは元の順序を保つため生のまま持つ。
type Resource struct {
	Type          string          `json:"type"`
	ID            string          `json:"id"`
	Attributes    json.RawMessage `json:"attributes,omitempty"`
	Relationships json.RawMessage `json:"relationships,omitempty"`
	Links         json.RawMessage `json:"links,omitempty"`
	Meta          json.RawMessage `json:"meta,omitempty"`
	Source        string          `json:"source"` // 読み込み元のファイル
}

// Document はレスポンスファイルのトップレベル。
type Document struct {
	Data     json.RawMessage   `json:"data"`
	Included []json.RawMessage `json:"included"`
}

type TypeCount struct {
	Type  string `json:"type"`
	Count int    `json:"count"`
}
