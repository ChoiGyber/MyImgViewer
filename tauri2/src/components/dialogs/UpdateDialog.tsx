import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Download, ExternalLink } from 'lucide-react'
import type { UpdateInfo } from '@/lib/types'
import { getLanguage, t } from '@/lib/i18n'

interface UpdateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  update: UpdateInfo | null
  onOpenRelease: () => void
  onInstallUpdate?: () => void
}

export function UpdateDialog({
  open,
  onOpenChange,
  update,
  onOpenRelease,
  onInstallUpdate
}: UpdateDialogProps): React.JSX.Element | null {
  if (!update) return null

  const publishedAt = update.publishedAt
    ? new Date(update.publishedAt).toLocaleDateString(getLanguage() === 'ko' ? 'ko-KR' : 'en-US')
    : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('새 버전 {version} 사용 가능', { version: update.latestVersion })}</DialogTitle>
          <DialogDescription>
            {t('현재 버전 {version}', { version: update.currentVersion })}
            {publishedAt ? ` · ${t('릴리즈 {date}', { date: publishedAt })}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="text-sm font-medium">{update.releaseName}</div>
          <div
            className="text-sm"
            style={{
              maxHeight: 260,
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
              lineHeight: 1.55,
              padding: 12,
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              background: 'var(--color-muted)'
            }}
          >
            {update.releaseNotes}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('나중에')}
          </Button>
          {onInstallUpdate && (
            <Button onClick={onInstallUpdate}>
              <Download className="h-4 w-4" />
              {t('업데이트 설치')}
            </Button>
          )}
          <Button onClick={onOpenRelease}>
            <ExternalLink className="h-4 w-4" />
            {t('다운로드 페이지 열기')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
