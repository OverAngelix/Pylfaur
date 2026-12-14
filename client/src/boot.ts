import { computed, onScopeDispose, ref } from 'vue'

// Étapes du démarrage que le splash attend : le serveur répond, le profil est là, le décor et les modèles sont prêts.
export const BOOT_STEPS = ['session', 'profile', 'scene', 'models'] as const
export type BootStep = (typeof BOOT_STEPS)[number]

export const BOOT_LABELS: Readonly<Record<BootStep, string>> = {
  session: 'Connexion au serveur…',
  profile: 'Chargement de ton profil…',
  scene: 'Préparation du décor…',
  models: 'Chargement des modèles…',
}
export const BOOT_DONE_LABEL = 'C’est prêt !'

export interface BootOptions {
  // Durée minimale d'affichage : évite un splash qui clignote quand tout est instantané.
  minMs?: number
  // Au-delà, on lève le splash même si une étape traîne (serveur injoignable, décor bloqué).
  maxMs?: number
}

// Suivi du démarrage : chaque étape se déclare terminée avec `complete` ; `finished` passe à vrai quand tout est prêt
// (et que la durée minimale est écoulée), ou après la durée maximale.
export function useBoot({ minMs = 700, maxMs = 8000 }: BootOptions = {}) {
  const done = ref<BootStep[]>([])
  const minElapsed = ref(false)
  const timedOut = ref(false)
  const timers = [
    setTimeout(() => (minElapsed.value = true), minMs),
    setTimeout(() => (timedOut.value = true), maxMs),
  ]
  onScopeDispose(() => timers.forEach(clearTimeout))

  function complete(step: BootStep): void {
    if (!done.value.includes(step)) done.value = [...done.value, step]
  }

  const progress = computed(() => done.value.length / BOOT_STEPS.length)
  const label = computed(() => {
    const next = BOOT_STEPS.find((step) => !done.value.includes(step))
    return next ? BOOT_LABELS[next] : BOOT_DONE_LABEL
  })
  const finished = computed(() => timedOut.value || (minElapsed.value && done.value.length === BOOT_STEPS.length))

  return { complete, progress, label, finished }
}
