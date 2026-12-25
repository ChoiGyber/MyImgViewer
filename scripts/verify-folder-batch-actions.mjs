import fs from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'

// 한국어 화면과 같은 결과를 확인한다
const koreanText = (key, values = {}) => key.replace(/\{(\w+)\}/g, (_match, name) => values[name])

function loadTsModule(filePath, extraRequire = {}) {
  const source = fs.readFileSync(filePath, 'utf8')
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022
    }
  }).outputText

  const exports = {}
  const context = {
    exports,
    module: { exports },
    require: (id) => {
      if (id === '@/lib/i18n') return { t: koreanText }
      if (id in extraRequire) return extraRequire[id]
      throw new Error(`Unexpected dependency in folder batch logic: ${id}`)
    }
  }
  vm.runInNewContext(js, context, { filename: filePath })
  return context.module.exports
}

const items = [
  { filePath: 'C:/images', fileName: 'images', thumbnail: '', type: 'folder' },
  { filePath: 'C:/images/a.heic', fileName: 'a.heic', thumbnail: 'thumb', type: 'image' },
  { filePath: 'C:/images/b.png', fileName: 'b.png', thumbnail: 'thumb', type: 'image' },
  { filePath: 'C:/images/doc.pdf', fileName: 'doc.pdf', thumbnail: '', type: 'pdf' }
]

for (const filePath of ['tauri2/src/lib/folder-batch.ts']) {
  const mod = loadTsModule(filePath)
  assert.deepEqual(
    mod.getFolderImagePaths(items),
    ['C:/images/a.heic', 'C:/images/b.png'],
    `${filePath}: folder-wide batch should include only images`
  )
  assert.equal(
    mod.getFolderBatchLabel('convert', 2),
    '폴더 전체 포맷변환 (2개)',
    `${filePath}: convert label should describe whole-folder action`
  )
}

const { getDragPaths } = loadTsModule('tauri2/src/lib/drag-out.ts', {
  '@/lib/folder-batch': loadTsModule('tauri2/src/lib/folder-batch.ts')
})
const images = ['a', 'b', 'c'].map((name) => ({ filePath: name, type: 'image' }))
const dragPaths = (selected, filePath, add = false) =>
  [...getDragPaths([...images, { filePath: 'doc', type: 'pdf' }], new Set(selected), filePath, add)]
assert.deepEqual(dragPaths(['c', 'a'], 'c'), ['a', 'c'], 'dragging a selected image carries the whole selection in display order')
assert.deepEqual(dragPaths(['a', 'c'], 'b'), ['b'], 'dragging an unselected image carries only that image')
assert.deepEqual(dragPaths(['a'], 'b', true), ['a', 'b'], 'Ctrl+drag adds the image to the selection')
assert.deepEqual(dragPaths([], 'b'), ['b'], 'an image can be dragged without selecting it first')

console.log('Folder-wide batch action and drag-out logic verified.')
