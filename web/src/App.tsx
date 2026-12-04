import type { CSSProperties, MouseEvent } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { Ref, Section } from './api'
import { allTypes, refKey, titleOf, typeDef, useData, useResource, useTypeList } from './api'
import { Detail, RefTitle } from './Detail'
import { current, useView } from './store'
import { Value } from './Value'

// Ctrl/⌘＋クリックか中クリックなら新しいタブで開く。
const wantsNewTab = (e: MouseEvent) => e.ctrlKey || e.metaKey || e.button === 1

export default function App() {
  const init = useData((s) => s.init)
  const config = useData((s) => s.config)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    init().catch((e: unknown) => setError(String(e)))
  }, [init])
  useHashSync(config !== null)
  useDocumentTitle()

  if (error) return <div className="empty">API に接続できません: {error}</div>
  if (!config) return <div className="empty">読み込み中…</div>
  return (
    <div className="app">
      <TypeDrawer />
      <ResourceList />
      <Workspace />
    </div>
  )
}

// ブラウザのタブの文字列を、開いているリソースに合わせる。type:name（例：bulk:bulk1）、名前が無ければ type:id。
const APP_TITLE = 'JSON:API Viewer'

function useDocumentTitle() {
  const config = useData((s) => s.config)
  const cur = useView((s) => current(s.tabs.find((t) => t.id === s.activeId)))
  const lookup = useResource(cur ?? null)
  const name = lookup.status === 'ok' ? titleOf(config, lookup.resource) : null
  useEffect(() => {
    if (!cur) {
      document.title = APP_TITLE
      return
    }
    document.title = `${cur.type}:${name ?? cur.id}`
  }, [cur, name])
}

// URL のハッシュ。#/type/id がメイン、?side=type/id が参照先ペインのリソース。
// type と id はそれぞれ encodeURIComponent するので、/ や ? を含んでいても区切りと混ざらない。
const encRef = (r: Ref) => `${encodeURIComponent(r.type)}/${encodeURIComponent(r.id)}`

function decRef(s: string): Ref | null {
  const i = s.indexOf('/')
  if (i <= 0 || i === s.length - 1) return null
  return { type: decodeURIComponent(s.slice(0, i)), id: decodeURIComponent(s.slice(i + 1)) }
}

function hashOf(main: Ref | null | undefined, side?: Ref | null): string {
  if (!main) return ''
  return `#/${encRef(main)}` + (side ? `?side=${encRef(side)}` : '')
}

function parseHash(): { main: Ref; side: Ref | null } | null {
  const h = location.hash
  if (!h.startsWith('#/')) return null
  const q = h.indexOf('?')
  const main = decRef(h.slice(2, q < 0 ? undefined : q))
  if (!main) return null
  const side = q < 0 ? null : new URLSearchParams(h.slice(q + 1)).get('side')
  return { main, side: side ? decRef(side) : null }
}

// アクティブなタブのリソース（と参照先ペインのリソース）を URL のハッシュに反映する。
// 起動時は URL のリソースを新しいタブに、アドレスバーでハッシュを書き換えたとき（hashchange）は今のタブに開く。
// 自分で書き換える replaceState では hashchange は起きない。
function useHashSync(ready: boolean) {
  const tab = useView((s) => s.tabs.find((t) => t.id === s.activeId))
  const cur = current(tab)
  const side = tab?.side ?? null
  const open = useView((s) => s.open)
  const setSide = useView((s) => s.setSide)
  const restored = useRef(false)
  useEffect(() => {
    if (!ready) return
    // 起動時（リンクからブラウザの別タブで開いたときなど）は、既存のタブを書き換えないよう新しいタブに開く。
    const follow = (newTab: boolean) => {
      const h = parseHash()
      if (!h) return
      const now = useView.getState()
      const active = current(now.tabs.find((t) => t.id === now.activeId))
      if (!active || refKey(active) !== refKey(h.main)) open(h.main, newTab)
      setSide(h.side)
    }
    if (!restored.current) {
      restored.current = true
      follow(true)
    }
    const onHashChange = () => follow(false)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [ready, open, setSide])
  useEffect(() => {
    if (!restored.current) return
    const hash = hashOf(cur, side)
    if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname)
  }, [cur, side])
}

const NO_SECTIONS: Section[] = []

// 縦タブの色。本のインデックスタブのように、セクションごとに順に色を変える。
const TAB_COLORS = ['#f4d9a9', '#bfe1c8', '#c6d8f4', '#f2c6d0', '#dcd1f2']

