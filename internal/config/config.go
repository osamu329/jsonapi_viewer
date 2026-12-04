// Package config はビュアーの設定ファイル（YAML）を読み込む。
package config

import (
	"fmt"
	"os"
	"path/filepath"
	"time"
	_ "time/tzdata" // Windows など tz データベースが無い環境でもタイムゾーン名を検証できるようにする

	"github.com/goccy/go-yaml"
)

type Config struct {
	// Repository は読み込むデータの出どころ。
	Repository RepositoryConfig `yaml:"repository" json:"-"`
	Profile    string           `yaml:"profile" json:"profile"`
	// TimeZone は日時の表示に使うタイムゾーン（IANA 名。例: Asia/Tokyo, UTC）。空ならブラウザのタイムゾーン。
	TimeZone string             `yaml:"timezone" json:"timezone,omitempty"`
	Profiles map[string]Profile `yaml:"profiles" json:"-"`
	Sidebar  Sidebar            `yaml:"sidebar" json:"sidebar"`
	Types    map[string]TypeDef `yaml:"types" json:"types"`
	// LabelsFile はフィールドの表示名を書いたファイル。相対パスは設定ファイルの場所から解決する。
	LabelsFile string  `yaml:"labels" json:"-"`
	Labels     *Labels `yaml:"-" json:"labels,omitempty"`
}

// RepositoryConfig は設定ファイルの repository。type は今は filesystem のみ。
type RepositoryConfig struct {
	Type string `yaml:"type"`
	// Root は paths の基準ディレクトリ。省略時は設定ファイルのあるディレクトリ。相対パスは設定ファイルの場所から解決する。
	Root string `yaml:"root"`
	// Paths は root からの相対パス（glob 可、** 可）。
	Paths []string `yaml:"paths"`
}

type Profile struct {
	CommonAttributes []CommonAttribute `yaml:"common_attributes" json:"commonAttributes"`
}

type CommonAttribute struct {
	Key   string `yaml:"key" json:"key"`
	Label string `yaml:"label" json:"label,omitempty"`
	Type  string `yaml:"type" json:"type,omitempty"` // datetime | string
}

type Sidebar struct {
	Sections     []Section `yaml:"sections" json:"sections"`
	ShowUnlisted *bool     `yaml:"show_unlisted" json:"-"`
}

// Section は縦タブ1つ分。types に直接並べるほか、groups でサブセクションに分けられる。
type Section struct {
	Title  string   `yaml:"title" json:"title"`
	Short  string   `yaml:"short" json:"short,omitempty"`
	Types  []string `yaml:"types" json:"types"`
	Groups []Group  `yaml:"groups" json:"groups,omitempty"`
}

// Group はセクション内のサブセクション。
type Group struct {
	Title string   `yaml:"title" json:"title"`
	Types []string `yaml:"types" json:"types"`
}

// AllTypes はセクションに含まれる type を、types、groups の順で返す。
func (s Section) AllTypes() []string {
	out := append([]string{}, s.Types...)
	for _, g := range s.Groups {
		out = append(out, g.Types...)
	}
	return out
}

type TypeDef struct {
	Title   string   `yaml:"title" json:"title,omitempty"`
	Summary []string `yaml:"summary" json:"summary,omitempty"`
}

// Default は設定ファイルが無いときの既定値。
func Default() *Config {
	return &Config{
		Profile:  "default",
		Profiles: map[string]Profile{"default": {}},
		Types:    map[string]TypeDef{"_default": {Title: "name", Summary: []string{"longName", "description"}}},
	}
}

func Load(path string) (*Config, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	c := Default()
	c.Types = nil
	// 未知のキー（綴り間違いや廃止したキー）はエラーにする。
	if err := yaml.UnmarshalWithOptions(b, c, yaml.Strict()); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	if c.Types == nil {
		c.Types = Default().Types
	}
	dir := filepath.Dir(path)
	if c.LabelsFile != "" && !filepath.IsAbs(c.LabelsFile) {
		c.LabelsFile = filepath.Join(dir, c.LabelsFile)
	}
	if !filepath.IsAbs(c.Repository.Root) {
		c.Repository.Root = filepath.Join(dir, c.Repository.Root)
	}
	return c, nil
}

func (c *Config) ActiveProfile() (Profile, error) {
	if c.Profile == "" {
		return Profile{}, nil
	}
	p, ok := c.Profiles[c.Profile]
	if !ok {
		return Profile{}, fmt.Errorf("profile %q is not defined", c.Profile)
	}
	return p, nil
}

// Validate は設定の値を検証する。
func (c *Config) Validate() error {
	if _, err := c.ActiveProfile(); err != nil {
		return err
	}
	switch c.Repository.Type {
	case "", "filesystem":
	default:
		return fmt.Errorf("repository.type %q には対応していません（filesystem のみ）", c.Repository.Type)
	}
	if c.TimeZone != "" {
		if _, err := time.LoadLocation(c.TimeZone); err != nil {
			return fmt.Errorf("timezone %q: %w", c.TimeZone, err)
		}
	}
	return nil
}

func (c *Config) ShowUnlisted() bool {
	return c.Sidebar.ShowUnlisted == nil || *c.Sidebar.ShowUnlisted
}
