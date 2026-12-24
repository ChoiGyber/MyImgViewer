import { useState, useEffect, useCallback } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Printer } from 'lucide-react'
import { printImage } from '@/lib/api'
import type { ImageInfo } from '@/lib/types'
import {
  DEFAULT_PRINT_OPTIONS,
  PRINT_PAPER_SIZES,
  PRINT_ROTATIONS,
  PRINT_SCALE_MODES,
  getPrintGeometry,
  getPrintPaperSize,
  type PrintOptions,
  type PrintPaperSize,
  type PrintRotation,
  type PrintScaleMode
} from '@/lib/print-layout'
import { t } from '@/lib/i18n'

interface PrintDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  image: ImageInfo
}

const compactActionButtonStyle: React.CSSProperties = {
  height: 36,
  minHeight: 36,
  minWidth: 84,
  paddingLeft: 12,
  paddingRight: 12,
  paddingTop: 6,
  paddingBottom: 6,
  lineHeight: 1.2,
  whiteSpace: 'nowrap',
  flexShrink: 0,
  cursor: 'pointer'
}

const printActionButtonStyle: React.CSSProperties = {
  ...compactActionButtonStyle,
  minWidth: 172
}

const cancelActionButtonStyle: React.CSSProperties = {
  ...compactActionButtonStyle,
  backgroundColor: '#4b5563',
  borderColor: '#6b7280',
  color: '#fff'
}

export function PrintDialog({ open, onOpenChange, image }: PrintDialogProps): React.JSX.Element {
  const [paperSize, setPaperSize] = useState<PrintPaperSize>(DEFAULT_PRINT_OPTIONS.paperSize)
  const [orientation, setOrientation] = useState<PrintOptions['orientation']>(DEFAULT_PRINT_OPTIONS.orientation)
  const [rotation, setRotation] = useState<PrintRotation>(DEFAULT_PRINT_OPTIONS.rotation)
  const [scaleMode, setScaleMode] = useState<PrintScaleMode>(DEFAULT_PRINT_OPTIONS.scaleMode)
  const [copies, setCopies] = useState(DEFAULT_PRINT_OPTIONS.copies)
  const [printing, setPrinting] = useState(false)
  const [displaySize, setDisplaySize] = useState<{ width: number; height: number } | null>(null)
  // SVG는 파일에서 읽은 크기가 0이므로 화면에 표시된 크기로 계산한다
  const printTarget = { ...image, ...displaySize }
  const selectedPaper = getPrintPaperSize(paperSize)
  const paperAspectRatio = orientation === 'landscape'
    ? `${selectedPaper.heightMm} / ${selectedPaper.widthMm}`
    : `${selectedPaper.widthMm} / ${selectedPaper.heightMm}`
  const previewGeometry = getPrintGeometry(printTarget, { paperSize, orientation, rotation, scaleMode })

  useEffect(() => {
    if (!open) return
    setPaperSize(DEFAULT_PRINT_OPTIONS.paperSize)
    setOrientation(DEFAULT_PRINT_OPTIONS.orientation)
    setRotation(DEFAULT_PRINT_OPTIONS.rotation)
    setScaleMode(DEFAULT_PRINT_OPTIONS.scaleMode)
    setCopies(DEFAULT_PRINT_OPTIONS.copies)
    setPrinting(false)
    setDisplaySize(null)
  }, [open, image.filePath])

  const handlePrint = useCallback(async () => {
    const options: PrintOptions = {
      rotation,
      scaleMode,
      paperSize,
      orientation,
      copies
    }
    setPrinting(true)
    try {
      await printImage({ ...image, ...displaySize }, options)
      onOpenChange(false)
    } catch (err) {
      alert(t('프린트 실패: {error}', { error: err instanceof Error ? err.message : String(err) }))
    } finally {
      setPrinting(false)
    }
  }, [image, displaySize, rotation, scaleMode, paperSize, orientation, copies, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={(next) => !printing && onOpenChange(next)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('프린트')}</DialogTitle>
          <DialogDescription>{image.fileName}</DialogDescription>
        </DialogHeader>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '120px 1fr',
            gap: 12,
            alignItems: 'center'
          }}
        >
          <Label>{t('용지')}</Label>
          <Select
            value={paperSize}
            onValueChange={(value) => setPaperSize(value as PrintPaperSize)}
            disabled={printing}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRINT_PAPER_SIZES.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Label>{t('방향')}</Label>
          <Select
            value={orientation}
            onValueChange={(value) => setOrientation(value as PrintOptions['orientation'])}
            disabled={printing}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="portrait">{t('세로')}</SelectItem>
              <SelectItem value="landscape">{t('가로')}</SelectItem>
            </SelectContent>
          </Select>

          <Label>{t('회전')}</Label>
          <Select
            value={String(rotation)}
            onValueChange={(value) => setRotation(Number(value) as PrintRotation)}
            disabled={printing}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRINT_ROTATIONS.map((item) => (
                <SelectItem key={item.value} value={String(item.value)}>
                  {t(item.label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Label>{t('출력 방식')}</Label>
          <Select
            value={scaleMode}
            onValueChange={(value) => setScaleMode(value as PrintScaleMode)}
            disabled={printing}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRINT_SCALE_MODES.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {t(item.label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Label>{t('매수')}</Label>
          <Input
            type="number"
            min={1}
            max={99}
            value={copies}
            onChange={(event) => {
              const next = Math.min(99, Math.max(1, Number.parseInt(event.target.value, 10) || 1))
              setCopies(next)
            }}
            disabled={printing}
          />
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: 240,
            border: '1px solid var(--color-border)',
            borderRadius: 8,
            background: 'var(--color-muted)',
            padding: 16,
            overflow: 'hidden'
          }}
        >
          <div
            aria-label={t('{paper} 미리보기', { paper: selectedPaper.label })}
            style={{
              aspectRatio: paperAspectRatio,
              height: '100%',
              maxWidth: '100%',
              background: '#fff',
              border: '1px solid var(--color-border)',
              boxShadow: '0 10px 24px rgba(15, 23, 42, 0.18)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden'
            }}
          >
            <img
              src={image.dataUrl}
              alt={image.fileName}
              onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
                if (naturalWidth > 0 && naturalHeight > 0) {
                  setDisplaySize({ width: naturalWidth, height: naturalHeight })
                }
              }}
              style={{
                width: `${(previewGeometry.imageWidth / previewGeometry.pageWidth) * 100}%`,
                height: `${(previewGeometry.imageHeight / previewGeometry.pageHeight) * 100}%`,
                maxWidth: 'none',
                maxHeight: 'none',
                objectFit: 'fill',
                transform: `rotate(${rotation}deg)`,
                transformOrigin: 'center center'
              }}
              draggable={false}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={printing}
            style={cancelActionButtonStyle}
          >
            {t('취소')}
          </Button>
          <Button onClick={handlePrint} disabled={printing} style={printActionButtonStyle}>
            <Printer className="h-4 w-4" />
            {printing ? t('준비 중...') : t('프린트')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
