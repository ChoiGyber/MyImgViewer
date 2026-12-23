import fs from 'node:fs'
import assert from 'node:assert/strict'

const tauriConfig = JSON.parse(fs.readFileSync('tauri2/src-tauri/tauri.conf.json', 'utf8'))

const tauriGroups = [
  ['jpg', 'jpeg', 'jpe', 'jfif', 'pjpeg', 'pjp'],
  ['png', 'apng'],
  ['webp'],
  ['avif'],
  ['tiff', 'tif'],
  ['gif'],
  ['bmp', 'dib'],
  ['svg'],
  ['ico'],
  ['heic', 'heics'],
  ['heif', 'heifs', 'hif'],
  ['tga', 'targa'],
  ['pnm', 'pbm', 'pgm', 'ppm', 'pam'],
  ['qoi'],
  ['dds'],
  ['hdr'],
  ['exr'],
  ['ff', 'farbfeld']
]

function extSet(associations) {
  return new Set(
    associations.flatMap((association) =>
      Array.isArray(association.ext) ? association.ext : [association.ext]
    )
  )
}

function assertIncludesAll(actual, groups, label) {
  for (const group of groups) {
    for (const ext of group) {
      assert.ok(actual.has(ext), `${label} is missing .${ext}`)
    }
  }
}

const tauriAssociations = tauriConfig.bundle?.fileAssociations
assert.ok(Array.isArray(tauriAssociations), 'Tauri bundle.fileAssociations must be configured')
assert.equal(
  tauriConfig.bundle?.windows?.nsis?.installMode,
  'perMachine',
  'Tauri NSIS install must be per-machine/global'
)
assertIncludesAll(extSet(tauriAssociations), tauriGroups, 'Tauri file association')

console.log('File association configuration is global for Tauri.')
