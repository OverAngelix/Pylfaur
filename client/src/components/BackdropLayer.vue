<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { BACKDROP_ART, MenuBackdrop, pickVariant } from '../scene/menu-backdrop.ts'
import type { BackdropVariant } from '../scene/menu-backdrop.ts'

// Les écrans secondaires figent la scène. Sans WebGL, le rendu Blender prend le relais.
const props = withDefaults(defineProps<{ blurred?: boolean; enabled?: boolean; reducedMotion?: boolean }>(), {
  blurred: false,
  enabled: true,
  reducedMotion: false,
})

// `ready` : l'image est chargée (ou en échec, ou trop lente) ; le splash s'en sert pour savoir quand se retirer.
const emit = defineEmits<{ ready: [] }>()
const READY_TIMEOUT_MS = 4000

const canvas = ref<HTMLCanvasElement | null>(null)
const variant = ref<BackdropVariant>(pickVariant(window.innerWidth, window.innerHeight))
const image = computed(() => BACKDROP_ART[variant.value])
const position = computed(() => `${image.value.focus[0] * 100}% ${image.value.focus[1] * 100}%`)

// L'animation vit hors de la réactivité de Vue.
const in3D = ref(false)
let observer: ResizeObserver | undefined
let effects: MenuBackdrop | null = null
let announced = false
let readyTimer: ReturnType<typeof setTimeout> | undefined

const systemReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function announce(): void {
  if (announced) return
  announced = true
  clearTimeout(readyTimer)
  emit('ready')
}

function start(): void {
  if (!canvas.value || effects) return
  effects = new MenuBackdrop(canvas.value, { reducedMotion: props.reducedMotion || systemReducedMotion(), paused: props.blurred })
  in3D.value = effects.is3D
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => effects?.resize())
    observer.observe(canvas.value)
  }
}

function stop(): void {
  observer?.disconnect()
  effects?.dispose()
  in3D.value = false
  effects = null
}

function onResize(): void {
  variant.value = pickVariant(window.innerWidth, window.innerHeight)
  if (!observer) effects?.resize()
}

onMounted(() => {
  readyTimer = setTimeout(announce, READY_TIMEOUT_MS)
  window.addEventListener('resize', onResize)
  if (props.enabled) start()
})

// Après la mise à jour du DOM : le canevas vient d'apparaître (ou de disparaître).
watch(() => props.enabled, (enabled) => (enabled ? start() : stop()), { flush: 'post' })
watch(() => props.blurred, (blurred) => effects?.setPaused(blurred))
watch(() => props.reducedMotion, (reduced) => effects?.setReducedMotion(reduced || systemReducedMotion()))

onBeforeUnmount(() => {
  clearTimeout(readyTimer)
  window.removeEventListener('resize', onResize)
  stop()
})
</script>

<template>
  <div class="backdrop" :class="{ 'backdrop-3d': in3D }" :data-blurred="blurred" :data-variant="variant" aria-hidden="true">
    <img class="backdrop-art" :src="in3D ? '/backdrop/sky.webp' : image.src" alt="" decoding="async" :style="{ objectPosition: position }" @load="announce" @error="announce" />
    <canvas v-if="enabled" ref="canvas" class="backdrop-fx" @webglcontextlost="stop"></canvas>
    <div class="backdrop-veil"></div>
  </div>
</template>
