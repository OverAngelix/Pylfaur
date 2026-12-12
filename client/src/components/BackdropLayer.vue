<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { MenuBackdrop } from '../scene/menu-backdrop.ts'
import type { BackdropFocus } from '../scene/menu-backdrop.ts'

// Décor 3D derrière les écrans de menu. `blurred` : écrans secondaires (flou, image plus légère).
// `focus` : où se place le château pour laisser la place à l'interface. `enabled` faux : pas de rendu 3D, il reste le ciel CSS.
// `reducedMotion` : image fixe (en plus de la préférence du système). Sans WebGL, le dégradé de ciel CSS reste aussi.
const props = withDefaults(defineProps<{ blurred?: boolean; focus?: BackdropFocus; enabled?: boolean; reducedMotion?: boolean }>(), {
  blurred: false,
  focus: 'center',
  enabled: true,
  reducedMotion: false,
})

// `ready` : le décor est monté (première image dessinée, ou pas de rendu 3D) ; le splash s'en sert pour savoir quand se retirer.
const emit = defineEmits<{ ready: [] }>()

const container = ref<HTMLElement | null>(null)
// Le rendu vit hors de la réactivité de Vue.
let backdrop: MenuBackdrop | null = null

const systemReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function start(): void {
  if (!container.value || backdrop) return
  try {
    backdrop = new MenuBackdrop(container.value, { reducedMotion: props.reducedMotion || systemReducedMotion() })
    backdrop.setBlurred(props.blurred)
    backdrop.setFocus(props.focus)
  } catch {
    backdrop = null
  }
}

function stop(): void {
  backdrop?.dispose()
  backdrop = null
}

onMounted(() => {
  if (props.enabled) start()
  emit('ready')
})

watch(() => props.enabled, (enabled) => (enabled ? start() : stop()))
watch(() => props.blurred, (blurred) => backdrop?.setBlurred(blurred))
watch(() => props.focus, (focus) => backdrop?.setFocus(focus))
watch(() => props.reducedMotion, (reduced) => backdrop?.setReducedMotion(reduced || systemReducedMotion()))

onBeforeUnmount(stop)
</script>

<template>
  <div class="backdrop" :data-blurred="blurred" aria-hidden="true">
    <div ref="container" class="backdrop-canvas"></div>
    <div class="backdrop-veil"></div>
  </div>
</template>