function TypeDrawer() {
  const config = useData((s) => s.config)
  const counts = useData((s) => s.types)
  const selectedType = useView((s) => s.selectedType)
  const setSelectedType = useView((s) => s.setSelectedType)
  const [openSection, setOpenSection] = useState<number | null>(null)
  const sections = config?.sections ?? NO_SECTIONS
  const count = (t: string) => counts.find((c) => c.type === t)?.count ?? 0

  useEffect(() => {
    const first = sections[0] && allTypes(sections[0])[0]
    if (!selectedType && first) setSelectedType(first)
  }, [selectedType, sections, setSelectedType])

  const typeButtons = (types: string[]) =>
    types.map((t) => (
      <button
        key={t}
        className={t === selectedType ? 'selected' : undefined}
        onClick={() => {
          setSelectedType(t)
          setOpenSection(null)
        }}
      >
        <span>{t}</span>
        <span className="count">{count(t)}</span>
      </button>
    ))

  return (
    <nav className="strip">
      {sections.map((sec, i) => (
        <button
          key={sec.title}
          className={'vtab' + (openSection === i ? ' open' : '') + (selectedType && allTypes(sec).includes(selectedType) ? ' current' : '')}
          onClick={() => setOpenSection(openSection === i ? null : i)}
          title={sec.title}
          style={{ '--tab': TAB_COLORS[i % TAB_COLORS.length] } as CSSProperties}
        >
          {sec.short ?? sec.title}
        </button>
      ))}
      {openSection !== null && sections[openSection] && (
        <>
          <div className="drawer-backdrop" onClick={() => setOpenSection(null)} />
          <div className="drawer">
            <h3>{sections[openSection].title}</h3>
            {typeButtons(sections[openSection].types ?? [])}
            {(sections[openSection].groups ?? []).map((g) => (
              <div key={g.title} className="group">
                <h4>{g.title}</h4>
                {typeButtons(g.types ?? [])}
              </div>
            ))}
          </div>
        </>
      )}
    </nav>
  )
}

type Haystack = { all: string; id: string; name: string; nameRaw: string }

// 絞り込みの書式。name:xxx は名前（一覧のタイトル）の部分一致、name:/re/ は名前の正規表現、
// id:123 は id の先頭一致、接頭辞が無ければ id と attributes 全体の部分一致。大文字小文字は区別しない。
// 空なら match は null（絞り込まない）。正規表現が不正なら error を返し、絞り込まない。
type Matcher = { match: ((h: Haystack) => boolean) | null; error?: string }

function matcher(filter: string): Matcher {
  const m = filter.trim().match(/^(name|id):\s*(.*)$/i)
  const key = m ? m[1].toLowerCase() : null
  const raw = (m ? m[2] : filter).trim()
  if (!raw) return { match: null }
  if (key === 'name' && raw.startsWith('/')) {
    // 閉じの / は省略できる（入力途中でも絞り込めるように）。
    const body = raw.length > 1 && raw.endsWith('/') ? raw.slice(1, -1) : raw.slice(1)
    if (!body) return { match: null }
    try {
      const re = new RegExp(body, 'i')
      return { match: (h) => re.test(h.nameRaw) }
    } catch (e) {
      return { match: null, error: e instanceof Error ? e.message : String(e) }
    }
  }
  const q = raw.toLowerCase()
  if (key === 'name') return { match: (h) => h.name.includes(q) }
  if (key === 'id') return { match: (h) => h.id.startsWith(q) }
  return { match: (h) => h.all.includes(q) }
}

// 絞り込みの書式の説明。例をクリックすると入力欄に入る。
const FILTER_HELP: { syntax: string; desc: string; example: string }[] = [
  { syntax: 'xxx', desc: 'id と attributes 全体の部分一致', example: 'テスト 15' },
  { syntax: 'name:xxx', desc: '名前（一覧のタイトル）の部分一致', example: 'name:bulk19' },
  { syntax: 'name:/re/', desc: '名前の正規表現。閉じの / は省略できる', example: 'name:/^bulk1\\d$/' },
  { syntax: 'id:123', desc: 'id の先頭一致', example: 'id:12' },
]

function FilterHelp({ onPick, onClose }: { onPick: (q: string) => void; onClose: () => void }) {
  return (
    <div className="filter-help" role="tooltip">
      <div className="filter-help-body">
        <div className="filter-help-head">
          <strong>絞り込みの書式</strong>
          <button onClick={onClose} aria-label="閉じる">×</button>
        </div>
        <dl>
          {FILTER_HELP.map((h) => (
            <div key={h.syntax}>
              <dt><code>{h.syntax}</code></dt>
              <dd>
                {h.desc}
                <br />
                例：<button className="example" onClick={() => onPick(h.example)}><code>{h.example}</code></button>
              </dd>
            </div>
          ))}
        </dl>
        <p>大文字と小文字は区別しません。</p>
      </div>
    </div>
  )
}

