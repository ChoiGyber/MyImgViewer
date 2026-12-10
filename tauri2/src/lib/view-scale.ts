export type ViewMode = 'fit' | 'actual'

export const VIEW_MODE_STORAGE_KEY = 'viewMode'

export function parseViewMode(value: string | null): ViewMode {
  return value === 'actual' ? 'actual' : 'fit'
}

interface Size {
  width: number
  height: number
}

// Fit mode shrinks images larger than the viewport but never enlarges smaller ones.
export function getBaseScale(mode: ViewMode, image: Size, viewport: Size): number {
  if (mode === 'actual') return 1
  if (image.width <= 0 || image.height <= 0 || viewport.width <= 0 || viewport.height <= 0) {
    return 1
  }
  return Math.min(viewport.width / image.width, viewport.height / image.height, 1)
}
