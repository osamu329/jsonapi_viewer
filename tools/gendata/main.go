// gendata は件数の多いテスト用レスポンスファイルを出力する。
//
//	go run ./tools/gendata -n 2000 > testdata/big-users.json
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
)

func main() {
	n := flag.Int("n", 2000, "件数")
	typ := flag.String("type", "users", "type 名")
	flag.Parse()

	data := make([]map[string]any, 0, *n)
	for i := range *n {
		data = append(data, map[string]any{
			"type": *typ,
			"id":   fmt.Sprint(i),
			"attributes": map[string]any{
				"name":        fmt.Sprintf("%s%d", *typ, i),
				"longName":    fmt.Sprintf("テスト %d", i),
				"description": "スクロール確認用のダミーデータ",
				"createdAt":   "2024-04-02T10:00:00Z",
				"updatedAt":   "2025-02-01T08:00:00Z",
			},
			"relationships": map[string]any{
				"organization": map[string]any{"data": map[string]string{"type": "organizations", "id": "1"}},
			},
		})
	}
	enc := json.NewEncoder(os.Stdout)
	if err := enc.Encode(map[string]any{"data": data}); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
