import { t, type MessageKey } from '@/lib/i18n'

export type PrintRotation = 0 | 90 | 180 | 270
export type PrintScaleMode = 'fitRatio' | 'fillPaper' | 'cover' | 'actualSize'
export type PrintPaperSize = 'a4' | 'letter' | 'legal' | 'a3' | 'a5'

export interface PrintPaperDefinition {
  value: PrintPaperSize
  label: string
  widthMm: number
  heightMm: number
}

export interface PrintImage {
  dataUrl: string
  fileName: string
  width: number
  height: number
}

export interface PrintOptions {
  rotation: PrintRotation
  scaleMode: PrintScaleMode
  paperSize: PrintPaperSize
  orientation: 'portrait' | 'landscape'
  copies: number
}

export const DEFAULT_PRINT_OPTIONS: PrintOptions = {
  rotation: 0,
  scaleMode: 'fitRatio',
  paperSize: 'a4',
  orientation: 'portrait',
  copies: 1
}

export const PRINT_PAPER_SIZES: PrintPaperDefinition[] = [
  { value: 'a4', label: 'A4 (210 x 297mm)', widthMm: 210, heightMm: 297 },
  {
    value: 'letter',
    label: 'Letter (8.5 x 11in)',
    widthMm: 215.9,
    heightMm: 279.4
  },
  {
    value: 'legal',
    label: 'Legal (8.5 x 14in)',
    widthMm: 215.9,
    heightMm: 355.6
  },
  { value: 'a3', label: 'A3 (297 x 420mm)', widthMm: 297, heightMm: 420 },
  { value: 'a5', label: 'A5 (148 x 210mm)', widthMm: 148, heightMm: 210 }
]

export const PRINT_ROTATIONS: { value: PrintRotation; label: MessageKey }[] = [
  { value: 0, label: '회전 없음' },
  { value: 90, label: '오른쪽 90도' },
  { value: 180, label: '180도' },
  { value: 270, label: '왼쪽 90도' }
]

export const PRINT_SCALE_MODES: { value: PrintScaleMode; label: MessageKey }[] = [
  { value: 'cover', label: '비율 유지하고 용지에 꽉 채우기' },
  { value: 'fitRatio', label: '비율채우기' },
  { value: 'fillPaper', label: '용지 꽉 채우기' },
  { value: 'actualSize', label: '실제사이즈' }
]

function isPrintRotation(value: unknown): value is PrintRotation {
  return value === 0 || value === 90 || value === 180 || value === 270
}

function isPrintScaleMode(value: unknown): value is PrintScaleMode {
  return value === 'fitRatio' || value === 'fillPaper' || value === 'cover' || value === 'actualSize'
}

function isPrintPaperSize(value: unknown): value is PrintPaperSize {
  return PRINT_PAPER_SIZES.some((paper) => paper.value === value)
}

