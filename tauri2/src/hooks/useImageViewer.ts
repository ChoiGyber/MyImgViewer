import { useState, useCallback, useEffect, useRef } from 'react'
import { listen } from '@tauri-apps/api/event'
import type { ImageInfo, FolderImages } from '@/lib/types'
import { getParentDir } from '@/lib/utils'
import { type ViewMode, VIEW_MODE_STORAGE_KEY, parseViewMode } from '@/lib/view-scale'
import { imageLoad, folderGetImages, openFileDialog, getStartupFile } from '@/lib/api'

const LOCKED_ZOOM_STORAGE_KEY = 'lockedZoom'
const DEFAULT_ZOOM = 100
const MIN_ZOOM = 10
const MAX_ZOOM = 500
const ZOOM_STEP = 10

function isValidZoom(zoom: number): boolean {
  return Number.isFinite(zoom) && zoom > 0 && zoom <= MAX_ZOOM
}

interface ImageViewerState {
  image: ImageInfo | null
  folderImages: FolderImages | null
  zoom: number
  zoomLocked: boolean
  viewMode: ViewMode
  loading: boolean
  error: string | null
  lastDir: string
}

interface ImageViewerActions {
  openFile: () => Promise<void>
  loadImage: (filePath: string) => Promise<void>
  nextImage: () => Promise<void>
  prevImage: () => Promise<void>
  setZoomLocked: (locked: boolean, displayedZoom: number) => void
  setViewMode: (mode: ViewMode) => void
  zoomIn: () => void
  zoomOut: () => void
  resetZoom: () => void
  reloadCurrent: () => Promise<{ fallbackDir?: string }>
  clearImage: () => void
}

