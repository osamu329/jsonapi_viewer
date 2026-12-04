// Package filesystem はローカルのファイルから JSON:API のレスポンスを読み込む Repository。
//
// 読み込むファイルは root からの相対パスで指定し、glob パターン（** を含む）が使える。
// 起動時に一度だけ読み込み、インメモリの Store に格納する。
package filesystem

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"

	"github.com/bmatcuk/doublestar/v4"

	"github.com/osamu329/jsonapi_viewer/internal/jsonapi"
	"github.com/osamu329/jsonapi_viewer/internal/repository"
	"github.com/osamu329/jsonapi_viewer/internal/repository/memory"
)

const Type = "filesystem"

type Options struct {
	// Root は Paths の基準になるディレクトリ。
	Root string
	// Paths は Root からの相対パス（glob 可）。絶対パスや Root の外を指すパス（..）は使えない。
	Paths []string
}

// ValidatePaths は Paths が相対パスかつ Root の内側を指す glob パターンかを検証し、
// fs.FS で使える形（区切りは /、先頭の ./ なし）に正規化して返す。
func ValidatePaths(paths []string) ([]string, error) {
	if len(paths) == 0 {
		return nil, fmt.Errorf("paths が指定されていません")
	}
	out := make([]string, 0, len(paths))
	for _, p := range paths {
		if p == "" {
			return nil, fmt.Errorf("paths に空の要素があります")
		}
		slashed := filepath.ToSlash(p)
		if filepath.IsAbs(p) || path.IsAbs(slashed) || filepath.VolumeName(p) != "" {
			return nil, fmt.Errorf("paths には相対パスを指定してください: %q", p)
		}
		clean := path.Clean(slashed)
		if clean == ".." || strings.HasPrefix(clean, "../") {
			return nil, fmt.Errorf("paths は root の外を指せません: %q", p)
		}
		if !doublestar.ValidatePattern(clean) {
			return nil, fmt.Errorf("glob パターンが不正です: %q", p)
		}
		out = append(out, clean)
	}
	return out, nil
}

// Open はファイルを読み込んで Repository を返す。1ファイルの失敗は警告として記録し、残りを読み続ける。
func Open(ctx context.Context, opts Options) (repository.Repository, *repository.Info, error) {
	patterns, err := ValidatePaths(opts.Paths)
	if err != nil {
		return nil, nil, err
	}
	st, err := os.Stat(opts.Root)
	if err != nil {
		return nil, nil, fmt.Errorf("root: %w", err)
	}
	if !st.IsDir() {
		return nil, nil, fmt.Errorf("root はディレクトリではありません: %s", opts.Root)
	}
	store := memory.New()
	info, err := load(ctx, store, os.DirFS(opts.Root), patterns)
	if err != nil {
		return nil, nil, err
	}
	info.Root = opts.Root
	return store, info, nil
}

func load(ctx context.Context, store repository.Store, fsys fs.FS, patterns []string) (*repository.Info, error) {
	info := &repository.Info{Type: Type, Files: []string{}, Warnings: []string{}}
	seen := map[string]bool{}
	for _, p := range patterns {
		matches, err := doublestar.Glob(fsys, p, doublestar.WithFilesOnly())
		if err != nil {
			return nil, fmt.Errorf("pattern %q: %w", p, err)
		}
		if len(matches) == 0 {
			info.Warnings = append(info.Warnings, fmt.Sprintf("パターン %q に一致するファイルがありません", p))
		}
		sort.Strings(matches)
		for _, f := range matches {
			if seen[f] {
				continue
			}
			seen[f] = true
			if err := loadFile(ctx, store, fsys, f, info); err != nil {
				info.Warnings = append(info.Warnings, err.Error())
				continue
			}
			info.Files = append(info.Files, f)
		}
	}
	return info, nil
}

func loadFile(ctx context.Context, store repository.Store, fsys fs.FS, name string, info *repository.Info) error {
	b, err := fs.ReadFile(fsys, name)
	if err != nil {
		return err
	}
	var doc jsonapi.Document
	if err := json.Unmarshal(b, &doc); err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	var items []json.RawMessage
	d := bytes.TrimSpace(doc.Data)
	switch {
	case len(d) == 0 || bytes.Equal(d, []byte("null")):
	case d[0] == '[':
		if err := json.Unmarshal(d, &items); err != nil {
			return fmt.Errorf("%s: data: %w", name, err)
		}
	default:
		items = append(items, d)
	}
	items = append(items, doc.Included...)
	for i, raw := range items {
		var r jsonapi.Resource
		if err := json.Unmarshal(raw, &r); err != nil || r.Type == "" || r.ID == "" {
			info.Warnings = append(info.Warnings, fmt.Sprintf("%s: %d件目は type/id を持つリソースではありません", name, i+1))
			continue
		}
		r.Source = name
		prev, err := store.Put(ctx, r)
		if err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
		if prev != nil {
			info.Warnings = append(info.Warnings, fmt.Sprintf("%s/%s が重複しています（%s を %s で上書き）", r.Type, r.ID, prev.Source, name))
		} else {
			info.Resources++
		}
	}
	return nil
}
