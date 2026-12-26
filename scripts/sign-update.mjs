// dist/<버전>/ 의 설치 파일을 서명하고 앱이 읽는 update.json 과 SHA256SUMS.txt 를 만든다.
// 비밀 키는 저장소 밖(~/.tauri/myimgviewer.key)에 있으며 이 PC에서만 쓴다.
//   node scripts/sign-update.mjs [--dir <폴더>] [--notes <파일>] [--base-url <주소>]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { values: args } = parseArgs({
  options: { dir: { type: 'string' }, notes: { type: 'string' }, 'base-url': { type: 'string' } }
})
const config = JSON.parse(fs.readFileSync(path.join(root, 'tauri2/src-tauri/tauri.conf.json'), 'utf8'))
const { version } = config
const dir = path.resolve(args.dir ?? path.join(root, 'dist', version))
const baseUrl = args['base-url'] ?? `https://github.com/ChoiGyber/MyImgViewer/releases/download/v${version}`
const keyPath = process.env.MYIMGVIEWER_UPDATE_KEY ?? path.join(os.homedir(), '.tauri', 'myimgviewer.key')

const windows = `MyImgViewer_${version}_x64-setup.exe`
const macos = `MyImgViewer_${version}_universal.app.tar.gz`
const appimage = `MyImgViewer_${version}_amd64.AppImage`
const deb = `MyImgViewer_${version}_amd64.deb`
const targets = {
  'windows-x86_64': windows,
  'darwin-aarch64': macos,
  'darwin-x86_64': macos,
  'linux-x86_64-appimage': appimage,
  'linux-x86_64-deb': deb
}

function decodeMinisign(base64) {
  return Buffer.from(base64, 'base64').toString('utf8').split('\n')
}

/** 앱에 내장된 공개키로 확인한다. 통과하지 못하는 서명을 배포하면 업데이트가 모두 실패한다. */
export function verifySignature(file, signature, pubkey) {
  const key = Buffer.from(decodeMinisign(pubkey)[1], 'base64')
  const [, signatureLine, commentLine, globalLine] = decodeMinisign(signature)
  const raw = Buffer.from(signatureLine, 'base64')
  if (raw.subarray(0, 2).toString() !== 'ED' || !raw.subarray(2, 10).equals(key.subarray(2, 10))) return false
  const publicKey = crypto.createPublicKey({
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), key.subarray(10)]),
    format: 'der',
    type: 'spki'
  })
  const digest = crypto.createHash('blake2b512').update(fs.readFileSync(file)).digest()
  const comment = Buffer.from(commentLine.replace(/^trusted comment: /, ''))
  return (
    crypto.verify(null, digest, publicKey, raw.subarray(10)) &&
    crypto.verify(null, Buffer.concat([raw.subarray(10), comment]), publicKey, Buffer.from(globalLine, 'base64'))
  )
}

function sign(name) {
  const file = path.join(dir, name)
  if (!fs.existsSync(file)) throw new Error(`파일이 없습니다: ${file}`)
  const cli = path.join(root, 'tauri2/node_modules/@tauri-apps/cli/tauri.js')
  const result = spawnSync(process.execPath, [cli, 'signer', 'sign', file], {
    encoding: 'utf8',
    env: {
      ...process.env,
      TAURI_SIGNING_PRIVATE_KEY_PATH: keyPath,
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ?? ''
    }
  })
  if (result.status !== 0) throw new Error(`서명 실패: ${name}\n${result.stderr}`)
  const signature = fs.readFileSync(`${file}.sig`, 'utf8').trim()
  fs.rmSync(`${file}.sig`)
  if (!verifySignature(file, signature, config.plugins.updater.pubkey)) {
    throw new Error(`앱에 내장된 공개키와 맞지 않는 서명입니다: ${name}`)
  }
  return signature
}

const signatures = Object.fromEntries([...new Set(Object.values(targets))].map((name) => [name, sign(name)]))
const feed = {
  version,
  notes: args.notes ? fs.readFileSync(args.notes, 'utf8').trim() : `MyImgViewer ${version}`,
  pub_date: new Date().toISOString(),
  platforms: Object.fromEntries(
    Object.entries(targets).map(([target, name]) => [target, { signature: signatures[name], url: `${baseUrl}/${name}` }])
  )
}
fs.writeFileSync(path.join(dir, 'update.json'), `${JSON.stringify(feed, null, 2)}\n`)

const installers = fs.readdirSync(dir).filter((name) => /^MyImgViewer_.*\.(exe|dmg|deb|AppImage|tar\.gz)$/.test(name)).sort()
fs.writeFileSync(
  path.join(dir, 'SHA256SUMS.txt'),
  installers
    .map((name) => `${crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, name))).digest('hex')}  ${name}\n`)
    .join('')
)
console.log(`${version}: ${Object.keys(signatures).length}개 파일을 서명하고 확인했습니다. → ${path.join(dir, 'update.json')}`)
