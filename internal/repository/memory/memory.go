// Package memory はインメモリの Repository 実装。
package memory

import (
	"context"
	"sort"
	"sync"

	"github.com/osamu329/jsonapi_viewer/internal/jsonapi"
	"github.com/osamu329/jsonapi_viewer/internal/repository"
)

type key struct{ typ, id string }

type Repo struct {
	mu        sync.RWMutex
	resources map[key]jsonapi.Resource
	byType    map[string][]key
}

var _ repository.Repository = (*Repo)(nil)

func New() *Repo {
	return &Repo{resources: map[key]jsonapi.Resource{}, byType: map[string][]key{}}
}

func (m *Repo) Put(_ context.Context, r jsonapi.Resource) (*jsonapi.Resource, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	k := key{r.Type, r.ID}
	var replaced *jsonapi.Resource
	if prev, ok := m.resources[k]; ok {
		replaced = &prev
	} else {
		m.byType[r.Type] = append(m.byType[r.Type], k)
	}
	m.resources[k] = r
	return replaced, nil
}

func (m *Repo) Get(_ context.Context, typ, id string) (*jsonapi.Resource, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	r, ok := m.resources[key{typ, id}]
	if !ok {
		return nil, repository.ErrNotFound
	}
	return &r, nil
}

func (m *Repo) List(_ context.Context, typ string) ([]jsonapi.Resource, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make([]jsonapi.Resource, 0, len(m.byType[typ]))
	for _, k := range m.byType[typ] {
		out = append(out, m.resources[k])
	}
	return out, nil
}

func (m *Repo) Types(_ context.Context) ([]jsonapi.TypeCount, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make([]jsonapi.TypeCount, 0, len(m.byType))
	for t, ks := range m.byType {
		out = append(out, jsonapi.TypeCount{Type: t, Count: len(ks)})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Type < out[j].Type })
	return out, nil
}
