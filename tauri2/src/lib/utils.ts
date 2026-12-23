import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

function isWindowsPath(path: string): boolean {
  return /^(?:[A-Za-z]:|\\\\|\/\/[^/])/.test(path)
}

export function normalizePath(path: string): string {
  if (isWindowsPath(path)) {
    return path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
  }

  return path.replace(/\/+$/, '') || (path.startsWith('/') ? '/' : '')
}

export function getPathSegments(path: string): { label: string; path: string }[] {
  const windows = isWindowsPath(path)
  const separator = windows ? '\\' : '/'
  const normalized = windows ? path.replace(/\//g, '\\') : path
  const root = windows
    ? normalized.match(/^(?:[A-Za-z]:|\\\\[^\\]+\\[^\\]+)(?=\\|$)/)?.[0] ?? ''
    : normalized.startsWith('/') ? '/' : ''
  const segments: { label: string; path: string }[] = []
  let current = root
  if (root) {
    current = windows ? root + separator : root
    segments.push({ label: root, path: current })
  }

  for (const name of normalized.slice(root.length).split(separator).filter(Boolean)) {
    current = !current || current.endsWith(separator) ? current + name : current + separator + name
    segments.push({ label: name, path: current })
  }
  return segments
}

export function joinChildPath(dirPath: string, name: string): string {
  const windows = isWindowsPath(dirPath)
  const parent = windows ? dirPath.replace(/\//g, '\\') : dirPath
  const separator = windows ? '\\' : '/'
  return !parent || parent.endsWith(separator) ? parent + name : parent + separator + name
}

export function getParentDir(path: string): string {
  return getPathSegments(path).at(-2)?.path ?? ''
}
