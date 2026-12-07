window.__ModuleLoader__.load({ id: "dsh-split-screen", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
const PLUGIN_ID = 'dsh-split-screen'
const RATIO_KEY = 'dsh-split-screen:ratio:v1'
const NEW_SESSION_ID = '__new__'

const BUILTIN_PRESET_NAMES = Object.freeze({
  ptc: 'PTC mode',
  standard: 'Standard',
  cordis: 'Creator',
  minimal: 'Minimal',
})

function clampRatio(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 50
  return Math.max(25, Math.min(75, Math.round(n * 10) / 10))
}

function findActiveSessionId(listState) {
  const byId = listState?.byId
  if (!byId || typeof byId !== 'object') return null
  for (const item of Object.values(byId)) {
    if (item && (item.retainedBy?.mainView || 0) > 0) return item.id
  }
  return null
}

function isEligibleSession(summary) {
  if (!summary || typeof summary.id !== 'string' || !summary.id) return false
  return !(summary.archived || summary.origin === 'subagent' || summary.subagent)
}

function sessionLabel(summary, fallbackId) {
  if (!summary) return fallbackId ? fallbackId.slice(0, 8) : 'New chat'
  const raw = typeof summary.displayTitle === 'string' ? summary.displayTitle.trim() : ''
  if (raw) return raw
  const title = typeof summary.title === 'string' ? summary.title.trim() : ''
  if (title) return title
  return summary.blank ? 'New chat' : summary.id.slice(0, 8)
}

function presetLabel(summary) {
  const raw = summary?.projectionValues?.agentPreset
  const id = typeof raw === 'string'
    ? raw
    : (raw && typeof raw === 'object' && typeof raw.id === 'string' ? raw.id : '')
  if (!id) return ''
  return BUILTIN_PRESET_NAMES[id] || id
}

function resolveSlotLabelText(label, fallback) {
  try {
    const val = typeof label === 'function' ? label() : label
    if (typeof val === 'string' && val.trim()) return val.trim()
  } catch { /* fall through */ }
  return fallback
}

function pickSplitCandidate(listState, leftId) {
  const byId = listState?.byId || {}
  const ids = Array.isArray(listState?.ids) ? listState.ids : Object.keys(byId)
  for (const id of ids) {
    if (id !== leftId && isEligibleSession(byId[id])) return id
  }
  return null
}

function buildPickerItems(listState) {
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

const name = PLUGIN_ID

const STYLE_ID = 'dsh-split-screen-ui-style'
const ACTIVE_ATTR = 'data-dsh-split-active'
const FOCUS_ATTR = 'data-dsh-split-focus'
const DRAG_ATTR = 'data-dsh-split-dragging'
const HOST_ATTR = 'data-dsh-split-host'
const CORNER_HOST_ATTR = 'data-dsh-split-corner'
const PANE_SLOT = 'dsh-split.pane'
const ANIM_MS = 260

const UI_CSS = `
[data-slot="main"] { display: flex !important; flex-direction: row; flex: 1 1 0%; min-width: 0; min-height: 0; width: 100%; overflow: hidden; }
[data-slot="main"] > :not([${HOST_ATTR}="1"]) { display: contents; }
[data-slot="main"] > :not([${HOST_ATTR}="1"]) > * { position: relative; z-index: 2; flex: 1 1 0% !important; min-width: 0 !important; min-height: 0; height: 100% !important; }
[${ACTIVE_ATTR}="1"][${FOCUS_ATTR}="left"] > [data-slot="main"] > [data-slot="main.conversation"] > *::before,
[${ACTIVE_ATTR}="1"][${FOCUS_ATTR}="right"] .dsh-split-pane::before { content: ""; position: absolute; top: 0; left: 0; right: 0; height: 2px; background: var(--dsw-alias-state-business-primary, #4d88ff); z-index: 3; pointer-events: none; }
[${HOST_ATTR}="1"] { display: contents; }
.dsh-split-divider { position: relative; flex: none; width: 1px; background: var(--dsw-alias-border-l3); cursor: col-resize; z-index: 3; transition: opacity var(--ds-transition-duration-slow, 260ms) var(--ds-ease-in-out, ease); }
.dsh-split-divider.is-collapsed { width: 0; opacity: 0; pointer-events: none; }
.dsh-split-divider::after { content: ""; position: absolute; inset: 0 -4px; }
.dsh-split-divider:hover, .dsh-split-divider.is-dragging { background: var(--dsw-alias-state-business-primary, #4d88ff); }
.dsh-split-pane { position: relative; z-index: 1; flex: 0 0 var(--dsh-split-right, 50%); width: var(--dsh-split-right, 50%); min-width: 0; height: 100%; min-height: 0; display: flex; flex-direction: column; background: var(--dsw-alias-bg-base); overflow: hidden; opacity: 1; transition: flex-basis var(--ds-transition-duration-slow, 260ms) var(--ds-ease-in-out, ease), width var(--ds-transition-duration-slow, 260ms) var(--ds-ease-in-out, ease), opacity 200ms var(--ds-ease-in-out, ease); }
.dsh-split-pane.is-collapsed { flex-basis: 0% !important; width: 0% !important; opacity: 0; pointer-events: none; }
[${ACTIVE_ATTR}="1"][${DRAG_ATTR}="1"] .dsh-split-pane { transition: none !important; }
.dsh-split-conv { display: flex; flex-direction: column; width: 100%; height: 100%; min-width: 0; min-height: 0; position: relative; background: var(--dsw-alias-bg-base); }
.dsh-split-hdr { display: flex; flex-direction: column; flex: none; box-sizing: border-box; min-height: 76px; padding: 10px 20px 0; border-bottom: 0.5px solid var(--dsw-alias-border-l3); }
.dsh-split-hdr.is-blank { min-height: 0; padding-bottom: 0; border-bottom: none; }
.dsh-split-hdr.no-tabs { min-height: 0; padding-bottom: 10px; }
.dsh-split-trow { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 30px; min-width: 0; }
.dsh-split-cluster { display: flex; align-items: center; gap: 10px; flex: 1 1 auto; min-width: 0; }
.dsh-split-pick { display: inline-flex; align-items: center; gap: 5px; min-width: 0; max-width: 260px; padding: 4px 8px; margin-left: -8px; border: none; border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 14px; font-weight: 500; line-height: 20px; cursor: pointer; }
@media (hover: hover) { .dsh-split-pick:hover { background: var(--dsw-alias-interactive-bg-hover); } }
.dsh-split-pick-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-split-preset { display: inline-flex; align-items: center; gap: 5px; flex: none; font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; }
.dsh-split-actions { flex: none; display: inline-flex; align-items: center; gap: 6px; }
.dsh-split-vtabs { position: relative; z-index: 1; display: flex; align-items: flex-start; flex-wrap: wrap; gap: 16px 20px; margin-top: 10px; min-height: 25px; }
.dsh-split-vtab { --hit: 10px; position: relative; box-sizing: border-box; min-height: 35px; margin: -10px calc(-1 * var(--hit)) 0; padding: 10px var(--hit) 9px; border: none; background: transparent; font: inherit; font-size: 13px; line-height: 16px; font-weight: 500; color: var(--dsw-alias-label-tertiary); cursor: pointer; }
.dsh-split-vtab::after { content: ""; position: absolute; left: var(--hit); right: var(--hit); bottom: -1px; height: 2px; border-radius: 2px; background: transparent; }
.dsh-split-vtab.is-active { color: var(--dsw-alias-state-business-primary); }
.dsh-split-vtab.is-active::after { background: var(--dsw-alias-state-business-primary); }
.dsh-split-body { flex: 1 1 0%; min-height: 0; min-width: 0; display: flex; flex-direction: column; position: relative; }
.dsh-split-hdr-btn.is-active { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
[${CORNER_HOST_ATTR}="1"] { display: inline-flex; align-items: center; flex: none; margin-left: auto; -webkit-app-region: no-drag; }
[${CORNER_HOST_ATTR}="1"] + [data-conversation-header-corner] { margin-left: 8px !important; }
`.trim()

function loadMod(req, id) {
  try {
    const m = typeof req === 'function' ? req(id) : null
    return m?.default || m || null
  } catch {
    return null
  }
}

function readRatio() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(RATIO_KEY) : null
    return raw ? clampRatio(raw) : 50
  } catch {
    return 50
  }
}

function writeRatio(val) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(RATIO_KEY, String(clampRatio(val)))
  } catch { /* ignore */ }
}

