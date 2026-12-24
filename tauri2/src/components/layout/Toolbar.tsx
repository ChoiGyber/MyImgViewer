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
  Printer,
  MessageSquareWarning
} from 'lucide-react'
import { t, type Language } from '@/lib/i18n'

// Labels collapse to icon-only (tooltips remain) when the window is too narrow for them
function ToolbarLabel({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <span className="hidden lg:inline">{children}</span>
}

// 영어 화면에서도 한국어로 보여야 하므로 번역하지 않는다
const SWITCH_TO_KOREAN = '한국어로 전환'
const KOREAN_SHORT = '한'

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
  language: Language
  onToggleLanguage: () => void
  onToggleSidebar: () => void
  previewOpen: boolean
  onTogglePreview: () => void
  updateAvailable: boolean
  checkingForUpdates: boolean
  onCheckForUpdates: () => void
  onReportIssue: () => void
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
  language,
  onToggleLanguage,
  onToggleSidebar,
  previewOpen,
  onTogglePreview,
  updateAvailable,
  checkingForUpdates,
  onCheckForUpdates,
  onReportIssue
}: ToolbarProps): React.JSX.Element {
  const updateLabel = checkingForUpdates ? t('업데이트 확인 중') : t('업데이트 확인')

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
        <TooltipContent>{sidebarOpen ? t('사이드바 닫기') : t('사이드바 열기')}</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onOpen}>
            <FolderOpen className="h-4 w-4" />
            <ToolbarLabel>{t('열기')}</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('파일 열기 (Ctrl+O / ⌘O)')}</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onConvert} disabled={!hasImage}>
            <RefreshCw className="h-4 w-4" />
            <ToolbarLabel>{t('변환')}</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('포맷 변환')}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onResize} disabled={!hasImage}>
            <Maximize className="h-4 w-4" />
            <ToolbarLabel>{t('크기조절')}</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('크기 조절')}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onRotateFlip} disabled={!hasImage}>
            <RotateCw className="h-4 w-4" />
            <ToolbarLabel>{t('회전/반전')}</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('회전/반전')}</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onBatchResize}>
            <Layers className="h-4 w-4" />
            <ToolbarLabel>{t('일괄 크기줄이기')}</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('여러 이미지 일괄 크기 줄이기')}</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onPrint} disabled={!hasImage}>
            <Printer className="h-4 w-4" />
            <ToolbarLabel>{t('프린트')}</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('현재 이미지 프린트')}</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onCaptureFullScreen}>
            <Monitor className="h-4 w-4" />
            <ToolbarLabel>{t('전체화면캡쳐')}</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('전체 화면 캡쳐')}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onCaptureWindow}>
            <AppWindow className="h-4 w-4" />
            <ToolbarLabel>{t('창캡쳐')}</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('실행 중인 창 캡쳐')}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="sm" className="px-2" onClick={onCaptureRect}>
            <Square className="h-4 w-4" />
            <ToolbarLabel>{t('사각형캡쳐')}</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('사각형 영역 캡쳐')}</TooltipContent>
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
            <ToolbarLabel>{t('업데이트')}</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{updateAvailable ? t('새 버전 변경 내역 보기') : updateLabel}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t('문제 신고')} onClick={onReportIssue}>
            <MessageSquareWarning className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('문제 신고')}</TooltipContent>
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
            <ToolbarLabel>{t('미리보기')}</ToolbarLabel>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{previewOpen ? t('미리보기 닫기') : t('미리보기 열기')}</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="h-6 mx-1" />

      {/* 지금 언어를 모르는 사람도 찾을 수 있게 바꿀 언어로 적는다 */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="text-xs"
            lang={language === 'ko' ? 'en' : 'ko'}
            aria-label={language === 'ko' ? 'Switch to English' : SWITCH_TO_KOREAN}
            onClick={onToggleLanguage}
          >
            {language === 'ko' ? 'EN' : KOREAN_SHORT}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{language === 'ko' ? 'Switch to English' : SWITCH_TO_KOREAN}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={onToggleTheme}>
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{isDark ? t('라이트 모드') : t('다크 모드')}</TooltipContent>
      </Tooltip>
    </div>
  )
}
