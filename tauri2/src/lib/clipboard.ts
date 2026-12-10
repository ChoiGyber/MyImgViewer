import { writeText } from '@tauri-apps/plugin-clipboard-manager'

export async function copyPathToClipboard(path: string): Promise<void> {
  try {
    await writeText(path)
  } catch (err) {
    alert(`경로 복사 실패: ${err instanceof Error ? err.message : String(err)}`)
  }
}
