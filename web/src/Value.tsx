// attributes の値の表示。
import type { CommonAttribute } from './api'
import { useData } from './api'

export function Value({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="null">null</span>
  if (typeof value === 'object') {
    if (Array.isArray(value) && value.every((v) => v === null || typeof v !== 'object')) {
      return <span>{value.map(String).join(', ')}</span>
    }
    return <pre className="json">{JSON.stringify(value, null, 2)}</pre>
  }
  if (typeof value === 'boolean') return <span className="bool">{String(value)}</span>
  return <span>{String(value)}</span>
}

export function CommonValue({ def, value }: { def: CommonAttribute; value: unknown }) {
  const timeZone = useData((s) => s.config?.timezone) || undefined
  if (def.type === 'datetime' && typeof value === 'string') {
    const d = new Date(value)
    if (!Number.isNaN(d.getTime()))
      return <span title={value}>{d.toLocaleString('ja-JP', { timeZone, timeZoneName: 'short' })}</span>
  }
  return <Value value={value} />
}
