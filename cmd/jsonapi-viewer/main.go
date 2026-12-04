// jsonapi-viewer はローカルの JSON:API レスポンスファイルを localhost で閲覧するビュアー。
//
//	jsonapi-viewer [flags] 'PATTERN'...
//	例: jsonapi-viewer -config viewer.yaml './dir/prefix-*.json'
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
	"github.com/osamu329/jsonapi_viewer/internal/loader"
	"github.com/osamu329/jsonapi_viewer/internal/repository/memory"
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
		fmt.Fprintf(os.Stderr, "usage: jsonapi-viewer [flags] 'PATTERN'...\n")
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

	patterns := flag.Args()
	if len(patterns) == 0 {
		patterns = cfg.Files
	}
	if len(patterns) == 0 {
		flag.Usage()
		os.Exit(2)
	}

	// 保存先は repository.Repository を満たせば差し替えられる（SQLite など）。
	repo := memory.New()
	res, err := loader.Load(context.Background(), repo, patterns)
	if err != nil {
		log.Fatal(err)
	}
	for _, w := range res.Warnings {
		log.Printf("warning: %s", w)
	}
	log.Printf("loaded %d files, %d resources", len(res.Files), res.Resources)

	log.Printf("http://%s/", *addr)
	log.Fatal(http.ListenAndServe(*addr, server.New(repo, res, cfg, web.Dist()).Handler()))
}
