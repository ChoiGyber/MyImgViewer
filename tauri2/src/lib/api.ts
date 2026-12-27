import { invoke } from '@tauri-apps/api/core'
import { getVersion } from '@tauri-apps/api/app'
import { confirm, open as openDialog, save } from '@tauri-apps/plugin-dialog'
import { open as openExternal } from '@tauri-apps/plugin-shell'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { arch, platform, version as osVersion } from '@tauri-apps/plugin-os'
import { relaunch } from '@tauri-apps/plugin-process'
import { check as checkTauriUpdate } from '@tauri-apps/plugin-updater'
import { startDrag } from '@crabnebula/tauri-plugin-drag'
import { IMAGE_FILTER } from './constants'
import { normalizePrintOptions, printInWebView, renderPrintPage, type PrintImage, type PrintOptions } from './print-layout'
import { createIssueUrl } from './report'
import { checkGitHubUpdate } from './update'
import type { UpdateInfo } from './types'
import { t, type Language } from '@/lib/i18n'

/** Rust가 돌려주는 오류 메시지의 언어를 화면과 맞춘다. */
/** 앱 안에서는 window.confirm이 답을 기다리지 않으므로(Promise를 돌려준다) 반드시 이 함수를 쓴다. */
export function askConfirm(message: string): Promise<boolean> {
  return confirm(message)
}

export async function setBackendLanguage(language: Language): Promise<void> {
  await invoke('set_language', { language })
}

const GITHUB_RELEASES_URL = 'https://github.com/ChoiGyber/MyImgViewer/releases'

// Dialog wrappers
export async function openFileDialog(defaultPath?: string): Promise<string | null> {
  const result = await openDialog({
    defaultPath,
    filters: [{ ...IMAGE_FILTER, name: t(IMAGE_FILTER.name) }],
    multiple: false
  })
  return result as string | null
}

export async function openFilesDialog(): Promise<string[]> {
  const result = await openDialog({
    filters: [{ ...IMAGE_FILTER, name: t(IMAGE_FILTER.name) }],
    multiple: true
  })
  if (!result) return []
  return Array.isArray(result) ? result : [result]
}

export async function openFolderDialog(): Promise<string | null> {
  const result = await openDialog({ directory: true })
  return result as string | null
}

export async function saveFileDialog(defaultName: string, filters: { name: string; extensions: string[] }[]): Promise<string | null> {
  const result = await save({ defaultPath: defaultName, filters })
  return result
}

// Image IO
export async function imageLoad(filePath: string) {
  return invoke<{
    filePath: string
    fileName: string
    width: number
    height: number
    format: string
    size: number
    dataUrl: string
  }>('image_load', { filePath })
}

export async function previewLoadPdf(filePath: string) {
  return invoke<string>('preview_load_pdf', { filePath })
}

export async function folderGetImages(filePath: string) {
  return invoke<{ files: string[]; currentIndex: number }>('folder_get_images', { filePath })
}

// Image Process
export async function imageConvert(options: { filePath: string; outputFormat: string; quality: number; outputPath: string }) {
  return invoke<{ success: boolean; outputPath: string }>('image_convert', { options })
}

export async function imageResize(options: { filePath: string; width?: number; height?: number; fit: string; outputPath: string }) {
  return invoke<{ success: boolean; outputPath: string }>('image_resize', { options })
}

export async function imageTransform(options: { filePath: string; rotate?: number; flipH?: boolean; flipV?: boolean; outputPath: string }) {
  return invoke<{ success: boolean; outputPath: string }>('image_transform', { options })
}

export async function imageStartDrag(filePath: string, iconDataUrl: string) {
  if (platform() === 'linux') return filesDragOut([filePath], iconDataUrl, false)
  return startDrag({ item: [filePath], icon: iconDataUrl })
}

/**
 * 이미지를 다른 프로그램으로 끌어내고, 끌기가 끝나면 완료된다.
 * Windows에서는 놓는 곳이 이동·복사를 정한다. 다른 플랫폼은 move로 하나를 고른다.
 */
export async function filesDragOut(filePaths: string[], iconDataUrl: string, move: boolean): Promise<void> {
  if (platform() === 'windows') return invoke<void>('drag_files', { filePaths })
  if (platform() === 'linux') return invoke<void>('drag_files', { filePaths, icon: iconDataUrl, moveFiles: move })
  return new Promise((resolve, reject) => {
    startDrag({ item: filePaths, icon: iconDataUrl, mode: move ? 'move' : 'copy' }, () => resolve()).catch(reject)
  })
}

export async function imageCopyToClipboard(filePath: string) {
  return invoke<void>('image_copy_to_clipboard', { filePath })
}

export async function imageDelete(filePath: string) {
  return invoke<void>('image_delete', { filePath })
}

/** WKWebView는 iframe의 print()를 무시하므로 macOS에서는 네이티브 인쇄 창을 연다. */
export async function printImage(image: PrintImage, rawOptions: Partial<PrintOptions>): Promise<void> {
  if (platform() !== 'macos') return printInWebView(image, rawOptions)

  const { paperSize, orientation, copies } = normalizePrintOptions(rawOptions)
  const pngBase64 = await renderPrintPage(image, rawOptions)
  await invoke('print_page', {
    page: { pngBase64, title: image.fileName, paper: paperSize, landscape: orientation === 'landscape', copies }
  })
}

