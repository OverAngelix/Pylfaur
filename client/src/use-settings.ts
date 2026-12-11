import { onScopeDispose, readonly, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { getSettings } from './settings.ts'
import type { Settings, SettingsStore } from './settings.ts'

// Réglages du joueur sous forme réactive pour les écrans Vue : suit le magasin et le met à jour via `update`.
export function useSettings(store: SettingsStore = getSettings()): { settings: Readonly<Ref<Readonly<Settings>>>; update: (patch: Partial<Settings>) => void } {
  const current = ref<Settings>({ ...store.get() })
  const unsubscribe = store.subscribe((next) => {
    current.value = { ...next }
  })
  onScopeDispose(unsubscribe)
  return { settings: readonly(current), update: (patch) => store.set(patch) }
}

// Classe posée sur <body> : la feuille de style coupe alors animations et transitions.
export function applyMotionSetting(settings: Ref<Readonly<Settings>>): void {
  watch(() => settings.value.reduceMotion, (reduce) => document.body.classList.toggle('reduce-motion', reduce), { immediate: true })
}
