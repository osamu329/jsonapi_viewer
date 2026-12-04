package config

import (
	"fmt"
	"os"

	"github.com/goccy/go-yaml"
)

// Labels は attributes / relationships のフィールド名に付ける表示名（日本語名など）。
// type ごとの指定が common より優先される。
type Labels struct {
	Common map[string]string            `yaml:"common" json:"common"`
	Types  map[string]map[string]string `yaml:"types" json:"types"`
}

func LoadLabels(path string) (*Labels, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var l Labels
	if err := yaml.Unmarshal(b, &l); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	return &l, nil
}
