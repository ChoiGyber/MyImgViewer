import { t, type MessageKey } from '@/lib/i18n'

export type FolderBatchMode = 'resize' | 'transform' | 'convert'

export interface FolderBatchItem {
  filePath: string
  type: 'folder' | 'image' | 'pdf'
}

const LABELS: Record<FolderBatchMode, MessageKey> = {
  resize: '크기조절',
  transform: '회전/반전',
  convert: '포맷변환'
}

export function getFolderImagePaths(items: readonly FolderBatchItem[]): string[] {
  return items.filter((item) => item.type === 'image').map((item) => item.filePath)
}

export function getFolderBatchLabel(mode: FolderBatchMode, count: number): string {
  return t('폴더 전체 {action} ({count}개)', { action: t(LABELS[mode]), count })
}
