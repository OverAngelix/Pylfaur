<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { HERO_IDS, HEROES, MAX_HERO_LEVEL, SLOTS, TALENTS, UNIT, applyBuild, skillOptions } from '@pylfaur/sim'
import type { HeroId, SlotIndex } from '@pylfaur/sim'
import type { HeroState } from '../profile-api.ts'
import { HERO_INFO, skillInfo, skillSeconds, speedInTiles } from '../hero-info.ts'
import Banner from '../components/Banner.vue'
import Icon from '../ui/Icon.vue'
import type { IconName } from '../ui/icons.ts'

const props = defineProps<{ hero: HeroId; viewed?: HeroId; progress: Record<HeroId, HeroState>; busy?: boolean; error?: string }>()
const emit = defineEmits<{
  'update:viewed': [hero: HeroId]
  default: [hero: HeroId]
  talents: [hero: HeroId]
  equip: [hero: HeroId, slots: [number, number, number]]
  back: []
}>()

const localViewed = ref(props.hero)
const id = computed(() => props.viewed ?? localViewed.value)
const state = computed(() => props.progress[id.value])
const info = computed(() => HERO_INFO[id.value])
const effective = computed(() => applyBuild(HEROES[id.value], state.value.build))
const pageSize = 5
const page = ref(Math.floor(HERO_IDS.indexOf(id.value) / pageSize))
const pageCount = Math.ceil(HERO_IDS.length / pageSize)
const visibleHeroes = computed(() => HERO_IDS.slice(page.value * pageSize, (page.value + 1) * pageSize))

function inspect(hero: HeroId): void {
  picker.value = null
  localViewed.value = hero
  emit('update:viewed', hero)
}

const rangeFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 })
function cells(distance: number): string {
  const count = distance / UNIT
  return rangeFormat.format(count) + (count < 2 ? ' case' : ' cases')
}

const equipped = computed(() => SLOTS.map(slot => {
  const skill = effective.value.skills[slot]
  const base = skillOptions(id.value, slot)[state.value.build.slots[slot]]
  return {
    slot,
    info: skillInfo(id.value, skill.id),
    seconds: skillSeconds(skill.cooldown),
    effectModified: JSON.stringify(skill.effect) !== JSON.stringify(base?.effect),
  }
}))

const picker = ref<SlotIndex | null>(null)
const pickerHeading = ref<HTMLElement | null>(null)
const slotButtons = ref<HTMLElement | null>(null)

async function openPicker(slot: SlotIndex): Promise<void> {
  picker.value = slot
  await nextTick()
  pickerHeading.value?.focus()
}

async function closePicker(): Promise<void> {
  const slot = picker.value
  picker.value = null
  await nextTick()
  if (slot !== null) slotButtons.value?.querySelector<HTMLElement>(`[data-slot="${slot + 1}"]`)?.focus()
}

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape' && !event.defaultPrevented && picker.value !== null) {
    event.preventDefault()
    void closePicker()
  }
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
type ChoiceState = 'equipped' | 'ready' | 'locked' | 'soon'
interface Choice {
  option: number
  name: string
  description: string
  icon: IconName
  seconds?: string
  effectModified?: boolean
  state: ChoiceState
}

function choices(id: HeroId, slot: SlotIndex): Choice[] {
  const build = props.progress[id].build
  return [0, 1, 2].map((option): Choice => {
    const skill = skillOptions(id, slot)[option]
    const unlock = TALENTS[id].find((node) => node.unlock?.slot === slot && node.unlock.option === option)
    const info = skill ? skillInfo(id, skill.id) : undefined
    const name = info?.name ?? unlock?.name ?? '—'
    const description = info?.description ?? unlock?.text ?? ''
    if (!skill) return { option, name, description, icon: 'lock', state: 'soon' }
    const icon = info?.icon ?? 'sparkle'
    const equipped = build.slots[slot] === option
    const owned = option === 0 || (!!unlock && build.talents.includes(unlock.id))
    const slots = [...build.slots] as [number, number, number]
    slots[slot] = option
    const actual = owned ? applyBuild(HEROES[id], { ...build, slots }).skills[slot] : skill
    const effectModified = JSON.stringify(actual.effect) !== JSON.stringify(skill.effect)
    return { option, name, description, icon, effectModified, seconds: skillSeconds(actual.cooldown), state: equipped ? 'equipped' : owned ? 'ready' : 'locked' }
  })
}

