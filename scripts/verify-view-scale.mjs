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
  const { getBaseScale, parseViewMode, captureFixedFrame, parseFixedFrame, getFixedFrameLayout } = loadTsModule(filePath)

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
  const viewportRect = { left: 120, top: 40, ...viewport }
  const centeredRect = { left: 420, top: 240, width: 600, height: 400 }
  const centeredFrame = captureFixedFrame(viewportRect, centeredRect)
  assert.deepEqual({ ...centeredFrame }, { width: 600, height: 400, x: 0, y: 0 })

  // Locking a partially visible image uses the intersection, including its offset.
  const partialRect = { left: 1100, top: -60, width: 500, height: 600 }
  const partialFrame = captureFixedFrame(viewportRect, partialRect)
  assert.deepEqual({ ...partialFrame }, { width: 220, height: 500, x: 490, y: -150 })
  assert.equal(captureFixedFrame(viewportRect, { ...partialRect, left: 1320 }), null)
  assert.equal(captureFixedFrame(viewportRect, { ...centeredRect, width: 0 }), null)

  // Both axes use the same scale so differently shaped photos fit without cropping.
  const wide = { width: 2400, height: 900 }
  const tall = { width: 300, height: 800 }
  assert.deepEqual({ ...getFixedFrameLayout(centeredFrame, wide, viewport) }, { x: 0, y: 0, scale: 0.25 })
  assert.deepEqual({ ...getFixedFrameLayout(centeredFrame, tall, viewport) }, { x: 0, y: 0, scale: 0.5 })
  assert.equal(getFixedFrameLayout(centeredFrame, { width: 100, height: 100 }, viewport).scale, 4)
  assert.equal(getFixedFrameLayout(centeredFrame, { width: 10, height: 10 }, viewport).scale, 5)

  // A smaller window clamps the frame in view and can restore its original position afterward.
  const smallViewport = { width: 600, height: 400 }
  const resizedLayout = getFixedFrameLayout(partialFrame, tall, smallViewport)
  assert.deepEqual({ ...resizedLayout, y: Math.abs(resizedLayout.y) }, { x: 190, y: 0, scale: 0.5 })
  assert.deepEqual({ ...getFixedFrameLayout(partialFrame, tall, viewport) }, { x: 490, y: -150, scale: 0.625 })

  assert.deepEqual({ ...parseFixedFrame(JSON.stringify(partialFrame)) }, { ...partialFrame })
  assert.equal(parseFixedFrame('{"width":0,"height":50,"x":0,"y":0}'), null)
  assert.equal(parseFixedFrame('{"width":"100","height":50,"x":0,"y":0}'), null)
  assert.equal(parseFixedFrame('{"width":100,"height":50,"x":0,"y":null}'), null)
  assert.equal(parseFixedFrame('invalid'), null)
  assert.equal(parseFixedFrame(null), null)
  console.log(`ok ${filePath}`)
}