function applySplitAttrs(doc, ratio, focusedPane, dragging) {
  const mainPanel = doc.querySelector('[data-slot="main"]')?.parentElement
  if (!mainPanel) return
  const left = clampRatio(ratio)
  const right = Math.round((100 - left) * 10) / 10
  mainPanel.setAttribute(FOCUS_ATTR, focusedPane === 'right' ? 'right' : 'left')
  if (dragging) mainPanel.setAttribute(DRAG_ATTR, '1')
  else mainPanel.removeAttribute(DRAG_ATTR)
  mainPanel.style.setProperty('--dsh-split-right', `${right}%`)
}

function ensureSplitHost(doc, active, ratio, focusedPane, dragging = false) {
  const mainSlot = doc.querySelector('[data-slot="main"]')
  const mainPanel = mainSlot?.parentElement
  if (!mainSlot || !mainPanel) return null

  if (!active) {
    mainPanel.removeAttribute(ACTIVE_ATTR)
    mainPanel.removeAttribute(FOCUS_ATTR)
    mainPanel.removeAttribute(DRAG_ATTR)
    mainPanel.style.removeProperty('--dsh-split-right')
    for (const el of mainSlot.querySelectorAll(`:scope > [${HOST_ATTR}="1"]`)) {
      el.parentNode?.removeChild(el)
    }
    return null
  }

  mainPanel.setAttribute(ACTIVE_ATTR, '1')
  applySplitAttrs(doc, ratio, focusedPane, dragging)
  let host = mainSlot.querySelector(`:scope > [${HOST_ATTR}="1"]`)
  if (!host) {
    host = doc.createElement('div')
    host.setAttribute(HOST_ATTR, '1')
    mainSlot.appendChild(host)
  }
  return host
}