function choose(option: number): void {
  const slot = picker.value
  if (slot === null || props.busy) return
  const slots = [...state.value.build.slots] as [number, number, number]
  slots[slot] = option
  emit('equip', id.value, slots)
  void closePicker()
}

function unlockInTree(): void {
  picker.value = null
  emit('talents', id.value)
}

// La barre d'expérience d'un héros : avancée dans son niveau, et pourquoi il ne monte plus quand le château le retient.
const percent = (p: HeroState): number => p.xpForNext > 0 ? Math.min(100, Math.round(p.xpInLevel / p.xpForNext * 100)) : 100
const barText = (p: HeroState): string => (p.level >= MAX_HERO_LEVEL ? 'Niveau maximum' : `${p.xpInLevel} / ${p.xpForNext} XP`)
const held = (p: HeroState): boolean => p.level >= p.cap && p.cap < MAX_HERO_LEVEL
// Points d'arbre pas encore dépensés.
const free = (p: HeroState): number => p.points.total - p.points.spent
</script>

<template>
  <main class="screen list-screen hero-screen themed">
    <header class="list-header">
      <button type="button" class="panel-back" data-action="back" @click="$emit('back')"><Icon name="back" />Menu</button>
      <h2 class="panel-title">Mes héros</h2>
      <span></span>
    </header>

    <Banner v-if="error" kind="error" class="list-error">{{ error }}</Banner>

    <div class="hero-library">
      <nav class="hero-roster" aria-label="Héros à consulter">
        <button
          v-for="heroId in visibleHeroes" :key="heroId" type="button" class="hero-thumbnail"
          :data-hero="heroId" :aria-pressed="heroId === id" @click="inspect(heroId)"
        >
          <img :src="`/tokens/hero-${heroId}.webp`" alt="" width="50" height="50" />
          <span>
            <strong>{{ HERO_INFO[heroId].name }}</strong>
            <small>Niv. {{ progress[heroId].level }}</small>
            <small v-if="heroId === hero" class="hero-default">★ Par défaut</small>
          </span>
        </button>
        <div v-if="pageCount > 1" class="hero-pages">
          <button type="button" class="btn btn-small" aria-label="Héros précédents" :disabled="page === 0" @click="page--">‹</button>
          <span>{{ page + 1 }} / {{ pageCount }}</span>
          <button type="button" class="btn btn-small" aria-label="Héros suivants" :disabled="page + 1 === pageCount" @click="page++">›</button>
        </div>
      </nav>

      <article class="hero-dossier" :data-hero="id" :aria-label="info.name">
        <header class="hero-dossier-head">
          <div><h3 class="hero-name">{{ info.name }}</h3><span class="hero-role">{{ info.role }}</span></div>
          <span v-if="id === hero" class="hero-default">★ Héros par défaut</span>
          <button v-else type="button" class="btn btn-small" data-action="default" :disabled="busy" @click="$emit('default', id)">Définir par défaut</button>
        </header>

        <div class="hero-xp" :data-blocked="state.blocked" data-test="xp">
          <span class="hero-level" data-test="level">Niveau {{ state.level }}</span>
          <span class="hero-xp-bar" :role="state.xpForNext > 0 ? 'progressbar' : undefined"
            :aria-label="`Expérience de ${info.name}`" :aria-valuenow="state.xpForNext > 0 ? state.xpInLevel : undefined"
            :aria-valuemin="state.xpForNext > 0 ? 0 : undefined" :aria-valuemax="state.xpForNext || undefined">
            <i :style="{ width: `${percent(state)}%` }"></i>
          </span>
          <span class="hero-xp-text" data-test="xp-text">{{ barText(state) }}</span>
        </div>
        <p v-if="held(state)" class="hero-xp-note" data-test="held">Niveau maximal du château ({{ state.cap }}). Améliore-le à l’Atelier pour progresser.</p>

        <div class="hero-stats">
          <span class="chip chip-hp"><Icon name="heart" />{{ effective.maxHp }} PV</span>
          <span class="chip chip-speed"><Icon name="bolt" />{{ speedInTiles(effective.speed) }} cases/s</span>
          <span class="chip chip-range"><Icon name="fit" />Portée {{ cells(effective.attack.range) }}</span>
          <span v-if="effective.attack.splash" class="chip chip-range chip-impact"><Icon name="sparkle" />Rayon d’impact {{ cells(effective.attack.splash) }}</span>
        </div>

        <div class="hero-attack">
          <Icon name="swords" />
          <div><strong>Attaque de base</strong><p>{{ info.attack }} <span class="hero-triangle">Fort contre {{ HERO_INFO[info.strongAgainst].name }}.</span></p></div>
        </div>

        <section v-if="picker === null" ref="slotButtons" class="hero-slots" aria-label="Compétences équipées">
          <h4 class="hero-section">Compétences équipées <span>Recharge</span></h4>
          <button
            v-for="e in equipped" :key="e.slot" type="button" class="hero-slot"
            :data-hero="id" :data-slot="e.slot + 1" :disabled="busy" @click="openPicker(e.slot)"
          >
            <kbd>{{ e.slot + 1 }}</kbd>
            <span class="hero-skill-icon" aria-hidden="true"><Icon :name="e.info?.icon ?? 'sparkle'" /></span>
            <strong class="hero-slot-name">{{ e.info?.name }}</strong>
            <span class="hero-slot-description"><small v-if="e.effectModified">Effet de base · </small>{{ e.info?.description }}</span>
            <span class="hero-slot-cooldown">{{ e.seconds }} s <span aria-hidden="true">›</span></span>
          </button>
        </section>

        <section v-else class="hero-slots" aria-labelledby="hero-picker-title" data-test="picker">
          <div class="hero-picker-head">
            <h4 id="hero-picker-title" ref="pickerHeading" tabindex="-1">Compétence {{ picker + 1 }}</h4>
            <button type="button" class="btn btn-small" data-action="close" @click="closePicker">Retour aux compétences</button>
          </div>
          <ul class="hero-picker-list">
            <li v-for="c in choices(id, picker)" :key="c.option" class="hero-choice" :data-state="c.state" :data-option="c.option">
              <span class="hero-skill-icon" aria-hidden="true"><Icon :name="c.icon" /></span>
              <span class="hero-choice-text"><span><strong>{{ c.name }}</strong> <small v-if="c.seconds">{{ c.seconds }} s de recharge</small></span><span><small v-if="c.effectModified">Effet de base · </small>{{ c.description }}</span></span>
              <span class="hero-choice-action">
                <span v-if="c.state === 'equipped'" class="hero-choice-mark" data-test="equipped"><Icon name="check" />Équipée</span>
                <button v-else-if="c.state === 'ready'" type="button" class="btn btn-small" data-action="equip" :disabled="busy" @click="choose(c.option)">Équiper</button>
                <button v-else-if="c.state === 'locked'" type="button" class="btn btn-small" data-action="unlock" :disabled="busy" @click="unlockInTree">Voir dans l’arbre</button>
                <span v-else data-test="soon">Bientôt</span>
              </span>
            </li>
          </ul>
        </section>

        <footer>
          <button type="button" class="btn hero-talents" :data-hero="id" data-action="talents" :disabled="busy" @click="$emit('talents', id)">
            <Icon name="sparkle" />Arbre de talents
            <span v-if="free(state) > 0" class="hero-points" data-test="free-points">{{ free(state) }} point{{ free(state) > 1 ? 's' : '' }} à dépenser</span>
          </button>
        </footer>
      </article>
    </div>
  </main>
</template>
