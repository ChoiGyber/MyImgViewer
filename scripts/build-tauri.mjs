// 릴리스 빌드. 실행 파일에 빌드한 PC의 폴더 경로(사용자 이름 포함)가 남지 않도록 경로를 바꿔 넣고, 끝나면 확인한다.
// 사용: node scripts/build-tauri.mjs [tauri build 옵션]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const app = path.join(root, 'tauri2')
const args = process.argv.slice(2)
const home = os.homedir()
const cargoHome = process.env.CARGO_HOME ?? path.join(home, '.cargo')

// 여러 규칙이 맞으면 rustc는 마지막 규칙을 쓴다
const remaps = [[home, '/build'], [root, '/src'], [cargoHome, '/cargo']]
const inherited = process.env.CARGO_ENCODED_RUSTFLAGS?.split('\x1f') ?? process.env.RUSTFLAGS?.split(/\s+/) ?? []
const rustflags = [...inherited.filter(Boolean), ...remaps.map(([from, to]) => `--remap-path-prefix=${from}=${to}`)]
// macOS는 심볼 표의 디버그 기록에도 경로가 남는다. strip은 실행 파일을 깨뜨려(build-dmg.sh 참고) 링커가 넣지 않게 한다
if (process.platform === 'darwin') rustflags.push('-Clink-arg=-Wl,-S')

const cli = path.join(app, 'node_modules/@tauri-apps/cli/tauri.js')
const result = spawnSync(process.execPath, [cli, 'build', ...args, '--', '--locked'], {
  cwd: app,
  stdio: 'inherit',
  env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: rustflags.join('\x1f') }
})
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)

const target = args.includes('--target') ? args[args.indexOf('--target') + 1] : ''
const targetDir = process.env.CARGO_TARGET_DIR ?? path.join(app, 'src-tauri/target')
const exe = path.join(targetDir, target, 'release', process.platform === 'win32' ? 'myimgviewer.exe' : 'myimgviewer')
const binary = fs.readFileSync(exe)
const found = [home, home.replaceAll('\\', '/')].some(
  (text) => binary.includes(Buffer.from(text, 'utf8')) || binary.includes(Buffer.from(text, 'utf16le'))
)
if (found) {
  console.error('실행 파일에 사용자 폴더 경로가 남아 있습니다.')
  process.exit(1)
}
console.log('실행 파일에 사용자 폴더 경로가 없습니다.')
