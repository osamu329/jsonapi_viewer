package config

import (
	"fmt"
	"os"

	"github.com/goccy/go-yaml"
)

// Labels は attributes / relationships のフィールド名に付ける表示名（日本語名など）。
// type ごとの指定が common より優先される。
type Labels struct {
	Common FieldLabels            `yaml:"common" json:"common"`
	Types  map[string]FieldLabels `yaml:"types" json:"types"`
}

// FieldLabels は attributes と relationships の表示名を分けて持つ。
type FieldLabels struct {
	Attributes    map[string]string `yaml:"attributes" json:"attributes"`
	Relationships map[string]string `yaml:"relationships" json:"relationships"`
}

func LoadLabels(path string) (*Labels, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var l Labels
	if err := yaml.UnmarshalWithOptions(b, &l, yaml.Strict()); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	return &l, nil
}
