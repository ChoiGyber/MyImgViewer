import { useEffect } from 'react'

interface ShortcutActions {
  openFile: () => void
  nextImage: () => void
  prevImage: () => void
  zoomIn: () => void
  zoomOut: () => void
  resetZoom: () => void
  undo: () => void
  redo: () => void
  deleteImage: () => void
  reload: () => void
  printImage: () => void
}

export function useKeyboardShortcuts(actions: ShortcutActions): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      const command = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      // Always intercept printing so focused inputs cannot print the application UI.
      if (command && key === 'p') {
        e.preventDefault()
        if (!e.repeat) actions.printImage()
        return
      }

      // Don't trigger other shortcuts when typing in input fields
      if (
        (e.target instanceof HTMLInputElement && e.target.type !== 'checkbox') ||
        e.target instanceof HTMLTextAreaElement
      ) return

      if (command && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) actions.redo()
        else actions.undo()
      } else if (command && key === 'y') {
        e.preventDefault()
        actions.redo()
      } else if (command && key === 'o') {
        e.preventDefault()
        actions.openFile()

      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault()
        actions.nextImage()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault()
        actions.prevImage()
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        actions.zoomIn()
      } else if (e.key === '-') {
        e.preventDefault()
        actions.zoomOut()
      } else if (e.key === '0') {
        e.preventDefault()
        actions.resetZoom()
      } else if (e.key === 'Delete') {
        e.preventDefault()
        actions.deleteImage()
      } else if (e.key === 'F5') {
        e.preventDefault()
        actions.reload()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return (): void => window.removeEventListener('keydown', handleKeyDown)
  }, [actions])
}
