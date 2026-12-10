export function copyPathToClipboard(path: string): void {
  try {
    window.api.copyText(path)
  } catch (err) {
    alert(`경로 복사 실패: ${err instanceof Error ? err.message : String(err)}`)
  }
}
