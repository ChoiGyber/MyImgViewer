import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'

const root = 'tauri2/src'
const hangul = /[가-힣]/
// 영어 화면에서도 한국어로 보여야 하는 언어 전환 버튼
const untranslated = new Set(['한국어로 전환', '한'])

export function loadI18n({ stored = null, system = 'ko-KR' } = {}) {
  const load = (file, require) => {
    const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
    }).outputText
    const context = { exports: {}, require, navigator: { language: system } }
    context.localStorage = { getItem: () => stored, setItem: () => undefined }
    vm.runInNewContext(js, context, { filename: file })
    return context.exports
  }
  const dictionary = load(`${root}/lib/i18n-en.ts`)
  return {
    ...load(`${root}/lib/i18n.ts`, (id) => {
      if (id === '@/lib/i18n-en') return dictionary
      if (id === 'react') return { useSyncExternalStore: (_subscribe, get) => get() }
      throw new Error(`Unexpected dependency while loading i18n: ${id}`)
    }),
    EN: dictionary.EN
  }
}

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(file)
    return /\.tsx?$/.test(entry.name) && entry.name !== 'i18n-en.ts' ? [file] : []
  })
}

const { EN, detectLanguage, t } = loadI18n()
const used = new Set()

for (const file of sourceFiles(root)) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const visit = (node) => {
    const text = ts.isJsxText(node) || ts.isStringLiteralLike(node) || ts.isTemplateHead(node) ||
      ts.isTemplateMiddleOrTemplateTail(node) ? node.text : ''
    if (hangul.test(text) && !untranslated.has(text)) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart())
      assert.ok(
        ts.isStringLiteralLike(node) && text in EN,
        `${file}:${line + 1} is not translated: ${text.trim()}`
      )
      used.add(text)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}

const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort().join()
for (const [ko, en] of Object.entries(EN)) {
  assert.ok(used.has(ko), `Unused translation: ${ko}`)
  assert.ok(en.trim() && !hangul.test(en), `Missing English text for: ${ko}`)
  assert.equal(placeholders(en), placeholders(ko), `Placeholders differ for: ${ko}`)
}

assert.equal(detectLanguage(null, 'ko-KR'), 'ko')
assert.equal(detectLanguage(null, 'en-US'), 'en')
assert.equal(detectLanguage(null, undefined), 'en')
assert.equal(detectLanguage('ko', 'en-US'), 'ko', 'A saved choice should win over the system language')
assert.equal(t('{count}개 폴더', { count: 3 }), '3개 폴더')
assert.equal(loadI18n({ system: 'en-US' }).t('{count}개 폴더', { count: 3 }), '3 folders')

console.log(`All ${used.size} UI texts have English translations.`)
