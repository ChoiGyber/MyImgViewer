import fs from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'

function assertJsonEqual(actual, expected, message) {
  assert.equal(JSON.stringify(actual), JSON.stringify(expected), message)
}

// 한국어 화면과 같은 결과를 확인한다
const koreanText = (key, values = {}) => key.replace(/\{(\w+)\}/g, (_match, name) => values[name])

function loadTsModule(filePath) {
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
      throw new Error(`Unexpected dependency in print layout logic: ${id}`)
    }
  }
  vm.runInNewContext(js, context, { filename: filePath })
  return context.module.exports
}

const image = {
  dataUrl: 'data:image/png;base64,AAAA',
  fileName: 'print <sample>.png',
  width: 600,
  height: 400
}

for (const filePath of ['tauri2/src/lib/print-layout.ts']) {
  const mod = loadTsModule(filePath)
  assertJsonEqual(
    mod.normalizePrintOptions({
      rotation: 91,
      scaleMode: 'bad',
      copies: 0,
      paperSize: 'bad'
    }),
    { rotation: 0, scaleMode: 'fitRatio', paperSize: 'a4', orientation: 'portrait', copies: 1 },
    `${filePath}: invalid print options should fall back to safe defaults`
  )
  assertJsonEqual(
    mod.normalizePrintOptions({
      rotation: 270,
      scaleMode: 'actualSize',
      paperSize: 'letter',
      copies: 120
    }),
    { rotation: 270, scaleMode: 'actualSize', paperSize: 'letter', orientation: 'portrait', copies: 99 },
    `${filePath}: copies should be clamped and valid options preserved`
  )
  assert.equal(
    mod.getPrintPaperSize('legal').label,
    'Legal (8.5 x 14in)',
    `${filePath}: paper definitions should be available for the print preview`
  )
  assert.equal(
    mod.getPrintPaperSize('bad').value,
    'a4',
    `${filePath}: invalid paper sizes should fall back to A4`
  )

  const fitHtml = mod.buildPrintHtml(image, {
    rotation: 90,
    scaleMode: 'fitRatio',
    paperSize: 'letter',
    copies: 3
  })
  assert.equal(
    (fitHtml.match(/class="print-page/g) ?? []).length,
    3,
    `${filePath}: requested copies should create repeated print pages`
  )
  assert.ok(
    fitHtml.includes('@page { size: 215.9mm 279.4mm; margin: 0; }'),
    `${filePath}: selected paper size should be used`
  )
  assert.ok(
    fitHtml.includes('class="paper-frame"'),
    `${filePath}: paper frame should wrap the printed image`
  )
  assert.ok(fitHtml.includes('rotate(90deg)'), `${filePath}: rotation should be applied`)
  assert.ok(fitHtml.includes('width: 215.9mm'), `${filePath}: fitRatio should use calculated physical geometry`)
  assert.ok(fitHtml.includes('print &lt;sample&gt;.png'), `${filePath}: filename should be escaped`)

  const coverHtml = mod.buildPrintHtml(image, { scaleMode: 'cover', paperSize: 'a4', copies: 1 })
  assert.ok(coverHtml.includes('object-fit: fill'), `${filePath}: cover should use a clipped, ratio-preserving geometry`)

  const fillHtml = mod.buildPrintHtml(image, {
    rotation: 0,
    scaleMode: 'fillPaper',
    paperSize: 'a4',
    copies: 1
  })
  assert.ok(fillHtml.includes('object-fit: fill'), `${filePath}: fillPaper should fill the paper`)

  const actualHtml = mod.buildPrintHtml(image, {
    rotation: 0,
    scaleMode: 'actualSize',
    paperSize: 'a4',
    copies: 1
  })
  assert.ok(
    actualHtml.includes('width: 158.75mm'),
    `${filePath}: actual size should convert image pixels to physical size`
  )
  assert.ok(
    actualHtml.includes('height: 105.83333333333333mm'),
    `${filePath}: actual size should convert image pixels to physical size`
  )
}

console.log('Print layout logic verified.')