export function useImageViewer(): ImageViewerState & ImageViewerActions {
  const [image, setImage] = useState<ImageInfo | null>(null)
  const [folderImages, setFolderImages] = useState<FolderImages | null>(null)
  const [{ zoom, zoomLocked }, setZoomState] = useState(() => {
    const savedZoom = Number(localStorage.getItem(LOCKED_ZOOM_STORAGE_KEY))
    return isValidZoom(savedZoom)
      ? { zoom: savedZoom, zoomLocked: true }
      : { zoom: DEFAULT_ZOOM, zoomLocked: false }
  })
  const [viewMode, setViewModeState] = useState<ViewMode>(() =>
    parseViewMode(localStorage.getItem(VIEW_MODE_STORAGE_KEY))
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastDir, setLastDir] = useState(() => localStorage.getItem('lastDir') || '')

  useEffect(() => {
    if (zoomLocked) {
      localStorage.setItem(LOCKED_ZOOM_STORAGE_KEY, String(zoom))
    } else {
      localStorage.removeItem(LOCKED_ZOOM_STORAGE_KEY)
    }
  }, [zoom, zoomLocked])

  const resetUnlockedZoom = useCallback(() => {
    setZoomState((current) => current.zoomLocked || current.zoom === DEFAULT_ZOOM
      ? current
      : { ...current, zoom: DEFAULT_ZOOM })
  }, [])

  // Refs so navigation reads the latest index even while a previous load is in flight
  const folderImagesRef = useRef<FolderImages | null>(null)
  const navRequestRef = useRef(0)
  // Navigation loads run one after another; requests overtaken while waiting are skipped
  const navQueueRef = useRef<Promise<unknown>>(Promise.resolve())

  const updateFolderImages = useCallback((fi: FolderImages | null) => {
    folderImagesRef.current = fi
    setFolderImages(fi)
  }, [])

  const saveLastDir = useCallback((dir: string) => {
    setLastDir(dir)
    localStorage.setItem('lastDir', dir)
  }, [])

  const loadImage = useCallback(async (filePath: string) => {
    const requestId = ++navRequestRef.current // invalidate any load still in flight
    navQueueRef.current = Promise.resolve()
    setLoading(true)
    setError(null)
    try {
      const info = await imageLoad(filePath)
      if (navRequestRef.current !== requestId) return // superseded by a newer request
      setImage(info)
      resetUnlockedZoom()

      const dir = getParentDir(filePath)
      if (dir) saveLastDir(dir)

      const folder = await folderGetImages(filePath)
      if (navRequestRef.current !== requestId) return
      updateFolderImages(folder)
    } catch (err) {
      if (navRequestRef.current === requestId) {
        setError(typeof err === 'string' ? err : (err as Error).message)
      }
    } finally {
      if (navRequestRef.current === requestId) setLoading(false)
    }
  }, [resetUnlockedZoom, saveLastDir, updateFolderImages])

  const openFile = useCallback(async () => {
    const filePath = await openFileDialog(lastDir || undefined)
    if (filePath) {
      await loadImage(filePath)
    }
  }, [lastDir, loadImage])

  const navigateImage = useCallback(
    async (index: number) => {
      const folder = folderImagesRef.current
      if (!folder || index < 0 || index >= folder.files.length) return
      const filePath = folder.files[index]
      // Advance the index immediately so each key press moves exactly one image,
      // even while the previous image is still decoding
      updateFolderImages({ ...folder, currentIndex: index })
      const requestId = ++navRequestRef.current
      setLoading(true)
      setError(null)
      try {
        const load = navQueueRef.current.then(() =>
          navRequestRef.current === requestId ? imageLoad(filePath) : null
        )
        navQueueRef.current = load.catch(() => {})
        const info = await load
        if (!info || navRequestRef.current !== requestId) return // superseded by a newer request
        setImage(info)
        resetUnlockedZoom()
      } catch (err) {
        if (navRequestRef.current === requestId) {
          setError(typeof err === 'string' ? err : (err as Error).message)
        }
      } finally {
        if (navRequestRef.current === requestId) setLoading(false)
      }
    },
    [resetUnlockedZoom, updateFolderImages]
  )

  const nextImage = useCallback(async () => {
    const folder = folderImagesRef.current
    if (!folder) return
    const next = folder.currentIndex + 1
    if (next < folder.files.length) {
      await navigateImage(next)
    }
  }, [navigateImage])

  const prevImage = useCallback(async () => {
    const folder = folderImagesRef.current
    if (!folder) return
    const prev = folder.currentIndex - 1
    if (prev >= 0) {
      await navigateImage(prev)
    }
  }, [navigateImage])

  const setZoomLocked = useCallback((locked: boolean, displayedZoom: number) => {
    if (locked && !isValidZoom(displayedZoom)) return
    setZoomState((current) => current.zoomLocked === locked
      ? current
      : { zoom: locked ? displayedZoom : DEFAULT_ZOOM, zoomLocked: locked })
  }, [])

  const zoomIn = useCallback(() => {
    setZoomState((current) => ({
      ...current,
      zoom: Math.min(current.zoom + ZOOM_STEP, MAX_ZOOM)
    }))
  }, [])

  const zoomOut = useCallback(() => {
    setZoomState((current) => ({
      ...current,
      zoom: Math.max(current.zoom - ZOOM_STEP, Math.min(current.zoom, MIN_ZOOM))
    }))
  }, [])

  const resetZoom = useCallback(() => {
    setZoomState((current) => ({ ...current, zoom: DEFAULT_ZOOM }))
  }, [])

  const setViewMode = useCallback((mode: ViewMode) => {
    setViewModeState(mode)
    localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode)
    resetUnlockedZoom()
  }, [resetUnlockedZoom])

  const reloadCurrent = useCallback(async (): Promise<{ fallbackDir?: string }> => {
    if (!image) return {}
    const dir = getParentDir(image.filePath)
    try {
      // Probe first - imageLoad throws if the file no longer exists
      await imageLoad(image.filePath)
      await loadImage(image.filePath)
      return {}
    } catch {
      // File no longer exists (deleted externally) - return dir for fallback
      setImage(null)
      updateFolderImages(null)
      resetUnlockedZoom()
      return { fallbackDir: dir }
    }
  }, [image, loadImage, resetUnlockedZoom, updateFolderImages])

  // Register the listener before the native app starts emitting later file-open requests.
  const startupHandledRef = useRef(false)
  useEffect(() => {
    let disposed = false
    let receivedFileOpen = false
    const unlisten = listen<string>('file:open', (event) => {
      if (disposed) return
      receivedFileOpen = true
      void loadImage(event.payload)
    })

    unlisten
      .then(async () => {
        if (disposed || startupHandledRef.current) return
        startupHandledRef.current = true
        const filePath = await getStartupFile()
        if (!disposed && !receivedFileOpen && filePath) await loadImage(filePath)
      })
      .catch(() => {})

    return () => {
      disposed = true
      unlisten.then((fn) => fn()).catch(() => {})
    }
  }, [loadImage])

  const clearImage = useCallback(() => {
    setImage(null)
    updateFolderImages(null)
    resetUnlockedZoom()
  }, [resetUnlockedZoom, updateFolderImages])

  return {
    image,
    folderImages,
    zoom,
    zoomLocked,
    viewMode,
    loading,
    error,
    lastDir,
    openFile,
    loadImage,
    nextImage,
    prevImage,
    setZoomLocked,
    setViewMode,
    zoomIn,
    zoomOut,
    resetZoom,
    reloadCurrent,
    clearImage
  }
}
