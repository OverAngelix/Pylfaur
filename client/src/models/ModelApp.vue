<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { MODELS, OBJECTS, STYLES, findModel } from './model-catalog.ts'
import type { ModelEntry } from './model-catalog.ts'
import { parseModelPath } from './model-route.ts'
import { ModelViewer, renderThumbnails } from './model-viewer.ts'
import type { ModelInfo, ViewName } from './model-viewer.ts'

const CLIP_LABELS: Record<string, string> = { open: 'Ouverture', idle: 'Ambiance' }

const path = ref(location.pathname)
const route = computed(() => parseModelPath(path.value) ?? { page: 'list' as const })
const entry = computed<ModelEntry | undefined>(() => (route.value.page === 'model' ? findModel(route.value.id) : undefined))

const thumbnails = reactive<Record<string, string>>({})
const canvas = ref<HTMLCanvasElement | null>(null)
const viewer = shallowRef<ModelViewer | null>(null)
const info = ref<ModelInfo | null>(null)
const error = ref<string | undefined>(undefined)
const stopped = ref(new Set<string>())
let shown: ModelEntry | undefined
const background = computed(() => (entry.value ? `#${entry.value.style.mood.background.toString(16).padStart(6, '0')}` : undefined))

function navigate(to: string): void {
  history.pushState(null, '', to)
  path.value = to
}
const onPopState = () => (path.value = location.pathname)

function setView(view: ViewName): void {
  viewer.value?.setView(view)
}

function toggle(clip: string): void {
  const playing = stopped.value.has(clip)
  if (playing) stopped.value.delete(clip)
  else stopped.value.add(clip)
  viewer.value?.setClip(clip, playing)
}

async function show(): Promise<void> {
  const next = entry.value
  info.value = null
  error.value = undefined
  stopped.value = new Set()
  if (!next) {
    viewer.value?.dispose()
    viewer.value = null
    shown = undefined
    return
  }
  await nextTick()
  try {
    viewer.value ??= new ModelViewer(canvas.value!)
    const keepView = shown?.object.id === next.object.id
    shown = next
    const loaded = await viewer.value.load(next, keepView)
    if (loaded) info.value = loaded
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Modèle illisible'
  }
}

let thumbnailsStarted = false
async function loadThumbnails(): Promise<void> {
  if (thumbnailsStarted || route.value.page !== 'list') return
  thumbnailsStarted = true
  try {
    await renderThumbnails(MODELS.filter((m) => m.object.id === 'room'), (id, image) => (thumbnails[id] = image))
  } catch {
    // Sans vignettes, les liens restent utilisables.
  }
}

watch(path, () => {
  void show()
  void loadThumbnails()
})
onMounted(() => {
  document.title = 'Pylfaur · modèles'
  window.addEventListener('popstate', onPopState)
  void show()
  void loadThumbnails()
})
onBeforeUnmount(() => {
  window.removeEventListener('popstate', onPopState)
  viewer.value?.dispose()
})
</script>

<template>
  <main v-if="route.page === 'list'" class="models-list">
    <header>
      <h1>Modèles</h1>
      <a href="/">Retour au jeu</a>
    </header>
    <section v-for="style in STYLES" :key="style.id" class="models-style">
      <h2>{{ style.id.toUpperCase() }} · {{ style.name }}</h2>
      <p>{{ style.summary }}</p>
      <a class="models-thumb" :href="`/model/${style.id}-room`" @click.prevent="navigate(`/model/${style.id}-room`)">
        <img v-if="thumbnails[`${style.id}-room`]" :src="thumbnails[`${style.id}-room`]" :alt="`Coin de salle, style ${style.name}`" />
        <span v-else>Coin de salle…</span>
      </a>
      <nav>
        <a v-for="object in OBJECTS" :key="object.id" :href="`/model/${style.id}-${object.id}`" @click.prevent="navigate(`/model/${style.id}-${object.id}`)">
          {{ object.name }}
        </a>
      </nav>
    </section>
  </main>

  <main v-else class="models-viewer" :style="{ background }">
    <template v-if="entry">
      <header>
        <a href="/model" @click.prevent="navigate('/model')">← Modèles</a>
        <h1>{{ entry.style.id.toUpperCase() }} · {{ entry.style.name }} — {{ entry.object.name }}</h1>
        <p v-if="info">{{ info.triangles.toLocaleString('fr-FR') }} triangles · {{ info.drawCalls }} appels de dessin · {{ info.kilobytes }} Ko</p>
        <p v-else-if="error" role="alert">{{ error }}</p>
        <p v-else>Chargement…</p>
      </header>
      <div class="models-stage"><canvas ref="canvas" /></div>
      <footer>
        <nav aria-label="Style">
          <button
            v-for="style in STYLES" :key="style.id" type="button" :aria-pressed="style.id === entry.style.id" :title="style.name"
            :data-style="style.id" @click="navigate(`/model/${style.id}-${entry.object.id}`)"
          >
            {{ style.id.toUpperCase() }}
          </button>
        </nav>
        <nav aria-label="Objet">
          <button
            v-for="object in OBJECTS" :key="object.id" type="button" :aria-pressed="object.id === entry.object.id"
            :data-object="object.id" @click="navigate(`/model/${entry.style.id}-${object.id}`)"
          >
            {{ object.name }}
          </button>
        </nav>
        <nav aria-label="Vue et animations">
          <button type="button" data-view="game" @click="setView('game')">Vue du jeu</button>
          <button type="button" data-view="side" @click="setView('side')">Vue 3/4</button>
          <button type="button" data-view="front" @click="setView('front')">De face</button>
          <button v-for="clip in info?.clips ?? []" :key="clip" type="button" :data-clip="clip" :aria-pressed="!stopped.has(clip)" @click="toggle(clip)">
            {{ CLIP_LABELS[clip] ?? clip }}
          </button>
        </nav>
      </footer>
    </template>
    <p v-else class="models-missing">Modèle inconnu. <a href="/model" @click.prevent="navigate('/model')">Voir la liste</a></p>
  </main>
</template>
