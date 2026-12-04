// Package loader はパターンに一致するレスポンスファイルを読み込み、Repository に格納する。
package loader

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"

	"github.com/osamu329/jsonapi_viewer/internal/jsonapi"
	"github.com/osamu329/jsonapi_viewer/internal/repository"
)

type Result struct {
	Files     []string `json:"files"`
	Resources int      `json:"resources"`
	Warnings  []string `json:"warnings"`
}

// Load はパターン（filepath.Glob 形式。例: ./dir/prefix-*.json）に一致するファイルを読み込む。
// 1ファイルの失敗は警告として記録し、残りの読み込みを続ける。
func Load(ctx context.Context, repo repository.Repository, patterns []string) (*Result, error) {
	res := &Result{Files: []string{}, Warnings: []string{}}
	seen := map[string]bool{}
	for _, p := range patterns {
		matches, err := filepath.Glob(p)
		if err != nil {
			return nil, fmt.Errorf("bad pattern %q: %w", p, err)
		}
		if len(matches) == 0 {
			res.Warnings = append(res.Warnings, fmt.Sprintf("パターン %q に一致するファイルがありません", p))
		}
		sort.Strings(matches)
		for _, f := range matches {
			if seen[f] {
				continue
			}
			seen[f] = true
			if err := loadFile(ctx, repo, f, res); err != nil {
				res.Warnings = append(res.Warnings, err.Error())
				continue
			}
			res.Files = append(res.Files, f)
		}
	}
	return res, nil
}

func loadFile(ctx context.Context, repo repository.Repository, path string, res *Result) error {
	b, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	var doc jsonapi.Document
	if err := json.Unmarshal(b, &doc); err != nil {
		return fmt.Errorf("%s: %w", path, err)
	}
	var items []json.RawMessage
	d := bytes.TrimSpace(doc.Data)
	switch {
	case len(d) == 0 || bytes.Equal(d, []byte("null")):
	case d[0] == '[':
		if err := json.Unmarshal(d, &items); err != nil {
			return fmt.Errorf("%s: data: %w", path, err)
		}
	default:
		items = append(items, d)
	}
	items = append(items, doc.Included...)
	for i, raw := range items {
		var r jsonapi.Resource
		if err := json.Unmarshal(raw, &r); err != nil || r.Type == "" || r.ID == "" {
			res.Warnings = append(res.Warnings, fmt.Sprintf("%s: %d件目は type/id を持つリソースではありません", path, i+1))
			continue
		}
		r.Source = path
		prev, err := repo.Put(ctx, r)
		if err != nil {
			return fmt.Errorf("%s: %w", path, err)
		}
		if prev != nil {
			res.Warnings = append(res.Warnings, fmt.Sprintf("%s/%s が重複しています（%s を %s で上書き）", r.Type, r.ID, prev.Source, path))
		} else {
			res.Resources++
		}
	}
	return nil
}
