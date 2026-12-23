import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { t } from '@/lib/i18n'

export async function copyPathToClipboard(path: string): Promise<void> {
  try {
    await writeText(path)
  } catch (err) {
    alert(t('경로 복사 실패: {error}', { error: err instanceof Error ? err.message : String(err) }))
  }
}
