import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  FolderOpen,
  RefreshCw,
  Maximize,
  RotateCw,
  Layers,
  Sun,
  Moon,
  PanelLeftOpen,
  PanelLeftClose,
  PanelRightOpen,
  PanelRightClose,
  AppWindow,
  Monitor,
  Square,
  Download,
  Printer
} from 'lucide-react'

// Labels collapse to icon-only (tooltips remain) when the window is too narrow for them
function ToolbarLabel({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <span className="hidden lg:inline">{children}</span>
}

interface ToolbarProps {
  hasImage: boolean
  isDark: boolean
  sidebarOpen: boolean
  onOpen: () => void
  onConvert: () => void
  onResize: () => void
  onRotateFlip: () => void
  onBatchResize: () => void
  onCaptureFullScreen: () => void
  onCaptureWindow: () => void
  onCaptureRect: () => void
  onPrint: () => void
  onToggleTheme: () => void
  onToggleSidebar: () => void
  previewOpen: boolean
  onTogglePreview: () => void
  updateAvailable: boolean
  checkingForUpdates: boolean
  onCheckForUpdates: () => void
}

export function Toolbar({
  hasImage,
  isDark,
  sidebarOpen,
  onOpen,
  onConvert,
  onResize,
  onRotateFlip,
  onBatchResize,
  onCaptureFullScreen,
  onCaptureWindow,
  onCaptureRect,
  onPrint,
  onToggleTheme,
  onToggleSidebar,
  previewOpen,
  onTogglePreview,
  updateAvailable,
  checkingForUpdates,
  onCheckForUpdates
}: ToolbarProps): React.JSX.Element {
  const updateLabel = checkingForUpdates ? '업데이트 확인 중' : '업데이트 확인'

  return (
    <div className="flex items-center gap-1 py-1.5 pr-4 border-b bg-background" style={{ paddingLeft: 10 }}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onToggleSidebar}>
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{sidebarOpen ? '사이드바 닫기' : '사이드바 열기'}</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onOpen}>
            <FolderOpen className="h-4 w-4" />
            <ToolbarLabel>열기</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>파일 열기 (Ctrl+O / ⌘O)</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onConvert} disabled={!hasImage}>
            <RefreshCw className="h-4 w-4" />
            <ToolbarLabel>변환</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>포맷 변환</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onResize} disabled={!hasImage}>
            <Maximize className="h-4 w-4" />
            <ToolbarLabel>크기조절</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>크기 조절</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onRotateFlip} disabled={!hasImage}>
            <RotateCw className="h-4 w-4" />
            <ToolbarLabel>회전/반전</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>회전/반전</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onBatchResize}>
            <Layers className="h-4 w-4" />
            <ToolbarLabel>일괄 크기줄이기</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>여러 이미지 일괄 크기 줄이기</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onPrint} disabled={!hasImage}>
            <Printer className="h-4 w-4" />
            <ToolbarLabel>프린트</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>현재 이미지 프린트</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onCaptureFullScreen}>
            <Monitor className="h-4 w-4" />
            <ToolbarLabel>전체화면캡쳐</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>전체 화면 캡쳐</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onCaptureWindow}>
            <AppWindow className="h-4 w-4" />
            <ToolbarLabel>창캡쳐</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>실행 중인 창 캡쳐</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onCaptureRect}>
            <Square className="h-4 w-4" />
            <ToolbarLabel>사각형캡쳐</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>사각형 영역 캡쳐</TooltipContent>
      </Tooltip>

      <div className="flex-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant={updateAvailable ? 'outline' : 'ghost'}
            size="sm"
            className="px-2"
            aria-label={updateLabel}
            aria-busy={checkingForUpdates}
            disabled={checkingForUpdates}
            onClick={onCheckForUpdates}
          >
            <Download className="h-4 w-4" />
            <ToolbarLabel>업데이트</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{updateAvailable ? '새 버전 변경 내역 보기' : updateLabel}</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onTogglePreview}>
            {previewOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
            <ToolbarLabel>미리보기</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{previewOpen ? '미리보기 닫기' : '미리보기 열기'}</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={onToggleTheme}>
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{isDark ? '라이트 모드' : '다크 모드'}</TooltipContent>
      </Tooltip>
    </div>
  )
}
