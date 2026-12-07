import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

import {
  NEW_SESSION_ID,
  PLUGIN_ID,
  buildPickerItems,
  clampRatio,
  findActiveSessionId,
  pickSplitCandidate,
  presetLabel,
  resolveSlotLabelText,
  sessionLabel,
} from '../src/shared.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('split helpers clamp ratio, resolve preset/view labels, pick candidates, and build menu', () => {
  assert.equal(clampRatio(10), 25)
  assert.equal(clampRatio(90), 75)
  assert.equal(clampRatio('bad'), 50)
  assert.equal(clampRatio(48.34), 48.3)

  const list = {
    phase: 'ready',
    ids: ['s1', 's2', 's3'],
    byId: {
      s1: { id: 's1', displayTitle: 'Left Chat', retainedBy: { mainView: 1 } },
      s2: { id: 's2', displayTitle: 'Right Chat', projectionValues: { agentPreset: 'ptc' } },
      s3: { id: 's3', displayTitle: 'Archived', archived: true },
    },
  }
  assert.equal(findActiveSessionId(list), 's1')
  assert.equal(pickSplitCandidate(list, 's1'), 's2')
  assert.equal(sessionLabel(list.byId.s2, 's2'), 'Right Chat')
  assert.equal(presetLabel(list.byId.s2), 'PTC mode')
  assert.equal(resolveSlotLabelText(() => 'Trajectory', 'trajectory'), 'Trajectory')
  assert.equal(resolveSlotLabelText(null, 'chat'), 'chat')

  const items = buildPickerItems(list)
  assert.equal(items[0].id, NEW_SESSION_ID)
  assert.ok(items.some((it) => it.id === 's2'))
  assert.equal(items.some((it) => it.id === 's3'), false)
})

test('built client bundle loads in DSH __ModuleLoader__ and registers header, overlay, and pane slots', () => {
  const code = readFileSync(resolve(root, 'lib/client.js'), 'utf8')
  let loaded = null
  vm.runInNewContext(code, { window: { __ModuleLoader__: { load(e) { loaded = e } } } })
  assert.equal(loaded.id, PLUGIN_ID)

  const slots = []
  const mockReact = {
    Fragment: Symbol('Fragment'),
    createContext: (init) => ({ Provider: ({ children }) => children, _default: init }),
    useContext: (ctx) => ctx._default,
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useRef: (init) => ({ current: init }),
    useEffect: () => {},
  }
  const req = (id) => {
    if (id === 'react') return mockReact
    if (id === 'react-dom') return { createPortal: (node) => node }
    return { Switch: () => null, Button: () => null, Menu: ({ anchor }) => anchor, Tooltip: ({ children }) => children }
  }
  const mod = loaded.factory(req)

  mod.apply({
    effect: (fn) => fn(),
    inject(_deps, fn) {
      fn({
        effect: (ef) => ef(),
        slots: {
          inject: (_n, cb) => {
            const res = cb()
            if (res && typeof res[Symbol.iterator] === 'function') [...res]
          },
          register: (meta, comp) => { slots.push({ meta, comp }); return () => {} },
        },
        get: () => null,
      })
    },
  }, {}, req)

  assert.deepEqual(
    slots.map((s) => s.meta.name).sort(),
    ['conversation.session.header.utilities', 'dsh-split.pane', 'shell.overlay'],
  )
})

test('all source and built files are strict 7-bit ASCII', () => {
  for (const rel of [
    'package.json', 'cordis.patch.yml', 'README.md', 'locale/en.json',
    'scripts/build.mjs', 'src/shared.js', 'src/index.js', 'src/client.js',
    'lib/index.js', 'lib/client.js', 'test/split-screen.test.mjs',
  ]) {
    const text = readFileSync(resolve(root, rel), 'utf8')
    for (let i = 0; i < text.length; i += 1) {
      assert.ok(text.charCodeAt(i) <= 0x7f, `Non-ASCII byte in ${rel} at offset ${i}`)
    }
  }
})
