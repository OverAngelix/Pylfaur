<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import type { HeroId } from '@pylfaur/sim'
import { HERO_INFO, skillInfo } from '../hero-info.ts'
import { GROUPS, MODELS, OBJECTS, STYLES, findModel, isCharacter } from './model-catalog.ts'
import type { ModelEntry } from './model-catalog.ts'
import { parseModelPath } from './model-route.ts'
import EffectsApp from './EffectsApp.vue'
import { ModelViewer, renderThumbnails } from './model-viewer.ts'
import type { ModelInfo, ViewName } from './model-viewer.ts'

const CLIP_LABELS: Record<string, string> = { open: 'Ouverture', warning: 'Alerte', active: 'Déclenchement', idle: 'Ambiance' }
const HERO_CLIPS = ['idle', 'run', 'move', 'attack', 'skill1', 'skill2', 'skill3', 'retreat', 'camouflage', 'bind', 'thunder', 'huntertrap', 'poison', 'hurt', 'death', 'victory']
const CHARACTER_LABELS: Record<string, string> = {
  idle: 'Attente', run: 'Course', move: 'Marche', attack: 'Attaque', hurt: 'Touché', death: 'Mort', victory: 'Victoire',
}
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
// Animation en cours d'un héros (une seule à la fois).
const current = ref('idle')
const skeleton = ref(false)
const wireframe = ref(false)
// Héros et gardiens : une animation à la fois.
const isHero = computed(() => !!entry.value && isCharacter(entry.value.object))

function clipLabel(clip: string): string {
  if (!isHero.value) return CLIP_LABELS[clip] ?? clip
  const skill = /^skill([123])$/.exec(clip)
  if (skill && entry.value!.object.group === 'hero') {
    return HERO_INFO[entry.value!.object.id.slice('hero-'.length) as HeroId].skills[Number(skill[1]) - 1]!.name
  }
  // Un geste de compétence à débloquer porte le nom de sa compétence.
  const unlocked = skillInfo(entry.value!.object.id.slice('hero-'.length) as HeroId, clip)
  return CHARACTER_LABELS[clip] ?? unlocked?.name ?? clip
}
const pressed = (clip: string) => (isHero.value ? current.value === clip : !stopped.value.has(clip))
let shown: ModelEntry | undefined
const background = computed(() => {
  if (!entry.value) return undefined
  if (isHero.value) return 'linear-gradient(#1b3b42, #528a8f)'
  return `#${entry.value.style.mood.background.toString(16).padStart(6, '0')}`
})

function navigate(to: string): void {
  history.pushState(null, '', to)
  path.value = to
}
const onPopState = () => (path.value = location.pathname)

function setView(view: ViewName): void {
  viewer.value?.setView(view)
}

function toggleSkeleton(): void {
  skeleton.value = !skeleton.value
  viewer.value?.showSkeleton(skeleton.value)
}

function toggleWireframe(): void {
  wireframe.value = !wireframe.value
  viewer.value?.showWireframe(wireframe.value)
}

function toggle(clip: string): void {
  if (isHero.value) {
    current.value = clip
    viewer.value?.playOnly(clip)
    return
  }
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
  current.value = 'idle'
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
      const order = isCharacter(next.object) ? HERO_CLIPS : Object.keys(CLIP_LABELS)
      info.value = { ...loaded, clips: [...loaded.clips].sort((a, b) => order.indexOf(a) - order.indexOf(b)) }
      // Seule l'ambiance joue au départ : les autres animations du décor se lancent d'un clic.
      stopped.value = new Set(loaded.clips.filter((clip) => clip !== 'idle'))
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
      <a href="/model/effets" data-action="effects" @click.prevent="navigate('/model/effets')">Voir les effets</a>
      <a href="/">Retour au jeu</a>
    </header>
    <section v-for="style in STYLES" :key="style.id" class="models-style">
      <h2>{{ style.id.toUpperCase() }} · {{ style.name }}</h2>
      <p>{{ style.summary }}</p>
      <template v-for="group in GROUPED" :key="group.id">
        <h3>{{ group.name }}</h3>
        <nav>
          <a v-for="object in group.objects" :key="object.id" :href="`/model/${style.id}-${object.id}`" @click.prevent="navigate(`/model/${style.id}-${object.id}`)">
            <img v-if="thumbnails[`${style.id}-${object.id}`]" :src="thumbnails[`${style.id}-${object.id}`]" alt="" :class="{ 'models-studio': group.id === 'hero' || group.id === 'guardian' }" />
            <span v-else class="models-thumb" />
            {{ object.name }}
          </a>
        </nav>
      </template>
    </section>
  </main>

  <EffectsApp v-else-if="route.page === 'effects'" @back="navigate('/model')" />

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
        <nav class="models-strip" aria-label="Vue et animations">
          <button type="button" data-view="game" @click="setView('game')">Vue du jeu</button>
          <button type="button" data-view="side" @click="setView('side')">Vue 3/4</button>
          <button type="button" data-view="front" @click="setView('front')">De face</button>
          <button v-for="clip in info?.clips ?? []" :key="clip" type="button" :data-clip="clip" :aria-pressed="pressed(clip)" @click="toggle(clip)">
            {{ clipLabel(clip) }}
          </button>
        </nav>
        <nav v-if="isHero" class="models-strip" aria-label="Inspection">
          <button type="button" data-inspect="rest" :aria-pressed="current === ''" @click="toggle('')">Pose de base</button>
          <button type="button" data-inspect="skeleton" :aria-pressed="skeleton" @click="toggleSkeleton">Squelette</button>
          <button type="button" data-inspect="wireframe" :aria-pressed="wireframe" @click="toggleWireframe">Maillage</button>
        </nav>
      </footer>
    </template>
    <p v-else class="models-missing">Modèle inconnu. <a href="/model" @click.prevent="navigate('/model')">Voir la liste</a></p>
  </main>
</template>
