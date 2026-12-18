<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { HeroBuild, HeroId, RaidResult, Replay, Room } from '@pylfaur/sim'
import type { VerifyResponse } from '../api.ts'
import { RaidGame } from '../game/raid-game.ts'
import type { RaidAction } from '../game/raid-game.ts'
import type { RaidSession } from '../game/session.ts'
import { getSettings } from '../settings.ts'
import Banner from '../components/Banner.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import VolumeButton from '../components/VolumeButton.vue'
import { shouldHandleEscape } from '../input/escape.ts'
import Icon from '../ui/Icon.vue'

// Une prop booléenne absente vaut `false` en Vue : la valeur par défaut doit être explicite.
const props = withDefaults(defineProps<{
  room: Room
  hero?: HeroId
  build?: HeroBuild
  seed: () => number
  exitLabel: string
  // Ce que coûte de quitter avant la fin (raid sur le château d'un autre : le serveur compte une défaite). Absent : rien à perdre.
  abandonNote?: string
  // Raid réglé par le serveur : le verdict propose de le revoir et de retenter le château.
  followUps?: boolean
  replayable?: boolean
  action?: RaidAction
  verify?: (replay: Replay, claimed: RaidResult) => Promise<VerifyResponse>
  onFinished?: (session: RaidSession) => void
}>(), { replayable: true })
const emit = defineEmits<{ exit: []; watch: []; retry: [] }>()

const container = ref<HTMLElement | null>(null)
const error = ref<string | null>(null)
let game: RaidGame | null = null

// Quitter un raid en cours demande confirmation, et met la partie en pause le temps de décider.
const confirming = ref(false)

function requestExit(): void {
  // Raid fini (verdict affiché) ou jamais lancé (WebGL absent) : rien à perdre.
  if (!game || game.finished) {
    emit('exit')
    return
  }
  confirming.value = true
  game.setPaused(true)
}

function resume(): void {
  confirming.value = false
  game?.setPaused(false)
}

function onEscape(event: KeyboardEvent): void {
  if (shouldHandleEscape(event)) requestExit()
}

onMounted(() => {
  window.addEventListener('keydown', onEscape)
  if (!container.value) return
  try {
    game = new RaidGame(container.value, {
      room: props.room,
      hero: props.hero,
      build: props.build,
      settings: getSettings(),
      seed: props.seed,
      verify: props.verify,
      exitLabel: props.exitLabel,
      replayable: props.replayable,
      action: props.action,
      onExit: () => emit('exit'),
      onFinished: props.onFinished,
      onWatch: props.followUps ? () => emit('watch') : undefined,
      onRetry: props.followUps ? () => emit('retry') : undefined,
    })
  } catch {
    error.value = 'WebGL est indisponible sur cet appareil.'
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onEscape)
  game?.dispose()
})
</script>

<template>
  <div class="screen raid-screen themed">
    <div ref="container" class="screen-canvas"></div>
    <div v-if="error" class="screen-error"><Banner kind="error" inline>{{ error }} Essaie un autre navigateur, ou mets le tien à jour.</Banner></div>
    <button type="button" class="quit-button btn btn-ghost btn-small" @click="requestExit"><Icon name="back" />{{ exitLabel }}</button>
    <VolumeButton class="volume-on-game" />
    <ConfirmDialog
      v-if="confirming"
      :title="abandonNote ? 'Abandonner ce raid ?' : 'Quitter ce raid ?'"
      :message="abandonNote ? undefined : 'Ta partie en cours est perdue.'"
      :note="abandonNote"
      confirm-label="Quitter"
      cancel-label="Reprendre"
      @confirm="emit('exit')"
      @cancel="resume"
    />
  </div>
</template>
