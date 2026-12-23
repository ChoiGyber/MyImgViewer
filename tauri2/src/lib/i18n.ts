import { useSyncExternalStore } from 'react'
import { EN } from '@/lib/i18n-en'

export type Language = 'ko' | 'en'
export type MessageKey = keyof typeof EN

const STORAGE_KEY = 'language'
const listeners = new Set<() => void>()

/** 저장된 선택이 없으면 시스템 언어가 한국어일 때만 한국어로 시작한다. */
export function detectLanguage(stored: string | null, system: string | undefined): Language {
  if (stored === 'ko' || stored === 'en') return stored
  return system?.toLowerCase().startsWith('ko') ? 'ko' : 'en'
}

let current: Language = detectLanguage(
  typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY),
  typeof navigator === 'undefined' ? undefined : navigator.language
)

export function getLanguage(): Language {
  return current
}

export function setLanguage(language: Language): void {
  current = language
  localStorage.setItem(STORAGE_KEY, language)
  listeners.forEach((listener) => listener())
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** App에서 호출해 언어가 바뀌면 화면 전체를 다시 그린다. */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, getLanguage)
}

export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
  const text: string = current === 'ko' ? key : EN[key]
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match
  )
}
