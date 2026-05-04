import { useState, useEffect, useCallback } from 'react'
import type { AppSettings } from '../types'

const STORAGE_KEY = 'chesslens-settings'

const defaults: AppSettings = { name: '', videodbApiKey: '', videodbCollectionId: '', coachPersonality: 'default', skillLevel: 'intermediate', engineDepth: '12' }

export function useSettings() {
  const [settings, setSettingsState] = useState<AppSettings>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      return raw ? { ...defaults, ...JSON.parse(raw) } : defaults
    } catch {
      return defaults
    }
  })

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }, [settings])

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettingsState(prev => ({ ...prev, ...patch }))
  }, [])

  const isOnboarded = Boolean(settings.name && settings.videodbApiKey)

  return { settings, updateSettings, isOnboarded }
}
