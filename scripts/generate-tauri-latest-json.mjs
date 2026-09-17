import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const tauriConfigPath = path.join(root, 'tauri2', 'src-tauri', 'tauri.conf.json')
const tauriConfig = JSON.parse(fs.readFileSync(tauriConfigPath, 'utf8'))
const version = tauriConfig.version
const productName = tauriConfig.productName || 'MyImgViewer'
const repository = process.env.GITHUB_REPOSITORY || 'ChoiGyber/MyImgViewer'
const releaseTag = process.env.RELEASE_TAG || `v${version}`
const releaseNotes = process.env.RELEASE_NOTES || `MyImgViewer ${version}`
const pubDate = process.env.RELEASE_PUB_DATE || new Date().toISOString()
const bundleDir = path.join(root, 'tauri2', 'src-tauri', 'target', 'release', 'bundle', 'nsis')
const installerName = `${productName}_${version}_x64-setup.exe`
const signaturePath = path.join(bundleDir, `${installerName}.sig`)
const latestJsonPath = path.join(bundleDir, 'latest.json')

if (!fs.existsSync(signaturePath)) {
  throw new Error(`Tauri updater signature not found: ${signaturePath}`)
}

const signature = fs.readFileSync(signaturePath, 'utf8').trim()
const latest = {
  version,
  notes: releaseNotes,
  pub_date: pubDate,
  platforms: {
    'windows-x86_64': {
      signature,
      url: `https://github.com/${repository}/releases/download/${releaseTag}/${installerName}`
    }
  }
}

fs.writeFileSync(latestJsonPath, `${JSON.stringify(latest, null, 2)}\n`)
console.log(`Wrote ${latestJsonPath}`)
