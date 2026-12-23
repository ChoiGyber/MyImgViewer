import fs from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'

function loadKeyboardShortcutsModule() {
  const source = fs.readFileSync('tauri2/src/hooks/useKeyboardShortcuts.ts', 'utf8')
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022
    }
  }).outputText

  const exports = {}
  let cleanup
  const listeners = new Map()

  class FakeInputElement {}
  class FakeTextAreaElement {}

  const context = {
    exports,
    module: { exports },
    HTMLInputElement: FakeInputElement,
    HTMLTextAreaElement: FakeTextAreaElement,
    window: {
      addEventListener: (type, listener) => listeners.set(type, listener),
      removeEventListener: (type, listener) => {
        if (listeners.get(type) === listener) listeners.delete(type)
      }
    },
    require: (id) => {
      if (id === 'react') {
        return {
          useEffect: (effect) => {
            cleanup = effect()
          }
        }
      }
      throw new Error(`Unexpected dependency while loading keyboard shortcuts: ${id}`)
    }
  }

  vm.runInNewContext(js, context, { filename: 'tauri2/src/hooks/useKeyboardShortcuts.ts' })

  return {
    module: context.module.exports,
    dispatchKeyDown: (event) => listeners.get('keydown')?.(event),
    inputTarget: (type = 'text') => Object.assign(new FakeInputElement(), { type }),
    cleanup: () => cleanup?.()
  }
}

function createActions(calls) {
  return {
    openFile: () => calls.push('openFile'),
    nextImage: () => calls.push('nextImage'),
    prevImage: () => calls.push('prevImage'),
    zoomIn: () => calls.push('zoomIn'),
    zoomOut: () => calls.push('zoomOut'),
    resetZoom: () => calls.push('resetZoom'),
    undo: () => calls.push('undo'),
    redo: () => calls.push('redo'),
    deleteImage: () => calls.push('deleteImage'),
    reload: () => calls.push('reload'),
    printImage: () => calls.push('printImage')
  }
}

const { module, dispatchKeyDown, inputTarget, cleanup } = loadKeyboardShortcutsModule()
const calls = []
let prevented = false

module.useKeyboardShortcuts(createActions(calls))

dispatchKeyDown({
  ctrlKey: true,
  key: 'p',
  target: {},
  preventDefault: () => {
    prevented = true
  }
})

assert.equal(prevented, true, 'Ctrl+P should prevent the browser print shortcut')
assert.deepEqual(calls, ['printImage'], 'Ctrl+P should open the image print dialog')

dispatchKeyDown({
  ctrlKey: true,
  key: 'p',
  target: inputTarget(),
  preventDefault: () => calls.push('preventedFromInput')
})

assert.deepEqual(calls, ['printImage', 'preventedFromInput', 'printImage'], 'Ctrl+P should always open image print and suppress browser printing')

calls.length = 0
dispatchKeyDown({
  key: 'ArrowRight',
  target: inputTarget('checkbox'),
  preventDefault: () => calls.push('preventedFromCheckbox')
})
dispatchKeyDown({
  key: 'ArrowLeft',
  target: inputTarget(),
  preventDefault: () => calls.push('preventedFromText')
})
assert.deepEqual(calls, ['preventedFromCheckbox', 'nextImage'], 'Image navigation works while the zoom-lock checkbox is focused')

calls.length = 0
for (const event of [
  { metaKey: true, key: 'o' },
  { metaKey: true, key: 'z' },
  { metaKey: true, shiftKey: true, key: 'Z' }
]) {
  dispatchKeyDown({ ...event, target: {}, preventDefault: () => undefined })
}
assert.deepEqual(calls, ['openFile', 'undo', 'redo'], 'macOS Command shortcuts work')

cleanup()

console.log('Tauri keyboard shortcuts verified.')
