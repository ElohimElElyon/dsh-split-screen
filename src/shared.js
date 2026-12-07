export const PLUGIN_ID = 'dsh-split-screen'
export const RATIO_KEY = 'dsh-split-screen:ratio:v1'
export const NEW_SESSION_ID = '__new__'

const BUILTIN_PRESET_NAMES = Object.freeze({
  ptc: 'PTC mode',
  standard: 'Standard',
  cordis: 'Creator',
  minimal: 'Minimal',
})

export function clampRatio(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 50
  return Math.max(25, Math.min(75, Math.round(n * 10) / 10))
}

export function findActiveSessionId(listState) {
  const byId = listState?.byId
  if (!byId || typeof byId !== 'object') return null
  for (const item of Object.values(byId)) {
    if (item && (item.retainedBy?.mainView || 0) > 0) return item.id
  }
  return null
}

export function isEligibleSession(summary) {
  if (!summary || typeof summary.id !== 'string' || !summary.id) return false
  return !(summary.archived || summary.origin === 'subagent' || summary.subagent)
}

export function sessionLabel(summary, fallbackId) {
  if (!summary) return fallbackId ? fallbackId.slice(0, 8) : 'New chat'
  const raw = typeof summary.displayTitle === 'string' ? summary.displayTitle.trim() : ''
  if (raw) return raw
  const title = typeof summary.title === 'string' ? summary.title.trim() : ''
  if (title) return title
  return summary.blank ? 'New chat' : summary.id.slice(0, 8)
}

export function presetLabel(summary) {
  const raw = summary?.projectionValues?.agentPreset
  const id = typeof raw === 'string'
    ? raw
    : (raw && typeof raw === 'object' && typeof raw.id === 'string' ? raw.id : '')
  if (!id) return ''
  return BUILTIN_PRESET_NAMES[id] || id
}

export function resolveSlotLabelText(label, fallback) {
  try {
    const val = typeof label === 'function' ? label() : label
    if (typeof val === 'string' && val.trim()) return val.trim()
  } catch { /* fall through */ }
  return fallback
}

export function pickSplitCandidate(listState, leftId) {
  const byId = listState?.byId || {}
  const ids = Array.isArray(listState?.ids) ? listState.ids : Object.keys(byId)
  for (const id of ids) {
    if (id !== leftId && isEligibleSession(byId[id])) return id
  }
  return null
}

export function buildPickerItems(listState) {
  const byId = listState?.byId || {}
  const items = [{ id: NEW_SESSION_ID, label: '+ New conversation' }]
  const allIds = Array.isArray(listState?.ids) ? listState.ids : Object.keys(byId)
  const eligible = allIds.filter((id) => isEligibleSession(byId[id])).slice(0, 32)
  if (eligible.length > 0) {
    items.push({ type: 'separator', id: 'sep:all' })
    items.push({ type: 'label', id: 'lbl:all', text: 'Conversations' })
    for (const id of eligible) {
      items.push({ id, label: sessionLabel(byId[id], id) })
    }
  }
  return items
}
