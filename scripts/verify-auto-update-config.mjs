import fs from 'node:fs'
import assert from 'node:assert/strict'

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, 'utf8'))
}

function readText(path) {
  return fs.readFileSync(path, 'utf8')
}

const rootPackage = readJson('package.json')
const electronBuilder = readText('electron-builder.yml')
const electronMain = readText('src/main/index.ts')
const electronAutoUpdater = fs.existsSync('src/main/auto-updater.ts')
  ? readText('src/main/auto-updater.ts')
  : ''
const tauriApi = readText('tauri2/src/lib/api.ts')
const tauriApp = readText('tauri2/src/App.tsx')
const tauriUpdateDialog = readText('tauri2/src/components/dialogs/UpdateDialog.tsx')

assert.ok(
  rootPackage.dependencies?.['electron-updater'],
  'Electron should depend on electron-updater for installable auto updates'
)
assert.match(
  electronBuilder,
  /publish:\s*\n\s*provider:\s*github\s*\n\s*owner:\s*ChoiGyber\s*\n\s*repo:\s*MyImgViewer/s,
  'Electron builder should publish updater metadata to the GitHub release provider'
)
assert.match(
  electronAutoUpdater,
  /checkForUpdatesAndNotify\(\)/,
  'Electron main process should call autoUpdater.checkForUpdatesAndNotify()'
)
assert.match(
  electronMain,
  /startAutoUpdater\(\)/,
  'Electron app startup should initialize the auto updater'
)

const tauriPackage = readJson('tauri2/package.json')
const tauriCargo = readText('tauri2/src-tauri/Cargo.toml')
const tauriConfig = readJson('tauri2/src-tauri/tauri.conf.json')
const tauriLib = readText('tauri2/src-tauri/src/lib.rs')

assert.ok(
  tauriPackage.dependencies?.['@tauri-apps/plugin-updater'],
  'Tauri frontend should depend on @tauri-apps/plugin-updater'
)
assert.match(
  tauriCargo,
  /tauri-plugin-updater\s*=\s*"2"/,
  'Tauri backend should depend on tauri-plugin-updater'
)
assert.equal(
  tauriConfig.bundle?.createUpdaterArtifacts,
  true,
  'Tauri should create signed updater artifacts during release builds'
)
assert.deepEqual(
  tauriConfig.plugins?.updater?.endpoints,
  ['https://github.com/ChoiGyber/MyImgViewer/releases/latest/download/latest.json'],
  'Tauri updater should read latest.json from GitHub releases'
)
// tauri-plugin-updater hands the decoded text to minisign-verify, which requires the full
// key file: an "untrusted comment:" line followed by the key line.
assert.ok(
  typeof tauriConfig.plugins?.updater?.pubkey === 'string' &&
    /^untrusted comment: [^\n]*\nRW[A-Za-z0-9+/=]{40,}\n?$/.test(
      Buffer.from(tauriConfig.plugins.updater.pubkey, 'base64').toString('utf8')
    ),
  'Tauri updater pubkey should be the base64 of the whole minisign .pub file (comment line + key line)'
)
assert.match(
  tauriLib,
  /tauri_plugin_updater::Builder::new\(\)\.build\(\)/,
  'Tauri app should initialize the updater plugin'
)
assert.match(
  tauriApi,
  /@tauri-apps\/plugin-updater/,
  'Tauri frontend should use the updater plugin API'
)
assert.match(
  tauriApi,
  /@tauri-apps\/plugin-process/,
  'Tauri frontend should use the process plugin to relaunch after installing'
)
assert.match(
  tauriApi,
  /installAvailableUpdate/,
  'Tauri frontend should expose an installAvailableUpdate helper'
)
assert.match(
  tauriApp,
  /installAvailableUpdate/,
  'Tauri App should wire update installation into the update modal'
)
assert.match(
  tauriUpdateDialog,
  /업데이트 설치/,
  'Tauri update dialog should offer in-app update installation'
)
assert.ok(
  fs.existsSync('scripts/generate-tauri-latest-json.mjs'),
  'Tauri release tooling should generate latest.json for the updater endpoint'
)

const wailsProjectExists = fs.existsSync('wails.json')
if (!wailsProjectExists) {
  assert.ok(
    fs.existsSync('docs/wails-auto-update.md'),
    'Wails has no project in this repo, so the supported update path should be documented'
  )
} else {
  const wailsConfig = readText('wails.json')
  assert.match(
    wailsConfig,
    /MyImgViewer/,
    'Wails project config should belong to this application before update wiring is applied'
  )
}

console.log('Auto update configuration verified.')
