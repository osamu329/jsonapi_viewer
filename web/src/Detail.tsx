// リソースの詳細（attributes と relationships）。メインと参照先の両方で使う。
import type { MouseEvent } from 'react'
import type { FieldKind, Ref, Relationship, Resource } from './api'
import { labelOf, refKey, sameRef, titleOf, typeDef, useData, useResource } from './api'
import { useView } from './store'
import { CommonValue, Value } from './Value'

type Props = {
  target: Ref
  selected?: Ref | null
  onSelectRef: (ref: Ref, e: MouseEvent) => void
}

export function Detail({ target, selected, onSelectRef }: Props) {
  const lookup = useResource(target)
  if (lookup.status === 'loading') return <div className="empty">読み込み中…</div>
  if (lookup.status === 'missing')
    return (
      <div className="empty">
        <span className="badge missing">未取得</span> {target.type} / {target.id} は読み込んだファイルにありません
      </div>
    )
  return <ResourceView r={lookup.resource} selected={selected} onSelectRef={onSelectRef} />
}

function ResourceView({ r, selected, onSelectRef }: { r: Resource } & Omit<Props, 'target'>) {
  const config = useData((s) => s.config)
  const common = config?.commonAttributes ?? []
  const commonKeys = new Set(common.map((c) => c.key))
  const attrs = Object.entries(r.attributes ?? {}).filter(([k]) => !commonKeys.has(k))
  const rels = Object.entries(r.relationships ?? {})
  return (
    <div className="detail">
      <header>
        <div className="type">{r.type} / {r.id}</div>
        <h2>{titleOf(config, r)}</h2>
        <div className="common">
          {common.map((c) => (
            <span key={c.key}>
              <span className="label">{c.label ?? labelOf(config, r.type, 'attributes', c.key) ?? c.key}</span>
              <CommonValue def={c} value={r.attributes?.[c.key]} />
            </span>
          ))}
        </div>
      </header>
      <section>
        <h3>Attributes</h3>
        <table className="attrs">
          <tbody>
            {attrs.map(([k, v]) => (
              <tr key={k}>
                <th><FieldName type={r.type} kind="attributes" name={k} /></th>
                <td><Value value={v} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h3>Relationships</h3>
        {rels.length === 0 && <div className="empty">なし</div>}
        {rels.map(([name, rel]) => (
          <RelationshipView key={name} owner={r.type} name={name} rel={rel} selected={selected} onSelectRef={onSelectRef} />
        ))}
      </section>
      <footer className="source">{r.source}</footer>
    </div>
  )
}

// relationships は 1:1 と 1:N で同じ見出しと表の形にそろえ、見出しで折りたためる。
// 折りたたみは「親の type + relationship 名」単位で覚える（users の articles を畳めば、どの user でも畳まれる）。
function RelationshipView({ owner, name, rel, selected, onSelectRef }: { owner: string; name: string; rel: Relationship } & Omit<Props, 'target'>) {
  const config = useData((s) => s.config)
  const collapsed = useView((s) => !!s.collapsed[`${owner}.${name}`])
  const toggle = useView((s) => s.toggleCollapsed)
  const data = rel.data
  const refs = data === undefined || data === null ? [] : Array.isArray(data) ? data : [data]
  const many = Array.isArray(data)
  const summary = refs.length > 0 ? typeDef(config, refs[0].type).summary : []
  const typeLabel = refs[0]?.type ?? ''
  const note = data === undefined ? 'data なし' : data === null ? 'null' : many ? `${refs.length}件` : '1:1'

  return (
    <div className={'rel' + (collapsed ? ' collapsed' : '')}>
      <button className="rel-head" onClick={() => toggle(`${owner}.${name}`)}>
        <span className="caret">{collapsed ? '▸' : '▾'}</span>
        <span className="rel-name"><FieldName type={owner} kind="relationships" name={name} /></span>
        <span className="type">{typeLabel}</span>
        <span className="count">{note}</span>
      </button>
      {!collapsed && refs.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>type</th>
              <th>id</th>
              <th>名前</th>
              {summary.map((k) => <th key={k}><FieldName type={refs[0].type} kind="attributes" name={k} /></th>)}
            </tr>
          </thead>
          <tbody>
            {refs.map((ref) => (
              <RefRow key={refKey(ref)} target={ref} summary={summary} selected={sameRef(ref, selected)} onClick={(e) => onSelectRef(ref, e)} />
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function RefRow({ target, summary, selected, onClick }: { target: Ref; summary: string[]; selected: boolean; onClick: (e: MouseEvent) => void }) {
  const lookup = useResource(target)
  const attrs = lookup.status === 'ok' ? lookup.resource.attributes ?? {} : {}
  return (
    <tr className={selected ? 'selected' : undefined} onClick={onClick}>
      <td className="type">{target.type}</td>
      <td>{target.id}</td>
      <td><RefTitle target={target} /></td>
      {summary.map((k) => (
        <td key={k}>{lookup.status === 'ok' && <Value value={attrs[k]} />}</td>
      ))}
    </tr>
  )
}

export function RefTitle({ target }: { target: Ref }) {
  const config = useData((s) => s.config)
  const lookup = useResource(target)
  if (lookup.status === 'loading') return <span className="null">…</span>
  if (lookup.status === 'missing')
    return (
      <span>
        {target.id} <span className="badge missing">未取得</span>
      </span>
    )
  return <span>{titleOf(config, lookup.resource)}</span>
}

// 表示名があれば「表示名 + 元の名前（小さく）」、無ければ元の名前だけを出す。
export function FieldName({ type, kind, name }: { type: string; kind: FieldKind; name: string }) {
  const config = useData((s) => s.config)
  const label = labelOf(config, type, kind, name)
  if (!label) return <>{name}</>
  return (
    <span className="field-name" title={name}>
      {label}
      <span className="key">{name}</span>
    </span>
  )
}
