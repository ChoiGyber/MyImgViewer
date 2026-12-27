import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { MainLayout } from '@/components/layout/MainLayout'
import { Toolbar } from '@/components/layout/Toolbar'
import { DirectoryBar } from '@/components/layout/DirectoryBar'
import { DirectoryTree } from '@/components/layout/DirectoryTree'
import { StatusBar } from '@/components/layout/StatusBar'
import { ImageCanvas } from '@/components/viewer/ImageCanvas'
import { DropZone } from '@/components/viewer/DropZone'
import { FolderBrowser } from '@/components/viewer/FolderBrowser'
import { ConvertDialog } from '@/components/dialogs/ConvertDialog'
import { ResizeDialog } from '@/components/dialogs/ResizeDialog'
import { BatchResizeDialog } from '@/components/dialogs/BatchResizeDialog'
import { BatchProcessDialog } from '@/components/dialogs/BatchProcessDialog'
import { RotateFlipPanel } from '@/components/dialogs/RotateFlipPanel'
import { PrintDialog } from '@/components/dialogs/PrintDialog'
import { UpdateDialog } from '@/components/dialogs/UpdateDialog'
import { WindowPicker } from '@/components/capture/WindowPicker'
import { RectangleCapture } from '@/components/capture/RectangleCapture'
import { useImageViewer } from '@/hooks/useImageViewer'
import { IMAGE_FILE_EXTENSIONS } from '@/lib/constants'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { useTheme } from '@/hooks/useTheme'
import { getParentDir } from '@/lib/utils'
import { captureFixedFrame, parseFixedFrame, type FixedFrame } from '@/lib/view-scale'
import {
  openFolderDialog,
  imageTransform,
  imageResize,
  imageLoad,
  imageCopyToClipboard,
  imageStartDrag,
  imageDelete,
  historyBeforeEdit,
  historyUndo,
  historyRedo,
  askConfirm,
  captureFullScreenAndSave,
  captureWindowAndSave,
  captureCropAndSave,
  captureRegionStart,
  captureRegionOverlay,
  captureRegionEnd,
  type RegionScreen,
  getScreenshotsDir,
  hideMainWindow,
  showMainWindow,
  checkForUpdates,
  openUpdateRelease,
  openIssueReport,
  installAvailableUpdate
} from '@/lib/api'
import type { UpdateInfo } from '@/lib/types'
import { setLanguage, t, useLanguage } from '@/lib/i18n'