// ブラウザの別タブで開くリンク（□に↗のアイコン）。行のクリック（今のタブで開く）には伝えない。
function OpenInBrowserTab({ target }: { target: Ref }) {
  const stop = (e: MouseEvent) => e.stopPropagation()
  return (
    <a
      className="open-external"
      href={hashOf(target)}
      target="_blank"
      rel="noopener"
      title="ブラウザの別タブで開く"
      aria-label={`${target.type}/${target.id} をブラウザの別タブで開く`}
      onClick={stop}
      onAuxClick={stop}
    >
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
        <path d="M9 2h5v5M14 2 7.5 8.5M12 9.5V13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </a>
  )
}

function ResourceList() {
  const config = useData((s) => s.config)
  const meta = useData((s) => s.meta)
  const type = useView((s) => s.selectedType)
  const cur = useView((s) => current(s.tabs.find((t) => t.id === s.activeId)))
  const open = useView((s) => s.open)
  const list = useTypeList(type)
  const [filter, setFilter] = useState('')
  const [showMeta, setShowMeta] = useState(false)
  const [pinHelp, setPinHelp] = useState(false)
  const [hoverHelp, setHoverHelp] = useState(false)
  const summary = type ? typeDef(config, type).summary : []

  // 絞り込み用の文字列は一覧ごとに1回だけ作る。
  const haystack = useMemo(
    () =>
      Array.isArray(list)
        ? list.map((r) => ({
            all: JSON.stringify([r.id, r.attributes]).toLowerCase(),
            id: r.id.toLowerCase(),
            name: titleOf(config, r).toLowerCase(),
            nameRaw: titleOf(config, r),
          }))
        : [],
    [list, config],
  )
  const { match, error: filterError } = useMemo(() => matcher(filter), [filter])
  const items = useMemo(() => {
    if (!Array.isArray(list)) return []
    return match ? list.filter((_, i) => match(haystack[i])) : list
  }, [list, haystack, match])

  // 仮想スクロール：見えている行（と前後数行）だけを描画する。行の高さは描画後に実測する。
  const scrollRef = useRef<HTMLUListElement>(null)
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 48,
    overscan: 10,
    getItemKey: (i) => items[i].id,
  })

  // 選択中のリソースが一覧の外に出ていたら、見える位置までスクロールする。
  const curKey = cur && cur.type === type ? cur.id : null
  useEffect(() => {
    if (curKey === null) return
    const i = items.findIndex((r) => r.id === curKey)
    if (i >= 0) virtualizer.scrollToIndex(i, { align: 'auto' })
  }, [curKey, items, virtualizer])

  return (
    <aside className="list">
      <header>
        <h2>
          {type ?? 'Type を選択'} {Array.isArray(list) && <span className="count">{items.length}件</span>}
        </h2>
        <div className="filter-row">
          <input
            placeholder="絞り込み（書式は ? を参照）"
            title={filterError}
            className={filterError ? 'invalid' : undefined}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          {/* ホバー（とフォーカス）で開き、クリックで開いたまま固定する。パネルは一覧の上に重ねて出す。 */}
          <div
            className="help-wrap"
            onMouseEnter={() => setHoverHelp(true)}
            onMouseLeave={() => setHoverHelp(false)}
            onFocus={() => setHoverHelp(true)}
            onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHoverHelp(false)}
          >
            <button
              className={'help-button' + (pinHelp ? ' active' : '')}
              onClick={() => setPinHelp(!pinHelp)}
              aria-expanded={pinHelp || hoverHelp}
              aria-label="絞り込みの書式"
            >
              ?
            </button>
            {(pinHelp || hoverHelp) && (
              <FilterHelp
                onPick={setFilter}
                onClose={() => {
                  setPinHelp(false)
                  setHoverHelp(false)
                }}
              />
            )}
          </div>
        </div>
        {filterError && <div className="filter-error">正規表現が不正です（{filterError}）</div>}
      </header>
      <ul ref={scrollRef}>
        <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
          {virtualizer.getVirtualItems().map((v) => {
            const r = items[v.index]
            return (
              <li
                key={v.key}
                data-index={v.index}
                ref={virtualizer.measureElement}
                style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${v.start}px)` }}
                className={curKey === r.id ? 'selected' : undefined}
                onClick={(e) => open({ type: r.type, id: r.id }, wantsNewTab(e))}
                onAuxClick={(e) => e.button === 1 && open({ type: r.type, id: r.id }, true)}
              >
                <div className="title-row">
                  <span className="title">{titleOf(config, r)}</span>
                  <span className="id">id: {r.id}</span>
                  <OpenInBrowserTab target={{ type: r.type, id: r.id }} />
                </div>
                {summary.map((k) =>
                  r.attributes?.[k] === undefined || r.attributes?.[k] === null ? null : (
                    <div key={k} className="summary"><Value value={r.attributes[k]} /></div>
                  ),
                )}
              </li>
            )
          })}
        </div>
      </ul>
      {meta && (
        <footer>
          <button onClick={() => setShowMeta(!showMeta)}>
            {meta.files.length}ファイル / {meta.resources}件
            {meta.warnings.length > 0 && <span className="warn"> / 警告{meta.warnings.length}</span>}
          </button>
          {showMeta && (
            <div className="meta">
              {meta.warnings.map((w) => <div key={w} className="warn">{w}</div>)}
              {meta.files.map((f) => <div key={f}>{f}</div>)}
            </div>
          )}
        </footer>
      )}
    </aside>
  )
}

// タブバー右端の「×▾」。すべてのタブ、または表示中のリソースの type ごとにまとめて閉じる。
function CloseTabsMenu() {
  const tabs = useView((s) => s.tabs)
  const closeType = useView((s) => s.closeType)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // メニューの外をクリックするか Esc で閉じる。
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // タブに出ている type と、その件数（タブに出ている順）。
  const counts = new Map<string, number>()
  for (const t of tabs) {
    const type = current(t)?.type
    if (type) counts.set(type, (counts.get(type) ?? 0) + 1)
  }
  const pick = (type: string | null) => {
    closeType(type)
    setOpen(false)
  }

  return (
    <div className="close-tabs" ref={ref}>
      <button
        className={open ? 'active' : undefined}
        disabled={tabs.length === 0}
        onClick={() => setOpen(!open)}
        title="タブをまとめて閉じる"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        ×<span className="caret">▾</span>
      </button>
      {open && (
        <div className="close-tabs-menu" role="menu">
          <button role="menuitem" onClick={() => pick(null)}>
            すべて閉じる<span className="count">{tabs.length}</span>
          </button>
          <div className="sep" />
          {[...counts].map(([type, n]) => (
            <button key={type} role="menuitem" onClick={() => pick(type)}>
              <span><span className="type-name">{type}</span> を閉じる</span>
              <span className="count">{n}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Workspace() {
  const tabs = useView((s) => s.tabs)
  const activeId = useView((s) => s.activeId)
  const { activate, close, back, forward, setSide, promoteSide, open } = useView()
  const tab = tabs.find((t) => t.id === activeId)
  const cur = current(tab)

  return (
    <main className="workspace">
      <div className="tabbar">
        <button disabled={!tab || tab.pos === 0} onClick={back} title="戻る">←</button>
        <button disabled={!tab || tab.pos >= tab.history.length - 1} onClick={forward} title="進む">→</button>
        <div className="tabs">
          {tabs.map((t) => {
            const c = current(t)
            return (
              <div
                key={t.id}
                className={'tab' + (t.id === activeId ? ' active' : '')}
                onClick={() => activate(t.id)}
                onAuxClick={(e) => e.button === 1 && close(t.id)}
              >
                {c && <TabLabel target={c} />}
                <button
                  className="close"
                  onClick={(e) => {
                    e.stopPropagation()
                    close(t.id)
                  }}
                >
                  ×
                </button>
              </div>
            )
          })}
        </div>
        <CloseTabsMenu />
      </div>
      {tab && cur ? (
        <div className="panes">
          <div className="pane main">
            <Detail
              key={refKey(cur)}
              target={cur}
              selected={tab.side}
              onSelectRef={(ref, e) => (wantsNewTab(e) ? open(ref, true) : setSide(ref))}
            />
          </div>
          <div className="pane side">
            {tab.side ? (
              <>
                <div className="side-actions">
                  <button onClick={() => promoteSide()}>メインで開く</button>
                  <button onClick={() => tab.side && open(tab.side, true)}>新しいタブで開く</button>
                  <button onClick={() => setSide(null)}>閉じる</button>
                </div>
                <Detail
                  key={refKey(tab.side)}
                  target={tab.side}
                  onSelectRef={(ref: Ref, e) => (wantsNewTab(e) ? open(ref, true) : promoteSide(ref))}
                />
              </>
            ) : (
              <div className="empty">relationships を選ぶと参照先を表示します</div>
            )}
          </div>
        </div>
      ) : (
        <div className="empty">一覧からリソースを選んでください（Ctrl/⌘＋クリックで新しいタブ）</div>
      )}
    </main>
  )
}

function TabLabel({ target }: { target: Ref }) {
  const lookup = useResource(target)
  return (
    <span className="label">
      <span className="type">{target.type}</span> {lookup.status === 'ok' ? <RefTitle target={target} /> : target.id}
    </span>
  )
}
