<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { GROUPS, MODELS, OBJECTS, STYLES, findModel } from './model-catalog.ts'
import type { ModelEntry } from './model-catalog.ts'
import { parseModelPath } from './model-route.ts'
import { ModelViewer, renderThumbnails } from './model-viewer.ts'
import type { ModelInfo, ViewName } from './model-viewer.ts'

const CLIP_LABELS: Record<string, string> = { open: 'Ouverture', warning: 'Alerte', active: 'Déclenchement', idle: 'Ambiance' }
const GROUPED = GROUPS.map((group) => ({ ...group, objects: OBJECTS.filter((o) => o.group === group.id) }))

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
  // Sur un écran étroit, les boutons d'objets défilent : celui qui est choisi reste visible.
  for (const pressed of document.querySelectorAll('.models-strip [aria-pressed="true"]')) pressed.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  try {
    viewer.value ??= new ModelViewer(canvas.value!)
    const keepView = shown?.object.id === next.object.id
    shown = next
    const loaded = await viewer.value.load(next, keepView)
    if (loaded) {
      // Toujours dans le même ordre : l'alerte précède le déclenchement.
      const order = Object.keys(CLIP_LABELS)
      info.value = { ...loaded, clips: [...loaded.clips].sort((a, b) => order.indexOf(a) - order.indexOf(b)) }
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Modèle illisible'
  }
}

let thumbnailsStarted = false
async function loadThumbnails(): Promise<void> {
  if (thumbnailsStarted || route.value.page !== 'list') return
  thumbnailsStarted = true
  try {
    await renderThumbnails(MODELS, (id, image) => (thumbnails[id] = image))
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
      <template v-for="group in GROUPED" :key="group.id">
        <h3>{{ group.name }}</h3>
        <nav>
          <a v-for="object in group.objects" :key="object.id" :href="`/model/${style.id}-${object.id}`" @click.prevent="navigate(`/model/${style.id}-${object.id}`)">
            <img v-if="thumbnails[`${style.id}-${object.id}`]" :src="thumbnails[`${style.id}-${object.id}`]" alt="" />
            <span v-else class="models-thumb" />
            {{ object.name }}
          </a>
        </nav>
      </template>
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
        <nav v-if="STYLES.length > 1" aria-label="Style">
          <button
            v-for="style in STYLES" :key="style.id" type="button" :aria-pressed="style.id === entry.style.id" :title="style.name"
            :data-style="style.id" @click="navigate(`/model/${style.id}-${entry.object.id}`)"
          >
            {{ style.id.toUpperCase() }}
          </button>
        </nav>
        <nav v-for="group in GROUPED" :key="group.id" class="models-strip" :aria-label="group.name">
          <button
            v-for="object in group.objects" :key="object.id" type="button" :aria-pressed="object.id === entry.object.id"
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
