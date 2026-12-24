// 서명용 Mac에서 macOS DMG와 자동 업데이트용 앱 묶음을 빌드·서명·공증하고 dist/<버전>/ 으로 가져온다.
// 접속 정보는 저장소에 넣지 않고 .mac-build.env(gitignore) 또는 환경 변수로 받는다.
//   MAC_BUILD_HOST=<user@host>  MAC_NOTARY_PROFILE=<notarytool 키체인 프로필>
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envFile = path.join(root, '.mac-build.env')
if (fs.existsSync(envFile)) process.loadEnvFile(envFile)

const { MAC_BUILD_HOST: host, MAC_NOTARY_PROFILE: profile } = process.env
if (!host || !profile) {
  console.error('MAC_BUILD_HOST와 MAC_NOTARY_PROFILE을 .mac-build.env에 설정하세요.')
  process.exit(1)
}

const { version } = JSON.parse(fs.readFileSync(path.join(root, 'tauri2/package.json'), 'utf8'))
const names = [`MyImgViewer_${version}_universal.dmg`, `MyImgViewer_${version}_universal.app.tar.gz`]
const outDir = path.resolve(process.argv[2] ?? path.join(root, 'dist', version))
const existing = names.map((name) => path.join(outDir, name)).find((file) => fs.existsSync(file))
if (existing) {
  console.error(`이미 있는 파일을 덮어쓰지 않습니다: ${existing}`)
  process.exit(1)
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'], ...options })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} 실패 (exit ${result.status})\n${result.stdout ?? ''}`)
  return result.stdout?.trim() ?? ''
}
const ssh = (script, options) =>
  run('ssh', ['-o', 'BatchMode=yes', '-o', 'ServerAliveInterval=30', host, 'bash -s'], { input: script, ...options })

/** 빌드는 Mac에서 따로 돌아가므로 SSH가 잠시 끊겨도 다시 연결해 기다린다. */
async function waitUntilDone() {
  let failures = 0
  while (true) {
    const result = spawnSync('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15', host, `test -f ~/${work}/done`])
    if (result.status === 0) return
    failures = result.status === 255 ? failures + 1 : 0
    if (failures >= 40) throw new Error(`Mac에 연결할 수 없습니다. 빌드 결과는 ~/${work}/out 에 있습니다.`)
    await new Promise((resolve) => setTimeout(resolve, 10_000))
  }
}

if (run('git', ['status', '--porcelain', '--untracked-files=no'])) {
  throw new Error('커밋하지 않은 변경 사항이 있습니다. 커밋한 소스만 빌드합니다.')
}
const commit = run('git', ['rev-parse', '--short', 'HEAD'])
const label = 'com.gyberstudio.myimgviewer-build'
// LaunchAgent는 외장 디스크를 읽을 수 없으므로 내장 디스크의 캐시 폴더에서 빌드한다
const work = `Library/Caches/${label}`
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'myimgviewer-'))

try {
  const tar = path.join(temp, 'src.tar')
  // Windows에서도 LF 그대로 보내 플랫폼마다 같은 소스를 쓴다
  run('git', ['-c', 'core.autocrlf=false', 'archive', '--format=tar', '-o', tar, 'HEAD'])
  ssh(`mkdir -p ~/${work}`)
  run('scp', ['-q', '-o', 'BatchMode=yes', 'src.tar', `${host}:${work}/src.tar`], { cwd: temp })
  console.log(`${version} (${commit}) 빌드를 Mac에서 시작합니다.`)
  ssh(`set -eu
W="$HOME/${work}"; P="$W/${label}.plist"; cd "$W"
if launchctl print "gui/$(id -u)/${label}" 2>/dev/null | grep -q 'state = running'; then echo '이미 빌드가 진행 중입니다.'; exit 1; fi
rm -f done build.log
tar -xOf src.tar scripts/macos/build-dmg.sh > build-dmg.sh
cat > "$P" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array><string>/bin/bash</string><string>$W/build-dmg.sh</string><string>$W</string><string>${version}</string><string>${profile}</string></array>
<key>StandardOutPath</key><string>$W/build.log</string><key>StandardErrorPath</key><string>$W/build.log</string>
<key>RunAtLoad</key><true/></dict></plist>
PL
launchctl bootout "gui/$(id -u)/${label}" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$P"
`)
  await waitUntilDone()
  const log = ssh(`cd ~/${work}
launchctl bootout "gui/$(id -u)/${label}" 2>/dev/null || true
grep -vE '^ *(Compiling|Downloading|Downloaded) ' build.log | tail -30; echo "exit=$(cat done)"`)
  console.log(log)
  if (!log.endsWith('exit=0')) throw new Error(`Mac 빌드에 실패했습니다. 전체 로그: ~/${work}/build.log`)

  fs.mkdirSync(outDir, { recursive: true })
  for (const name of names) {
    run('scp', ['-q', '-o', 'BatchMode=yes', `${host}:${work}/out/${name}`, '.'], { cwd: temp })
    const hash = createHash('sha256').update(fs.readFileSync(path.join(temp, name))).digest('hex')
    const remote = ssh(`shasum -a 256 ~/${work}/out/${name}`).split(' ')[0]
    if (hash !== remote) throw new Error(`내려받은 파일이 Mac의 원본과 다릅니다: ${name}`)
    fs.copyFileSync(path.join(temp, name), path.join(outDir, name))
    console.log(`완료: ${path.join(outDir, name)}\nSHA-256 ${hash}`)
  }
} finally {
  fs.rmSync(temp, { recursive: true, force: true })
}
