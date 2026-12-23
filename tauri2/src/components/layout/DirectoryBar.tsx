import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getParentDir, getPathSegments } from '@/lib/utils'
import { ChevronUp, FolderOpen, ChevronRight } from 'lucide-react'
import { t } from '@/lib/i18n'

interface DirectoryBarProps {
  currentPath: string
  onNavigate: (dirPath: string) => void
  onOpenFolder: () => void
}

export function DirectoryBar({
  currentPath,
  onNavigate,
  onOpenFolder
}: DirectoryBarProps): React.JSX.Element | null {
  if (!currentPath) return null

  const segments = getPathSegments(currentPath)
  const parentDir = getParentDir(currentPath)

  const handleParent = (): void => {
    if (parentDir) onNavigate(parentDir)
  }

  return (
    <div
      className="flex items-center gap-0.5 px-2 py-1 border-b bg-muted/30 text-sm"
      style={{ minHeight: 32 }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={handleParent}
            disabled={!parentDir}
          >
            <ChevronUp className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('상위 폴더')}</TooltipContent>
      </Tooltip>

      <div className="flex items-center gap-0.5 flex-1 overflow-hidden">
        {segments.map((seg, i) => (
          <span key={seg.path} className="flex items-center gap-0.5 shrink-0">
            {i > 0 && <ChevronRight className="h-3 w-3 text-muted-foreground shrink-0" />}
            <button
              className="px-1.5 py-0.5 rounded hover:bg-accent text-xs font-medium truncate"
              onClick={() => onNavigate(seg.path)}
              title={seg.path}
            >
              {seg.label}
            </button>
          </span>
        ))}
      </div>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={onOpenFolder}>
            <FolderOpen className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('폴더 열기')}</TooltipContent>
      </Tooltip>
    </div>
  )
}
