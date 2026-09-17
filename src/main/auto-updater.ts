import { app } from 'electron'
import { is } from '@electron-toolkit/utils'
import { autoUpdater } from 'electron-updater'

const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

let started = false

function checkForElectronUpdates(): void {
  autoUpdater.checkForUpdatesAndNotify().catch((error) => {
    console.warn('[auto-update] Electron update check failed', error)
  })
}

export function startAutoUpdater(): void {
  if (started || is.dev || !app.isPackaged) return

  started = true
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true

  setTimeout(checkForElectronUpdates, 5000)
  setInterval(checkForElectronUpdates, UPDATE_CHECK_INTERVAL_MS)
}
