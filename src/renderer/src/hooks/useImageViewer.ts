import { useState, useCallback, useEffect, useRef } from 'react'
import type { ImageInfo, FolderImages } from '@/lib/types'
import { getParentDir } from '@/lib/utils'
import { type ViewMode, VIEW_MODE_STORAGE_KEY, parseViewMode } from '@/lib/view-scale'

interface ImageViewerState {
  image: ImageInfo | null
  folderImages: FolderImages | null
  zoom: number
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
  setZoom: (zoom: number) => void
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
  const [zoom, setZoom] = useState(100)
  const [viewMode, setViewModeState] = useState<ViewMode>(() =>
    parseViewMode(localStorage.getItem(VIEW_MODE_STORAGE_KEY))
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastDir, setLastDir] = useState(() => localStorage.getItem('lastDir') || '')

  // Refs so navigation reads the latest index even while a previous load is in flight
  const folderImagesRef = useRef<FolderImages | null>(null)
  const navRequestRef = useRef(0)

  const updateFolderImages = useCallback((fi: FolderImages | null) => {
    folderImagesRef.current = fi
    setFolderImages(fi)
  }, [])

  const saveLastDir = useCallback((dir: string) => {
    setLastDir(dir)
    localStorage.setItem('lastDir', dir)
  }, [])

  const loadImage = useCallback(async (filePath: string) => {
    navRequestRef.current++ // invalidate any in-flight navigation
    setLoading(true)
    setError(null)
    try {
      const info = await window.api.loadImage(filePath)
      setImage(info)
      setZoom(100)

      const dir = getParentDir(filePath)
      if (dir) saveLastDir(dir)

      const folder = await window.api.getImages(filePath)
      updateFolderImages(folder)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }, [saveLastDir, updateFolderImages])

  const openFile = useCallback(async () => {
    const filePath = await window.api.openFile(lastDir || undefined)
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
        const info = await window.api.loadImage(filePath)
        if (navRequestRef.current !== requestId) return // superseded by a newer request
        setImage(info)
        setZoom(100)
      } catch (err) {
        if (navRequestRef.current === requestId) setError((err as Error).message)
      } finally {
        if (navRequestRef.current === requestId) setLoading(false)
      }
    },
    [updateFolderImages]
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

  const zoomIn = useCallback(() => {
    setZoom((z) => Math.min(z + 10, 500))
  }, [])

  const zoomOut = useCallback(() => {
    setZoom((z) => Math.max(z - 10, 10))
  }, [])

  const resetZoom = useCallback(() => {
    setZoom(100)
  }, [])

  const setViewMode = useCallback((mode: ViewMode) => {
    setViewModeState(mode)
    localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode)
    setZoom(100)
  }, [])

  const reloadCurrent = useCallback(async (): Promise<{ fallbackDir?: string }> => {
    if (!image) return {}
    const dir = getParentDir(image.filePath)
    try {
      // Check if the file still exists before full reload
      await window.api.loadImage(image.filePath)
      await loadImage(image.filePath)
      return {}
    } catch {
      // File no longer exists (deleted externally) - return dir for fallback
      setImage(null)
      updateFolderImages(null)
      setZoom(100)
      return { fallbackDir: dir }
    }
  }, [image, loadImage])

  // Listen for file:open event (file association)
  useEffect(() => {
    const cleanup = window.api.onFileOpen((filePath: string) => {
      loadImage(filePath)
    })
    return cleanup
  }, [loadImage])

  const clearImage = useCallback(() => {
    setImage(null)
    updateFolderImages(null)
    setZoom(100)
  }, [updateFolderImages])

  return {
    image,
    folderImages,
    zoom,
    viewMode,
    loading,
    error,
    lastDir,
    openFile,
    loadImage,
    nextImage,
    prevImage,
    setZoom,
    setViewMode,
    zoomIn,
    zoomOut,
    resetZoom,
    reloadCurrent,
    clearImage
  }
}
