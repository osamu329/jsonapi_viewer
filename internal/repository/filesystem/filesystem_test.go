package filesystem_test

import (
	"context"
	"errors"
	"testing"

	"github.com/osamu329/jsonapi_viewer/internal/repository"
	"github.com/osamu329/jsonapi_viewer/internal/repository/filesystem"
)

const root = "../../../testdata"

func TestOpenSample(t *testing.T) {
	ctx := context.Background()
	repo, info, err := filesystem.Open(ctx, filesystem.Options{Root: root, Paths: []string{"sample/sample-*.json"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(info.Files) != 4 || info.Resources != 9 || len(info.Warnings) != 0 {
		t.Fatalf("unexpected info: %+v", info)
	}
	if _, err := repo.Get(ctx, "users", "10"); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.Get(ctx, "users", "99"); !errors.Is(err, repository.ErrNotFound) {
		t.Fatalf("want ErrNotFound, got %v", err)
	}
}

func TestOpenDoubleStarAndMultiplePaths(t *testing.T) {
	ctx := context.Background()
	_, info, err := filesystem.Open(ctx, filesystem.Options{Root: root, Paths: []string{
		"**/sample-users.json",
		"./sample/sample-tags.json", // 先頭の ./ は取り除かれる
		"sample/sample-users.json",  // 既に読んだファイルは読み直さない
		"none/*.json",
	}})
	if err != nil {
		t.Fatal(err)
	}
	if len(info.Files) != 2 || info.Resources != 4 {
		t.Fatalf("unexpected info: %+v", info)
	}
	if len(info.Warnings) != 1 {
		t.Fatalf("want 1 warning for unmatched pattern, got %v", info.Warnings)
	}
}

func TestValidatePaths(t *testing.T) {
	bad := [][]string{
		nil,
		{""},
		{"/abs/*.json"},
		{"../outside/*.json"},
		{"sample/../../outside.json"},
		{"sample/[.json"},
	}
	for _, p := range bad {
		if _, err := filesystem.ValidatePaths(p); err == nil {
			t.Errorf("ValidatePaths(%q): want error", p)
		}
	}
	got, err := filesystem.ValidatePaths([]string{"./a/b/*.json", `a\c\**\*.json`})
	if err != nil {
		t.Fatal(err)
	}
	if got[0] != "a/b/*.json" {
		t.Errorf("got %q", got[0])
	}
}
