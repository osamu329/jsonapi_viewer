package loader_test

import (
	"context"
	"errors"
	"testing"

	"github.com/osamu329/jsonapi_viewer/internal/loader"
	"github.com/osamu329/jsonapi_viewer/internal/repository"
	"github.com/osamu329/jsonapi_viewer/internal/repository/memory"
)

func TestLoadSample(t *testing.T) {
	ctx := context.Background()
	repo := memory.New()
	res, err := loader.Load(ctx, repo, []string{"../../testdata/sample/sample-*.json"})
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Files) != 4 || res.Resources != 9 || len(res.Warnings) != 0 {
		t.Fatalf("unexpected result: %+v", res)
	}
	if _, err := repo.Get(ctx, "users", "10"); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.Get(ctx, "users", "99"); !errors.Is(err, repository.ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
}

func TestLoadDuplicateAndNoMatch(t *testing.T) {
	ctx := context.Background()
	repo := memory.New()
	p := "../../testdata/sample/sample-tags.json"
	res, err := loader.Load(ctx, repo, []string{p, "../../testdata/none-*.json"})
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Warnings) != 1 {
		t.Fatalf("want 1 warning for unmatched pattern, got %v", res.Warnings)
	}
	// 同じファイルを別のパターンで再読み込みすると重複として警告される
	res, _ = loader.Load(ctx, repo, []string{p})
	if len(res.Warnings) != 2 {
		t.Fatalf("want 2 duplicate warnings, got %v", res.Warnings)
	}
}
