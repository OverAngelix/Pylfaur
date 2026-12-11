<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { MenuBackdrop } from '../scene/menu-backdrop.ts'
import type { BackdropFocus } from '../scene/menu-backdrop.ts'

// Décor 3D derrière les écrans de menu. `blurred` : écrans secondaires (flou, image plus légère).
// `focus` : où se place le château pour laisser la place à l'interface. Sans WebGL, le dégradé de ciel CSS reste.
const props = withDefaults(defineProps<{ blurred?: boolean; focus?: BackdropFocus }>(), { blurred: false, focus: 'center' })

const container = ref<HTMLElement | null>(null)
// Le rendu vit hors de la réactivité de Vue.
let backdrop: MenuBackdrop | null = null

onMounted(() => {
  if (!container.value) return
  const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    backdrop = new MenuBackdrop(container.value, { reducedMotion })
    backdrop.setBlurred(props.blurred)
    backdrop.setFocus(props.focus)
  } catch {
    backdrop = null
  }
})

watch(() => props.blurred, (blurred) => backdrop?.setBlurred(blurred))
watch(() => props.focus, (focus) => backdrop?.setFocus(focus))

onBeforeUnmount(() => {
  backdrop?.dispose()
  backdrop = null
})
</script>

<template>
  <div class="backdrop" :data-blurred="blurred" aria-hidden="true">
    <div ref="container" class="backdrop-canvas"></div>
    <div class="backdrop-veil"></div>
  </div>
</template>
