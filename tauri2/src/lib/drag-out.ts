import { getFolderImagePaths, type FolderBatchItem } from '@/lib/folder-batch'

const CLICK_SLOP_PX = 5
const DRAG_ICON_MAX_PX = 128

export function exceedsClickSlop(dx: number, dy: number): boolean {
  return Math.abs(dx) >= CLICK_SLOP_PX || Math.abs(dy) >= CLICK_SLOP_PX
}

/** 끌기 시작한 이미지가 선택되어 있으면 선택한 이미지를 모두, 아니면 그 이미지만 화면 순서대로 돌려준다. */
export function getDragPaths(
  items: readonly FolderBatchItem[],
  selected: ReadonlySet<string>,
  filePath: string,
  addToSelection: boolean
): string[] {
  const withSelection = addToSelection || selected.has(filePath)
  return getFolderImagePaths(items).filter(
    (path) => path === filePath || (withSelection && selected.has(path))
  )
}

/** 여러 개를 끌 때는 오른쪽 위에 개수를 표시한다. 섬네일이 없으면 빈 사각형을 쓴다. */
export function createDragIcon(img: HTMLImageElement | null, count = 1): string {
  const width = img?.naturalWidth || DRAG_ICON_MAX_PX
  const height = img?.naturalHeight || DRAG_ICON_MAX_PX
  const ratio = Math.min(DRAG_ICON_MAX_PX / width, DRAG_ICON_MAX_PX / height, 1)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * ratio))
  canvas.height = Math.max(1, Math.round(height * ratio))
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas.toDataURL('image/png')

  if (img?.naturalWidth) {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  } else {
    ctx.fillStyle = '#9ca3af'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }

  if (count > 1) {
    const label = String(count)
    ctx.font = 'bold 16px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const badgeWidth = Math.max(24, ctx.measureText(label).width + 12)
    ctx.fillStyle = '#3b82f6'
    ctx.fillRect(canvas.width - badgeWidth, 0, badgeWidth, 24)
    ctx.fillStyle = '#fff'
    ctx.fillText(label, canvas.width - badgeWidth / 2, 13)
  }
  return canvas.toDataURL('image/png')
}
