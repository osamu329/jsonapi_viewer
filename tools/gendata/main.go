// gendata は件数の多いテスト用レスポンスファイルを出力する。
//
//	go run ./tools/gendata -n 2000 -groups 20 -o testdata/big.json
//
// -groups を指定すると、bulk を to-many で参照する親リソース（{type}groups）も出力する。
// 親の 0 番は全件を参照し（1:N が巨大な場合の確認用）、1 番以降は残りを順に振り分けて参照する。
// bulk 側にも、振り分け先の親への to-one（group）を付ける。
//
// Windows PowerShell 5.1 のリダイレクト（>）は UTF-16 で書き出すため、-o で直接ファイルに書く。
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
)

func main() {
	n := flag.Int("n", 2000, "件数")
	typ := flag.String("type", "bulk", "type 名（サンプルの users と id が衝突しないよう既定は bulk）")
	groups := flag.Int("groups", 0, "bulk を to-many で参照する親リソースの件数（0 なら出力しない）")
	out := flag.String("o", "", "出力ファイル（省略時は標準出力）")
	flag.Parse()

	groupType := *typ + "groups"
	ref := func(t string, id int) map[string]string { return map[string]string{"type": t, "id": fmt.Sprint(id)} }
	// bulk i の振り分け先。親が 1 件だけなら 0 番（全件を参照する親）にする。
	groupOf := func(i int) int {
		if *groups <= 1 {
			return 0
		}
		return 1 + i%(*groups-1)
	}

	data := make([]map[string]any, 0, *n)
	for i := range *n {
		rels := map[string]any{
			"organization": map[string]any{"data": map[string]string{"type": "organizations", "id": "1"}},
		}
		if *groups > 0 {
			rels["group"] = map[string]any{"data": ref(groupType, groupOf(i))}
		}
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
			"relationships": rels,
		})
	}
	for g := range *groups {
		items := []map[string]string{}
		for i := range *n {
			if g == 0 || groupOf(i) == g {
				items = append(items, ref(*typ, i))
			}
		}
		data = append(data, map[string]any{
			"type": groupType,
			"id":   fmt.Sprint(g),
			"attributes": map[string]any{
				"name":        fmt.Sprintf("%s%d", groupType, g),
				"description": fmt.Sprintf("%s を %d 件参照する", *typ, len(items)),
			},
			"relationships": map[string]any{
				"items": map[string]any{"data": items},
			},
		})
	}
	w := os.Stdout
	if *out != "" {
		f, err := os.Create(*out)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		defer f.Close()
		w = f
	}
	if err := json.NewEncoder(w).Encode(map[string]any{"data": data}); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
