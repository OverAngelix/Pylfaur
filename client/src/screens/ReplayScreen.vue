<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Room } from '@pylfaur/sim'
import { ReplayViewer } from '../game/replay-viewer.ts'
import type { RaidReplay } from '../replay-api.ts'
import Banner from '../components/Banner.vue'
import VolumeButton from '../components/VolumeButton.vue'
import Icon from '../ui/Icon.vue'

// `canRetry` : le raid vient d'être joué par le spectateur (écran de fin), il peut retenter le château après l'avoir revu.
const props = withDefaults(defineProps<{ room: Room; raid: RaidReplay; exitLabel?: string; canRetry?: boolean }>(), { exitLabel: 'Retour au journal', canRetry: false })
const emit = defineEmits<{ exit: []; watched: []; retry: [] }>()

const stage = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)
const error = ref<string | null>(null)
let viewer: ReplayViewer | null = null

onMounted(() => {
  if (!stage.value || !bar.value) return
  try {
    viewer = new ReplayViewer(stage.value, bar.value, { room: props.room, raid: props.raid, onFinished: () => emit('watched') })
  } catch {
    error.value = 'WebGL est indisponible sur cet appareil.'
  }
})

onBeforeUnmount(() => viewer?.dispose())
</script>

<template>
  <div class="screen replay-screen themed" :class="{ 'has-retry': canRetry }">
    <div ref="stage" class="replay-stage"></div>
    <div ref="bar" class="replay-bar"></div>
    <div v-if="error" class="screen-error"><Banner kind="error" inline>{{ error }} Essaie un autre navigateur, ou mets le tien à jour.</Banner></div>
    <div class="replay-actions">
      <button v-if="canRetry" type="button" class="replay-retry btn btn-primary btn-small" data-action="retry" @click="emit('retry')"><Icon name="swords" />Retenter</button>
      <button type="button" class="quit-button btn btn-ghost btn-small" @click="emit('exit')"><Icon name="back" />{{ exitLabel }}</button>
    </div>
    <VolumeButton class="volume-on-game" />
  </div>
</template>
