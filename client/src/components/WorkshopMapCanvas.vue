<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { WorkshopInfo } from '../profile-api.ts'
import { ClearingMap } from '../scene/clearing-map.ts'
import { WorkshopMap } from '../scene/workshop-map.ts'

// Une carte de l'Atelier : un canevas que `WorkshopMap` (la mine) ou `ClearingMap` (la clairière) anime hors de la réactivité de Vue.
// `stock` et `receivedAt` (heure de l'appareil à la réception du profil) servent à recaler l'horloge sur celle du serveur.
const props = defineProps<{
  zone: 'mine' | 'clearing'
  workshop: WorkshopInfo
  stock: { wood: number; stone: number }
  receivedAt: number
  reducedMotion?: boolean
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
let map: WorkshopMap | ClearingMap | null = null

const systemReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const reduced = () => !!props.reducedMotion || systemReducedMotion()
const onResize = () => map?.resize()

function show(): void {
  if (map instanceof WorkshopMap) map.setWorkshop(props.workshop, props.stock, props.receivedAt)
  else map?.setWorkshop(props.workshop, props.receivedAt)
}

onMounted(() => {
  if (!canvas.value) return
  map = props.zone === 'mine' ? new WorkshopMap(canvas.value, { reducedMotion: reduced() }) : new ClearingMap(canvas.value, { reducedMotion: reduced() })
  show()
  window.addEventListener('resize', onResize)
})

watch(() => [props.workshop, props.receivedAt] as const, show)
watch(() => props.reducedMotion, () => map?.setReducedMotion(reduced()))

// Sans cela le navigateur garde la boucle d'animation et finit par limiter les canevas.
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  map?.dispose()
  map = null
})
</script>

<template>
  <div class="workshop-map" :data-test="`map-${zone}`">
    <canvas
      ref="canvas"
      class="workshop-map-canvas"
      role="img"
      :aria-label="zone === 'mine' ? 'La mine vue de dessus : tes mineurs creusent la grille case par case' : 'La clairière vue de dessus : tes bûcherons coupent les arbres, qui repoussent'"
    ></canvas>
  </div>
</template>