// Folder Nav
export async function folderListDirs(dirPath: string) {
  return invoke<string[]>('folder_list_dirs', { dirPath })
}

export async function folderList(dirPath: string) {
  return invoke<string[]>('folder_list', { dirPath })
}

export async function folderThumbnails(dirPath: string) {
  return invoke<{ filePath: string; fileName: string; thumbnail: string; type: 'folder' | 'image' | 'pdf' }[]>('folder_thumbnails', { dirPath })
}

export async function shellOpenPath(filePath: string) {
  return invoke<void>('shell_open_path', { filePath })
}

export async function getQuickPaths() {
  return invoke<{ home: string; pictures: string; downloads: string; documents: string }>('get_quick_paths')
}

export async function getScreenshotsDir() {
  return invoke<string>('get_screenshots_dir')
}

// Batch
export async function batchResize(options: {
  filePaths: string[]; width?: number; height?: number; percent?: number; fit: string; outputDir: string
}) {
  return invoke<{ file: string; success: boolean; error?: string }[]>('batch_resize', { options })
}

export async function batchTransform(options: {
  filePaths: string[]; rotate?: number; flipH?: boolean; flipV?: boolean; outputDir: string
}) {
  return invoke<{ file: string; success: boolean; error?: string }[]>('batch_transform', { options })
}

export async function batchConvert(options: {
  filePaths: string[]; outputFormat: string; quality: number; outputDir: string
}) {
  return invoke<{ file: string; success: boolean; error?: string }[]>('batch_convert', { options })
}

// History
export async function historyBeforeEdit(filePath: string) {
  return invoke<void>('history_before_edit', { filePath })
}

export async function historyUndo(filePath: string) {
  return invoke<boolean>('history_undo', { filePath })
}

export async function historyRedo(filePath: string) {
  return invoke<boolean>('history_redo', { filePath })
}

// Screen Capture
export async function captureGetSources() {
  return invoke<{ id: string; name: string; thumbnail: string; width: number; height: number }[]>('capture_get_sources')
}

export async function captureWindowAndSave(sourceId: string) {
  return invoke<{ filePath: string; screenshotsDir: string }>('capture_window_and_save', { sourceId })
}

export async function captureFullScreenAndSave() {
  return invoke<{ filePath: string; screenshotsDir: string }>('capture_full_screen_and_save')
}

export interface RegionScreen {
  screenIndex: number
  dataUrl: string
  imageWidth: number
  imageHeight: number
}

export async function captureRegionStart() {
  return invoke<RegionScreen>('capture_region_start')
}

export async function captureRegionCursor() {
  return invoke<number | null>('capture_region_cursor')
}

export async function captureRegionScreen(screenIndex: number) {
  return invoke<RegionScreen>('capture_region_screen', { screenIndex })
}

export async function captureRegionOverlay(screenIndex: number) {
  return invoke<void>('capture_region_overlay', { screenIndex })
}

export async function captureRegionEnd() {
  return invoke<void>('capture_region_end')
}

export async function captureCropAndSave(dataUrl: string, x: number, y: number, width: number, height: number, folderPath: string) {
  return invoke<string>('capture_crop_and_save', { dataUrl, x, y, width, height, folderPath })
}

// Window control
export async function hideMainWindow() {
  await getCurrentWindow().hide()
}

export async function showMainWindow() {
  const win = getCurrentWindow()
  await win.show()
  await win.setFocus()
}

// File passed on first launch (file association / command line)
export async function getStartupFile() {
  return invoke<string | null>('get_startup_file')
}

export async function checkForUpdates(): Promise<UpdateInfo | null> {
  const currentVersion = await getVersion()

  try {
    const update = await checkTauriUpdate()
    if (update) {
      return {
        currentVersion,
        latestVersion: update.version,
        releaseName: `MyImgViewer ${update.version}`,
        releaseNotes: update.body?.trim() || t('릴리즈 노트가 없습니다.'),
        releaseUrl: GITHUB_RELEASES_URL,
        publishedAt: update.date ?? null,
        canInstall: true
      }
    }
  } catch (err) {
    console.warn('[update] Tauri updater check failed; falling back to GitHub release API', err)
  }

  return checkGitHubUpdate(currentVersion)
}

export async function openUpdateRelease(releaseUrl: string): Promise<void> {
  await openExternal(releaseUrl)
}

/** 버전과 운영체제만 채운 이슈 작성 화면을 연다. 제출은 사용자가 내용을 확인하고 직접 한다. */
export async function openIssueReport(): Promise<void> {
  await openExternal(createIssueUrl(await getVersion(), `${platform()} ${osVersion()} (${arch()})`))
}

/** 진행률은 0~100이며, 전체 크기를 모르면 null을 넘긴다. */
export async function installAvailableUpdate(
  onProgress: (percent: number | null) => void = () => {}
): Promise<boolean> {
  const update = await checkTauriUpdate()
  if (!update) return false

  let total = 0
  let received = 0
  await update.downloadAndInstall((event) => {
    if (event.event === 'Started') total = event.data.contentLength ?? 0
    if (event.event === 'Progress') received += event.data.chunkLength
    if (event.event === 'Finished') received = total
    onProgress(total > 0 ? Math.min(100, Math.floor((received / total) * 100)) : null)
  })
  await relaunch()
  return true
}
