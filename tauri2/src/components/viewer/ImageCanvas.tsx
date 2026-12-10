import { useRef, useState, useCallback, useEffect, useLayoutEffect } from 'react'
import { RotateCw, RotateCcw, Minimize2, Copy, Trash2, RefreshCw, Printer, Link, FolderOpen } from 'lucide-react'
import type { ImageInfo } from '@/lib/types'
import { getParentDir } from '@/lib/utils'
import { copyPathToClipboard } from '@/lib/clipboard'
import { type ViewMode, getBaseScale } from '@/lib/view-scale'

interface ContextMenuState {
  x: number
  y: number
}

const CLICK_SLOP_PX = 5
const DRAG_ICON_MAX_PX = 128

function exceedsClickSlop(dx: number, dy: number): boolean {
  return Math.abs(dx) >= CLICK_SLOP_PX || Math.abs(dy) >= CLICK_SLOP_PX
}

function createDragIcon(img: HTMLImageElement): string {
  const ratio = Math.min(DRAG_ICON_MAX_PX / img.naturalWidth, DRAG_ICON_MAX_PX / img.naturalHeight, 1)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio))
  canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

interface ImageCanvasProps {
  image: ImageInfo | null
  zoom: number
  viewMode: ViewMode
  onZoomChange: (zoom: number) => void
  onDoubleClick?: () => void
  onRotateLeft?: () => void
  onRotateRight?: () => void
  onResize?: () => void
  onCopy?: () => void
  onDragOut?: (iconDataUrl: string) => void
  onDelete?: () => void
  onConvert?: () => void
  onPrint?: () => void
}

export function ImageCanvas({
  image,
  zoom,
  viewMode,
  onZoomChange,
  onDoubleClick,
  onRotateLeft,
  onRotateRight,
  onResize,
  onCopy,
  onDragOut,
  onDelete,
  onConvert,
  onPrint
}: ImageCanvasProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const [isPanning, setIsPanning] = useState(false)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [startPan, setStartPan] = useState({ x: 0, y: 0 })
  const [startMouse, setStartMouse] = useState({ x: 0, y: 0 })
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const hasImage = image !== null

  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    const measure = (): void => setViewport({ width: el.clientWidth, height: el.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasImage])

  const panResetKey = `${image?.filePath}|${viewMode}`
  const [lastPanResetKey, setLastPanResetKey] = useState(panResetKey)
  if (lastPanResetKey !== panResetKey) {
    setLastPanResetKey(panResetKey)
    setPan({ x: 0, y: 0 })
  }

  // Close context menu on click outside or scroll
  useEffect(() => {
    if (!contextMenu) return
    const close = (): void => setContextMenu(null)
    window.addEventListener('click', close)
    window.addEventListener('scroll', close, true)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [contextMenu])

  const scale = image ? (zoom / 100) * getBaseScale(viewMode, image, viewport) : 1
  const fitsViewport =
    image !== null &&
    image.width * scale <= viewport.width + 1 &&
    image.height * scale <= viewport.height + 1

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault()
      const delta = e.deltaY > 0 ? -10 : 10
      const newZoom = Math.max(10, Math.min(500, zoom + delta))
      onZoomChange(newZoom)
    },
    [zoom, onZoomChange]
  )

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button === 0) {
        setIsPanning(true)
        setStartPan(pan)
        setStartMouse({ x: e.clientX, y: e.clientY })
      }
    },
    [pan]
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isPanning) return
      const dx = e.clientX - startMouse.x
      const dy = e.clientY - startMouse.y
      // Nothing to pan (or Ctrl held): dragging carries the file out to other windows
      if (onDragOut && (fitsViewport || e.ctrlKey)) {
        if (exceedsClickSlop(dx, dy) && imgRef.current) {
          setIsPanning(false)
          onDragOut(createDragIcon(imgRef.current))
        }
        return
      }
      setPan({ x: startPan.x + dx, y: startPan.y + dy })
    },
    [isPanning, startPan, startMouse, onDragOut, fitsViewport]
  )

  const handleMouseUp = useCallback(
    (e: React.MouseEvent) => {
      if (isPanning && e.button === 0) {
        const dx = e.clientX - startMouse.x
        const dy = e.clientY - startMouse.y
        // Click without drag → go back to list
        if (!exceedsClickSlop(dx, dy) && onDoubleClick) {
          onDoubleClick()
        }
      }
      setIsPanning(false)
    },
    [isPanning, startMouse, onDoubleClick]
  )

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setContextMenu({ x: e.clientX, y: e.clientY })
  }, [])

  const handleMenuAction = useCallback(
    (action: (() => void) | undefined) => {
      setContextMenu(null)
      if (action) action()
    },
    []
  )

  if (!image) return <div />

  const menuItems = [
    { label: '왼쪽 회전', icon: RotateCcw, action: onRotateLeft },
    { label: '오른쪽 회전', icon: RotateCw, action: onRotateRight },
    { label: '크기 줄이기', icon: Minimize2, action: onResize },
    { label: '포맷 변환', icon: RefreshCw, action: onConvert },
    { label: '프린트', icon: Printer, action: onPrint },
    { label: '복사하기', icon: Copy, action: onCopy },
    { label: '이미지 경로 복사', icon: Link, action: () => copyPathToClipboard(image.filePath) },
    { label: '폴더 경로 복사', icon: FolderOpen, action: () => copyPathToClipboard(getParentDir(image.filePath)) },
    { label: '삭제', icon: Trash2, action: onDelete, danger: true }
  ]

  return (
    <div
      ref={containerRef}
      className="w-full h-full flex items-center justify-center overflow-hidden bg-muted/30"
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => setIsPanning(false)}
      onContextMenu={handleContextMenu}
      style={{ cursor: isPanning ? 'grabbing' : 'grab', position: 'relative' }}
      title={onDragOut ? '드래그해서 다른 창으로 옮기기 (확대 중엔 Ctrl+드래그)' : undefined}
    >
      <img
        ref={imgRef}
        src={image.dataUrl}
        alt={image.fileName}
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
          transformOrigin: 'center center',
          maxWidth: 'none',
          maxHeight: 'none',
          pointerEvents: 'none'
        }}
        draggable={false}
      />

      {/* Context menu */}
      {contextMenu && (() => {
        const menuHeight = menuItems.length * 36 + 8
        const menuWidth = 160
        const top = contextMenu.y + menuHeight > window.innerHeight
          ? contextMenu.y - menuHeight
          : contextMenu.y
        const left = contextMenu.x + menuWidth > window.innerWidth
          ? contextMenu.x - menuWidth
          : contextMenu.x
        return (
        <div
          style={{
            position: 'fixed',
            top,
            left,
            zIndex: 100,
            minWidth: 160,
            background: 'var(--color-popover, #fff)',
            border: '1px solid var(--color-border)',
            borderRadius: 8,
            boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
            padding: '4px 0',
            overflow: 'hidden',
          }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          {menuItems.map((item) => (
            <button
              key={item.label}
              onClick={() => handleMenuAction(item.action)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                width: '100%',
                padding: '8px 14px',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                fontSize: 13,
                color: item.danger ? '#dc2626' : 'var(--color-foreground)',
                textAlign: 'left',
              }}
              className="hover:bg-accent"
            >
              <item.icon style={{ width: 16, height: 16, flexShrink: 0 }} />
              {item.label}
            </button>
          ))}
        </div>
        )
      })()}
    </div>
  )
}
