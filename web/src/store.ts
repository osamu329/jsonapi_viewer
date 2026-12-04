// 画面の状態（タブ・履歴・選択中の Type）。タブは localStorage に保存する。
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Ref } from './api'
import { sameRef } from './api'

export type Tab = {
  id: string
  history: Ref[]
  pos: number
  side: Ref | null // 参照先ペインに出しているリソース
}

type ViewState = {
  tabs: Tab[]
  activeId: string | null
  selectedType: string | null
  collapsed: Record<string, boolean> // 折りたたんだ relationship（"親type.relationship名"）
  toggleCollapsed: (key: string) => void
  setSelectedType: (type: string) => void
  open: (ref: Ref, newTab?: boolean) => void
  activate: (id: string) => void
  close: (id: string) => void
  closeType: (type: string | null) => void
  back: () => void
  forward: () => void
  setSide: (ref: Ref | null) => void
  // 参照先をメインに昇格する。next を渡すと昇格後の参照先にする。
  promoteSide: (next?: Ref) => void
}

let seq = Date.now()
const newId = () => `t${seq++}`

export const current = (t: Tab | undefined) => (t ? t.history[t.pos] : undefined)

export const useView = create<ViewState>()(
  persist(
    (set, get) => {
      const updateActive = (f: (t: Tab) => Tab) =>
        set((s) => {
          const tabs = s.tabs.map((t) => (t.id === s.activeId ? f(t) : t))
          const cur = current(tabs.find((t) => t.id === s.activeId))
          return { tabs, selectedType: cur?.type ?? s.selectedType }
        })
      const push = (t: Tab, ref: Ref): Tab => ({
        ...t,
        history: [...t.history.slice(0, t.pos + 1), ref],
        pos: t.pos + 1,
        side: null,
      })
      return {
        tabs: [],
        activeId: null,
        selectedType: null,
        collapsed: {},
        toggleCollapsed: (key) => set((s) => ({ collapsed: { ...s.collapsed, [key]: !s.collapsed[key] } })),
        setSelectedType: (type) => set({ selectedType: type }),
        // newTab のとき、同じリソースを表示中のタブがあれば、新しいタブを作らずにそこへ切り替える。
        open: (ref, newTab = false) => {
          const s = get()
          if (newTab) {
            const same = s.tabs.find((t) => sameRef(current(t), ref))
            if (same) {
              set({ activeId: same.id, selectedType: ref.type })
              return
            }
          }
          if (newTab || !s.tabs.some((t) => t.id === s.activeId)) {
            const tab: Tab = { id: newId(), history: [ref], pos: 0, side: null }
            set({ tabs: [...s.tabs, tab], activeId: tab.id, selectedType: ref.type })
          } else {
            updateActive((t) => push(t, ref))
          }
        },
        activate: (id) =>
          set((s) => ({ activeId: id, selectedType: current(s.tabs.find((t) => t.id === id))?.type ?? s.selectedType })),
        close: (id) =>
          set((s) => {
            const i = s.tabs.findIndex((t) => t.id === id)
            const tabs = s.tabs.filter((t) => t.id !== id)
            const activeId = s.activeId === id ? (tabs[Math.min(i, tabs.length - 1)]?.id ?? null) : s.activeId
            return { tabs, activeId }
          }),
        // 表示中のリソースが type のタブをまとめて閉じる。type が null ならすべて閉じる。
        // アクティブなタブが閉じたら、その位置に近い残りのタブをアクティブにする。
        closeType: (type) =>
          set((s) => {
            const keep = (t: Tab) => type !== null && current(t)?.type !== type
            const tabs = s.tabs.filter(keep)
            if (tabs.some((t) => t.id === s.activeId)) return { tabs }
            const i = s.tabs.findIndex((t) => t.id === s.activeId)
            const next = s.tabs.slice(i + 1).find(keep) ?? s.tabs.slice(0, Math.max(i, 0)).reverse().find(keep)
            return { tabs, activeId: next?.id ?? null }
          }),
        back: () => updateActive((t) => (t.pos > 0 ? { ...t, pos: t.pos - 1, side: null } : t)),
        forward: () => updateActive((t) => (t.pos < t.history.length - 1 ? { ...t, pos: t.pos + 1, side: null } : t)),
        setSide: (ref) => updateActive((t) => ({ ...t, side: ref })),
        promoteSide: (next) =>
          updateActive((t) => (t.side ? { ...push(t, t.side), side: next ?? null } : t)),
      }
    },
    { name: 'jsonapi-viewer:view' },
  ),
)
