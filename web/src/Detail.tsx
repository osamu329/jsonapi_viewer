// リソースの詳細（attributes と relationships）。メインと参照先の両方で使う。
import type { MouseEvent } from 'react'
import type { Ref, Relationship, Resource } from './api'
import { refKey, sameRef, titleOf, typeDef, useData, useResource } from './api'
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
              <span className="label">{c.label ?? c.key}</span>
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
                <th>{k}</th>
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
          <RelationshipView key={name} name={name} rel={rel} selected={selected} onSelectRef={onSelectRef} />
        ))}
      </section>
      <footer className="source">{r.source}</footer>
    </div>
  )
}

function RelationshipView({ name, rel, selected, onSelectRef }: { name: string; rel: Relationship } & Omit<Props, 'target'>) {
  const data = rel.data
  if (data === undefined)
    return (
      <div className="rel-one">
        <span className="rel-name">{name}</span> <span className="null">data なし</span>
      </div>
    )
  if (data === null || !Array.isArray(data))
    return (
      <div className="rel-one">
        <span className="rel-name">{name}</span>
        {data === null ? (
          <span className="null">null</span>
        ) : (
          <button className={sameRef(data, selected) ? 'ref selected' : 'ref'} onClick={(e) => onSelectRef(data, e)}>
            <span className="type">{data.type}</span> <RefTitle target={data} />
          </button>
        )}
      </div>
    )
  return <RelationshipTable name={name} refs={data} selected={selected} onSelectRef={onSelectRef} />
}

function RelationshipTable({ name, refs, selected, onSelectRef }: { name: string; refs: Ref[] } & Omit<Props, 'target'>) {
  const config = useData((s) => s.config)
  const summary = refs.length > 0 ? typeDef(config, refs[0].type).summary : []
  return (
    <div className="rel-many">
      <div>
        <span className="rel-name">{name}</span> <span className="count">{refs.length}件</span>
      </div>
      {refs.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>type</th>
              <th>id</th>
              <th>名前</th>
              {summary.map((k) => <th key={k}>{k}</th>)}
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
