<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { HeroBuild, HeroId, RaidResult, Replay, Room } from '@pylfaur/sim'
import type { VerifyResponse } from '../api.ts'
import { RaidGame } from '../game/raid-game.ts'
import type { RaidAction } from '../game/raid-game.ts'
import type { RaidSession } from '../game/session.ts'
import { getSettings } from '../settings.ts'
import Banner from '../components/Banner.vue'
import VolumeButton from '../components/VolumeButton.vue'
import Icon from '../ui/Icon.vue'

// Une prop booléenne absente vaut `false` en Vue : la valeur par défaut doit être explicite.
const props = withDefaults(defineProps<{
  room: Room
  hero?: HeroId
  build?: HeroBuild
  seed: () => number
  exitLabel: string
  replayable?: boolean
  action?: RaidAction
  verify?: (replay: Replay, claimed: RaidResult) => Promise<VerifyResponse>
  onFinished?: (session: RaidSession) => void
}>(), { replayable: true })
const emit = defineEmits<{ exit: [] }>()

const container = ref<HTMLElement | null>(null)
const error = ref<string | null>(null)
let game: RaidGame | null = null

onMounted(() => {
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
    })
  } catch {
    error.value = 'WebGL est indisponible sur cet appareil.'
  }
})

onBeforeUnmount(() => game?.dispose())
</script>

<template>
  <div class="screen raid-screen themed">
    <div ref="container" class="screen-canvas"></div>
    <div v-if="error" class="screen-error"><Banner kind="error" inline>{{ error }} Essaie un autre navigateur, ou mets le tien à jour.</Banner></div>
    <button type="button" class="quit-button btn btn-ghost btn-small" @click="emit('exit')"><Icon name="back" />{{ exitLabel }}</button>
    <VolumeButton class="volume-on-game" />
  </div>
</template>
