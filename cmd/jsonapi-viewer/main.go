// jsonapi-viewer はローカルの JSON:API レスポンスファイルを localhost で閲覧するビュアー。
//
//	jsonapi-viewer [flags] ['PATTERN'...]
//
// 読み込むファイルは設定ファイルの repository で指定する。
// PATTERN を渡すと、カレントディレクトリを root にして repository.paths を上書きする（一時的に別のファイルを見るとき用）。
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"

	"github.com/osamu329/jsonapi_viewer/internal/config"
	"github.com/osamu329/jsonapi_viewer/internal/repository/filesystem"
	"github.com/osamu329/jsonapi_viewer/internal/server"
	"github.com/osamu329/jsonapi_viewer/web"
)

func main() {
	cfgPath := flag.String("config", "viewer.yaml", "設定ファイル（無ければ既定値）")
	labels := flag.String("labels", "", "フィールドの表示名ファイル（設定ファイルの labels を上書き）")
	tz := flag.String("tz", "", "日時の表示タイムゾーン（設定ファイルの timezone を上書き。例: Asia/Tokyo）")
	profile := flag.String("profile", "", "使うプロファイル（設定ファイルの profile を上書き）")
	addr := flag.String("addr", "127.0.0.1:8080", "待ち受けアドレス")
	flag.Usage = func() {
		fmt.Fprintf(os.Stderr, "usage: jsonapi-viewer [flags] ['PATTERN'...]\n")
		fmt.Fprintf(os.Stderr, "  読み込むファイルは設定ファイルの repository.paths で指定します。\n")
		fmt.Fprintf(os.Stderr, "  PATTERN を渡すと、カレントディレクトリを基準に paths を上書きします（相対パス・glob）。\n")
		flag.PrintDefaults()
	}
	flag.Parse()

	cfg, err := config.Load(*cfgPath)
	switch {
	case errors.Is(err, fs.ErrNotExist):
		cfg = config.Default()
	case err != nil:
		log.Fatal(err)
	default:
		log.Printf("config: %s", *cfgPath)
	}
	if *profile != "" {
		cfg.Profile = *profile
	}
	if *tz != "" {
		cfg.TimeZone = *tz
	}
	if err := cfg.Validate(); err != nil {
		log.Fatal(err)
	}
	if *labels != "" {
		cfg.LabelsFile = *labels
	}
	if cfg.LabelsFile != "" {
		l, err := config.LoadLabels(cfg.LabelsFile)
		if err != nil {
			log.Fatal(err)
		}
		cfg.Labels = l
		log.Printf("labels: %s", cfg.LabelsFile)
	}

	repoCfg := cfg.Repository
	if args := flag.Args(); len(args) > 0 {
		wd, err := os.Getwd()
		if err != nil {
			log.Fatal(err)
		}
		repoCfg.Root, repoCfg.Paths = wd, args
	}
	if len(repoCfg.Paths) == 0 {
		fmt.Fprintln(os.Stderr, "読み込むファイルがありません。設定ファイルの repository.paths を書くか、PATTERN を渡してください。")
		flag.Usage()
		os.Exit(2)
	}

	repo, info, err := filesystem.Open(context.Background(), filesystem.Options{Root: repoCfg.Root, Paths: repoCfg.Paths})
	if err != nil {
		log.Fatalf("repository: %v", err)
	}
	for _, w := range info.Warnings {
		log.Printf("warning: %s", w)
	}
	log.Printf("repository: %s %s (%d files, %d resources)", info.Type, info.Root, len(info.Files), info.Resources)

	log.Printf("http://%s/", *addr)
	log.Fatal(http.ListenAndServe(*addr, server.New(repo, info, cfg, web.Dist()).Handler()))
}
