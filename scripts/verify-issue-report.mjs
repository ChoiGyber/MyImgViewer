import fs from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'

const file = 'tauri2/src/lib/report.ts'
const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText
const context = { exports: {}, URLSearchParams, require: () => ({ t: (key) => key }) }
vm.runInNewContext(js, context, { filename: file })

const url = new URL(context.exports.createIssueUrl('9.8.7', 'macos 27.0 (aarch64)'))
assert.equal(url.origin + url.pathname, 'https://github.com/ChoiGyber/MyImgViewer/issues/new')
assert.deepEqual([...url.searchParams.keys()], ['body'], 'Only the body should be prefilled')
const body = url.searchParams.get('body')
assert.ok(body.endsWith('- MyImgViewer 9.8.7\n- macos 27.0 (aarch64)'), 'Version and OS should be prefilled')
assert.ok(body.includes('/security/advisories/new'), 'Vulnerabilities should go to private reporting')
assert.ok(fs.existsSync('SECURITY.md'), 'SECURITY.md should describe private reporting')

console.log('Issue report link verified.')
