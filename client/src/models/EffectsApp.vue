<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { EFFECT_DEMOS, findDemo } from './effect-demos.ts'
import { EffectsStage } from './effects-stage.ts'

defineEmits<{ back: [] }>()

const GROUPS = [...new Set(EFFECT_DEMOS.map((demo) => demo.group))].map((name) => ({ name, demos: EFFECT_DEMOS.filter((d) => d.group === name) }))

const container = ref<HTMLElement | null>(null)
const current = ref(EFFECT_DEMOS[0]!.id)
const error = ref<string | undefined>(undefined)
const label = computed(() => findDemo(current.value)!.label)
let stage: EffectsStage | null = null

function play(id: string): void {
  current.value = id
  void stage?.play(findDemo(id)!)
}

onMounted(() => {
  try {
    stage = new EffectsStage(container.value!)
  } catch {
    error.value = 'WebGL est indisponible sur cet appareil.'
    return
  }
  play(current.value)
})

onBeforeUnmount(() => stage?.dispose())
</script>

<template>
  <main class="models-viewer effects-viewer">
    <header>
      <a href="/model" @click.prevent="$emit('back')">← Modèles</a>
      <h1>Effets — {{ label }}</h1>
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else>Chaque bouton joue un petit raid avec la vraie simulation, son compris.</p>
    </header>
    <div ref="container" class="models-stage effects-stage"></div>
    <footer>
      <nav v-for="group in GROUPS" :key="group.name" class="models-strip" :aria-label="group.name">
        <span class="effects-group">{{ group.name }}</span>
        <button v-for="demo in group.demos" :key="demo.id" type="button" :data-effect="demo.id" :aria-pressed="current === demo.id" @click="play(demo.id)">
          {{ demo.label }}
        </button>
      </nav>
    </footer>
  </main>
</template>
