import fs from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import jsxRuntime from 'react/jsx-runtime'
import ts from 'typescript'

function loadTsModule(filePath, extraRequire = {}) {
  const source = fs.readFileSync(filePath, 'utf8')
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX
    }
  }).outputText

  const exports = {}
  const context = {
    exports,
    module: { exports },
    require: (id) => {
      if (id in extraRequire) return extraRequire[id]
      throw new Error(`Unexpected dependency while rendering PrintDialog: ${id}`)
    }
  }
  vm.runInNewContext(js, context, { filename: filePath })
  return context.module.exports
}

function passthroughElement(tag) {
  return ({ children, ...props }) => React.createElement(tag, props, children)
}

function passthroughFragment({ children }) {
  return React.createElement(React.Fragment, null, children)
}

const i18nStub = { t: (key) => key }

const printLayout = loadTsModule('tauri2/src/lib/print-layout.ts', {
  react: React,
  'react/jsx-runtime': jsxRuntime,
  '@/lib/i18n': i18nStub
})

const dialogStubs = {
  Dialog: ({ open, children }) =>
    open ? React.createElement(React.Fragment, null, children) : null,
  DialogContent: passthroughElement('section'),
  DialogDescription: passthroughElement('p'),
  DialogHeader: passthroughElement('header'),
  DialogTitle: passthroughElement('h2')
}

const selectStubs = {
  Select: passthroughFragment,
  SelectContent: passthroughElement('div'),
  SelectItem: passthroughElement('div'),
  SelectTrigger: passthroughElement('button'),
  SelectValue: () => React.createElement('span', null)
}

const { PrintDialog } = loadTsModule('tauri2/src/components/dialogs/PrintDialog.tsx', {
  react: React,
  'react/jsx-runtime': jsxRuntime,
  '@/lib/i18n': i18nStub,
  '@/components/ui/dialog': dialogStubs,
  '@/components/ui/button': {
    Button: ({ children, variant, ...props }) =>
      React.createElement('button', { ...props, 'data-variant': variant ?? 'default' }, children)
  },
  '@/components/ui/input': {
    Input: (props) => React.createElement('input', props)
  },
  '@/components/ui/label': {
    Label: passthroughElement('label')
  },
  '@/components/ui/select': selectStubs,
  'lucide-react': {
    Printer: (props) => React.createElement('svg', props)
  },
  '@/lib/api': { printImage: async () => undefined },
  '@/lib/print-layout': printLayout
})

const html = renderToStaticMarkup(
  React.createElement(PrintDialog, {
    open: true,
    onOpenChange: () => undefined,
    image: {
      dataUrl: 'data:image/png;base64,AAAA',
      fileName: 'sample.png',
      filePath: 'C:/sample.png',
      width: 100,
      height: 80
    }
  })
)

function stripTags(value) {
  return value.replace(/<[^>]+>/g, '').trim()
}

function getActionButtonAttributes(label) {
  const button = [...html.matchAll(/<button\b([^>]*)>(.*?)<\/button>/gs)].find((match) =>
    stripTags(match[2]).includes(label)
  )
  assert.ok(button, `Print dialog should render a "${label}" button`)
  return button[1]
}

function getStyleAttribute(attributes) {
  return attributes.match(/style="([^"]*)"/)?.[1] ?? ''
}

function assertActionButtonHasHorizontalPadding(label) {
  const attributes = getActionButtonAttributes(label)
  assert.match(
    attributes,
    /style="[^"]*padding-left:12px[^"]*padding-right:12px/,
    `"${label}" button content should have 12px horizontal padding`
  )
}

function assertActionButtonIsCompact(label) {
  const style = getStyleAttribute(getActionButtonAttributes(label))
  assert.match(style, /height:36px/, `"${label}" button should have a reliable click height`)
  assert.match(style, /min-height:36px/, `"${label}" button should keep a reliable minimum height`)
  assert.match(style, /padding-top:6px/, `"${label}" button should have readable vertical padding`)
  assert.match(style, /padding-bottom:6px/, `"${label}" button should have readable vertical padding`)
}

function assertCancelButtonIsVisibleOnDarkBackground() {
  const style = getStyleAttribute(getActionButtonAttributes('취소'))
  assert.match(style, /background-color:#4b5563/, 'Cancel button should use a dark gray background')
  assert.match(style, /border-color:#6b7280/, 'Cancel button should use a visible gray border')
  assert.match(style, /color:#fff/, 'Cancel button text should stay readable')
}

assertActionButtonHasHorizontalPadding('취소')
assertActionButtonHasHorizontalPadding('프린트')
assertActionButtonIsCompact('취소')
assertActionButtonIsCompact('프린트')
assertCancelButtonIsVisibleOnDarkBackground()

console.log('Tauri print dialog UI verified.')
