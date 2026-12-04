// Package server は索引を JSON で返す API と、埋め込んだフロントエンドを配信する。
package server

import (
	"encoding/json"
	"errors"
	"io/fs"
	"net/http"
	"path"
	"strings"

	"github.com/osamu329/jsonapi_viewer/internal/config"
	"github.com/osamu329/jsonapi_viewer/internal/loader"
	"github.com/osamu329/jsonapi_viewer/internal/repository"
)

type Server struct {
	repo   repository.Repository
	load   *loader.Result
	cfg    *config.Config
	static fs.FS
}

func New(repo repository.Repository, load *loader.Result, cfg *config.Config, static fs.FS) *Server {
	return &Server{repo: repo, load: load, cfg: cfg, static: static}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/meta", s.meta)
	mux.HandleFunc("GET /api/config", s.config)
	mux.HandleFunc("GET /api/types", func(w http.ResponseWriter, r *http.Request) {
		v, err := s.repo.Types(r.Context())
		respond(w, v, err)
	})
	mux.HandleFunc("GET /api/resources/{type}", func(w http.ResponseWriter, r *http.Request) {
		v, err := s.repo.List(r.Context(), r.PathValue("type"))
		respond(w, v, err)
	})
	mux.HandleFunc("GET /api/resources/{type}/{id}", func(w http.ResponseWriter, r *http.Request) {
		v, err := s.repo.Get(r.Context(), r.PathValue("type"), r.PathValue("id"))
		respond(w, v, err)
	})
	mux.Handle("/", s.spa())
	return mux
}

func (s *Server) meta(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, s.load)
}

func (s *Server) config(w http.ResponseWriter, r *http.Request) {
	types, err := s.repo.Types(r.Context())
	if err != nil {
		respond(w, nil, err)
		return
	}
	p, _ := s.cfg.ActiveProfile()
	sections := append([]config.Section{}, s.cfg.Sidebar.Sections...)
	if s.cfg.ShowUnlisted() {
		listed := map[string]bool{}
		for _, sec := range sections {
			for _, t := range sec.AllTypes() {
				listed[t] = true
			}
		}
		var rest []string
		for _, tc := range types {
			if !listed[tc.Type] {
				rest = append(rest, tc.Type)
			}
		}
		if len(rest) > 0 {
			sections = append(sections, config.Section{Title: "その他", Types: rest})
		}
	}
	writeJSON(w, map[string]any{
		"profile":          s.cfg.Profile,
		"timezone":         s.cfg.TimeZone,
		"commonAttributes": p.CommonAttributes,
		"sections":         sections,
		"types":            s.cfg.Types,
		"labels":           s.cfg.Labels,
	})
}

// spa は静的ファイルを返し、存在しないパスには index.html を返す。
func (s *Server) spa() http.Handler {
	files := http.FileServerFS(s.static)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := fs.Stat(s.static, "index.html"); err != nil {
			http.Error(w, "フロントエンドがビルドされていません。make build を実行してください。", http.StatusNotFound)
			return
		}
		p := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if p == "" {
			p = "index.html"
		}
		if _, err := fs.Stat(s.static, p); err != nil {
			r = r.Clone(r.Context())
			r.URL.Path = "/"
		}
		files.ServeHTTP(w, r)
	})
}

func respond(w http.ResponseWriter, v any, err error) {
	switch {
	case errors.Is(err, repository.ErrNotFound):
		http.Error(w, "not found", http.StatusNotFound)
	case err != nil:
		http.Error(w, err.Error(), http.StatusInternalServerError)
	default:
		writeJSON(w, v)
	}
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}