function ensureBlankCornerHost(doc, allow) {
  const conv = doc.querySelector('[data-slot="main.conversation"]')
  const corner = conv?.querySelector('[data-conversation-header-corner]') || null
  const row = corner?.parentElement || conv?.querySelector('[data-conversation-header-leading]')?.nextElementSibling || null
  const existing = row?.querySelector(`:scope > [${CORNER_HOST_ATTR}="1"]`) || null
  const hasChrome = Boolean(row && [...row.children].some((el) => el !== corner && el !== existing))
  if (!allow || !row || hasChrome) {
    for (const el of doc.querySelectorAll(`[${CORNER_HOST_ATTR}="1"]`)) {
      el.parentNode?.removeChild(el)
    }
    return null
  }
  if (existing) {
    if (corner && existing.nextElementSibling !== corner) row.insertBefore(existing, corner)
    return existing
  }
  const host = doc.createElement('span')
  host.setAttribute(CORNER_HOST_ATTR, '1')
  if (corner) row.insertBefore(host, corner)
  else row.appendChild(host)
  return host
}

function findPaneScroller(root) {
  if (!root) return null
  let best = null
  let bestArea = -1
  for (const el of root.querySelectorAll('div, main, section')) {
    if (el.clientHeight < 120 || el.scrollHeight <= el.clientHeight) continue
    const oy = typeof getComputedStyle === 'function' ? getComputedStyle(el).overflowY : ''
    if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') continue
    const area = el.clientWidth * el.clientHeight
    if (area > bestArea) {
      best = el
      bestArea = area
    }
  }
  return best
}

function clearSplitDom(doc) {
  for (const el of doc.querySelectorAll(`[${ACTIVE_ATTR}="1"]`)) {
    el.removeAttribute(ACTIVE_ATTR)
    el.removeAttribute(FOCUS_ATTR)
    el.removeAttribute(DRAG_ATTR)
    el.style.removeProperty('--dsh-split-right')
  }
  for (const el of doc.querySelectorAll(`[${HOST_ATTR}="1"], [${CORNER_HOST_ATTR}="1"]`)) {
    el.parentNode?.removeChild(el)
  }
}

