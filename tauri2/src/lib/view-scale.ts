export type ViewMode = 'fit' | 'actual'

export const VIEW_MODE_STORAGE_KEY = 'viewMode'

export function parseViewMode(value: string | null): ViewMode {
  return value === 'actual' ? 'actual' : 'fit'
}

interface Size {
  width: number
  height: number
}

interface Rect extends Size {
  left: number
  top: number
}

export interface FixedFrame extends Size {
  x: number
  y: number
}

export function parseFixedFrame(value: string | null): FixedFrame | null {
  if (!value) return null

  try {
    const frame = JSON.parse(value) as FixedFrame | null
    if (
      frame &&
      Number.isFinite(frame.width) &&
      frame.width > 0 &&
      Number.isFinite(frame.height) &&
      frame.height > 0 &&
      Number.isFinite(frame.x) &&
      Number.isFinite(frame.y)
    ) {
      return { width: frame.width, height: frame.height, x: frame.x, y: frame.y }
    }
  } catch {
    return null
  }

  return null
}

export function captureFixedFrame(viewport: Rect, image: Rect): FixedFrame | null {
  const left = Math.max(viewport.left, image.left)
  const top = Math.max(viewport.top, image.top)
  const right = Math.min(viewport.left + viewport.width, image.left + image.width)
  const bottom = Math.min(viewport.top + viewport.height, image.top + image.height)
  if (right <= left || bottom <= top) return null

  return {
    width: right - left,
    height: bottom - top,
    x: (left + right) / 2 - (viewport.left + viewport.width / 2),
    y: (top + bottom) / 2 - (viewport.top + viewport.height / 2)
  }
}

export function getFixedFrameLayout(
  frame: FixedFrame,
  image: Size,
  viewport: Size
): { x: number; y: number; scale: number } {
  const width = Math.min(frame.width, viewport.width)
  const height = Math.min(frame.height, viewport.height)
  const maxX = (viewport.width - width) / 2
  const maxY = (viewport.height - height) / 2

  return {
    x: Math.max(-maxX, Math.min(maxX, frame.x)),
    y: Math.max(-maxY, Math.min(maxY, frame.y)),
    scale: Math.min(width / image.width, height / image.height, 5)
  }
}

// Fit mode shrinks images larger than the viewport but never enlarges smaller ones.
export function getBaseScale(mode: ViewMode, image: Size, viewport: Size): number {
  if (mode === 'actual') return 1
  if (image.width <= 0 || image.height <= 0 || viewport.width <= 0 || viewport.height <= 0) {
    return 1
  }
  return Math.min(viewport.width / image.width, viewport.height / image.height, 1)
}
