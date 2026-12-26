import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')

// 웹 화면은 앱에 들어 있는 스크립트만 실행하고 정해진 곳에만 연결한다
const { csp } = JSON.parse(read('tauri2/src-tauri/tauri.conf.json')).app.security
assert.ok(csp, 'CSP must be set')
assert.equal(csp['default-src'], "'self'")
assert.equal(csp['script-src'], "'self'")
assert.equal(csp['object-src'], "'none'")
assert.deepEqual(csp['connect-src'].split(' ').filter((source) => source.startsWith('https:')), ['https://api.github.com'])
assert.ok(!Object.values(csp).some((sources) => sources.includes('*') || sources.includes('unsafe-eval')), 'CSP must stay narrow')

// 비밀 키 파일은 git이 무시한다
for (const file of ['update.key', 'cert.pem', 'AuthKey.p8', 'cert.p12', 'cert.pfx', '.env', 'tauri2/.env.local']) {
  assert.equal(spawnSync('git', ['check-ignore', '-q', file], { cwd: root }).status, 0, `${file} must be ignored`)
}

// 폴더와 이미지를 읽는 명령은 메인 스레드를 막지 않는다
const commands = read('tauri2/src-tauri/src/commands/folder_nav.rs') + read('tauri2/src-tauri/src/commands/image_io.rs')
for (const name of ['folder_list_dirs', 'folder_list', 'folder_thumbnails', 'image_load', 'preview_load_pdf', 'folder_get_images']) {
  assert.match(commands, new RegExp(`pub async fn ${name}\\([^{]*\\{[^}]*off_main_thread`), `${name} must run off the main thread`)
}

// 배포 빌드는 폴더 경로를 지우는 스크립트를 거친다
for (const file of ['.github/workflows/linux-build.yml', 'scripts/macos/build-dmg.sh']) {
  assert.match(read(file), /build-tauri\.mjs/, `${file} must build through build-tauri.mjs`)
}

console.log('security config verification passed')