function apply(ctx, _initialConfig, runtimeRequire) {
  const req = runtimeRequire || (typeof require === 'function' ? require : null)
  const React = loadMod(req, 'react')
  const ReactDOM = loadMod(req, 'react-dom')
  const ui = loadMod(req, '@deepseek-ai/dsh-client-ui-primitives')
  if (!React?.createElement || !ui || typeof ctx.inject !== 'function') return

  const h = React.createElement
  const SplitViewCtx = React.createContext ? React.createContext('chat') : null

  function SplitSessionViews(props) {
    const view = SplitViewCtx ? React.useContext(SplitViewCtx) : 'chat'
    return props.renderSlot('conversation.session', { view })
  }
  const SPLIT_CONTENT_SLOTS = { views: SplitSessionViews }

  let splitState = { rightId: null, ratio: readRatio(), focusedPane: 'left' }
  const splitListeners = new Set()
  const notifySplit = () => splitListeners.forEach((fn) => fn(splitState))
  const setSplit = (patch) => {
    splitState = { ...splitState, ...patch }
    if (patch.ratio !== undefined) writeRatio(splitState.ratio)
    notifySplit()
  }

  ctx.effect(() => {
    const doc = typeof document !== 'undefined' ? document : null
    if (doc?.head) {
      let el = doc.getElementById(STYLE_ID)
      if (!el) {
        el = doc.createElement('style')
        el.id = STYLE_ID
        el.setAttribute('data-plugin', PLUGIN_ID)
        doc.head.appendChild(el)
      }
      el.textContent = UI_CSS
    }
    return () => {
      if (doc) {
        clearSplitDom(doc)
        doc.getElementById(STYLE_ID)?.remove()
      }
      splitListeners.clear()
    }
  })

  ctx.inject(['slots'], (scope) => {
    const { slots } = scope
    if (!slots?.inject) return

    const useSplitState = () => {
      const [s, setS] = React.useState(() => splitState)
      React.useEffect(() => {
        setS(splitState)
        splitListeners.add(setS)
        return () => { splitListeners.delete(setS) }
      }, [])
      return s
    }

    const readViewTabs = () => {
      const devTools = scope.get?.('configForms')?.developerTools?.enabled?.getSnapshot?.() ?? true
      const entries = typeof slots.entries === 'function' ? slots.entries('conversation.view') : []
      const list = []
      for (const entry of entries) {
        const id = entry?.options?.id
        if (!id) continue
        if (!devTools && id === 'trajectory') continue
        list.push({ id, label: resolveSlotLabelText(entry.options.label, id) })
      }
      return list.length > 0 ? list : [{ id: 'chat', label: 'Chat' }]
    }

    const workspaceIdForSession = (sessionId) => {
      try {
        const snap = scope.get?.('workspaces')?.list?.getSnapshot?.()
        const items = Array.isArray(snap?.items) ? snap.items : []
        const hit = sessionId ? items.find((w) => Array.isArray(w.sessionIds) && w.sessionIds.includes(sessionId)) : null
        return hit?.workspaceId || items[0]?.workspaceId || undefined
      } catch {
        return undefined
      }
    }

    const createSessionInWorkspace = (anchorSessionId) => {
      const sessions = scope.get?.('sessions')
      if (!sessions?.create) return Promise.resolve(null)
      const workspaceId = workspaceIdForSession(anchorSessionId)
      return Promise.resolve(workspaceId ? sessions.create({ workspaceId }) : sessions.create())
        .then((res) => (typeof res === 'string' ? res : res?.sessionId || null))
    }

    const openOrCreateRight = (sessionsState, leftId) => {
      const candidate = pickSplitCandidate(sessionsState, leftId)
      if (candidate) {
        setSplit({ rightId: candidate, focusedPane: 'right' })
        return
      }
      void createSessionInWorkspace(leftId).then((id) => {
        if (id) setSplit({ rightId: id, focusedPane: 'right' })
      })
    }

    function SplitPaneBody({ sessionId, useSession, useConversation, useSessions, renderFactorySlot, leftId, onPick, onSwap, onClose }) {
      const session = useSession((v) => v)
      const conversation = useConversation((v) => v)
      const sessionsState = useSessions((s) => s)
      const [viewTabs, setViewTabs] = React.useState(readViewTabs)
      const [selectedView, setSelectedView] = React.useState('chat')
      const [menuOpen, setMenuOpen] = React.useState(false)

      React.useEffect(() => {
        const sync = () => setViewTabs(readViewTabs())
        sync()
        const offViews = slots.subscribe?.('conversation.view', sync)
        const offDev = scope.get?.('configForms')?.developerTools?.enabled?.subscribe?.(sync)
        return () => {
          offViews?.()
          offDev?.()
        }
      }, [])

      React.useEffect(() => {
        setSelectedView('chat')
      }, [sessionId])

      const activeView = viewTabs.some((t) => t.id === selectedView)
        ? selectedView
        : (viewTabs[0]?.id || 'chat')

      const selectView = (viewId) => {
        setSelectedView(viewId)
        try {
          scope.get?.('uiConversation')?.binding?.(sessionId)?.activate?.(viewId)
        } catch { /* view activation is optional */ }
      }

      const active = Boolean(
        conversation?.activeTargets?.size > 0 ||
        (!session?.blank && !session?.awaitingFirstTurn) ||
        session?.running,
      )
      const shellPhase = active ? 'active' : session?.promptAttempted ? 'engaging' : 'blank'
      const summary = sessionsState?.byId?.[sessionId]
      const summaryBlank = summary?.blank
      const settling = shellPhase === 'blank' && session?.openState === 'loading' && summaryBlank !== true
      const hero = shellPhase === 'blank' && (session?.openState === 'open' || summaryBlank === true)
      const phase = settling ? 'settling' : hero ? 'hero' : 'active'
      const isBlank = Boolean(session?.blank && shellPhase === 'blank')
      const showTabs = !isBlank && viewTabs.length > 1

      const title = sessionLabel(summary, sessionId)
      const preset = presetLabel(summary)
      const items = buildPickerItems(sessionsState)
      const Chevron = ui.IconChevronDownOutlineRegular
      const CloseIcon = ui.IconCloseOutlineRegular
      const SwapIcon = ui.IconRefreshOutlineRegular
      const PresetIcon = ui.IconAgentPresetOutlineRegular

      const pickAnchor = h('button', {
        type: 'button',
        className: 'dsh-split-pick',
        'aria-haspopup': 'menu',
        'aria-expanded': menuOpen,
        onClick: () => setMenuOpen((o) => !o),
      },
        h('span', { className: 'dsh-split-pick-text' }, title),
        Chevron ? h(Chevron, { size: 13, 'aria-hidden': 'true' }) : null,
      )

      const swapBtn = ui.Button && leftId
        ? h(ui.Button, {
          variant: 'ghost',
          size: 'sm',
          'aria-label': 'Swap panes',
          title: 'Swap panes',
          icon: SwapIcon ? h(SwapIcon, { size: 13, 'aria-hidden': 'true' }) : undefined,
          onClick: onSwap,
        }, SwapIcon ? null : 'Swap')
        : null

      const closeBtn = ui.Button
        ? h(ui.Button, {
          variant: 'ghost',
          size: 'sm',
          'aria-label': 'Close split screen',
          title: 'Close split screen',
          icon: CloseIcon ? h(CloseIcon, { size: 14, 'aria-hidden': 'true' }) : undefined,
          onClick: onClose,
        }, CloseIcon ? null : 'x')
        : null

      const moreBtn = renderFactorySlot
        ? renderFactorySlot('contextMenu.button', {
          target: { kind: 'sessionHeader', value: { sessionId } },
          label: 'More',
          size: 'sm',
        })
        : null

      const hdrClass = isBlank
        ? 'dsh-split-hdr is-blank'
        : showTabs ? 'dsh-split-hdr' : 'dsh-split-hdr no-tabs'

      // Keep variant='embedded' so DSH's .embeddedBody CSS applies sticky composer and adaptive width.
      const bodyNode = renderFactorySlot('conversation.content', { variant: 'embedded', phase, hero }, {
        slots: SPLIT_CONTENT_SLOTS,
      })

      return h('div', { className: 'dsh-split-conv', 'data-phase': phase },
        h('header', { className: hdrClass, 'data-window-drag': '' },
          h('div', { className: 'dsh-split-trow' },
            h('div', { className: 'dsh-split-cluster' },
              ui.Menu ? h(ui.Menu, {
                open: menuOpen,
                onClose: () => setMenuOpen(false),
                portal: true,
                dense: true,
                align: 'start',
                selectedIds: [sessionId],
                items,
                onSelect: (picked) => { setMenuOpen(false); onPick(picked) },
                anchor: pickAnchor,
              }) : pickAnchor,
              !isBlank && preset ? h('span', { className: 'dsh-split-preset' },
                PresetIcon ? h(PresetIcon, { size: 14, 'aria-hidden': 'true' }) : null,
                preset,
              ) : null,
            ),
            h('div', { className: 'dsh-split-actions' }, swapBtn, moreBtn, closeBtn),
          ),
          showTabs ? h('div', { className: 'dsh-split-vtabs', role: 'tablist' },
            ...viewTabs.map((vt) => h('button', {
              key: vt.id,
              type: 'button',
              role: 'tab',
              'aria-selected': vt.id === activeView,
              className: vt.id === activeView ? 'dsh-split-vtab is-active' : 'dsh-split-vtab',
              onClick: () => selectView(vt.id),
            }, vt.label)),
          ) : null,
        ),
        h('div', { className: 'dsh-split-body' },
          SplitViewCtx ? h(SplitViewCtx.Provider, { value: activeView }, bodyNode) : bodyNode,
        ),
      )
    }

    function SplitHeaderButton(props) {
      const split = useSplitState()
      const sessionsState = props.useSessions ? props.useSessions((s) => s) : null

      const isOpen = Boolean(split.rightId)
      const label = isOpen ? 'Close split screen' : 'Split screen'
      const SplitIcon = ui.IconCompareSplitOutlineRegular
      const btn = ui.Button
        ? h(ui.Button, {
          variant: 'ghost',
          size: 'sm',
          className: isOpen ? 'dsh-split-hdr-btn is-active' : 'dsh-split-hdr-btn',
          'aria-label': label,
          'aria-pressed': isOpen,
          icon: SplitIcon ? h(SplitIcon, { size: 15, 'aria-hidden': 'true' }) : undefined,
          onClick: () => {
            if (isOpen) setSplit({ rightId: null })
            else openOrCreateRight(sessionsState, props.sessionId)
          },
        }, SplitIcon ? null : 'Split')
        : null

      if (!btn) return null
      return ui.Tooltip ? h(ui.Tooltip, { label, side: 'bottom', delayMs: 400, portal: true }, btn) : btn
    }

    function SplitOverlay(props) {
      const split = useSplitState()
      const sessionsState = props.useSessions ? props.useSessions((s) => s) : null
      const activePanel = props.usePanelInfo ? props.usePanelInfo((i) => i?.activePanelId ?? null) : null
      const [host, setHost] = React.useState(null)
      const [blankCornerHost, setBlankCornerHost] = React.useState(null)
      const [retained, setRetained] = React.useState(null)
      const [dragging, setDragging] = React.useState(false)
      const [renderRightId, setRenderRightId] = React.useState(null)
      const [expanded, setExpanded] = React.useState(false)

      const leftId = findActiveSessionId(sessionsState)
      const leftSummary = leftId ? sessionsState?.byId?.[leftId] : null
      const leftIsBlank = Boolean(activePanel === null && (!leftId || !leftSummary || leftSummary.blank))
      const rightId = split.rightId
      const wantOpen = Boolean(rightId && activePanel === null)
      const visible = Boolean(wantOpen || renderRightId)
      const activeRightId = wantOpen ? rightId : renderRightId
      const prevLeftRef = React.useRef(leftId)
      const suppressRouteRef = React.useRef(false)
      const swapTimersRef = React.useRef([])

      React.useEffect(() => () => {
        for (const id of swapTimersRef.current) clearTimeout(id)
        swapTimersRef.current = []
      }, [])

      React.useEffect(() => {
        if (wantOpen && rightId) {
          setRenderRightId(rightId)
          if (!host) return undefined
          let raf2 = 0
          const raf1 = typeof requestAnimationFrame === 'function'
            ? requestAnimationFrame(() => {
                raf2 = requestAnimationFrame(() => setExpanded(true))
              })
            : setTimeout(() => setExpanded(true), 24)
          return () => {
            if (typeof cancelAnimationFrame === 'function') {
              cancelAnimationFrame(raf1)
              if (raf2) cancelAnimationFrame(raf2)
            } else {
              clearTimeout(raf1)
            }
          }
        }
        setExpanded(false)
        if (!renderRightId) return undefined
        const timer = setTimeout(() => setRenderRightId(null), ANIM_MS)
        return () => clearTimeout(timer)
      }, [wantOpen, rightId, host])

      // Edge-style routing: when the right pane is focused, sidebar clicks load into the right pane.
      React.useEffect(() => {
        const prevLeft = prevLeftRef.current
        prevLeftRef.current = leftId
        if (suppressRouteRef.current) { suppressRouteRef.current = false; return }
        if (!wantOpen || split.focusedPane !== 'right' || !leftId || !prevLeft || leftId === prevLeft) return
        if (leftId === rightId) return
        suppressRouteRef.current = true
        setSplit({ rightId: leftId, focusedPane: 'right' })
        scope.get?.('uiWorkspace')?.openSession?.(prevLeft)
      }, [leftId, rightId, wantOpen, split.focusedPane])

      React.useEffect(() => {
        if (!rightId || !sessionsState || sessionsState.phase !== 'ready') return
        if (!isEligibleSession(sessionsState.byId?.[rightId])) {
          setSplit({ rightId: null, focusedPane: 'left' })
        }
      }, [rightId, sessionsState])

      React.useEffect(() => {
        const doc = typeof document !== 'undefined' ? document : null
        if (!doc) return undefined
        const sync = () => {
          const node = ensureBlankCornerHost(doc, leftIsBlank)
          setBlankCornerHost((prev) => (prev === node ? prev : node))
        }
        sync()
        if (!leftIsBlank) return undefined
        const target = doc.querySelector('[data-slot="main.conversation"]') || doc.body
        const obs = typeof MutationObserver !== 'undefined' && target ? new MutationObserver(sync) : null
        obs?.observe(target, { childList: true, subtree: true })
        return () => {
          obs?.disconnect()
          ensureBlankCornerHost(doc, false)
          setBlankCornerHost(null)
        }
      }, [leftIsBlank])

      React.useEffect(() => {
        const doc = typeof document !== 'undefined' ? document : null
        if (!doc) return undefined
        const sync = () => {
          const node = ensureSplitHost(doc, visible, splitState.ratio, splitState.focusedPane, false)
          setHost((prev) => (prev === node ? prev : node))
        }
        sync()
        if (!visible) return undefined
        const onDocPointerDown = (e) => {
          const target = e.target
          if (!(target instanceof Element)) return
          if (target.closest('.dsh-split-pane')) {
            if (splitState.focusedPane !== 'right') setSplit({ focusedPane: 'right' })
          } else if (target.closest('[data-slot="main.conversation"]')) {
            if (splitState.focusedPane !== 'left') setSplit({ focusedPane: 'left' })
          }
        }
        doc.addEventListener('pointerdown', onDocPointerDown, true)
        const obs = typeof MutationObserver !== 'undefined' ? new MutationObserver(sync) : null
        obs?.observe(doc.body, { childList: true, subtree: true })
        return () => {
          doc.removeEventListener('pointerdown', onDocPointerDown, true)
          obs?.disconnect()
          ensureSplitHost(doc, false, splitState.ratio, 'left', false)
          setHost(null)
        }
      }, [visible])

      React.useEffect(() => {
        const doc = typeof document !== 'undefined' ? document : null
        if (!doc || !visible) return
        applySplitAttrs(doc, split.ratio, split.focusedPane, dragging)
      }, [visible, split.ratio, split.focusedPane, dragging])

      React.useEffect(() => {
        if (!visible || !activeRightId) {
          setRetained(null)
          return undefined
        }
        const sessions = scope.get?.('sessions')
        if (!sessions?.retain) return undefined
        let ref = null
        try {
          ref = sessions.retain(activeRightId, { source: 'dshSplitScreen' })
          setRetained({ id: activeRightId, ref })
        } catch {
          setSplit({ rightId: null })
          return undefined
        }
        return () => {
          setRetained(null)
          try { ref?.release?.() } catch { /* already released */ }
        }
      }, [visible, activeRightId])

      const canPortal = typeof ReactDOM?.createPortal === 'function'
      const blankBtnPortal = canPortal && leftIsBlank && blankCornerHost
        ? ReactDOM.createPortal(h(SplitHeaderButton, { ...props, sessionId: leftId }), blankCornerHost)
        : null

      if (!canPortal || !visible || !host) return blankBtnPortal

      const onDividerDown = (event) => {
        if (event.button !== 0) return
        event.preventDefault()
        const mainSlot = host.parentElement
        if (!mainSlot) return
        const rect = mainSlot.getBoundingClientRect()
        if (rect.width <= 0) return
        setDragging(true)

        const onMove = (e) => {
          const pct = clampRatio(((e.clientX - rect.left) / rect.width) * 100)
          setSplit({ ratio: pct })
        }
        const onUp = () => {
          setDragging(false)
          window.removeEventListener('pointermove', onMove)
          window.removeEventListener('pointerup', onUp)
          window.removeEventListener('pointercancel', onUp)
        }
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
        window.addEventListener('pointercancel', onUp)
      }

      const handlePick = (picked) => {
        if (picked === NEW_SESSION_ID) {
          void createSessionInWorkspace(leftId).then((id) => {
            if (id) setSplit({ rightId: id, focusedPane: 'right' })
          })
          return
        }
        if (picked) setSplit({ rightId: picked, focusedPane: 'right' })
      }

      const handleSwap = () => {
        if (!leftId || !rightId) return
        const doc = typeof document !== 'undefined' ? document : null
        const nextFocus = split.focusedPane === 'right' ? 'left' : 'right'
        const leftScroller = doc ? findPaneScroller(doc.querySelector('[data-slot="main.conversation"]')) : null
        const rightScroller = doc ? findPaneScroller(doc.querySelector('.dsh-split-pane')) : null
        const leftTop = leftScroller?.scrollTop ?? null
        const rightTop = rightScroller?.scrollTop ?? null

        if (leftId === rightId) {
          if (leftScroller && rightScroller && leftTop !== null && rightTop !== null) {
            leftScroller.scrollTop = rightTop
            rightScroller.scrollTop = leftTop
          }
          setSplit({ focusedPane: nextFocus })
          return
        }

        suppressRouteRef.current = true
        scope.get?.('uiWorkspace')?.openSession?.(rightId)
        setSplit({ rightId: leftId, focusedPane: nextFocus })

        if (!doc || (leftTop === null && rightTop === null)) return
        for (const id of swapTimersRef.current) clearTimeout(id)
        swapTimersRef.current = []
        const applyScroll = () => {
          const l = findPaneScroller(doc.querySelector('[data-slot="main.conversation"]'))
          const r = findPaneScroller(doc.querySelector('.dsh-split-pane'))
          if (l && rightTop !== null) l.scrollTop = rightTop
          if (r && leftTop !== null) r.scrollTop = leftTop
        }
        swapTimersRef.current.push(setTimeout(applyScroll, 32), setTimeout(applyScroll, 120))
      }

      const SessionProvider = props.SessionProvider
      const content = h(React.Fragment, null,
        h('div', {
          className: `dsh-split-divider${dragging ? ' is-dragging' : ''}${expanded ? '' : ' is-collapsed'}`,
          role: 'separator',
          'aria-orientation': 'vertical',
          title: 'Drag to resize (double-click to reset)',
          onPointerDown: onDividerDown,
          onDoubleClick: () => setSplit({ ratio: 50 }),
        }),
        h('section', { className: `dsh-split-pane${expanded ? '' : ' is-collapsed'}`, 'aria-label': 'Split conversation' },
          retained && retained.id === activeRightId && SessionProvider
            ? h(SessionProvider, { key: retained.id, session: retained.ref },
              props.renderSlot(PANE_SLOT, {
                leftId,
                onPick: handlePick,
                onSwap: handleSwap,
                onClose: () => setSplit({ rightId: null, focusedPane: 'left' }),
              }),
            )
            : null,
        ),
      )

      const splitPortal = ReactDOM.createPortal(content, host)
      return blankBtnPortal ? h(React.Fragment, null, blankBtnPortal, splitPortal) : splitPortal
    }

    slots.inject('conversation.session.header.utilities', () => slots.register(
      { name: 'conversation.session.header.utilities', id: PLUGIN_ID },
      SplitHeaderButton,
    ))

    slots.inject('shell.overlay', function* () {
      yield slots.register({
        name: 'shell.overlay',
        id: PLUGIN_ID,
        children: { [PANE_SLOT]: { kind: 'single', scope: 'session' } },
      }, SplitOverlay)
      yield slots.register({ name: PANE_SLOT }, SplitPaneBody)
    })
  })
}

module.exports = { name, apply }
return module.exports; } });
