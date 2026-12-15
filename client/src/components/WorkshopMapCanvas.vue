<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { WorkshopInfo } from '../profile-api.ts'
import { WorkshopMap } from '../scene/workshop-map.ts'

// La carte de l'Atelier : un canevas que `WorkshopMap` anime hors de la réactivité de Vue. `stock` et `receivedAt` (heure de l'appareil à la
// réception du profil) servent à recaler l'horloge sur celle du serveur.
const props = defineProps<{ workshop: WorkshopInfo; stock: { wood: number; stone: number }; receivedAt: number; reducedMotion?: boolean }>()

const canvas = ref<HTMLCanvasElement | null>(null)
let map: WorkshopMap | null = null

const systemReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const reduced = () => !!props.reducedMotion || systemReducedMotion()
const onResize = () => map?.resize()

onMounted(() => {
  if (!canvas.value) return
  map = new WorkshopMap(canvas.value, { reducedMotion: reduced() })
  map.setWorkshop(props.workshop, props.stock, props.receivedAt)
  window.addEventListener('resize', onResize)
})

watch(() => [props.workshop, props.receivedAt] as const, () => map?.setWorkshop(props.workshop, props.stock, props.receivedAt))
watch(() => props.reducedMotion, () => map?.setReducedMotion(reduced()))

// Sans cela le navigateur garde la boucle d'animation et finit par limiter les canevas.
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  map?.dispose()
  map = null
})
</script>

<template>
  <div class="workshop-map" data-test="map">
    <canvas ref="canvas" class="workshop-map-canvas" role="img" aria-label="La mine vue de dessus : tes mineurs creusent la grille case par case"></canvas>
  </div>
</template>
