import fs from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'

function loadTsModule(filePath) {
  const js = ts.transpileModule(fs.readFileSync(filePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const exports = {}
  const context = {
    exports,
    module: { exports },
    require: (id) => {
      throw new Error(`Unexpected dependency in view scale logic: ${id}`)
    }
  }
  vm.runInNewContext(js, context, { filename: filePath })
  return context.module.exports
}

const viewport = { width: 1200, height: 800 }

for (const filePath of ['src/renderer/src/lib/view-scale.ts', 'tauri2/src/lib/view-scale.ts']) {
  const { getBaseScale, parseViewMode } = loadTsModule(filePath)

  assert.equal(getBaseScale('fit', { width: 4000, height: 3000 }, viewport), 0.26666666666666666, `${filePath}: landscape larger than viewport fits height-limited`)
  assert.equal(getBaseScale('fit', { width: 2400, height: 800 }, viewport), 0.5, `${filePath}: wide image fits width`)
  assert.equal(getBaseScale('fit', { width: 1000, height: 3200 }, viewport), 0.25, `${filePath}: tall image fits height`)
  assert.equal(getBaseScale('fit', { width: 640, height: 480 }, viewport), 1, `${filePath}: smaller image is not upscaled`)
  assert.equal(getBaseScale('fit', { width: 4000, height: 3000 }, { width: 0, height: 0 }), 1, `${filePath}: unmeasured viewport falls back to 1`)
  assert.equal(getBaseScale('actual', { width: 4000, height: 3000 }, viewport), 1, `${filePath}: actual mode keeps original size`)

  assert.equal(parseViewMode('actual'), 'actual')
  assert.equal(parseViewMode('fit'), 'fit')
  assert.equal(parseViewMode(null), 'fit', `${filePath}: default is fit`)
  assert.equal(parseViewMode('garbage'), 'fit')
  console.log(`ok ${filePath}`)
}