export function getPrintPaperSize(value: unknown): PrintPaperDefinition {
  return (
    PRINT_PAPER_SIZES.find((paper) => paper.value === value) ??
    PRINT_PAPER_SIZES.find((paper) => paper.value === DEFAULT_PRINT_OPTIONS.paperSize) ??
    PRINT_PAPER_SIZES[0]
  )
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function normalizePrintOptions(options: Partial<PrintOptions>): PrintOptions {
  const copies = Math.min(99, Math.max(1, Math.floor(Number(options.copies) || 1)))
  return {
    rotation: isPrintRotation(options.rotation) ? options.rotation : DEFAULT_PRINT_OPTIONS.rotation,
    scaleMode: isPrintScaleMode(options.scaleMode)
      ? options.scaleMode
      : DEFAULT_PRINT_OPTIONS.scaleMode,
    paperSize: isPrintPaperSize(options.paperSize)
      ? options.paperSize
      : DEFAULT_PRINT_OPTIONS.paperSize,
    orientation: options.orientation === 'landscape' ? 'landscape' : 'portrait',
    copies
  }
}

// Millimetres are shared by the scaled preview and the print document.
export function getPrintGeometry(image: PrintImage, rawOptions: Partial<PrintOptions>) {
  const options = normalizePrintOptions(rawOptions)
  const paper = getPrintPaperSize(options.paperSize)
  const landscape = options.orientation === 'landscape'
  const pageWidth = landscape ? paper.heightMm : paper.widthMm
  const pageHeight = landscape ? paper.widthMm : paper.heightMm
  const width = Math.max(1, Number.isFinite(image.width) ? image.width : 1)
  const height = Math.max(1, Number.isFinite(image.height) ? image.height : 1)
  const sideways = options.rotation === 90 || options.rotation === 270
  const availableWidth = sideways ? pageHeight : pageWidth
  const availableHeight = sideways ? pageWidth : pageHeight
  const scale = options.scaleMode === 'actualSize' ? 25.4 / 96
    : options.scaleMode === 'cover' ? Math.max(availableWidth / width, availableHeight / height)
    : Math.min(availableWidth / width, availableHeight / height)
  return {
    pageWidth, pageHeight,
    imageWidth: options.scaleMode === 'fillPaper' ? availableWidth : width * scale,
    imageHeight: options.scaleMode === 'fillPaper' ? availableHeight : height * scale
  }
}

export function buildPrintHtml(image: PrintImage, rawOptions: Partial<PrintOptions>): string {
  const options = normalizePrintOptions(rawOptions)
  const geometry = getPrintGeometry(image, options)
  const title = escapeHtml(image.fileName)
  const dataUrl = escapeHtml(image.dataUrl)
  const pages = Array.from({ length: options.copies }, () => `<section class="print-page"><div class="paper-frame"><img class="print-image" src="${dataUrl}" alt="${title}" /></div></section>`).join('\n')
  return `<!doctype html>
<html><head><meta charset="utf-8" /><title>${title}</title><style>
@page { size: ${geometry.pageWidth}mm ${geometry.pageHeight}mm; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
.print-page { width: ${geometry.pageWidth}mm; height: ${geometry.pageHeight}mm; overflow: hidden; break-after: page; page-break-after: always; }
.print-page:last-child { break-after: auto; page-break-after: auto; }
.paper-frame { position: relative; width: 100%; height: 100%; overflow: hidden; }
.print-image { position: absolute; display: block; left: 50%; top: 50%; width: ${geometry.imageWidth}mm; height: ${geometry.imageHeight}mm; max-width: none; max-height: none; transform: translate(-50%, -50%) rotate(${options.rotation}deg); transform-origin: center; object-fit: fill; }
</style></head><body>${pages}</body></html>`
}

/** 미리보기와 같은 계산으로 용지 한 장을 그려 base64 PNG로 돌려준다. */
export async function renderPrintPage(image: PrintImage, rawOptions: Partial<PrintOptions>): Promise<string> {
  const options = normalizePrintOptions(rawOptions)
  const { pageWidth, pageHeight, imageWidth, imageHeight } = getPrintGeometry(image, options)
  const source = new Image()
  await new Promise<void>((resolve, reject) => {
    source.onload = () => resolve()
    source.onerror = () => reject(new Error(t('인쇄 이미지 로딩에 실패했습니다.')))
    source.src = image.dataUrl
  })

  // 원본이 더 촘촘하면 600dpi까지 살린다
  const dpi = Math.min(600, Math.max(300, (image.width * 25.4) / imageWidth))
  const scale = dpi / 25.4
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(pageWidth * scale)
  canvas.height = Math.round(pageHeight * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error(t('인쇄할 이미지를 만들지 못했습니다.'))
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate((options.rotation * Math.PI) / 180)
  context.scale(scale, scale)
  context.drawImage(source, -imageWidth / 2, -imageHeight / 2, imageWidth, imageHeight)

  const [header, data] = canvas.toDataURL('image/png').split(',')
  if (header !== 'data:image/png;base64' || !data) throw new Error(t('인쇄할 이미지를 만들지 못했습니다.'))
  return data
}

export async function printInWebView(image: PrintImage, options: Partial<PrintOptions>): Promise<void> {
  const normalizedOptions = normalizePrintOptions(options)
  const paper = getPrintPaperSize(normalizedOptions.paperSize)
  const iframe = document.createElement('iframe')
  iframe.title = 'print'
  iframe.style.position = 'fixed'
  iframe.style.left = '-10000px'
  iframe.style.top = '0'
  iframe.style.width = `${paper.widthMm}mm`
  iframe.style.height = `${paper.heightMm}mm`
  iframe.style.border = '0'
  iframe.style.opacity = '1'
  iframe.style.visibility = 'visible'

  document.body.appendChild(iframe)

  await new Promise<void>((resolve, reject) => {
    const printWindow = iframe.contentWindow
    const doc = printWindow?.document
    if (!printWindow || !doc) {
      reject(new Error(t('프린트 창을 만들 수 없습니다.')))
      return
    }

    const waitForImage = async (): Promise<void> => {
      const imageElement = doc.querySelector('img') as HTMLImageElement | null
      if (!imageElement) throw new Error(t('인쇄할 이미지를 만들지 못했습니다.'))
      if (!imageElement.complete) {
        await new Promise<void>((imageResolve, imageReject) => {
          imageElement.addEventListener('load', () => imageResolve(), { once: true })
          imageElement.addEventListener('error', () => imageReject(new Error(t('인쇄 이미지 로딩에 실패했습니다.'))), { once: true })
        })
      }
      if (typeof imageElement.decode === 'function') await imageElement.decode().catch(() => undefined)
      if (imageElement.naturalWidth === 0) throw new Error(t('인쇄 이미지가 비어 있습니다.'))
    }
    iframe.onload = () => { void waitForImage().then(resolve, reject) }
    doc.open()
    doc.write(buildPrintHtml(image, normalizedOptions))
    doc.close()
  })

  const cleanup = (): void => { iframe.remove() }
  iframe.contentWindow?.addEventListener('afterprint', cleanup, { once: true })
  iframe.contentWindow?.focus()
  iframe.contentWindow?.print()
  window.setTimeout(cleanup, 30000)
}