function App(): React.JSX.Element {
  const viewer = useImageViewer()
  const imageCanvasRef = useRef<HTMLDivElement | null>(null)

  const { isDark, toggle: toggleTheme } = useTheme()
  const language = useLanguage()

  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [convertOpen, setConvertOpen] = useState(false)
  const [resizeOpen, setResizeOpen] = useState(false)
  const [rotateOpen, setRotateOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [batchOpen, setBatchOpen] = useState(false)
  const [folderBrowserOpen, setFolderBrowserOpen] = useState(false)
  const [batchProcessOpen, setBatchProcessOpen] = useState(false)
  const [batchProcessMode, setBatchProcessMode] = useState<'resize' | 'transform' | 'convert'>('resize')
  const [batchProcessFiles, setBatchProcessFiles] = useState<string[]>([])
  const [windowPickerOpen, setWindowPickerOpen] = useState(false)
  const [rectCaptureData, setRectCaptureData] = useState<RegionScreen | null>(null)
  const rectCaptureStartingRef = useRef(false)
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null)
  const [updateOpen, setUpdateOpen] = useState(false)
  const [fixedFrame, setFixedFrame] = useState(() => parseFixedFrame(localStorage.getItem('fixedFrame')))
  const [checkingForUpdates, setCheckingForUpdates] = useState(false)
  const pendingUpdateCheck = useRef<Promise<UpdateInfo | null> | null>(null)

  const saveFixedFrame = (frame: FixedFrame | null): void => {
    setFixedFrame(frame)
    if (frame) localStorage.setItem('fixedFrame', JSON.stringify(frame))
    else localStorage.removeItem('fixedFrame')
  }

  const handleZoomLockedChange = (locked: boolean): void => {
    if (!locked) {
      viewer.setZoomLocked(false, 100)
      return
    }

    const image = imageCanvasRef.current?.querySelector('img')
    if (!image?.offsetWidth) return
    const zoom = (image.getBoundingClientRect().width / image.offsetWidth) * 100
    if (zoom <= 0) return
    viewer.setZoomLocked(true, Math.min(zoom, 500))
    if (fixedFrame) saveFixedFrame(null)
  }

  const handleFrameLockedChange = (locked: boolean): void => {
    if (!locked) {
      saveFixedFrame(null)
      return
    }

    const canvas = imageCanvasRef.current
    const image = canvas?.querySelector('img')
    if (!canvas || !image) return
    const frame = captureFixedFrame(canvas.getBoundingClientRect(), image.getBoundingClientRect())
    if (frame) {
      viewer.setZoomLocked(false, 100)
      saveFixedFrame(frame)
    }
  }

  const folderPath = useMemo(
    () => viewer.image ? getParentDir(viewer.image.filePath) : viewer.lastDir,
    [viewer.image, viewer.lastDir]
  )

  const handleFolderSelect = useCallback(
    (filePath: string) => {
      viewer.loadImage(filePath)
    },
    [viewer.loadImage]
  )

  const [folderBrowserDir, setFolderBrowserDir] = useState<string | null>(null)

  const handleBreadcrumbNavigate = useCallback((dirPath: string) => {
    setFolderBrowserDir(dirPath)
    setFolderBrowserOpen(true)
  }, [])

  const handleOpenFolderDialog = useCallback(async () => {
    const dir = await openFolderDialog()
    if (dir) {
      setFolderBrowserDir(dir)
      setFolderBrowserOpen(true)
    }
  }, [])

  const handleDoubleClick = useCallback(() => {
    setFolderBrowserDir(null)
    setFolderBrowserOpen(true)
  }, [])

  const handleTreeSelect = useCallback((dirPath: string) => {
    setFolderBrowserDir(dirPath)
    setFolderBrowserOpen(true)
  }, [])

  const handleCaptureWindow = useCallback(
    async (sourceId: string) => {
      try {
        const result = await captureWindowAndSave(sourceId)
        await viewer.loadImage(result.filePath)
        setFolderBrowserDir(result.screenshotsDir)
        setFolderBrowserOpen(true)
      } catch (err) {
        alert(t('캡쳐 실패: {error}', { error: typeof err === 'string' ? err : (err as Error).message }))
      }
    },
    [viewer.loadImage]
  )

  const handleCaptureFullScreen = useCallback(async () => {
    try {
      await hideMainWindow()
      await new Promise((r) => setTimeout(r, 300))
      const result = await captureFullScreenAndSave()
      await showMainWindow()
      await viewer.loadImage(result.filePath)
      setFolderBrowserDir(result.screenshotsDir)
      setFolderBrowserOpen(true)
    } catch (err) {
      await showMainWindow()
      alert(t('캡쳐 실패: {error}', { error: typeof err === 'string' ? err : (err as Error).message }))
    }
  }, [viewer.loadImage])

  const handleStartRectCapture = useCallback(async () => {
    if (rectCaptureStartingRef.current) return
    rectCaptureStartingRef.current = true
    try {
      await hideMainWindow()
      await new Promise((r) => setTimeout(r, 300))
      const screen = await captureRegionStart()
      setRectCaptureData(screen)
      await captureRegionOverlay(screen.screenIndex)
      await showMainWindow()
    } catch (err) {
      setRectCaptureData(null)
      await captureRegionEnd().catch(() => {})
      await showMainWindow()
      alert(t('캡쳐 실패: {error}', { error: typeof err === 'string' ? err : (err as Error).message }))
    } finally {
      rectCaptureStartingRef.current = false
    }
  }, [])

  const handleRectCapture = useCallback(
    async (rect: { x: number; y: number; width: number; height: number }) => {
      if (!rectCaptureData) return
      try {
        await captureRegionEnd()
        const saveDir = await getScreenshotsDir()
        const savedPath = await captureCropAndSave(
          rectCaptureData.dataUrl,
          Math.round(rect.x),
          Math.round(rect.y),
          Math.round(rect.width),
          Math.round(rect.height),
          saveDir
        )
        setRectCaptureData(null)
        await viewer.loadImage(savedPath)
        setFolderBrowserDir(saveDir)
        setFolderBrowserOpen(true)
      } catch (err) {
        await captureRegionEnd().catch(() => {})
        setRectCaptureData(null)
        alert(t('캡쳐 저장 실패: {error}', { error: typeof err === 'string' ? err : (err as Error).message }))
      }
    },
    [rectCaptureData, viewer.loadImage]
  )

  const handleRectCancel = useCallback(async () => {
    try {
      await captureRegionEnd()
    } finally {
      setRectCaptureData(null)
    }
  }, [])

  const toggleSidebar = useCallback(() => setSidebarOpen((v) => !v), [])

  const handleRotateLeft = useCallback(async () => {
    if (!viewer.image) return
    try {
      await historyBeforeEdit(viewer.image.filePath)
      await imageTransform({
        filePath: viewer.image.filePath,
        rotate: 270,
        outputPath: viewer.image.filePath
      })
      await viewer.reloadCurrent()
    } catch (err) {
      alert(t('회전 실패: {error}', { error: (err as Error).message }))
    }
  }, [viewer.image, viewer.reloadCurrent])

  const handleRotateRight = useCallback(async () => {
    if (!viewer.image) return
    try {
      await historyBeforeEdit(viewer.image.filePath)
      await imageTransform({
        filePath: viewer.image.filePath,
        rotate: 90,
        outputPath: viewer.image.filePath
      })
      await viewer.reloadCurrent()
    } catch (err) {
      alert(t('회전 실패: {error}', { error: (err as Error).message }))
    }
  }, [viewer.image, viewer.reloadCurrent])

  const handleQuickResize = useCallback(async () => {
    if (!viewer.image) return
    try {
      await historyBeforeEdit(viewer.image.filePath)
      const newWidth = Math.round(viewer.image.width / 2)
      const newHeight = Math.round(viewer.image.height / 2)
      await imageResize({
        filePath: viewer.image.filePath,
        width: newWidth,
        height: newHeight,
        fit: 'inside',
        outputPath: viewer.image.filePath
      })
      await viewer.reloadCurrent()
    } catch (err) {
      alert(t('크기 줄이기 실패: {error}', { error: (err as Error).message }))
    }
  }, [viewer.image, viewer.reloadCurrent])

  const handleUndo = useCallback(async () => {
    if (!viewer.image) return
    const result = await historyUndo(viewer.image.filePath)
    if (result) await viewer.reloadCurrent()
  }, [viewer.image, viewer.reloadCurrent])

  const handleRedo = useCallback(async () => {
    if (!viewer.image) return
    const result = await historyRedo(viewer.image.filePath)
    if (result) await viewer.reloadCurrent()
  }, [viewer.image, viewer.reloadCurrent])

  const handleCopyImage = useCallback(async () => {
    if (!viewer.image) return
    try {
      await imageCopyToClipboard(viewer.image.filePath)
    } catch (err) {
      alert(t('복사 실패: {error}', { error: (err as Error).message }))
    }
  }, [viewer.image])

  const handleDragOut = useCallback(
    async (iconDataUrl: string) => {
      if (!viewer.image) return
      try {
        await imageStartDrag(viewer.image.filePath, iconDataUrl)
      } catch (err) {
        alert(t('드래그 실패: {error}', { error: err instanceof Error ? err.message : String(err) }))
      }
    },
    [viewer.image]
  )

  const handleDeleteImage = useCallback(async () => {
    if (!viewer.image) return
    const ok = await askConfirm(t('"{name}"을(를) 휴지통으로 이동하시겠습니까?', { name: viewer.image.fileName }))
    if (!ok) return
    try {
      await imageDelete(viewer.image.filePath)
      if (viewer.folderImages && viewer.folderImages.files.length > 1) {
        const idx = viewer.folderImages.currentIndex
        const nextIdx = idx < viewer.folderImages.files.length - 1 ? idx + 1 : idx - 1
        const nextFile = viewer.folderImages.files[nextIdx]
        await viewer.loadImage(nextFile)
      } else {
        viewer.clearImage()
      }
    } catch (err) {
      alert(t('삭제 실패: {error}', { error: (err as Error).message }))
    }
  }, [viewer.image, viewer.folderImages, viewer.loadImage, viewer.clearImage])

  const handleReload = useCallback(async () => {
    const result = await viewer.reloadCurrent()
    if (result.fallbackDir) {
      // File was deleted - open folder browser at that directory
      setFolderBrowserDir(result.fallbackDir)
      setFolderBrowserOpen(true)
    }
  }, [viewer.reloadCurrent])

  const shortcuts = useMemo(
    () => ({
      openFile: viewer.openFile,
      nextImage: viewer.nextImage,
      prevImage: viewer.prevImage,
      zoomIn: () => { if (!fixedFrame) viewer.zoomIn() },
      zoomOut: () => { if (!fixedFrame) viewer.zoomOut() },
      resetZoom: () => { if (!fixedFrame) viewer.resetZoom() },
      undo: handleUndo,
      redo: handleRedo,
      deleteImage: handleDeleteImage,
      reload: handleReload,
      printImage: () => {
        if (viewer.image) setPrintOpen(true)
      }
    }),
    [fixedFrame, viewer.openFile, viewer.nextImage, viewer.prevImage, viewer.zoomIn, viewer.zoomOut, viewer.resetZoom, handleUndo, handleRedo, handleDeleteImage, handleReload, viewer.image]
  )
  useKeyboardShortcuts(shortcuts)

  const requestUpdateInfo = useCallback((): Promise<UpdateInfo | null> => {
    if (!pendingUpdateCheck.current) {
      pendingUpdateCheck.current = checkForUpdates().finally(() => {
        pendingUpdateCheck.current = null
      })
    }
    return pendingUpdateCheck.current
  }, [])

  useEffect(() => {
    let cancelled = false
    requestUpdateInfo()
      .then((info) => {
        if (cancelled || !info) return
        setUpdateInfo(info)
        setUpdateOpen(true)
      })
      .catch((err) => {
        console.warn('[update] check failed', err)
      })
    return () => {
      cancelled = true
    }
  }, [requestUpdateInfo])

  const handleCheckForUpdates = useCallback(async () => {
    if (updateInfo) {
      setUpdateOpen(true)
      return
    }
    if (checkingForUpdates) return

    setCheckingForUpdates(true)
    try {
      const info = await requestUpdateInfo()
      if (info) {
        setUpdateInfo(info)
        setUpdateOpen(true)
      } else {
        alert(t('현재 최신 버전을 사용 중입니다.'))
      }
    } catch (err) {
      console.warn('[update] manual check failed', err)
      alert(t('업데이트 확인에 실패했습니다. 잠시 후 다시 시도해 주세요.'))
    } finally {
      setCheckingForUpdates(false)
    }
  }, [checkingForUpdates, requestUpdateInfo, updateInfo])

  const handleOpenUpdateRelease = useCallback(async () => {
    if (!updateInfo) return
    await openUpdateRelease(updateInfo.releaseUrl)
  }, [updateInfo])

  const handleReportIssue = useCallback(async () => {
    try {
      await openIssueReport()
    } catch (err) {
      alert(t('문제 신고 화면을 열지 못했습니다: {error}', { error: err instanceof Error ? err.message : String(err) }))
    }
  }, [])

  const [updateInstalling, setUpdateInstalling] = useState(false)
  const [updateProgress, setUpdateProgress] = useState<number | null>(null)
  const handleInstallUpdate = useCallback(async () => {
    setUpdateInstalling(true)
    setUpdateProgress(null)
    try {
      const installed = await installAvailableUpdate(setUpdateProgress)
      if (!installed) {
        setUpdateInfo(null)
        setUpdateOpen(false)
      }
    } catch (err) {
      alert(t('업데이트 설치 실패: {error}', { error: typeof err === 'string' ? err : (err as Error).message }))
    } finally {
      setUpdateInstalling(false)
    }
  }, [])

  const [folderRefreshKey, setFolderRefreshKey] = useState(0)
  const refreshFolderBrowser = useCallback(() => setFolderRefreshKey((k) => k + 1), [])

  const handleListRotateLeft = useCallback(async (filePath: string) => {
    try {
      await historyBeforeEdit(filePath)
      await imageTransform({ filePath, rotate: 270, outputPath: filePath })
      refreshFolderBrowser()
      if (viewer.image?.filePath === filePath) await viewer.reloadCurrent()
    } catch (err) {
      alert(t('회전 실패: {error}', { error: (err as Error).message }))
    }
  }, [refreshFolderBrowser, viewer.image, viewer.reloadCurrent])

  const handleListRotateRight = useCallback(async (filePath: string) => {
    try {
      await historyBeforeEdit(filePath)
      await imageTransform({ filePath, rotate: 90, outputPath: filePath })
      refreshFolderBrowser()
      if (viewer.image?.filePath === filePath) await viewer.reloadCurrent()
    } catch (err) {
      alert(t('회전 실패: {error}', { error: (err as Error).message }))
    }
  }, [refreshFolderBrowser, viewer.image, viewer.reloadCurrent])

  const handleListResize = useCallback(async (filePath: string) => {
    try {
      await historyBeforeEdit(filePath)
      const info = await imageLoad(filePath)
      await imageResize({
        filePath,
        width: Math.round(info.width / 2),
        height: Math.round(info.height / 2),
        fit: 'inside',
        outputPath: filePath
      })
      refreshFolderBrowser()
      if (viewer.image?.filePath === filePath) await viewer.reloadCurrent()
    } catch (err) {
      alert(t('크기 줄이기 실패: {error}', { error: (err as Error).message }))
    }
  }, [refreshFolderBrowser, viewer.image, viewer.reloadCurrent])

  const handleBatchAction = useCallback(
    (mode: 'resize' | 'transform' | 'convert', files: string[]) => {
      setBatchProcessMode(mode)
      setBatchProcessFiles(files)
      setBatchProcessOpen(true)
    },
    []
  )

  const handleListCopy = useCallback(async (filePath: string) => {
    try {
      await imageCopyToClipboard(filePath)
    } catch (err) {
      alert(t('복사 실패: {error}', { error: (err as Error).message }))
    }
  }, [])

  const handleListDelete = useCallback(async (filePath: string) => {
    const fileName = filePath.replace(/\\/g, '/').split('/').pop() || filePath
    const ok = await askConfirm(t('"{name}"을(를) 휴지통으로 이동하시겠습니까?', { name: fileName }))
    if (!ok) return
    try {
      await imageDelete(filePath)
      refreshFolderBrowser()
      if (viewer.image?.filePath === filePath) {
        if (viewer.folderImages && viewer.folderImages.files.length > 1) {
          const idx = viewer.folderImages.currentIndex
          const nextIdx = idx < viewer.folderImages.files.length - 1 ? idx + 1 : idx - 1
          await viewer.loadImage(viewer.folderImages.files[nextIdx])
        } else {
          viewer.clearImage()
        }
      }
    } catch (err) {
      alert(t('삭제 실패: {error}', { error: (err as Error).message }))
    }
  }, [refreshFolderBrowser, viewer.image, viewer.folderImages, viewer.loadImage])

  const handleDropFiles = useCallback((filePaths: string[]) => {
    const filePath = filePaths.find((path) => IMAGE_FILE_EXTENSIONS.some((ext) => path.toLowerCase().endsWith(`.${ext}`)))
    // 목록이나 화면에서 끌기 시작한 파일을 제자리에 놓은 경우
    const fromHere = folderBrowserOpen
      ? filePath && getParentDir(filePath) === (folderBrowserDir || folderPath)
      : filePath === viewer.image?.filePath
    if (!filePath || fromHere) return
    setFolderBrowserOpen(false)
    void viewer.loadImage(filePath)
  }, [folderBrowserOpen, folderBrowserDir, folderPath, viewer.image, viewer.loadImage])

  // 목록에서 끌어낸 파일이 옮겨지면 보고 있던 이미지와 이전·다음 이동 대상에서도 뺀다
  const handleListFilesMoved = useCallback((moved: string[]) => {
    const { image, folderImages } = viewer
    if (!image || !folderImages?.files.some((file) => moved.includes(file))) return
    const stays = (file: string): boolean => !moved.includes(file)
    const next = stays(image.filePath)
      ? image.filePath
      : folderImages.files.slice(folderImages.currentIndex).find(stays) ?? folderImages.files.findLast(stays)
    if (next) void viewer.loadImage(next)
    else viewer.clearImage()
  }, [viewer.image, viewer.folderImages, viewer.loadImage, viewer.clearImage])

  return (
    <TooltipProvider delayDuration={300}>
      <MainLayout
        toolbar={
          <Toolbar
            hasImage={!!viewer.image}
            isDark={isDark}
            sidebarOpen={sidebarOpen}
            onOpen={viewer.openFile}
            onConvert={() => setConvertOpen(true)}
            onResize={() => setResizeOpen(true)}
            onRotateFlip={() => setRotateOpen(true)}
            onBatchResize={() => setBatchOpen(true)}
            onCaptureFullScreen={handleCaptureFullScreen}
            onCaptureWindow={() => setWindowPickerOpen(true)}
            onCaptureRect={handleStartRectCapture}
            onPrint={() => setPrintOpen(true)}
            onToggleTheme={toggleTheme}
            language={language}
            onToggleLanguage={() => setLanguage(language === 'ko' ? 'en' : 'ko')}
            onToggleSidebar={toggleSidebar}
            updateAvailable={!!updateInfo}
            checkingForUpdates={checkingForUpdates}
            onCheckForUpdates={handleCheckForUpdates}
            onReportIssue={handleReportIssue}
          />
        }
        directoryBar={
          folderPath ? (
            <DirectoryBar
              currentPath={folderPath}
              onNavigate={handleBreadcrumbNavigate}
              onOpenFolder={handleOpenFolderDialog}
            />
          ) : undefined
        }
        sidebar={
          <DirectoryTree
            rootPath={folderPath}
            currentPath={folderPath}
            onSelectFolder={handleTreeSelect}
          />
        }
        sidebarOpen={sidebarOpen}
        statusBar={
          <StatusBar
            image={viewer.image}
            folderImages={viewer.folderImages}
            zoom={viewer.zoom}
            viewMode={viewer.viewMode}
            zoomLocked={viewer.zoomLocked}
            onZoomLockedChange={handleZoomLockedChange}
            frameLocked={fixedFrame !== null}
            onFrameLockedChange={handleFrameLockedChange}
            onViewModeChange={viewer.setViewMode}
            onPrev={viewer.prevImage}
            onNext={viewer.nextImage}
            onZoomIn={viewer.zoomIn}
            onZoomOut={viewer.zoomOut}
            onResetZoom={viewer.resetZoom}
          />
        }
      >
        {viewer.image && (
          <ImageCanvas
            image={viewer.image}
            zoom={viewer.zoom}
            viewMode={viewer.viewMode}
            zoomLocked={viewer.zoomLocked}
            fixedFrame={fixedFrame}
            containerRef={imageCanvasRef}
            onZoomIn={viewer.zoomIn}
            onZoomOut={viewer.zoomOut}
            onDoubleClick={handleDoubleClick}
            onRotateLeft={handleRotateLeft}
            onRotateRight={handleRotateRight}
            onResize={() => setResizeOpen(true)}
            onCopy={handleCopyImage}
            onDragOut={handleDragOut}
            onDelete={handleDeleteImage}
            onConvert={() => setConvertOpen(true)}
            onPrint={() => setPrintOpen(true)}
          />
        )}
        <DropZone
          hasImage={!!viewer.image}
          hasLastDir={!!viewer.lastDir}
          onDrop={handleDropFiles}
          onOpen={viewer.openFile}
          onShowFolder={() => {
            setFolderBrowserDir(null)
            setFolderBrowserOpen(true)
          }}
        />

        <FolderBrowser
          key={folderRefreshKey}
          open={folderBrowserOpen}
          onClose={() => {
            setFolderBrowserOpen(false)
            setFolderBrowserDir(null)
          }}
          folderPath={folderBrowserDir || folderPath}
          currentFilePath={viewer.image?.filePath || null}
          onSelect={handleFolderSelect}
          onNavigate={(dirPath) => setFolderBrowserDir(dirPath)}
          onRotateLeft={handleListRotateLeft}
          onRotateRight={handleListRotateRight}
          onResize={handleListResize}
          onCopy={handleListCopy}
          onDelete={handleListDelete}
          onBatchAction={handleBatchAction}
          onFilesMoved={handleListFilesMoved}
        />

        {viewer.loading && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(0,0,0,0.3)',
              zIndex: 40
            }}
          >
            <div className="text-sm text-muted-foreground">{t('불러오는 중...')}</div>
          </div>
        )}
        {viewer.error && (
          <div
            className="text-sm"
            style={{
              position: 'absolute',
              bottom: 48,
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'var(--color-destructive)',
              color: 'white',
              padding: '8px 16px',
              borderRadius: 6,
              zIndex: 40
            }}
          >
            {viewer.error}
          </div>
        )}
      </MainLayout>

      {viewer.image && (
        <>
          <ConvertDialog
            open={convertOpen}
            onOpenChange={setConvertOpen}
            image={viewer.image}
            onReload={viewer.reloadCurrent}
          />
          <ResizeDialog
            open={resizeOpen}
            onOpenChange={setResizeOpen}
            image={viewer.image}
            onReload={viewer.reloadCurrent}
          />
          <RotateFlipPanel
            open={rotateOpen}
            onOpenChange={setRotateOpen}
            image={viewer.image}
            onReload={viewer.reloadCurrent}
          />
          <PrintDialog
            open={printOpen}
            onOpenChange={setPrintOpen}
            image={viewer.image}
          />
        </>
      )}
      <BatchResizeDialog open={batchOpen} onOpenChange={setBatchOpen} />
      <BatchProcessDialog
        open={batchProcessOpen}
        onOpenChange={setBatchProcessOpen}
        mode={batchProcessMode}
        filePaths={batchProcessFiles}
        sourceDir={folderBrowserDir || folderPath}
        onComplete={refreshFolderBrowser}
      />
      <UpdateDialog
        open={updateOpen}
        onOpenChange={setUpdateOpen}
        update={updateInfo}
        onOpenRelease={handleOpenUpdateRelease}
        onInstallUpdate={updateInfo?.canInstall ? handleInstallUpdate : undefined}
        installing={updateInstalling}
        progress={updateProgress}
      />

      <WindowPicker
        open={windowPickerOpen}
        onOpenChange={setWindowPickerOpen}
        onCapture={handleCaptureWindow}
      />
      {rectCaptureData && (
        <RectangleCapture
          screenData={rectCaptureData}
          onScreenChange={setRectCaptureData}
          onCapture={handleRectCapture}
          onCancel={handleRectCancel}
        />
      )}
    </TooltipProvider>
  )
}

export default App
