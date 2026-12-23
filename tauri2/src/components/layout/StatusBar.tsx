import { Button } from '@/components/ui/button'
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Shrink, Scan } from 'lucide-react'
import type { ImageInfo, FolderImages } from '@/lib/types'
import { formatFileSize } from '@/lib/utils'
import type { ViewMode } from '@/lib/view-scale'

interface StatusBarProps {
  image: ImageInfo | null
  folderImages: FolderImages | null
  zoom: number
  viewMode: ViewMode
  zoomLocked: boolean
  onZoomLockedChange: (locked: boolean) => void
  frameLocked: boolean
  onFrameLockedChange: (locked: boolean) => void
  onViewModeChange: (mode: ViewMode) => void
  onPrev: () => void
  onNext: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onResetZoom: () => void
}

export function StatusBar({
  image,
  folderImages,
  zoom,
  viewMode,
  zoomLocked,
  onZoomLockedChange,
  frameLocked,
  onFrameLockedChange,
  onViewModeChange,
  onPrev,
  onNext,
  onZoomIn,
  onZoomOut,
  onResetZoom
}: StatusBarProps): React.JSX.Element {
  const hasPrev = folderImages ? folderImages.currentIndex > 0 : false
  const hasNext = folderImages ? folderImages.currentIndex < folderImages.files.length - 1 : false
  const positionText = folderImages
    ? `${folderImages.currentIndex + 1} / ${folderImages.files.length}`
    : ''

  return (
    <div className="flex items-center gap-2 py-1 border-t bg-background text-xs text-muted-foreground" style={{ paddingLeft: 12, paddingRight: 12 }}>
      {image ? (
        <>
          <span className="truncate max-w-[300px]" title={image.filePath}>
            {image.fileName}
          </span>
          <span className="text-border">|</span>
          <span>
            {image.width} x {image.height}
          </span>
          <span className="text-border">|</span>
          <span>{image.format.toUpperCase()}</span>
          <span className="text-border">|</span>
          <span>{formatFileSize(image.size)}</span>
        </>
      ) : (
        <span>이미지를 열어주세요</span>
      )}

      <div className="flex-1" />

      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          className="h-6 gap-1 px-2 text-xs"
          aria-pressed={viewMode === 'fit'}
          disabled={zoomLocked || frameLocked}
          title={viewMode === 'fit' ? '원본 크기로 보기' : '화면에 맞춰 보기'}
          onClick={() => onViewModeChange(viewMode === 'fit' ? 'actual' : 'fit')}
        >
          {viewMode === 'fit' ? <Shrink className="h-3 w-3" /> : <Scan className="h-3 w-3" />}
          {viewMode === 'fit' ? '화면 맞춤' : '원본 크기'}
        </Button>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onZoomOut} disabled={frameLocked}>
          <ZoomOut className="h-3 w-3" />
        </Button>
        <button
          className="text-xs min-w-[40px] text-center hover:text-foreground cursor-pointer bg-transparent border-none"
          onClick={onResetZoom}
          disabled={frameLocked}
        >
          {frameLocked ? '—' : `${zoomLocked ? Number(zoom.toPrecision(4)) : zoom}%`}
        </button>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onZoomIn} disabled={frameLocked}>
          <ZoomIn className="h-3 w-3" />
        </Button>
        <label
          className="ml-1 flex items-center gap-1 whitespace-nowrap text-foreground"
          title="다른 이미지를 열어도 현재 배율을 유지합니다"
        >
          <input
            type="checkbox"
            className="h-3.5 w-3.5 accent-primary"
            checked={zoomLocked}
            disabled={!image && !zoomLocked}
            onChange={(event) => onZoomLockedChange(event.currentTarget.checked)}
          />
          배율 고정
        </label>
        <label
          className="ml-1 flex items-center gap-1 whitespace-nowrap text-foreground"
          title="현재 표시 영역에 다음 이미지를 맞춥니다"
        >
          <input
            type="checkbox"
            className="h-3.5 w-3.5 accent-primary"
            checked={frameLocked}
            disabled={!image && !frameLocked}
            onChange={(event) => onFrameLockedChange(event.currentTarget.checked)}
          />
          화면 고정
        </label>
      </div>

      {folderImages && folderImages.files.length > 1 && (
        <>
          <span className="text-border">|</span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={onPrev}
              disabled={!hasPrev}
            >
              <ChevronLeft className="h-3 w-3" />
            </Button>
            <span className="min-w-[50px] text-center">{positionText}</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={onNext}
              disabled={!hasNext}
            >
              <ChevronRight className="h-3 w-3" />
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
