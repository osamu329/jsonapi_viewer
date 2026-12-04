// Go サーバーの API と、その結果のキャッシュ。
import { useEffect } from 'react'
import { create } from 'zustand'

export type Ref = { type: string; id: string }

export type Relationship = {
  data?: Ref | Ref[] | null
  links?: unknown
  meta?: unknown
}

export type Resource = {
  type: string
  id: string
  attributes?: Record<string, unknown>
  relationships?: Record<string, Relationship>
  links?: unknown
  meta?: unknown
  source: string
}

export type CommonAttribute = { key: string; label?: string; type?: string }
export type Group = { title: string; types: string[] | null }
export type Section = { title: string; short?: string; types: string[] | null; groups?: Group[] }

export const allTypes = (s: Section) => [...(s.types ?? []), ...(s.groups ?? []).flatMap((g) => g.types ?? [])]
export type TypeDef = { title?: string; summary?: string[] }
export type Config = {
  profile: string
  timezone?: string
  commonAttributes: CommonAttribute[] | null
  sections: Section[] | null
  types: Record<string, TypeDef> | null
  labels?: Labels | null
}
export type FieldLabels = {
  attributes: Record<string, string> | null
  relationships: Record<string, string> | null
}
export type Labels = {
  common: FieldLabels | null
  types: Record<string, FieldLabels | null> | null
}
export type FieldKind = 'attributes' | 'relationships'

// フィールド名の表示名。type ごとの指定 → common の順で探し、無ければ undefined。
export function labelOf(config: Config | null, type: string, kind: FieldKind, key: string): string | undefined {
  const l = config?.labels
  return l?.types?.[type]?.[kind]?.[key] ?? l?.common?.[kind]?.[key] ?? undefined
}
export type TypeCount = { type: string; count: number }
export type LoadResult = { files: string[]; resources: number; warnings: string[] }

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`${path}: ${res.status}`)
  return res.json() as Promise<T>
}

type ListState = Resource[] | 'loading' | 'error'

type DataState = {
  config: Config | null
  types: TypeCount[]
  meta: LoadResult | null
  lists: Record<string, ListState>
  init: () => Promise<void>
  ensureList: (type: string) => void
}

export const useData = create<DataState>((set, getState) => ({
  config: null,
  types: [],
  meta: null,
  lists: {},
  init: async () => {
    const [config, types, meta] = await Promise.all([
      get<Config>('/api/config'),
      get<TypeCount[]>('/api/types'),
      get<LoadResult>('/api/meta'),
    ])
    set({ config, types, meta })
  },
  ensureList: (type) => {
    if (getState().lists[type]) return
    set((s) => ({ lists: { ...s.lists, [type]: 'loading' } }))
    get<Resource[]>(`/api/resources/${encodeURIComponent(type)}`)
      .then((list) => set((s) => ({ lists: { ...s.lists, [type]: list } })))
      .catch(() => set((s) => ({ lists: { ...s.lists, [type]: 'error' } })))
  },
}))

export type Lookup = { status: 'loading' } | { status: 'missing' } | { status: 'ok'; resource: Resource }

// type+id でリソースを引く。type 単位の一覧をまとめて取得してキャッシュする。
export function useResource(ref: Ref | null): Lookup {
  const ensureList = useData((s) => s.ensureList)
  const type = ref?.type
  const list = useData((s) => (type ? s.lists[type] : undefined))
  useEffect(() => {
    if (type) ensureList(type)
  }, [type, ensureList])
  if (!ref) return { status: 'missing' }
  if (list === undefined || list === 'loading') return { status: 'loading' }
  if (list === 'error') return { status: 'missing' }
  const resource = list.find((r) => r.id === ref.id)
  return resource ? { status: 'ok', resource } : { status: 'missing' }
}

export function useTypeList(type: string | null): ListState | undefined {
  const ensureList = useData((s) => s.ensureList)
  const list = useData((s) => (type ? s.lists[type] : undefined))
  useEffect(() => {
    if (type) ensureList(type)
  }, [type, ensureList])
  return list
}

// 設定から type ごとの表示項目を決める。
export function typeDef(config: Config | null, type: string): Required<TypeDef> {
  const t = config?.types?.[type] ?? {}
  const d = config?.types?._default ?? {}
  return { title: t.title ?? d.title ?? 'name', summary: t.summary ?? d.summary ?? [] }
}

export function titleOf(config: Config | null, r: Resource): string {
  const a = r.attributes ?? {}
  for (const k of [typeDef(config, r.type).title, 'name', 'title']) {
    const v = a[k]
    if (v !== undefined && v !== null && v !== '') return String(v)
  }
  return r.id
}

export const sameRef = (a: Ref | null | undefined, b: Ref | null | undefined) =>
  !!a && !!b && a.type === b.type && a.id === b.id

export const refKey = (r: Ref) => `${r.type}/${r.id}`
